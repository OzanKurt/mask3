/** One slot character class: what it accepts and how it is stored. */
export interface Definition {
    test: RegExp;
    /** Applied to an accepted character, e.g. uppercase. */
    transform?: (ch: string) => string;
}

/** A named block used as `{NAME}` inside a pattern. */
export interface BlockSpec {
    /** Pattern of the block; default is as many `9` as `range[1]` has digits. */
    mask?: string;
    /** Inclusive numeric range. Checked on every prefix, so impossible digits are refused while typing. */
    range?: [number, number];
    /** Zero-pad a range block when its first digit cannot start a valid value (3 in a month becomes 03). Default true with range. */
    pad?: boolean;
    /** Called with partial values too: return false to refuse the character. */
    validate?: (value: string) => boolean;
}

/** Stable error codes; messages come from the locale. */
export type ErrorCode = 'incomplete' | 'invalid' | 'checksum' | 'min' | 'max' | 'date' | 'required' | 'phone';

/** Result of running text through a mask. */
export interface Conformed {
    /** Formatted text. */
    value: string;
    /** Per character of `value`: true when it came from the user (a slot), false for literals. */
    slots: boolean[];
    /** Every required slot is filled. */
    complete: boolean;
    /** Characters of the input that fit nowhere and were dropped. */
    rejected: number;
}

/** Pattern mask, or a preset with extras. Everything is JSON-friendly except the function hooks. */
export interface PatternSpec {
    mask: string;
    definitions?: Record<string, Definition>;
    blocks?: Record<string, BlockSpec>;
    /** Run before the mask: e.g. strip spaces from a pasted IBAN. */
    prepare?: (text: string) => string;
    /** Extra check on the unmasked value (checksums, real dates). `complete` tells whether every slot is filled. */
    check?: (unmasked: string, complete: boolean) => ErrorCode | null;
    /** Values for message placeholders such as {min}. */
    params?: Record<string, unknown>;
    /** Refuse an edit whose unmasked value fails (e.g. longer than the IBAN length of its country). */
    accept?: (unmasked: string) => boolean;
    /** Override completeness, e.g. IBAN length depends on the country. */
    complete?: (unmasked: string, patternComplete: boolean) => boolean;
    /** Unmasked value as the app should store it (default: the slot characters). */
    unmask?: (slots: string, value: string) => string;
    /** Inverse of unmask: turn a stored value back into input text. */
    fromUnmasked?: (unmasked: string) => string;
    /** Typed value (Date for dates); default is the unmasked string. */
    typed?: (unmasked: string) => unknown;
    /** Extra facts for the app, e.g. `{ brand: 'visa' }`. */
    meta?: (unmasked: string) => Record<string, unknown>;
    /** Placeholder attribute text; default is the pattern with slots as `_`. */
    placeholder?: string;
    /** Human and agent readable summary. */
    description?: string;
    /** Typing in the middle replaces the next character instead of shifting the rest (dates, times). */
    overwrite?: boolean;
    /** autocomplete attribute to set when the input has none, e.g. "cc-number". */
    autocomplete?: string;
}

/** Number, currency or percent mask. */
export interface NumberSpec {
    mask: 'number';
    /** BCP 47 locale for separators; default document language or en. */
    locale?: string;
    /** Fraction digits allowed (0 = integer). Default 0. */
    scale?: number;
    /** Always show `scale` fraction digits after blur. Default false. */
    padFraction?: boolean;
    min?: number;
    max?: number;
    /** Override the locale's grouping separator ('' turns grouping off). */
    thousands?: string;
    /** Override the locale's decimal separator. */
    radix?: string;
    /** ISO 4217 code: prefix/suffix and scale come from Intl. */
    currency?: string;
    /** Show as percent with the locale's sign. */
    percent?: boolean;
    prefix?: string;
    suffix?: string;
    /** ArrowUp / ArrowDown change the value by this much. Default 1 (0.01 steps are fine). */
    step?: number;
    description?: string;
}

