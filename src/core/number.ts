import type { Conformed, ErrorCode, NumberSpec } from '../types';
import type { Masker } from './masker';

interface Resolved {
    scale: number;
    radix: string;
    thousands: string;
    prefix: string;
    suffix: string;
    min?: number;
    max?: number;
    padFraction: boolean;
    signed: boolean;
}

/** Separators, prefix and suffix as the locale writes them. */
function resolve(spec: NumberSpec, locale: string): Resolved {
    const style: Intl.NumberFormatOptions = spec.currency
        ? { style: 'currency', currency: spec.currency }
        : spec.percent
          ? { style: 'percent' }
          : {};
    const nf = new Intl.NumberFormat(locale, { ...style, minimumFractionDigits: 1 });
    const parts = nf.formatToParts(spec.percent ? 12345.5 : 12345.5);
    const firstNum = parts.findIndex((p) => p.type === 'integer');
    let lastNum = -1;
    parts.forEach((p, i) => {
        if (p.type === 'integer' || p.type === 'fraction' || p.type === 'decimal' || p.type === 'group') lastNum = i;
    });
    const join = (ps: Intl.NumberFormatPart[]): string => ps.filter((p) => p.type !== 'minusSign').map((p) => p.value).join('');
    const scale = spec.scale ?? (spec.currency ? (new Intl.NumberFormat(locale, { style: 'currency', currency: spec.currency }).resolvedOptions().maximumFractionDigits ?? 2) : 0);
    const min = spec.min;
    return {
        scale,
        radix: spec.radix ?? parts.find((p) => p.type === 'decimal')?.value ?? '.',
        thousands: spec.thousands ?? parts.find((p) => p.type === 'group')?.value ?? ',',
        prefix: spec.prefix ?? (style.style ? join(parts.slice(0, firstNum)) : ''),
        suffix: spec.suffix ?? (style.style ? join(parts.slice(lastNum + 1)) : ''),
        min,
        max: spec.max,
        padFraction: spec.padFraction ?? !!spec.currency,
        signed: min === undefined || min < 0,
    };
}

const group = (int: string, sep: string): string => (sep ? int.replace(/\B(?=(\d{3})+(?!\d))/g, sep) : int);

interface Parsed {
    neg: boolean;
    int: string;
    frac: string;
    radix: boolean;
    rejected: number;
}

function parse(r: Resolved, text: string): Parsed {
    let neg = false;
    let int = '';
    let frac = '';
    let radix = false;
    let rejected = 0;
    const affix = r.prefix + r.suffix;
    for (const c of text) {
        if (c >= '0' && c <= '9') {
            if (!radix) int += c;
            else if (frac.length < r.scale) frac += c;
            else rejected++;
        } else if (c === r.radix && r.scale > 0 && !radix) radix = true;
        else if ((c === '-' || c === '−') && r.signed) neg = !neg;
        else if (c !== r.thousands && !affix.includes(c) && !/\s/.test(c)) rejected++;
    }
    int = int.replace(/^0+(?=\d)/, '');
    if (radix && int === '') int = '0';
    return { neg, int, frac, radix, rejected };
}

const canonical = (p: Parsed): string => (p.int || p.frac ? (p.neg ? '-' : '') + (p.int || '0') + (p.frac ? '.' + p.frac : '') : '');

