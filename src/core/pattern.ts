import type { BlockSpec, Definition } from '../types';

const upper = (c: string): string => c.toUpperCase();

/** Built-in slot characters. Everything else in a pattern is a literal. */
export const DEFINITIONS: Record<string, Definition> = {
    '9': { test: /\d/ },
    a: { test: /\p{L}/u },
    A: { test: /\p{L}/u, transform: upper },
    '*': { test: /[\p{L}\d]/u },
    '&': { test: /[\p{L}\d]/u, transform: upper },
    H: { test: /[\da-f]/i, transform: upper },
};

/** Program instruction. Blocks are bracketed by open/close so slots can check the block's value. */
export type Ins =
    | { t: 'slot'; def: Definition; b: number }
    | { t: 'lit'; ch: string }
    | { t: 'split'; x: number; y: number; opt?: boolean }
    | { t: 'jmp'; x: number }
    | { t: 'open'; b: number }
    | { t: 'close'; b: number }
    | { t: 'end' };

export interface CompiledBlock {
    spec: BlockSpec;
    /** Slot count when the block has no optional part (range padding needs it). */
    len: number;
}

export interface Program {
    ins: Ins[];
    blocks: CompiledBlock[];
}

type Node =
    | { k: 'slot'; def: Definition }
    | { k: 'lit'; ch: string }
    | { k: 'seq'; items: Node[] }
    | { k: 'alt'; opts: Node[] }
    | { k: 'opt'; node: Node }
    | { k: 'rep'; node: Node; min: number; max: number }
    | { k: 'block'; name: string };

const MAX_REPEAT = 256;

export class MaskSyntaxError extends Error {
    constructor(pattern: string, at: number, what: string) {
        super(`mask3: ${what} at position ${at} in "${pattern}". Escape special characters (\\ [ ] ( ) { } |) with a backslash.`);
        this.name = 'MaskSyntaxError';
    }
}

/** Index of the `)` matching the `(` at `open`, or -1. */
function matching(src: string, open: number): number {
    let depth = 0;
    for (let j = open; j < src.length; j++) {
        if (src[j] === '\\') j++;
        else if (src[j] === '(') depth++;
        else if (src[j] === ')' && --depth === 0) return j;
    }
    return -1;
}

/** Does the group body have a `|` at its own level? */
function hasTopLevelBar(body: string): boolean {
    let depth = 0;
    for (let j = 0; j < body.length; j++) {
        const c = body[j];
        if (c === '\\') j++;
        else if (c === '(' || c === '[') depth++;
        else if (c === ')' || c === ']') depth--;
        else if (c === '|' && depth === 0) return true;
    }
    return false;
}

function parse(src: string, defs: Record<string, Definition>): Node {
    let i = 0;
    // Parentheses group only with a | inside or a {n} after; otherwise "(999) 999" keeps them as literals.
    const literal = new Set<number>();
    const fail = (what: string): never => {
        throw new MaskSyntaxError(src, i, what);
    };

    const alt = (close: string | null): Node => {
        const opts: Node[] = [seq(close)];
        while (src[i] === '|') {
            i++;
            opts.push(seq(close));
        }
        return opts.length === 1 ? opts[0]! : { k: 'alt', opts };
    };

    const seq = (close: string | null): Node => {
        const items: Node[] = [];
        while (i < src.length && src[i] !== '|' && !(src[i] === close && !literal.has(i))) {
            let node = atom();
            // {n} or {n,m} after an atom repeats it; {name} is a block, handled in atom().
            const q = /^\{(\d+)(?:,(\d+))?\}/.exec(src.slice(i));
            if (q) {
                const min = Number(q[1]);
                const max = q[2] === undefined ? min : Number(q[2]);
                if (max < min || max > MAX_REPEAT) fail(`bad repeat {${q[1]}${q[2] ? ',' + q[2] : ''}}`);
                i += q[0].length;
                node = { k: 'rep', node, min, max };
            }
            items.push(node);
        }
        return items.length === 1 ? items[0]! : { k: 'seq', items };
    };

    const atom = (): Node => {
        const c = src[i++]!;
        if (c === '\\') {
            if (i >= src.length) fail('trailing backslash');
            return { k: 'lit', ch: src[i++]! };
        }
        if (c === '[') {
            const node = alt(']');
            if (src[i++] !== ']') fail('missing ]');
            return { k: 'opt', node };
        }
        if (c === '(') {
            const end = matching(src, i - 1);
            if (end < 0 || (!hasTopLevelBar(src.slice(i, end)) && !/^\{\d/.test(src.slice(end + 1)))) {
                if (end >= 0) literal.add(end);
                return { k: 'lit', ch: '(' };
            }
            const node = alt(')');
            if (src[i++] !== ')') fail('missing )');
            return node;
        }
        if (c === '{') {
            const m = /^([A-Za-z_]\w*)\}/.exec(src.slice(i));
            if (!m) fail('a { that is neither a block {name} nor follows something to repeat');
            i += m![0].length;
            return { k: 'block', name: m![1]! };
        }
        if (c === ')' && literal.has(i - 1)) return { k: 'lit', ch: ')' };
        if (c === ']' || c === ')' || c === '}') fail(`unexpected ${c}`);
        const def = defs[c];
        return def ? { k: 'slot', def } : { k: 'lit', ch: c };
    };

    const root = alt(null);
    if (i < src.length) fail(`unexpected ${src[i]}`);
    return root;
}

