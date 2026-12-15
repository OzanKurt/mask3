/** Pure checksum helpers, shared by presets and exported for apps. */

const digits = (s: string): number[] => [...s].map(Number);

/** Turkish identity number (T.C. Kimlik No): 11 digits, first not 0, two check digits. */
export function isTckn(value: string): boolean {
    if (!/^[1-9]\d{10}$/.test(value)) return false;
    const d = digits(value);
    const odd = d[0]! + d[2]! + d[4]! + d[6]! + d[8]!;
    const even = d[1]! + d[3]! + d[5]! + d[7]!;
    if ((((odd * 7 - even) % 10) + 10) % 10 !== d[9]) return false;
    return d.slice(0, 10).reduce((a, b) => a + b, 0) % 10 === d[10];
}

/** Turkish tax number (Vergi Kimlik No): 10 digits, last one is the check digit. */
export function isVkn(value: string): boolean {
    if (!/^\d{10}$/.test(value)) return false;
    const d = digits(value);
    let sum = 0;
    for (let i = 0; i < 9; i++) {
        const tmp = (d[i]! + 9 - i) % 10;
        let v = (tmp * 2 ** (9 - i)) % 9;
        if (tmp !== 0 && v === 0) v = 9;
        sum += v;
    }
    return (10 - (sum % 10)) % 10 === d[9];
}

/** Luhn (mod 10), used by payment cards. */
export function luhn(value: string): boolean {
    if (!/^\d{2,}$/.test(value)) return false;
    let sum = 0;
    let dbl = false;
    for (let i = value.length - 1; i >= 0; i--) {
        let n = Number(value[i]);
        if (dbl && (n *= 2) > 9) n -= 9;
        sum += n;
        dbl = !dbl;
    }
    return sum % 10 === 0;
}

/** GTIN check digit (EAN-13, ISBN-13, EAN-8): weights 3 and 1 from the right, last digit is the check. */
export function isGtin(value: string): boolean {
    if (!/^\d{8}$|^\d{12,14}$/.test(value)) return false;
    const d = digits(value);
    const check = d.pop()!;
    const sum = d.reverse().reduce((a, n, i) => a + n * (i % 2 ? 1 : 3), 0);
    return (10 - (sum % 10)) % 10 === check;
}

/** ISBN-13: a GTIN starting with 978 or 979. */
export function isIsbn(value: string): boolean {
    const v = value.replace(/[\s-]/g, '');
    return /^97[89]\d{10}$/.test(v) && isGtin(v);
}

/** US social security number: not area 000, 666 or 9xx, not group 00, not serial 0000. */
export function isSsn(value: string): boolean {
    const m = /^(\d{3})-?(\d{2})-?(\d{4})$/.exec(value);
    return !!m && m[1] !== '000' && m[1] !== '666' && m[1]![0] !== '9' && m[2] !== '00' && m[3] !== '0000';
}

/** IBAN lengths by country (SWIFT IBAN registry). */
export const IBAN_LENGTHS: Record<string, number> = Object.fromEntries(
    'AD24AE23AL28AT20AZ28BA20BE16BG22BH22BI27BR29BY28CH21CR22CY28CZ24DE22DJ27DK18DO28EE20EG29ES24FI18FK18FO18FR27GB22GE22GI23GL18GR27GT28HR21HU28IE22IL23IQ23IS26IT27JO30KW30KZ20LB28LC32LI21LT20LU20LV21LY25MC27MD24ME22MK19MN20MR27MT31MU30NI28NL18NO15OM23PK24PL28PS29PT25QA29RO24RS22RU33SA24SC31SD18SE24SI19SK24SM27SO23ST25SV28TL23TN24TR26UA29VA22VG24XK20YE30'
        .match(/[A-Z]{2}\d{2}/g)!
        .map((e) => [e.slice(0, 2), Number(e.slice(2))]),
);

/** IBAN with a known country, the right length and a valid mod-97 check. Spaces are ignored. */
export function isIban(value: string): boolean {
    const v = value.replace(/\s+/g, '').toUpperCase();
    if (!/^[A-Z]{2}\d{2}[A-Z\d]+$/.test(v) || IBAN_LENGTHS[v.slice(0, 2)] !== v.length) return false;
    let rem = 0;
    for (const c of v.slice(4) + v.slice(0, 4)) {
        const n = c >= 'A' ? String(c.charCodeAt(0) - 55) : c;
        for (const ch of n) rem = (rem * 10 + Number(ch)) % 97;
    }
    return rem === 1;
}

export type CardBrand = 'amex' | 'diners' | 'visa' | 'mastercard' | 'discover' | 'jcb' | 'unionpay' | 'troy' | 'maestro';

const BRANDS: Array<[CardBrand, RegExp]> = [
    ['amex', /^3[47]/],
    ['diners', /^3(?:0[0-5]|[689])/],
    ['jcb', /^35/],
    ['troy', /^9792/],
    ['visa', /^4/],
    ['mastercard', /^(?:5[1-5]|2[2-7])/],
    ['discover', /^6(?:011|5|4[4-9])/],
    ['unionpay', /^62/],
    ['maestro', /^(?:5[06-9]|6)/],
];

/** Card brand from the leading digits, or null. */
export function cardBrand(value: string): CardBrand | null {
    const d = value.replace(/\D/g, '');
    return BRANDS.find(([, re]) => re.test(d))?.[0] ?? null;
}
