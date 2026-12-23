/**
 * Card group: number, expiry and security code fields that work as one, like Stripe's card fields.
 *
 *   import { card } from '@ozankurt/mask3/card';
 *   const group = card({ number: '#cc', expiry: '#exp', cvc: '#cvc' });
 *   group.on('complete', ({ number, brand, expMonth, expYear, cvc }) => ...);
 *
 * The brand badge and the security code icon are inline SVG backgrounds (mask3.css positions them);
 * nothing is fetched. Card data typed here lives in your page and form: see the README's security note.
 */
import { Mask3 } from './core/Mask3';
import { defaultLocale } from './i18n';
import { CARD_MESSAGES } from './i18n/card';
import type { CardBrand } from './presets/checksums';

type Target = string | HTMLInputElement;

export interface CardOptions {
    number: Target;
    expiry: Target;
    cvc: Target;
    /** Accept only these brands, e.g. ['visa', 'mastercard', 'troy']. */
    brands?: CardBrand[];
    /** Messages and Intl locale. Default: `<html lang>`, then the browser, then en. */
    locale?: string;
    /** Same as on('change', fn). */
    onChange?: (value: CardValue) => void;
}

export interface CardValue {
    /** Digits only. */
    number: string;
    brand: CardBrand | null;
    expMonth: number | null;
    /** Four digits, e.g. 2031. */
    expYear: number | null;
    cvc: string;
}

export interface CardEvents {
    /** Any of the three fields changed (typing, paste or code). */
    change: CardValue;
    /** All three fields became complete and valid. */
    complete: CardValue;
    /** The detected brand changed (null: unknown). */
    brand: CardBrand | null;
}

export interface CardGroup {
    readonly number: Mask3;
    readonly expiry: Mask3;
    readonly cvc: Mask3;
    readonly brand: CardBrand | null;
    /** All three fields are complete and valid. */
    readonly valid: boolean;
    /** All three fields are filled in (valid or not). */
    readonly complete: boolean;
    readonly value: CardValue;
    /** Returns an unsubscribe function. Also dispatched on the number input as `mask3:card-<name>`. */
    on<K extends keyof CardEvents>(name: K, fn: (payload: CardEvents[K]) => void): () => void;
    destroy(): void;
}

