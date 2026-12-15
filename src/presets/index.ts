import type { PresetFactory } from '../core/masker';
import type { CardBrand } from './checksums';
import type { DynamicSpec, NumberSpec, PatternSpec } from '../types';
import { IBAN_LENGTHS, cardBrand, isIban, isTckn, isVkn, luhn } from './checksums';
import { dateSpec, type DateOptions } from './date';

const upper = (c: string): string => c.toUpperCase();
const ASCII_LETTER = { test: /[a-z]/i, transform: upper };
const ASCII_ALNUM = { test: /[a-z\d]/i, transform: upper };
const stripSpaces = (t: string): string => t.replace(/\s+/g, '');

const number = (defaults: Partial<NumberSpec>): PresetFactory => (o) => ({ ...defaults, ...o, mask: 'number' }) as NumberSpec;

const iban: PresetFactory = (o) => {
    const countries = (o.countries as string[] | undefined)?.map((c) => c.toUpperCase());
    return {
        mask: 'LL99( XXXX){0,7}[ X[X][X][X]]',
        definitions: { L: ASCII_LETTER, X: ASCII_ALNUM },
        prepare: stripSpaces,
        accept: (u) => u.length <= (IBAN_LENGTHS[u.slice(0, 2)] ?? 34),
        complete: (u) => IBAN_LENGTHS[u.slice(0, 2)] === u.length,
        check: (u, complete) => {
            const cc = u.slice(0, 2);
            if (cc.length === 2 && (!IBAN_LENGTHS[cc] || (countries && !countries.includes(cc)))) return 'invalid';
            return complete && !isIban(u) ? 'checksum' : null;
        },
        meta: (u) => ({ country: u.length >= 2 ? u.slice(0, 2) : null }),
        description: `IBAN in groups of four, uppercased${countries ? `, only ${countries.join(', ')}` : ''}. Length follows the country (TR 26, DE 22); the mod-97 check digits are verified. Unmasked value has no spaces.`,
    } satisfies PatternSpec;
};

const card: PresetFactory = (o) => {
    const brands = o.brands as CardBrand[] | undefined;
    const check = (u: string, complete: boolean): 'invalid' | 'checksum' | null => {
        const b = cardBrand(u);
        if (brands && u.length >= 4 && (!b || !brands.includes(b))) return 'invalid';
        return complete && !luhn(u) ? 'checksum' : null;
    };
    return {
        mask: [
            { mask: '9999 999999 99999', match: /^3[47]/ },
            { mask: '9999 999999 9999', match: /^3(?:0[0-5]|[689])/ },
            '9999 9999 9999 9999[ 999]',
        ],
        check,
        meta: (u) => ({ brand: cardBrand(u) }),
        description: `Payment card number; layout follows the brand (Amex 4-6-5, Diners 4-6-4, others 4-4-4-4 up to 19 digits)${brands ? `, only ${brands.join(', ')}` : ''}. Luhn checked. meta.brand names the brand.`,
    } satisfies DynamicSpec;
};

const tr = (len: 10 | 11, valid: (v: string) => boolean, name: string): PresetFactory => () =>
    ({
        mask: '9'.repeat(len),
        check: (u, complete) => (complete && !valid(u) ? 'checksum' : null),
        description: `${name}: ${len} digits with check digits.`,
    }) satisfies PatternSpec;

/** Built-in presets. Add your own with registerPreset(). */
export const BUILTINS: Record<string, PresetFactory> = {
    integer: number({ scale: 0 }),
    decimal: number({ scale: 2 }),
    currency: (o, locale) => {
        if (typeof o.currency !== 'string') throw new Error('mask3: the currency preset needs a currency code: { mask: "currency", currency: "TRY" } or data-mask-currency="TRY".');
        return number({})(o, locale);
    },
    percent: number({ percent: true, scale: 0 }),
    date: (o, locale) => dateSpec('date', o as DateOptions, locale),
    time: (o, locale) => dateSpec('time', { format: o.seconds ? 'HH:mm:ss' : 'HH:mm', ...(o as DateOptions) }, locale),
    datetime: (o, locale) => dateSpec('datetime', o as DateOptions, locale),
    expiry: (o, locale) => dateSpec('expiry', o as DateOptions, locale),
    iban,
    card,
    cvc: () => ({ mask: '999[9]', description: 'Card security code: 3 or 4 digits.' }),
    tckn: tr(11, isTckn, 'T.C. Kimlik No'),
    vkn: tr(10, isVkn, 'Vergi Kimlik No'),
    'plate-tr': () =>
        ({
            mask: '{il} (L 9999|LL 999[9]|LLL 99[9])',
            definitions: { L: ASCII_LETTER },
            blocks: { il: { range: [1, 81] } },
            description: 'Turkish licence plate: province 01-81, then 1 letter + 4 digits, 2 letters + 3-4 digits or 3 letters + 2-3 digits ("34 ABC 123").',
        }) satisfies PatternSpec,
    ipv4: () =>
        ({
            mask: '{o}.{o}.{o}.{o}',
            blocks: { o: { mask: '9[9][9]', validate: (v) => Number(v) <= 255 && !(v.length > 1 && v[0] === '0') } },
            description: 'IPv4 address: four numbers 0-255 separated by dots; a dot moves to the next number.',
        }) satisfies PatternSpec,
    mac: () => ({ mask: 'HH:HH:HH:HH:HH:HH', description: 'MAC address: six hex pairs, uppercased.' }),
};
