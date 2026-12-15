import type { BlockSpec, PatternSpec } from '../types';

type Token = 'YYYY' | 'YY' | 'MM' | 'DD' | 'HH' | 'mm' | 'ss';

const BLOCKS: Record<Token, BlockSpec> = {
    YYYY: { range: [1000, 9999], pad: false },
    YY: { range: [0, 99] },
    MM: { range: [1, 12] },
    DD: { range: [1, 31] },
    HH: { range: [0, 23] },
    mm: { range: [0, 59] },
    ss: { range: [0, 59] },
};

const TOKEN = /YYYY|YY|MM|DD|HH|mm|ss/g;

/** Day, month and year order and separators of a locale, e.g. tr "DD.MM.YYYY", en-US "MM/DD/YYYY". */
export function localeDateFormat(locale: string): string {
    return new Intl.DateTimeFormat(locale, { year: 'numeric', month: '2-digit', day: '2-digit' })
        .formatToParts(new Date(2001, 10, 22))
        .map((p) => (p.type === 'day' ? 'DD' : p.type === 'month' ? 'MM' : p.type === 'year' ? 'YYYY' : p.value.replace(/[‎‏]/g, '')))
        .join('');
}

interface Fields {
    YYYY?: string;
    YY?: string;
    MM?: string;
    DD?: string;
    HH?: string;
    mm?: string;
    ss?: string;
}

const pad = (n: number, l = 2): string => String(n).padStart(l, '0');

export interface DateOptions {
    /** Tokens YYYY YY MM DD HH mm ss with any separators. Default: the locale's date order. */
    format?: string;
    /** Inclusive bounds as ISO strings (2020-01-01, 2020-01-01T09:00, 09:00) or Date. */
    min?: string | Date;
    max?: string | Date;
}

type Kind = 'date' | 'time' | 'datetime' | 'expiry' | 'month';

const iso = (v: string | Date | undefined, kind: Kind): string | undefined => {
    if (v === undefined) return undefined;
    if (typeof v === 'string') return v;
    const d = `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}`;
    const t = `${pad(v.getHours())}:${pad(v.getMinutes())}`;
    return kind === 'time' ? t : kind === 'datetime' ? `${d}T${t}` : kind === 'month' ? d.slice(0, 7) : d;
};