/** Several masks; the first whose `match` fits the raw characters wins, else the best fit. */
export interface DynamicSpec {
    mask: Array<string | (PatternSpec & { match?: RegExp })>;
    check?: PatternSpec['check'];
    meta?: PatternSpec['meta'];
    description?: string;
    autocomplete?: string;
}

/** Built-in preset names. */
export type PresetName =
    | 'integer'
    | 'decimal'
    | 'currency'
    | 'percent'
    | 'date'
    | 'time'
    | 'datetime'
    | 'expiry'
    | 'iban'
    | 'card'
    | 'cvc'
    | 'tckn'
    | 'vkn'
    | 'plate-tr'
    | 'ipv4'
    | 'mac'
    | 'month'
    | 'time12'
    | 'isbn'
    | 'ean13'
    | 'imei'
    | 'mersis'
    | 'postal-tr'
    | 'zip-us'
    | 'ssn-us'
    | 'swift'
    | 'vin'
    | 'uuid'
    | 'hex-color'
    | 'ipv6';

/**
 * A preset with options, e.g. `{ mask: 'currency', currency: 'TRY' }`, `{ mask: 'date', min: '2020-01-01' }`,
 * `{ mask: 'iban', countries: ['TR'] }`, `{ mask: 'card', brands: ['visa', 'mastercard'] }`.
 */
export interface PresetSpec {
    mask: PresetName | (string & {});
    locale?: string;
    [option: string]: unknown;
}

export type MaskSpec = PatternSpec | NumberSpec | DynamicSpec | PresetSpec;

/** What `mask` accepts everywhere: a pattern, a preset name, or a spec object. */
export type MaskInput = string | MaskSpec | Array<string | (PatternSpec & { match?: RegExp })>;

export interface CheckResult {
    /** Formatted value. */
    value: string;
    /** Value for storage: digits, ISO date, canonical number string. */
    unmasked: string;
    /** Typed value: number, Date or string. */
    typed: unknown;
    complete: boolean;
    /** Complete and passes every check. Empty input is valid (use `required` for that). */
    valid: boolean;
    error: ErrorCode | null;
    /** Localized message for `error`, '' when valid. */
    message: string;
    meta: Record<string, unknown>;
}

export interface Mask3Options {
    mask: MaskInput;
    /** Messages and Intl locale. Default: `<html lang>`, then the browser, then en. */
    locale?: string;
    /** Override single messages. */
    messages?: Partial<Messages>;
    /** Insert the next literals right after typing (`(123` becomes `(123) `). Default true. */
    eager?: boolean;
    /** Put the template into the placeholder attribute when the input has none. Default true. */
    placeholder?: boolean;
    /** Character for unfilled slots in the template. Default '_'. */
    placeholderChar?: string;
    /** Report errors through setCustomValidity and aria-invalid. Default true. */
    validate?: boolean;
    /** Empty the field on blur when it is incomplete (Inputmask clearIncomplete). Default false. */
    clearIncomplete?: boolean;
    /** Create a hidden input with this name that posts the unmasked value (it fires `input` on change, for wire:model). */
    hiddenName?: string;
    /** Start from a stored value (digits, ISO date, "1234.5") instead of the input's text. */
    unmaskedValue?: string;
    /** Show the rest of the template inside the value: never (default), while focused, or always. The form still posts the value without it. */
    showMask?: 'never' | 'focus' | 'always';
    /** Typing in the middle replaces instead of shifting. Default: the preset's choice (on for dates and times). */
    overwrite?: boolean;
}

export interface Messages {
    incomplete: string;
    invalid: string;
    checksum: string;
    min: string;
    max: string;
    date: string;
    required: string;
    phone: string;
}

export interface Mask3Events {
    /** Value changed (typing, paste, setValue). */
    accept: { value: string; unmasked: string; typed: unknown; complete: boolean; meta: Record<string, unknown> };
    /** Value became complete. */
    complete: { value: string; unmasked: string; typed: unknown };
    /** A typed or pasted character did not fit. */
    reject: { input: string };
    /** Validity was recomputed. */
    validate: { valid: boolean; error: ErrorCode | null; message: string };
}
