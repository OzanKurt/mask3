import { defaultLocale, messagesFor } from '../i18n';
import type { CheckResult, Conformed, ErrorCode, MaskInput, Messages } from '../types';
import { createMasker, type Masker } from './masker';

const cache = new Map<string, Masker>();

/** Maskers for string masks are cached; object masks are rebuilt (they may hold functions). */
export function masker(mask: MaskInput, locale = defaultLocale()): Masker {
    if (typeof mask !== 'string') return createMasker(mask, locale);
    const key = locale + '\u0000' + mask;
    let m = cache.get(key);
    if (!m) cache.set(key, (m = createMasker(mask, locale)));
    return m;
}

export const fill = (msg: string, params: Record<string, unknown>): string => msg.replace(/\{(\w+)\}/g, (_, k: string) => String(params[k] ?? ''));

/** Shared by check() and the controller. */
export function evaluate(m: Masker, c: Conformed, messages: Messages): CheckResult {
    const unmasked = m.unmask(c);
    const empty = !c.slots.some(Boolean);
    const complete = !empty && m.complete(c, unmasked);
    const error: ErrorCode | null = empty ? null : (m.check(c, unmasked, complete) ?? (complete ? null : 'incomplete'));
    return {
        value: c.value,
        unmasked,
        typed: empty ? null : m.typed(unmasked),
        complete,
        valid: error === null,
        error,
        message: error ? fill(messages[error], m.params()) : '',
        meta: empty ? {} : m.meta(unmasked),
    };
}

export interface ApiOptions {
    locale?: string;
    messages?: Partial<Messages>;
}

/** Format any text with a mask, without an input element (server side, tables, emails). */
export function format(value: string, mask: MaskInput, options: ApiOptions = {}): string {
    const m = masker(mask, options.locale);
    const c = m.conform(String(value ?? ''), false);
    return m.blur ? m.blur(c) : c.value;
}

/** Format a stored (unmasked) value: "2026-12-15" with the date mask gives "15.12.2026" in tr. */
export function formatUnmasked(unmasked: string, mask: MaskInput, options: ApiOptions = {}): string {
    const m = masker(mask, options.locale);
    return format(m.fromUnmasked(String(unmasked ?? '')), mask, options);
}

/** The value to store: digits, ISO date, plain decimal. */
export function unformat(value: string, mask: MaskInput, options: ApiOptions = {}): string {
    const m = masker(mask, options.locale);
    return m.unmask(m.conform(String(value ?? ''), false));
}

/**
 * Validate a value against a mask. Works with any validation library:
 * `z.string().refine((v) => check(v, 'iban').valid, (v) => ({ message: check(v, 'iban').message }))`.
 */
export function check(value: string, mask: MaskInput, options: ApiOptions = {}): CheckResult {
    const locale = options.locale ?? defaultLocale();
    const m = masker(mask, locale);
    return evaluate(m, m.conform(String(value ?? ''), false), messagesFor(locale, options.messages));
}

/** Plain-language summary of what a mask accepts, for docs, tooltips and agents. */
export function describe(mask: MaskInput, options: ApiOptions = {}): string {
    return masker(mask, options.locale).describe();
}
