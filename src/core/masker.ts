import { BUILTINS } from '../presets';
import type { Conformed, DynamicSpec, ErrorCode, MaskInput, MaskSpec, NumberSpec, PatternSpec } from '../types';
import { conform, template } from './conform';
import { numberMasker } from './number';
import { DEFINITIONS, compile } from './pattern';

/** What the controller and the pure API need from any mask kind. */
export interface Masker {
    kind: 'pattern' | 'number' | 'dynamic';
    /** Locale radix for numbers: `.` and `,` typed by the user map to it. */
    radix: string;
    /** Keyboard hint for mobile: numeric for digit-only masks. */
    inputMode: 'numeric' | 'decimal' | 'text';
    /** Move the caret over literals inserted after typing. */
    eagerCaret: boolean;
    conform(text: string, eager: boolean): Conformed;
    unmask(c: Conformed): string;
    fromUnmasked(unmasked: string): string;
    typed(unmasked: string): unknown;
    accept(c: Conformed, unmasked: string): boolean;
    complete(c: Conformed, unmasked: string): boolean;
    check(c: Conformed, unmasked: string, complete: boolean): ErrorCode | null;
    /** Values for message placeholders such as {min}. */
    params(): Record<string, unknown>;
    meta(unmasked: string): Record<string, unknown>;
    /** Value to show after blur (number padding). */
    blur?(c: Conformed): string;
    template(ch: string): string;
    describe(): string;
    /** Typing in the middle replaces the next slot. */
    overwrite: boolean;
    autocomplete?: string;
    /** ArrowUp / ArrowDown: the new unmasked value, or null when the mask has no steps. */
    step?(unmasked: string, dir: 1 | -1): string | null;
    /** Rewrite pasted text before it is conformed (numbers in another locale's format). */
    paste?(text: string): string;
}

/** A preset turns options (plus the locale) into a spec. */
export type PresetFactory = (options: Record<string, unknown>, locale: string) => MaskSpec;

const presets = new Map<string, PresetFactory>(Object.entries(BUILTINS));

/** Add or replace a named preset, usable as `mask: 'name'` or `{ mask: 'name', ...options }`. */
export function registerPreset(name: string, factory: PresetFactory): void {
    presets.set(name, factory);
}

export const presetNames = (): string[] => [...presets.keys()];

const slotText = (c: Conformed): string => [...c.value].filter((_, i) => c.slots[i]).join('');

function patternMasker(spec: PatternSpec): Masker {
    const prog = compile(spec.mask, spec.definitions, spec.blocks);
    const prep = spec.prepare ?? ((t: string) => t);
    const unmask = (c: Conformed): string => (spec.unmask ? spec.unmask(slotText(c), c.value) : slotText(c));
    const digitsOnly = prog.ins.every((i) => i.t !== 'slot' || i.def === DEFINITIONS['9']);
    return {
        kind: 'pattern',
        radix: '',
        inputMode: digitsOnly ? 'numeric' : 'text',
        eagerCaret: true,
        conform: (text, eager) => conform(prog, prep(text), eager),
        unmask,
        fromUnmasked: (u) => (spec.fromUnmasked ? spec.fromUnmasked(u) : u),
        typed: (u) => (spec.typed ? spec.typed(u) : u),
        accept: (_c, u) => !spec.accept || spec.accept(u),
        complete: (c, u) => (spec.complete ? spec.complete(u, c.complete) : c.complete),
        check: (_c, u, done) => (spec.check ? spec.check(u, done) : null),
        params: () => spec.params ?? {},
        meta: (u) => (spec.meta ? spec.meta(u) : {}),
        template: (ch) => spec.placeholder ?? template(prog, ch),
        describe: () => spec.description ?? describePattern(spec),
        overwrite: !!spec.overwrite,
        autocomplete: spec.autocomplete,
    };
}