/** Fixed slot count of a node, or -1 when it varies. */
const fixedLen = (n: Node): number => {
    switch (n.k) {
        case 'slot':
            return 1;
        case 'lit':
            return 0;
        case 'seq': {
            let sum = 0;
            for (const it of n.items) {
                const l = fixedLen(it);
                if (l < 0) return -1;
                sum += l;
            }
            return sum;
        }
        case 'rep': {
            const l = fixedLen(n.node);
            return l >= 0 && n.min === n.max ? l * n.min : -1;
        }
        default:
            return -1;
    }
};

/** Compile a pattern into a program. Throws MaskSyntaxError with the position on bad input. */
export function compile(pattern: string, definitions?: Record<string, Definition>, blocks?: Record<string, BlockSpec>): Program {
    const defs = definitions ? { ...DEFINITIONS, ...definitions } : DEFINITIONS;
    const ins: Ins[] = [];
    const compiled: CompiledBlock[] = [];

    const emit = (n: Node, b: number): void => {
        switch (n.k) {
            case 'slot':
                ins.push({ t: 'slot', def: n.def, b });
                break;
            case 'lit':
                ins.push({ t: 'lit', ch: n.ch });
                break;
            case 'seq':
                for (const it of n.items) emit(it, b);
                break;
            case 'opt': {
                const s = ins.push({ t: 'split', x: 0, y: 0 }) - 1;
                emit(n.node, b);
                ins[s] = { t: 'split', x: s + 1, y: ins.length, opt: true };
                break;
            }
            case 'alt': {
                const jumps: number[] = [];
                n.opts.forEach((o, k) => {
                    const last = k === n.opts.length - 1;
                    const s = last ? -1 : ins.push({ t: 'split', x: 0, y: 0 }) - 1;
                    emit(o, b);
                    if (!last) {
                        jumps.push(ins.push({ t: 'jmp', x: 0 }) - 1);
                        ins[s] = { t: 'split', x: s + 1, y: ins.length };
                    }
                });
                for (const j of jumps) ins[j] = { t: 'jmp', x: ins.length };
                break;
            }
            case 'rep': {
                for (let k = 0; k < n.min; k++) emit(n.node, b);
                // Optional copies nest: skipping one skips the rest.
                const splits: number[] = [];
                for (let k = n.min; k < n.max; k++) {
                    splits.push(ins.push({ t: 'split', x: 0, y: 0 }) - 1);
                    emit(n.node, b);
                }
                for (const s of splits) ins[s] = { t: 'split', x: s + 1, y: ins.length, opt: true };
                break;
            }
            case 'block': {
                const spec = blocks?.[n.name];
                if (!spec) throw new Error(`mask3: block {${n.name}} is used in the pattern but not defined in "blocks".`);
                if (b >= 0) throw new Error(`mask3: block {${n.name}} is inside another block; blocks do not nest.`);
                const src = spec.mask ?? '9'.repeat(String(spec.range ? spec.range[1] : 1).length);
                const node = parse(src, defs);
                const id = compiled.push({ spec, len: fixedLen(node) }) - 1;
                ins.push({ t: 'open', b: id });
                emit(node, id);
                ins.push({ t: 'close', b: id });
                break;
            }
        }
    };

    emit(parse(pattern, defs), -1);
    ins.push({ t: 'end' });
    return { ins, blocks: compiled };
}
