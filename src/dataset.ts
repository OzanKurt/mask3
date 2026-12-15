import type { Mask3Options } from './types';

const LISTS = new Set(['countries', 'brands']);
const STRINGS = new Set(['unmaskedValue', 'hiddenName', 'locale', 'currency', 'format']);

const parseValue = (key: string, v: string): unknown => {
    if (LISTS.has(key)) return v.split(',').map((s) => s.trim()).filter(Boolean);
    if (STRINGS.has(key)) return v;
    if (v === 'true' || v === '') return true;
    if (v === 'false') return false;
    if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v);
    return v;
};

/**
 * Options from data attributes: `data-mask="iban"`, `data-mask-countries="TR,DE"`, `data-mask-hidden-name="iban"`,
 * or a whole JSON spec: `data-mask='{"mask":"currency","currency":"TRY"}'`. Returns null without data-mask.
 */
export function fromDataset(el: HTMLElement): Mask3Options | null {
    const raw = el.dataset.mask;
    if (raw === undefined || raw === '') return null;
    const opts: Record<string, unknown> = raw.trim().startsWith('{') ? (JSON.parse(raw) as Record<string, unknown>) : { mask: raw };
    for (const [k, v] of Object.entries(el.dataset)) {
        const m = /^mask([A-Z]\w*)$/.exec(k);
        if (!m || v === undefined) continue;
        const key = m[1]![0]!.toLowerCase() + m[1]!.slice(1);
        opts[key] = parseValue(key, v);
    }
    return opts as unknown as Mask3Options;
}
