import type { Conformed } from '../types';
import type { CompiledBlock, Program } from './pattern';

interface State {
    pc: number;
    out: string;
    slots: boolean[];
    /** Value typed so far into each block. */
    bufs: string[];
}

const blockOk = (blk: CompiledBlock, v: string, final: boolean): boolean => {
    const { range, validate } = blk.spec;
    if (validate && !validate(v)) return false;
    if (!range) return true;
    if (final || blk.len < 0) return v !== '' && Number(v) >= range[0] && Number(v) <= range[1];
    // Some completion of this prefix must land in the range.
    return Number(v.padEnd(blk.len, '9')) >= range[0] && Number(v.padEnd(blk.len, '0')) <= range[1];
};

const padOk = (blk: CompiledBlock): boolean => blk.len > 1 && !!blk.spec.range && blk.spec.pad !== false;

const same = (a: string, b: string): boolean => a === b || a.toLowerCase() === b.toLowerCase();

/**
 * Feed one character to every live path (Thompson NFA, priority order kept).
 * A path may take it into a slot, or match it against a literal the user typed.
 */
function step(prog: Program, states: State[], c: string): State[] {
    const next: State[] = [];
    const seen = new Set<string>();
    const add = (s: State): void => {
        const key = s.pc + '|' + s.bufs.join('\u0001');
        if (!seen.has(key)) {
            seen.add(key);
            next.push(s);
        }
    };

    for (const st of states) {
        const visited = new Set<number>();
        const visit = (pc: number, out: string, slots: boolean[], bufs: string[]): void => {
            if (visited.has(pc)) return;
            visited.add(pc);
            const ins = prog.ins[pc]!;
            switch (ins.t) {
                case 'jmp':
                    return visit(ins.x, out, slots, bufs);
                case 'split':
                    visit(ins.x, out, slots, bufs);
                    return visit(ins.y, out, slots, bufs);
                case 'open': {
                    const nb = bufs.slice();
                    nb[ins.b] = '';
                    return visit(pc + 1, out, slots, nb);
                }
                case 'close':
                    if (blockOk(prog.blocks[ins.b]!, bufs[ins.b] ?? '', true)) visit(pc + 1, out, slots, bufs);
                    return;
                case 'lit':
                    if (same(ins.ch, c)) add({ pc: pc + 1, out: out + ins.ch, slots: [...slots, false], bufs });
                    // Or insert it automatically and look further.
                    return visit(pc + 1, out + ins.ch, [...slots, false], bufs);
                case 'slot': {
                    const blk = ins.b >= 0 ? prog.blocks[ins.b]! : null;
                    const buf = blk ? (bufs[ins.b] ?? '') : '';
                    if (ins.def.test.test(c)) {
                        const ch = ins.def.transform ? ins.def.transform(c) : c;
                        if (!blk || blockOk(blk, buf + ch, false)) {
                            const nb = blk ? bufs.slice() : bufs;
                            if (blk) nb[ins.b] = buf + ch;
                            add({ pc: pc + 1, out: out + ch, slots: [...slots, true], bufs: nb });
                        } else if (blk && buf === '' && padOk(blk)) {
                            // 3 cannot start a month: store 03 and move past the block's slots.
                            const padded = ch.padStart(blk.len, '0');
                            if (blockOk(blk, padded, false)) {
                                const nb = bufs.slice();
                                nb[ins.b] = padded;
                                add({ pc: pc + blk.len, out: out + padded, slots: [...slots, ...Array<boolean>(blk.len).fill(true)], bufs: nb });
                            }
                        }
                    } else if (blk && buf !== '' && padOk(blk) && buf.length < blk.len) {
                        // "1." in a day block: finish it as 01 and let the literal through.
                        const padded = buf.padStart(blk.len, '0');
                        if (blockOk(blk, padded, true)) {
                            const nb = bufs.slice();
                            nb[ins.b] = padded;
                            const head = out.slice(0, out.length - buf.length);
                            visit(pc + blk.len - buf.length, head + padded, [...slots, ...Array<boolean>(blk.len - buf.length).fill(true)], nb);
                        }
                    }
                    return;
                }
                case 'end':
                    return;
            }
        };
        visit(st.pc, st.out, st.slots, st.bufs);
    }
    return next;
}

/** Literals the path must pass through to reach `end` with no more input, or null when a slot is still required. */
function tail(prog: Program, s: State): string | null {
    const visited = new Set<number>();
    const go = (pc: number, acc: string): string | null => {
        if (visited.has(pc)) return null;
        visited.add(pc);
        const ins = prog.ins[pc]!;
        switch (ins.t) {
            case 'end':
                return acc;
            case 'jmp':
                return go(ins.x, acc);
            case 'split':
                // Skipping optional parts first gives the shortest completion.
                return ins.opt ? (go(ins.y, acc) ?? go(ins.x, acc)) : (go(ins.x, acc) ?? go(ins.y, acc));
            case 'open':
                return go(pc + 1, acc);
            case 'close':
                return blockOk(prog.blocks[ins.b]!, s.bufs[ins.b] ?? '', true) ? go(pc + 1, acc) : null;
            case 'lit':
                return go(pc + 1, acc + ins.ch);
            case 'slot':
                return null;
        }
    };
    return go(s.pc, '');
}

/** Literals right after the path's position, up to the next slot or choice. */
function eagerLits(prog: Program, s: State): string {
    let pc = s.pc;
    let acc = '';
    for (;;) {
        const ins = prog.ins[pc]!;
        if (ins.t === 'lit') acc += ins.ch;
        else if (ins.t === 'jmp') {
            pc = ins.x;
            continue;
        } else if (ins.t !== 'open' && ins.t !== 'close') return acc;
        pc++;
    }
}

/** Run text through a compiled pattern. Idempotent: conforming a conformed value returns it unchanged. */
export function conform(prog: Program, input: string, eager: boolean): Conformed {
    let states: State[] = [{ pc: 0, out: '', slots: [], bufs: [] }];
    let rejected = 0;
    for (const c of input) {
        const next = step(prog, states, c);
        if (next.length) states = next;
        else rejected++;
    }
    const best = states[0]!;
    const rest = tail(prog, best);
    let { out, slots } = best;
    const filled = slots.some(Boolean);
    // A complete value gets its closing literals ("12" -> "12%"); eager typing gets the next ones.
    // Eager literals only when every live path agrees: "34 A" must not get a space while "34 AB" is still possible.
    const lits = eager && rest === null ? eagerLits(prog, best) : '';
    const agreed = lits !== '' && states.every((s) => eagerLits(prog, s) === lits) ? lits : '';
    const extra = !filled ? '' : rest !== null ? rest : agreed;
    if (extra) {
        out += extra;
        slots = [...slots, ...Array<boolean>(extra.length).fill(false)];
    }
    return { value: out, slots, complete: rest !== null && (filled || prog.ins[0]!.t === 'end'), rejected };
}

/** Placeholder template: literals as they are, slots as `ch`, optional parts left out. */
export function template(prog: Program, ch: string): string {
    let pc = 0;
    let acc = '';
    for (;;) {
        const ins = prog.ins[pc]!;
        switch (ins.t) {
            case 'end':
                return acc;
            case 'lit':
                acc += ins.ch;
                break;
            case 'slot':
                acc += ch;
                break;
            case 'jmp':
                pc = ins.x;
                continue;
            case 'split':
                pc = ins.opt ? ins.y : ins.x;
                continue;
        }
        pc++;
    }
}