/** Number, currency and percent masks. Digits are slots; sign, separators and affixes are literals. */
export function numberMasker(spec: NumberSpec, locale: string): Masker {
    const r = resolve(spec, locale);

    const render = (p: Parsed): Conformed => {
        const digits = p.int !== '' || p.radix;
        let value = '';
        let slots: boolean[] = [];
        const lit = (s: string): void => {
            value += s;
            slots = slots.concat(Array<boolean>(s.length).fill(false));
        };
        const num = (s: string): void => {
            for (const c of s) {
                value += c;
                slots.push(c >= '0' && c <= '9');
            }
        };
        if (p.neg) lit('-');
        if (digits) {
            lit(r.prefix);
            num(group(p.int, r.thousands));
            if (p.radix) {
                lit(r.radix);
                num(p.frac);
            }
            lit(r.suffix);
        }
        return { value, slots, complete: digits, rejected: p.rejected };
    };

    const value = (u: string): number | null => (u === '' ? null : Number(u));

    return {
        kind: 'number',
        radix: r.scale > 0 ? r.radix : '',
        inputMode: r.scale > 0 ? 'decimal' : 'numeric',
        eagerCaret: false,
        conform: (text) => render(parse(r, text)),
        unmask: (c) => canonical(parse(r, c.value)),
        fromUnmasked: (u) => (u === '' ? '' : u.replace('.', r.radix)),
        typed: value,
        accept: (_c, u) => {
            const v = value(u);
            if (v === null) return true;
            // Refuse digits that overshoot a bound on the side the user is typing towards.
            return !((r.max !== undefined && v > 0 && v > r.max) || (r.min !== undefined && v < 0 && v < r.min));
        },
        complete: (c) => c.complete,
        check: (_c, u): ErrorCode | null => {
            const v = value(u);
            if (v === null) return null;
            if (r.min !== undefined && v < r.min) return 'min';
            if (r.max !== undefined && v > r.max) return 'max';
            return null;
        },
        params: () => ({ min: r.min, max: r.max }),
        meta: () => ({}),
        blur: (c) => {
            const p = parse(r, c.value);
            if (r.padFraction && r.scale > 0 && p.int !== '') {
                p.radix = true;
                p.frac = p.frac.padEnd(r.scale, '0');
            } else if (p.radix && p.frac === '') p.radix = false;
            return render(p).value;
        },
        template: () => '',
        overwrite: false,
        step: (u, dir) => {
            const step = spec.step ?? 1;
            let v = (value(u) ?? 0) + dir * step;
            // Round away float noise (0.1 + 0.2), then keep inside the bounds.
            v = Number(v.toFixed(Math.max(r.scale, (String(step).split('.')[1] ?? '').length)));
            if (r.max !== undefined) v = Math.min(v, r.max);
            if (r.min !== undefined) v = Math.max(v, r.min);
            if (!r.signed) v = Math.max(v, 0);
            return String(Number(v.toFixed(r.scale)));
        },
        paste: (text) => {
            // "1,234.56", "1.234,56" and "1234.56" all mean the same number whatever the locale.
            const t = text.replace(/[^\d.,\-−]/g, '');
            const dots = t.split('.').length - 1;
            const commas = t.split(',').length - 1;
            let dec: string | null = null;
            if (dots && commas) dec = t.lastIndexOf('.') > t.lastIndexOf(',') ? '.' : ',';
            else if (dots + commas === 1) {
                const sep = dots ? '.' : ',';
                // One separator followed by exactly three digits is grouping in the locale that groups with it.
                dec = /[.,]\d{3}$/.test(t) && sep === r.thousands ? null : sep;
            }
            if (dots > 1 && !commas) dec = null;
            if (commas > 1 && !dots) dec = null;
            const neg = /^[-−]/.test(t);
            const [int = '', frac = ''] = dec ? [t.slice(0, t.lastIndexOf(dec)), t.slice(t.lastIndexOf(dec) + 1)] : [t, ''];
            const digitsOf = (s: string): string => s.replace(/\D/g, '');
            const canon = (neg ? '-' : '') + digitsOf(int) + (dec && r.scale ? '.' + digitsOf(frac) : '');
            return canon.replace('.', r.radix || '.');
        },
        describe: () =>
            spec.description ??
            `Number${r.scale ? ` with up to ${r.scale} decimals` : ', integer'}; grouping "${r.thousands}", decimal "${r.radix}"` +
                (r.prefix || r.suffix ? `, shown as ${r.prefix}1${r.thousands}234${r.scale ? r.radix + '5'.repeat(r.scale) : ''}${r.suffix}` : '') +
                (r.min !== undefined ? `; min ${r.min}` : '') +
                (r.max !== undefined ? `; max ${r.max}` : '') +
                '. Unmasked value is a plain decimal string like "-1234.5"; typed value is a number.',
    };
}