function describePattern(spec: PatternSpec): string {
    const legend: string[] = [];
    const m = spec.mask;
    if (/(?<!\\)9/.test(m)) legend.push('9 = digit');
    if (/(?<!\\)a/.test(m)) legend.push('a = letter');
    if (/(?<!\\)A/.test(m)) legend.push('A = letter, uppercased');
    if (/(?<!\\)\*/.test(m)) legend.push('* = letter or digit');
    if (/(?<!\\)&/.test(m)) legend.push('& = letter or digit, uppercased');
    if (/(?<!\\)H/.test(m)) legend.push('H = hex digit, uppercased');
    if (/(?<!\\)\[/.test(m)) legend.push('[...] = optional');
    if (/\{\d/.test(m)) legend.push('{n,m} = repeat');
    if (/(?<!\\)\|/.test(m)) legend.push('(x|y) = either');
    return `Pattern "${m}"${legend.length ? ` (${legend.join(', ')})` : ''}. Other characters are inserted automatically and may also be typed.`;
}

function dynamicMasker(spec: DynamicSpec, locale: string): Masker {
    const entries = spec.mask.map((m) => {
        const s: PatternSpec & { match?: RegExp } = typeof m === 'string' ? { mask: m } : m;
        return { match: s.match, masker: patternMasker({ ...s, check: s.check ?? spec.check, meta: s.meta ?? spec.meta }) };
    });
    void locale;
    // The raw characters decide: "34" picks the Amex layout before the rest is typed.
    const pick = (text: string, eager: boolean): { masker: Masker; c: Conformed } => {
        const raw = text.replace(/[^\p{L}\d]/gu, '');
        const matched = entries.find((e) => e.match?.test(raw));
        if (matched) return { masker: matched.masker, c: matched.masker.conform(text, eager) };
        let best: { masker: Masker; c: Conformed; score: number } | null = null;
        for (const e of entries) {
            if (e.match) continue;
            const c = e.masker.conform(text, eager);
            const score = c.slots.filter(Boolean).length * 2 + (c.complete ? 1 : 0);
            if (!best || score > best.score) best = { masker: e.masker, c, score };
        }
        const fallback = entries[entries.length - 1]!.masker;
        return best ?? { masker: fallback, c: fallback.conform(text, eager) };
    };
    const via = (c: Conformed): Masker => pick(c.value, false).masker;
    return {
        kind: 'dynamic',
        radix: '',
        inputMode: entries.every((e) => e.masker.inputMode === 'numeric') ? 'numeric' : 'text',
        eagerCaret: true,
        conform: (text, eager) => pick(text, eager).c,
        unmask: (c) => via(c).unmask(c),
        fromUnmasked: (u) => u,
        typed: (u) => u,
        accept: (c, u) => via(c).accept(c, u),
        complete: (c, u) => via(c).complete(c, u),
        check: (c, u, done) => via(c).check(c, u, done),
        params: () => ({}),
        meta: (u) => (spec.meta ? spec.meta(u) : {}),
        template: (ch) => entries[entries.length - 1]!.masker.template(ch),
        describe: () => spec.description ?? `One of: ${entries.map((e) => e.masker.describe()).join(' | ')}`,
        overwrite: false,
        autocomplete: spec.autocomplete,
    };
}

const NUMBER_KINDS = new Set(['number']);

/** Turn any `mask` value into a Masker. Strings name a preset or are a pattern. */
export function createMasker(input: MaskInput, locale: string): Masker {
    if (Array.isArray(input)) return dynamicMasker({ mask: input }, locale);
    const spec: MaskSpec = typeof input === 'string' ? ({ mask: input } as PatternSpec) : input;
    if (typeof spec.mask === 'string') {
        const preset = presets.get(spec.mask);
        if (preset) {
            const { mask: _name, ...opts } = spec as unknown as Record<string, unknown>;
            const resolved = preset(opts, (opts.locale as string | undefined) ?? locale);
            // A preset may return another preset name ('integer' -> 'number'); avoid looping on itself.
            if (resolved.mask === spec.mask && !NUMBER_KINDS.has(spec.mask)) throw new Error(`mask3: preset "${spec.mask}" resolves to itself.`);
            if (resolved.mask === 'number') return numberMasker(resolved as NumberSpec, (resolved as NumberSpec).locale ?? locale);
            return createMasker(resolved, locale);
        }
        if (spec.mask === 'number') return numberMasker(spec as NumberSpec, (spec as NumberSpec).locale ?? locale);
        return patternMasker(spec as PatternSpec);
    }
    return dynamicMasker(spec as DynamicSpec, locale);
}
