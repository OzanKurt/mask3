import type { PresetFactory } from '../core/masker';
import type { CardBrand } from './checksums';
import type { DynamicSpec, NumberSpec, PatternSpec } from '../types';
import { IBAN_LENGTHS, cardBrand, isGtin, isIban, isIsbn, isSsn, isTckn, isVkn, luhn } from './checksums';
import { dateSpec, time12Spec, type DateOptions } from './date';

const upper = (c: string): string => c.toUpperCase();
const ASCII_LETTER = { test: /[a-z]/i, transform: upper };
const ASCII_ALNUM = { test: /[a-z\d]/i, transform: upper };
const stripSpaces = (t: string): string => t.replace(/\s+/g, '');
const HEX_LOWER = { test: /[\da-f]/i, transform: (c: string) => c.toLowerCase() };

/** Fixed digits with a check function on the complete value. */
const digitsWith = (len: number, valid: ((v: string) => boolean) | null, description: string, mask = `9{${len}}`): PresetFactory => () =>
    ({
        mask,
        check: (u, complete) => (complete && valid && !valid(u) ? 'checksum' : null),
        description,
    }) satisfies PatternSpec;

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
        autocomplete: 'cc-number',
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
    cvc: () => ({ mask: '999[9]', autocomplete: 'cc-csc', description: 'Card security code: 3 or 4 digits.' }),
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
            // Digits alone are ambiguous (1.11.1.1 vs 11.1.1.1): the dotted form is the value.
            unmask: (_, value) => value,
            description: 'IPv4 address: four numbers 0-255 separated by dots; a dot moves to the next number. Unmasked value keeps the dots.',
        }) satisfies PatternSpec,
    mac: () => ({ mask: 'HH:HH:HH:HH:HH:HH', description: 'MAC address: six hex pairs, uppercased.' }),
    month: (o, locale) => dateSpec('month', o as DateOptions, locale),
    time12: () => time12Spec(),
    isbn: () =>
        ({
            mask: '9{13}',
            check: (u, complete) => (u.length >= 3 && !/^97[89]/.test(u) ? 'invalid' : complete && !isIsbn(u) ? 'checksum' : null),
            description: 'ISBN-13: 13 digits starting with 978 or 979, check digit verified. Hyphens are not part of the value.',
        }) satisfies PatternSpec,
    ean13: digitsWith(13, isGtin, 'EAN-13 barcode: 13 digits, check digit verified.'),
    imei: digitsWith(15, luhn, 'IMEI: 15 digits, Luhn checked.'),
    mersis: digitsWith(16, null, 'MERSIS number of a Turkish company: 16 digits.'),
    'postal-tr': () =>
        ({
            mask: '{il}999',
            blocks: { il: { range: [1, 81] } },
            description: 'Turkish postal code: 5 digits, the first two are the province 01-81.',
        }) satisfies PatternSpec,
    'zip-us': () => ({ mask: '99999[-9999]', description: 'US ZIP code: 5 digits, optionally -4 more (ZIP+4).' }),
    'ssn-us': () =>
        ({
            mask: '999-99-9999',
            check: (u, complete) => (complete && !isSsn(u) ? 'invalid' : null),
            description: 'US social security number as 999-99-9999; impossible numbers (area 000, 666, 9xx) are invalid.',
        }) satisfies PatternSpec,
    swift: () =>
        ({
            mask: 'LLLLLLXX[XXX]',
            definitions: { L: ASCII_LETTER, X: ASCII_ALNUM },
            complete: (u) => u.length === 8 || u.length === 11,
            meta: (u) => ({ country: u.length >= 6 ? u.slice(4, 6) : null }),
            description: 'SWIFT/BIC code: 4 letters bank, 2 letters country, 2 letters or digits location, optional 3 for the branch (8 or 11 characters).',
        }) satisfies PatternSpec,
    vin: () =>
        ({
            mask: 'V{17}',
            definitions: { V: { test: /[a-hj-npr-z\d]/i, transform: upper } },
            description: 'Vehicle identification number: 17 letters or digits without I, O and Q, uppercased.',
        }) satisfies PatternSpec,
    uuid: () => ({ mask: 'h{8}-h{4}-h{4}-h{4}-h{12}', definitions: { h: HEX_LOWER }, description: 'UUID: 32 hex digits in 8-4-4-4-12 groups, lowercased.' }),
    'hex-color': () =>
        ({
            mask: '#hhhhhh[hh]',
            definitions: { h: HEX_LOWER },
            complete: (u) => u.length === 6 || u.length === 8,
            description: 'CSS hex color: # and 6 hex digits, optionally 2 more for alpha. Unmasked value has no #.',
        }) satisfies PatternSpec,
    ipv6: () =>
        ({
            mask: '{g}:{g}:{g}:{g}:{g}:{g}:{g}:{g}',
            definitions: { h: HEX_LOWER },
            blocks: { g: { mask: 'h[h][h][h]' } },
            unmask: (_, value) => value,
            description: 'IPv6 address in full form: eight groups of 1-4 hex digits; a colon moves to the next group. "::" shortening is not supported.',
        }) satisfies PatternSpec,
};