const svg = (body: string): string => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 20">${body}</svg>`)}")`;
const text = (x: number, y: number, size: number, t: string, fill = '#fff', extra = ''): string =>
    `<text x="${x}" y="${y}" font-size="${size}" font-family="system-ui,Arial,sans-serif" font-weight="700" text-anchor="middle" fill="${fill}"${extra}>${t}</text>`;
// Simple badge-style marks in brand-like colours, not the brands' logos.
const badge = (fill: string, t: string, size: number, extra = ''): string => `<rect width="32" height="20" rx="3" fill="${fill}"/>${text(16, 10 + size * 0.36, size, t, '#fff', extra)}`;

// Longest number per brand: the number field moves on only there, so 17 to 19 digit cards are not cut at 16.
const MAX_DIGITS: Partial<Record<CardBrand, number>> = { amex: 15, diners: 14, visa: 16, mastercard: 16, troy: 16 };
// A four-digit year from paste or autofill ("12/2030", "12 / 2030", "122030") becomes "12/30" before the mask reads it.
const LONG_YEAR = /^\s*(\d{1,2})\s*\/?\s*20(\d\d)\s*$/;
const groups = new WeakMap<HTMLInputElement, CardGroup>();

const BRANDS: Record<CardBrand, [name: string, icon: string]> = {
    visa: ['Visa', badge('#1a1f71', 'VISA', 9, ' font-style="italic"')],
    mastercard: ['Mastercard', badge('#c2410c', 'MC', 9)],
    amex: ['American Express', badge('#1f72cd', 'AMEX', 8)],
    troy: ['Troy', badge('#0f8f8f', 'troy', 10)],
    discover: ['Discover', badge('#d9480f', 'DISCOVER', 5.2)],
    unionpay: ['UnionPay', badge('#c8102e', 'UnionPay', 5.6)],
    jcb: ['JCB', badge('#0b6e3f', 'JCB', 9)],
    diners: ['Diners Club', badge('#0a5ea8', 'DINERS', 6)],
    maestro: ['Maestro', badge('#1d4ed8', 'Maestro', 6)],
};

// Neutral icons are drawn in the input's own text colour, so they follow light and dark schemes.
const outline = (c: string): string => `<rect x=".75" y=".75" width="30.5" height="18.5" rx="2.5" fill="none" stroke="${c}" stroke-width="1.5"/>`;
const generic = (c: string): string => `<g opacity=".6">${outline(c)}<rect x="4.5" y="5" width="6" height="4.5" rx="1" fill="${c}"/><path d="M4.5 14.5h9m3 0h5" stroke="${c}" stroke-width="1.5"/></g>`;
const back = (c: string): string =>
    `<g opacity=".6">${outline(c)}<rect x="1" y="3.5" width="30" height="3.5" fill="${c}"/><rect x="11.5" y="9" width="17.5" height="8" rx="1.5" fill="none" stroke="${c}"/>${text(20.25, 15.5, 7, '123', c)}</g>`;
const front4 = (c: string): string =>
    `<g opacity=".6">${outline(c)}<rect x="13.5" y="3" width="15.5" height="7.5" rx="1.2" fill="none" stroke="${c}"/>${text(21.25, 8.9, 6, '1234', c)}<path d="M4 14.5h6m2 0h6m2 0h6" stroke="${c}" stroke-width="1.5"/></g>`;

const ICON = 'mask3-card-icon';
const VAR = '--mask3-card-icon';
let uid = 0;

const pick = (t: Target, role: string): HTMLInputElement => {
    const el = typeof t === 'string' ? document.querySelector<HTMLInputElement>(t) : t;
    if (!(el instanceof HTMLInputElement)) throw new Error(`mask3: card() needs an <input> for "${role}", got ${String(t)}.`);
    return el;
};

const caretToEnd = (el: HTMLInputElement): void => {
    el.focus();
    try {
        el.setSelectionRange(el.value.length, el.value.length);
    } catch {
        // type=number and similar inputs have no selection
    }
};

/** Bind a card number, expiry and security code input into one group. */
export function card(options: CardOptions): CardGroup {
    const els = [pick(options.number, 'number'), pick(options.expiry, 'expiry'), pick(options.cvc, 'cvc')] as const;
    const [numEl, expEl, cvcEl] = els;
    groups.get(numEl)?.destroy();
    const doc = numEl.ownerDocument;
    const locale = options.locale ?? defaultLocale();
    const cleanups: Array<() => void> = [];
    const listen = <K extends keyof HTMLElementEventMap>(target: EventTarget, type: K, fn: (e: HTMLElementEventMap[K]) => void, capture = false): void => {
        target.addEventListener(type, fn as EventListener, capture);
        cleanups.push(() => target.removeEventListener(type, fn as EventListener, capture));
    };
    const handlers = new Map<keyof CardEvents, Set<(p: never) => void>>();
    const emit = <K extends keyof CardEvents>(name: K, payload: CardEvents[K]): void => {
        handlers.get(name)?.forEach((fn) => (fn as (p: CardEvents[K]) => void)(payload));
        numEl.dispatchEvent(new CustomEvent(`mask3:card-${name}`, { bubbles: true, detail: payload }));
    };

    // Attributes the group adds, restored by destroy().
    const added: Array<[HTMLInputElement, string]> = [];
    const setDefault = (el: HTMLInputElement, name: string, value: string): void => {
        if (el.hasAttribute(name)) return;
        el.setAttribute(name, value);
        added.push([el, name]);
    };
    setDefault(expEl, 'placeholder', 'MM / YY');

    // Screen readers hear the brand once when it changes, and again with the field's description on focus.
    const live = doc.createElement('span');
    live.id = `mask3-card-brand-${++uid}`;
    live.setAttribute('aria-live', 'polite');
    live.style.cssText = 'position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0';
    // After an .input-group, not inside it, so Bootstrap's first and last child rules still see the input.
    (numEl.closest('.input-group') ?? numEl).after(live);
    const describedBy = numEl.getAttribute('aria-describedby');
    numEl.setAttribute('aria-describedby', [describedBy, live.id].filter(Boolean).join(' '));

    // Which input the user is editing right now: set before mask3 handles the edit, cleared after it.
    let editing: HTMLInputElement | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    for (const el of els)
        listen(el, 'beforeinput', () => {
            editing = el;
            clearTimeout(timer);
            timer = setTimeout(() => (editing = null));
        });
    // Capture, registered before mask3's own capture listener, so it runs first.
    listen(
        expEl,
        'input',
        () => {
            const m = LONG_YEAR.exec(expEl.value);
            if (m) expEl.value = `${m[1]!.padStart(2, '0')}/${m[2]}`;
        },
        true,
    );

    const num = new Mask3(numEl, { mask: options.brands ? { mask: 'card', brands: options.brands } : 'card', locale });
    const exp = new Mask3(expEl, { mask: { mask: 'expiry', format: 'MM / YY' }, locale });
    const cvc = new Mask3(cvcEl, { mask: 'cvc', locale });
    const masks = [num, exp, cvc] as const;

    let brand: CardBrand | null = null;
    let cvcLength = 0;
    // The code field's own accept during a brand change is handled by the number's accept.
    let updating = false;
    const paint = (): void => {
        const color = getComputedStyle(numEl).color || '#6b7280';
        numEl.style.setProperty(VAR, svg(brand ? BRANDS[brand][1] : generic(color)));
        cvcEl.style.setProperty(VAR, svg(brand === 'amex' ? front4(color) : back(getComputedStyle(cvcEl).color || color)));
    };
    numEl.classList.add(ICON);
    cvcEl.classList.add(ICON);

    const okOf = (m: Mask3): boolean => m.value !== '' && m.isComplete() && m.isValid();
    const ok = masks.map(okOf);
    const last = masks.map((m) => m.unmaskedValue);
    const value = (): CardValue => {
        const [y, m] = exp.unmaskedValue.split('-');
        return { number: num.unmaskedValue, brand, expMonth: m ? Number(m) : null, expYear: y ? Number(y) : null, cvc: cvc.unmaskedValue };
    };
    let wasValid = ok.every(Boolean);

    const setBrand = (b: CardBrand | null): void => {
        if (b === brand && numEl.style.getPropertyValue(VAR)) return;
        const changed = b !== brand;
        brand = b;
        paint();
        live.textContent = b ? (CARD_MESSAGES[locale.toLowerCase().split(/[-_]/)[0]!] ?? CARD_MESSAGES.en!).replace('{brand}', BRANDS[b][0]) : '';
        // Amex has a 4-digit code on the front; every other brand 3 on the back; unknown accepts either.
        const len = b === 'amex' ? 4 : b ? 3 : 0;
        if (len !== cvcLength) {
            cvcLength = len;
            updating = true;
            cvc.update({ mask: len ? { mask: '9'.repeat(len), autocomplete: 'cc-csc', description: `Card security code: ${len} digits.` } : 'cvc' });
            updating = false;
        }
        if (changed) emit('brand', b);
    };

    const onAccept = (i: number): void => {
        if (updating) return;
        const m = masks[i]!;
        if (i === 0) setBrand((m.meta.brand as CardBrand | null) ?? null);
        const now = okOf(m);
        const el = els[i]!;
        // Move on only after the user completed this field at its end; never for code changes, invalid values or numbers that may grow.
        const full = i || num.unmaskedValue.length >= (MAX_DIGITS[brand!] ?? 19);
        // A valid value pasted over another valid one also counts as completing the field.
        const fresh = !ok[i] || last[i] !== m.unmaskedValue;
        last[i] = m.unmaskedValue;
        if (now && full && fresh && editing === el && i < 2 && doc.activeElement === el && el.selectionStart === el.value.length) caretToEnd(els[i + 1]!);
        ok[i] = now;
        if (editing === el) editing = null;
        // A brand change re-validates the code (3 or 4 digits).
        ok[2] = okOf(cvc);
        const v = value();
        emit('change', v);
        const valid = ok.every(Boolean);
        if (valid && !wasValid) emit('complete', v);
        wasValid = valid;
    };
    masks.forEach((m, i) => cleanups.push(m.on('accept', () => onAccept(i))));
    for (const el of els) listen(el, 'input', () => editing === el && (editing = null));

    // Backspace in an empty field goes back to the end of the previous one.
    els.forEach((el, i) => {
        if (i)
            listen(el, 'keydown', (e) => {
                if (e.key !== 'Backspace' || e.repeat || el.value !== '' || e.ctrlKey || e.metaKey || e.altKey) return;
                e.preventDefault();
                caretToEnd(els[i - 1]!);
            });
    });

    // Expiry shows "03 / 31" but posts "03/31", what the expiry preset posts on its own.
    const form = expEl.form;
    if (form)
        listen(form, 'formdata', (e) => {
            if (expEl.name && !expEl.disabled) e.formData.set(expEl.name, exp.value.replace(/\s/g, ''));
        });

    setBrand((num.meta.brand as CardBrand | null) ?? null);
    if (options.onChange) {
        const fn = options.onChange;
        handlers.set('change', new Set([fn as (p: never) => void]));
    }

    let destroyed = false;
    const group: CardGroup = {
        number: num,
        expiry: exp,
        cvc,
        get brand() {
            return brand;
        },
        get valid() {
            return masks.every(okOf);
        },
        get complete() {
            return masks.every((m) => m.value !== '' && m.isComplete());
        },
        get value() {
            return value();
        },
        on(name, fn) {
            let set = handlers.get(name);
            if (!set) handlers.set(name, (set = new Set()));
            set.add(fn as (p: never) => void);
            return () => set.delete(fn as (p: never) => void);
        },
        destroy() {
            // Once only: a replaced group's late destroy() must not strip the group that replaced it.
            if (destroyed) return;
            destroyed = true;
            cleanups.forEach((fn) => fn());
            cleanups.length = 0;
            clearTimeout(timer);
            handlers.clear();
            masks.forEach((m) => m.destroy());
            for (const el of [numEl, cvcEl]) {
                el.classList.remove(ICON);
                el.style.removeProperty(VAR);
                if (!el.getAttribute('class')) el.removeAttribute('class');
                if (!el.getAttribute('style')) el.removeAttribute('style');
            }
            live.remove();
            if (describedBy === null) numEl.removeAttribute('aria-describedby');
            else numEl.setAttribute('aria-describedby', describedBy);
            added.forEach(([el, name]) => el.removeAttribute(name));
            if (groups.get(numEl) === group) groups.delete(numEl);
        },
    };
    groups.set(numEl, group);
    return group;
}

export { CARD_MESSAGES };
export default card;