/** Date, time, datetime and card expiry masks. Unmasked value is ISO 8601; typed value is a Date (time: "HH:mm"). */
export function dateSpec(kind: Kind, o: DateOptions, locale: string): PatternSpec {
    const format =
        o.format ??
        (kind === 'time' ? 'HH:mm' : kind === 'expiry' ? 'MM/YY' : kind === 'month' ? 'MM/YYYY' : kind === 'datetime' ? `${localeDateFormat(locale)} HH:mm` : localeDateFormat(locale));
    const tokens = format.match(TOKEN) as Token[] | null;
    if (!tokens) throw new Error(`mask3: date format "${format}" has no YYYY, MM, DD, HH or mm token.`);
    // Literals are escaped so letters or digits in them never become slots.
    const mask = format.split(TOKEN).reduce((acc, lit, i) => acc + lit.replace(/[\\[\](){}|9aA*&H]/g, '\\$&') + (tokens[i] ? `{${tokens[i]}}` : ''), '');
    const blocks: Record<string, BlockSpec> = {};
    for (const t of tokens) blocks[t] = BLOCKS[t];

    const fields = (digits: string): Fields | null => {
        const f: Fields = {};
        let i = 0;
        for (const t of tokens) {
            f[t] = digits.slice(i, i + t.length);
            i += t.length;
        }
        return digits.length === i ? f : null;
    };
    const year = (f: Fields): number => (f.YYYY ? Number(f.YYYY) : 2000 + Number(f.YY ?? 0));
    const toIso = (f: Fields): string => {
        const d = `${pad(year(f), 4)}-${f.MM ?? '01'}-${f.DD ?? '01'}`;
        const t = `${f.HH ?? '00'}:${f.mm ?? '00'}${f.ss ? ':' + f.ss : ''}`;
        return kind === 'time' ? t : kind === 'datetime' ? `${d}T${t}` : kind === 'expiry' || kind === 'month' ? d.slice(0, 7) : d;
    };
    // An expired card fails "min": the current month.
    const now = new Date();
    const min = kind === 'expiry' ? `${now.getFullYear()}-${pad(now.getMonth() + 1)}` : iso(o.min, kind);
    const max = iso(o.max, kind);

    const display = (isoValue: string | undefined): string | undefined => {
        if (!isoValue) return undefined;
        const m = /^(?:(\d{4})-(\d{2})(?:-(\d{2}))?)?T?(?:(\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(isoValue);
        if (!m) return isoValue;
        const map: Fields = { YYYY: m[1], YY: m[1]?.slice(2), MM: m[2], DD: m[3] ?? '01', HH: m[4] ?? '00', mm: m[5] ?? '00', ss: m[6] ?? '00' };
        return format.replace(TOKEN, (t) => map[t as Token] ?? '');
    };

    return {
        mask,
        blocks,
        placeholder: format.toLowerCase(),
        overwrite: true,
        autocomplete: kind === 'expiry' ? 'cc-exp' : undefined,
        params: { min: display(min), max: display(max) },
        unmask: (digits) => {
            const f = fields(digits);
            return f ? toIso(f) : '';
        },
        fromUnmasked: (u) => display(u) ?? '',
        typed: (u) => {
            if (!u || kind === 'time') return u || null;
            const d = new Date(kind === 'expiry' || kind === 'month' ? `${u}-01T00:00` : kind === 'date' ? `${u}T00:00` : u);
            // 31.02 would roll over to March: an impossible date has no typed value.
            const day = /^\d{4}-\d{2}-(\d{2})/.exec(u)?.[1];
            return Number.isNaN(d.getTime()) || (day && d.getDate() !== Number(day)) ? null : d;
        },
        check: (u, complete) => {
            if (!complete || !u) return null;
            const parsed = /^(\d{4})-(\d{2})-(\d{2})/.exec(u);
            if (parsed && Number(parsed[3]) > new Date(Number(parsed[1]), Number(parsed[2]), 0).getDate()) return 'date';
            if (min && u < min) return 'min';
            if (max && u.slice(0, max.length) > max) return 'max';
            return null;
        },
        description: `${kind === 'expiry' ? 'Card expiry' : kind === 'month' ? 'Month' : kind[0]!.toUpperCase() + kind.slice(1)} as "${format}"${min ? `, from ${min}` : ''}${max ? `, until ${max}` : ''}. Impossible digits are refused while typing (a month cannot start with 2) and single digits are zero-padded. Unmasked value is ISO 8601 (${toIso({ YYYY: '2001', YY: '01', MM: '11', DD: '22', HH: '09', mm: '05', ss: '00' })}).`,
    };
}

/** 12-hour clock "hh:mm AM". Unmasked value is 24-hour "HH:mm", like the time preset. */
export function time12Spec(): PatternSpec {
    const to24 = (s: string): string => {
        const h = Number(s.slice(0, 2)) % 12 + (s[4] === 'P' ? 12 : 0);
        return `${pad(h)}:${s.slice(2, 4)}`;
    };
    return {
        mask: '{hh}:{mm} xM',
        definitions: { x: { test: /[ap]/i, transform: (c) => c.toUpperCase() } },
        blocks: { hh: { range: [1, 12] }, mm: { range: [0, 59] } },
        placeholder: 'hh:mm am',
        overwrite: true,
        unmask: (slots) => (slots.length === 5 ? to24(slots) : ''),
        fromUnmasked: (u) => {
            const m = /^(\d{2}):(\d{2})/.exec(u);
            if (!m) return '';
            const h = Number(m[1]);
            return `${pad(h % 12 || 12)}${m[2]}${h < 12 ? 'A' : 'P'}`;
        },
        typed: (u) => u || null,
        description: '12-hour time as "hh:mm AM" (type a or p for AM/PM). Unmasked value is 24-hour HH:mm.',
    };
}
