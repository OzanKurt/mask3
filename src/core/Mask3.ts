import { defaultLocale, messagesFor } from '../i18n';
import type { CheckResult, Conformed, ErrorCode, MaskInput, Mask3Events, Mask3Options, Messages } from '../types';
import { evaluate } from './api';
import { createMasker, type Masker } from './masker';

type Field = HTMLInputElement | HTMLTextAreaElement;
type Handler<T> = (payload: T) => void;

const instances = new WeakMap<Element, Mask3>();

const DEFAULTS = {
    eager: true,
    placeholder: true,
    placeholderChar: '_',
    validate: true,
    clearIncomplete: false,
    showMask: 'never' as 'never' | 'focus' | 'always',
};

const HISTORY = 100;

/** Index in `c.value` right after its k-th slot character (k = 0: after the leading literals). */
function afterSlot(c: Conformed, k: number): number {
    if (k === 0) {
        let i = 0;
        while (i < c.value.length && !c.slots[i]) i++;
        return i;
    }
    let seen = 0;
    for (let i = 0; i < c.value.length; i++) if (c.slots[i] && ++seen === k) return i + 1;
    return c.value.length;
}

const slotCount = (c: Conformed): number => c.slots.filter(Boolean).length;

/** Literal characters after the last slot (what the user typed or eager inserted). */
function trailingLits(c: Conformed): number {
    let n = 0;
    for (let i = c.value.length - 1; i >= 0 && !c.slots[i]; i--) n++;
    return slotCount(c) ? n : 0;
}

/**
 * A mask on one input or textarea. Reformats on every edit, keeps the caret where the user expects it,
 * and reports validity through the Constraint Validation API.
 */
export class Mask3 {
    readonly el: Field;
    private opts: Mask3Options & typeof DEFAULTS;
    private m!: Masker;
    private messages!: Messages;
    private last: Conformed = { value: '', slots: [], complete: false, rejected: 0 };
    private res!: CheckResult;
    private touched = false;
    private applying = false;
    private composing = false;
    private hidden: HTMLInputElement | null = null;
    private ownHidden = false;
    private origPlaceholder: string | null;
    private origInputMode: string | null;
    private origAutocomplete: string | null;
    /** Exactly what was last written to the input: the value plus the shown template, if any. */
    private shown = '';
    private hist: Array<{ v: string; c: number }> = [];
    private hIdx = -1;
    private rejectTimer: ReturnType<typeof setTimeout> | undefined;
    private cleanups: Array<() => void> = [];
    private handlers = new Map<keyof Mask3Events, Set<Handler<never>>>();

    /** The instance on an element, if any. */
    static get(el: Element | null): Mask3 | undefined {
        return el ? instances.get(el) : undefined;
    }

    constructor(el: Field, options: Mask3Options) {
        if (!el || !('value' in el)) throw new Error('mask3: target must be an <input> or <textarea>.');
        if (!options || options.mask === undefined || options.mask === null || options.mask === '') throw new Error('mask3: the "mask" option is required, e.g. { mask: "999-999" } or { mask: "iban" }.');
        instances.get(el)?.destroy();
        this.el = el;
        this.opts = { ...DEFAULTS, ...normalizeOptions(options) };
        this.origPlaceholder = el.getAttribute('placeholder');
        this.origInputMode = el.getAttribute('inputmode');
        this.origAutocomplete = el.getAttribute('autocomplete');
        this.build();

        const on = <K extends keyof HTMLElementEventMap>(target: EventTarget, type: K, fn: (e: HTMLElementEventMap[K]) => void, capture = false): void => {
            target.addEventListener(type, fn as EventListener, capture);
            this.cleanups.push(() => target.removeEventListener(type, fn as EventListener, capture));
        };
        on(el, 'beforeinput', (e) => this.onBeforeInput(e));
        on(el, 'keydown', (e) => this.onKeyDown(e));
        on(el, 'focus', () => {
            if (this.opts.showMask === 'focus') this.write(this.last.value, Math.min(el.selectionStart ?? 0, this.last.value.length));
        });
        // A click into the shown template puts the caret where typing continues.
        on(el, 'mouseup', () => {
            const at = el.selectionStart ?? 0;
            if (this.shown !== this.last.value && at === el.selectionEnd && at > this.last.value.length) el.setSelectionRange(this.last.value.length, this.last.value.length);
        });
        // Capture: run before x-model, v-model and other input listeners so they read the masked value.
        on(el, 'input', (e) => this.onInput(e as InputEvent), true);
        on(el, 'compositionstart', () => (this.composing = true));
        on(el, 'compositionend', () => {
            this.composing = false;
            this.applyText(this.unfill(el.value), el.selectionStart ?? el.value.length, false, true);
        });
        on(el, 'blur', () => this.onBlur());
        on(el, 'invalid', () => {
            this.touched = true;
            this.renderValidity();
        });
        const form = el.form;
        if (form) {
            on(form, 'reset', () => setTimeout(() => this.reset()));
            // A shown template must not be posted: send the value without it.
            on(form, 'formdata', (e) => {
                if (el.name && !el.disabled && this.shown !== this.res.value) e.formData.set(el.name, this.res.value);
            });
        }

        this.applyText(el.value, el.value.length, false, false);
        if (this.opts.unmaskedValue !== undefined) this.unmaskedValue = this.opts.unmaskedValue;
        this.hist = [{ v: this.last.value, c: this.last.value.length }];
        this.hIdx = 0;
        instances.set(el, this);
    }

    private build(): void {
        const locale = this.opts.locale ?? defaultLocale();
        this.m = createMasker(this.opts.mask, locale);
        this.messages = messagesFor(locale, this.opts.messages);
        const el = this.el;
        if (this.origPlaceholder === null) {
            const tpl = this.opts.placeholder ? this.m.template(this.opts.placeholderChar) : '';
            if (tpl) el.setAttribute('placeholder', tpl);
            else el.removeAttribute('placeholder');
        }
        if (this.origInputMode === null) el.setAttribute('inputmode', this.m.inputMode);
        if (this.origAutocomplete === null) {
            if (this.m.autocomplete) el.setAttribute('autocomplete', this.m.autocomplete);
            else el.removeAttribute('autocomplete');
        }
        if (this.hidden && this.ownHidden) this.hidden.remove();
        this.hidden = null;
        if (this.opts.hiddenName) {
            // Reuse a hidden input the server rendered (it may carry wire:model); otherwise make one.
            const sel = `input[type="hidden"][name="${this.opts.hiddenName.replace(/["\\]/g, '\\$&')}"]`;
            this.hidden = (el.form ?? el.parentElement)?.querySelector<HTMLInputElement>(sel) ?? null;
            this.ownHidden = !this.hidden;
            if (!this.hidden) {
                this.hidden = el.ownerDocument.createElement('input');
                this.hidden.type = 'hidden';
                this.hidden.name = this.opts.hiddenName;
                el.after(this.hidden);
            }
        }
    }

    private onBeforeInput(e: InputEvent): void {
        if (this.composing || e.isComposing) return;
        const el = this.el;
        const start = el.selectionStart ?? 0;
        const end = el.selectionEnd ?? start;
        const type = e.inputType;
        if (type === 'historyUndo' || type === 'historyRedo') {
            e.preventDefault();
            this.travel(type === 'historyRedo' ? 1 : -1);
            return;
        }
        const v = this.last.value;
        const own = el.value === this.shown;
        // Backspace or Delete on a literal removes the nearest slot character instead of getting stuck.
        if ((type === 'deleteContentBackward' || type === 'deleteContentForward') && start === end && own) {
            const back = type === 'deleteContentBackward';
            const idx = back ? start - 1 : start;
            if (idx < 0 || idx >= v.length || this.last.slots[idx]) return;
            let j = idx;
            while (j >= 0 && j < v.length && !this.last.slots[j]) j += back ? -1 : 1;
            if (j < 0 || j >= v.length) return;
            e.preventDefault();
            this.applyText(v.slice(0, j) + v.slice(j + 1), j, true, true);
            return;
        }
        // Overwrite mode: a character typed inside the value replaces the next slot character.
        if ((this.opts.overwrite ?? this.m.overwrite) && type === 'insertText' && e.data && start === end && own && start < v.length) {
            let j = start;
            while (j < v.length && !this.last.slots[j]) j++;
            if (j < v.length) {
                e.preventDefault();
                this.applyText(v.slice(0, j) + e.data + v.slice(j + 1), j + 1, false, true);
                return;
            }
        }
        if (type === 'insertFromPaste' && this.m.paste && own) {
            const data = e.dataTransfer?.getData('text/plain') ?? e.data;
            if (data) {
                e.preventDefault();
                const text = this.m.paste(data);
                this.applyText(v.slice(0, start) + text + v.slice(Math.min(end, v.length)), start + text.length, false, true);
                return;
            }
        }
        // Numbers: "." and "," both mean the locale's decimal separator.
        const radix = this.m.radix;
        if (radix && type === 'insertText' && (e.data === '.' || e.data === ',') && e.data !== radix) {
            e.preventDefault();
            this.applyText(el.value.slice(0, start) + radix + el.value.slice(end), start + 1, false, true);
        }
    }

    private onInput(e: InputEvent): void {
        if (this.applying || this.composing || e.isComposing) return;
        const el = this.el;
        this.applyText(this.unfill(el.value), el.selectionStart ?? el.value.length, !!e.inputType?.startsWith('delete'), true);
    }

    private onKeyDown(e: KeyboardEvent): void {
        const mod = e.ctrlKey || e.metaKey;
        const k = e.key.toLowerCase();
        // Our edits replace the input's value, which empties the browser's own undo stack: keep one here.
        if (mod && !e.altKey && (k === 'z' || k === 'y')) {
            e.preventDefault();
            this.travel(k === 'y' || e.shiftKey ? 1 : -1);
            return;
        }
        if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && !mod && !e.altKey && this.m.step && !this.el.readOnly) {
            const u = this.m.step(this.res.unmasked, e.key === 'ArrowUp' ? 1 : -1);
            if (u === null) return;
            e.preventDefault();
            const text = this.m.fromUnmasked(u);
            this.applyText(text, text.length, false, true);
        }
    }

    private travel(dir: 1 | -1): void {
        const i = this.hIdx + dir;
        const h = this.hist[i];
        if (!h) return;
        this.hIdx = i;
        this.applyText(h.v, h.c, false, true, false);
    }

    /** The input's text without the shown template tail (only characters after the caret can still be template). */
    private unfill(text: string): string {
        const tail = this.shown.slice(this.last.value.length);
        if (!tail) return text;
        const after = text.length - (this.el.selectionEnd ?? text.length);
        let n = 0;
        while (n < Math.min(tail.length, after) && text[text.length - 1 - n] === tail[tail.length - 1 - n]) n++;
        return text.slice(0, text.length - n);
    }

    /** Value plus the rest of the template when showMask asks for it. */
    private filler(value: string): string {
        const mode = this.opts.showMask;
        if (mode === 'never' || this.m.kind === 'number') return value;
        if (mode === 'focus' && this.el.ownerDocument.activeElement !== this.el) return value;
        const tpl = this.m.template(this.opts.placeholderChar);
        return value.length < tpl.length ? value + tpl.slice(value.length) : value;
    }

    private flagReject(input: string): void {
        this.emit('reject', { input });
        this.el.setAttribute('data-mask3-reject', '');
        clearTimeout(this.rejectTimer);
        this.rejectTimer = setTimeout(() => this.el.removeAttribute('data-mask3-reject'), 300);
    }

    private onBlur(): void {
        this.touched = true;
        if (this.opts.clearIncomplete && !this.res.complete && this.res.value !== '') this.applyText('', 0, true, true);
        else if (this.m.blur && this.res.value !== '') {
            const v = this.m.blur(this.last);
            if (v !== this.res.value) this.applyText(v, v.length, true, true);
        }
        if (this.opts.showMask === 'focus') this.write(this.last.value, 0);
        this.renderValidity();
    }

    /** Conform `text`, write it back, place the caret and update validity. */
    private applyText(text: string, caret: number, deleting: boolean, fromUser: boolean, record = true): void {
        const el = this.el;
        const eager = this.opts.eager && !deleting;
        let c = this.m.conform(text, eager);
        // Deleting "(532) 1" back to "(532) " should not leave the ") " behind.
        if (deleting && !c.complete) {
            let n = c.value.length;
            while (n > 0 && !c.slots[n - 1]) n--;
            // Conform again: the dropped literal may have opened an optional part ("4242 ... 4242 " of a 19-digit card).
            if (n < c.value.length && c.slots.some(Boolean)) c = { ...this.m.conform(c.value.slice(0, n), false), rejected: c.rejected };
        }
        const unmasked = this.m.unmask(c);
        if (fromUser && !this.m.accept(c, unmasked)) {
            this.write(this.last.value, Math.min(caret - 1, this.last.value.length));
            this.flagReject(text);
            return;
        }
        if (fromUser && c.rejected && c.value === this.last.value) this.flagReject(text);

        const prefix = this.m.conform(text.slice(0, caret), eager && this.m.eagerCaret);
        let pos = Math.min(afterSlot(c, slotCount(prefix)), c.value.length);
        for (let t = trailingLits(prefix); t > 0 && pos < c.value.length && !c.slots[pos]; t--) pos++;
        if (!slotCount(prefix)) pos = Math.min(prefix.value.length, c.value.length);

        const changed = c.value !== this.last.value || !this.res;
        this.last = c;
        this.write(c.value, pos);
        if (changed && record && this.hIdx >= 0) {
            this.hist = this.hist.slice(0, this.hIdx + 1);
            this.hist.push({ v: c.value, c: pos });
            if (this.hist.length > HISTORY) this.hist.shift();
            this.hIdx = this.hist.length - 1;
        }
        const wasComplete = this.res?.complete ?? false;
        const prevError = this.res?.error;
        this.res = evaluate(this.m, c, this.messages);
        if (this.hidden && this.hidden.value !== this.res.unmasked) {
            this.hidden.value = this.res.unmasked;
            // Lets wire:model / x-model on the hidden input follow the stored value.
            this.hidden.dispatchEvent(new Event('input', { bubbles: true }));
        }
        this.renderValidity();
        if (prevError !== this.res.error || !fromUser) this.emit('validate', { valid: this.res.valid, error: this.res.error, message: this.res.message });
        if (changed) {
            const { value, unmasked: u, typed, complete } = this.res;
            this.emit('accept', { value, unmasked: u, typed, complete, meta: this.res.meta });
            if (complete && !wasComplete) this.emit('complete', { value, unmasked: u, typed });
        }
    }

    private write(value: string, caret: number): void {
        const el = this.el;
        const shown = this.filler(value);
        this.shown = shown;
        this.applying = true;
        if (el.value !== shown) el.value = shown;
        if (el.ownerDocument.activeElement === el) el.setSelectionRange(caret, caret);
        this.applying = false;
    }

    private renderValidity(): void {
        if (!this.opts.validate) return;
        const el = this.el;
        // A shown template hides an empty value from the browser's own `required` check.
        const missing = el.required && this.res.value === '' && this.shown !== '' ? this.messages.required : '';
        el.setCustomValidity(this.res.message || missing);
        // aria-invalid only after the user left the field (or a submit was tried), so typing is not shouted at.
        if (this.touched && !el.validity.valid) el.setAttribute('aria-invalid', 'true');
        else el.removeAttribute('aria-invalid');
    }

    private reset(): void {
        this.touched = false;
        this.applyText(this.el.value, this.el.value.length, false, false);
        this.hist = [{ v: this.last.value, c: this.last.value.length }];
        this.hIdx = 0;
    }

    private emit<K extends keyof Mask3Events>(name: K, payload: Mask3Events[K]): void {
        this.handlers.get(name)?.forEach((fn) => (fn as Handler<Mask3Events[K]>)(payload));
        this.el.dispatchEvent(new CustomEvent(`mask3:${name}`, { bubbles: true, detail: payload }));
    }

    /** Listen to accept, complete, reject or validate. Returns an unsubscribe function. */
    on<K extends keyof Mask3Events>(name: K, fn: Handler<Mask3Events[K]>): () => void {
        let set = this.handlers.get(name);
        if (!set) this.handlers.set(name, (set = new Set()));
        set.add(fn as Handler<never>);
        return () => set.delete(fn as Handler<never>);
    }

    /** Formatted value. Setting it formats the text. */
    get value(): string {
        return this.res.value;
    }
    set value(v: string) {
        this.applyText(String(v ?? ''), String(v ?? '').length, false, false);
    }

    /** Value for storage: digits, ISO date, plain decimal. Setting it formats a stored value. */
    get unmaskedValue(): string {
        return this.res.unmasked;
    }
    set unmaskedValue(v: string) {
        const text = this.m.fromUnmasked(String(v ?? ''));
        this.applyText(text, text.length, false, false);
        if (this.m.blur && text) this.applyText(this.m.blur(this.last), this.el.value.length, true, false);
    }

    /** number for number masks, Date for dates, string otherwise; null when empty. */
    get typedValue(): unknown {
        return this.res.typed;
    }

    /** Extra facts, e.g. `{ brand: 'visa' }` for cards, `{ country: 'TR' }` for IBAN. */
    get meta(): Record<string, unknown> {
        return this.res.meta;
    }

    get error(): ErrorCode | null {
        return this.res.error;
    }

    /** Localized message for the current error, '' when valid. */
    get message(): string {
        return this.res.message;
    }

    /** Snapshot of value, unmasked, typed, complete, valid, error, message and meta. */
    get state(): CheckResult {
        return { ...this.res };
    }

    isComplete(): boolean {
        return this.res.complete;
    }

    /** Empty counts as valid; combine with the input's `required` attribute. */
    isValid(): boolean {
        return this.res.valid;
    }

    /** Validate now and show the result (aria-invalid), as a submit would. */
    validate(): CheckResult {
        this.touched = true;
        this.renderValidity();
        return this.state;
    }

    /** Plain-language summary of what the mask accepts. */
    describe(): string {
        return this.m.describe();
    }

    /** Change options (mask included); the current text is reformatted. */
    update(options: Partial<Mask3Options>): void {
        this.opts = { ...this.opts, ...(options.mask !== undefined ? normalizeOptions(options as Mask3Options) : options) };
        this.build();
        this.applyText(this.unfill(this.el.value), this.el.value.length, false, false);
    }

    destroy(): void {
        this.cleanups.forEach((fn) => fn());
        this.cleanups = [];
        this.handlers.clear();
        if (this.ownHidden) this.hidden?.remove();
        const el = this.el;
        if (this.origPlaceholder === null) el.removeAttribute('placeholder');
        else el.setAttribute('placeholder', this.origPlaceholder);
        if (this.origInputMode === null) el.removeAttribute('inputmode');
        if (this.origAutocomplete === null) el.removeAttribute('autocomplete');
        clearTimeout(this.rejectTimer);
        el.removeAttribute('data-mask3-reject');
        if (this.shown !== this.res.value) el.value = this.res.value;
        if (this.opts.validate) el.setCustomValidity('');
        el.removeAttribute('aria-invalid');
        instances.delete(el);
    }
}

const CONTROLLER_KEYS = ['locale', 'messages', 'eager', 'placeholder', 'placeholderChar', 'validate', 'clearIncomplete', 'hiddenName', 'unmaskedValue', 'showMask', 'overwrite'] as const;

/**
 * Options may be flat: `{ mask: 'currency', currency: 'TRY', hiddenName: 'price' }`.
 * Controller keys stay; every other key goes to the mask spec (the locale goes to both).
 */
export function normalizeOptions(options: Mask3Options | MaskInput): Mask3Options {
    if (typeof options === 'string' || Array.isArray(options)) return { mask: options };
    const o = options as unknown as Record<string, unknown>;
    if (!('mask' in o)) throw new Error('mask3: options need a "mask", e.g. { mask: "999-999" } or { mask: "iban" }.');
    const ctrl: Record<string, unknown> = {};
    const spec: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(o)) {
        if ((CONTROLLER_KEYS as readonly string[]).includes(k)) ctrl[k] = v;
        else spec[k] = v;
    }
    if (Object.keys(spec).length === 1) return { ...ctrl, mask: o.mask } as Mask3Options;
    if (ctrl.locale !== undefined) spec.locale = ctrl.locale;
    return { ...ctrl, mask: spec } as unknown as Mask3Options;
}

/** Mask an input. `target` is a selector or element; `options` may be just the mask: `createMask3('#iban', 'iban')`. */
export function createMask3(target: string | Element, options: Mask3Options | MaskInput): Mask3 {
    const el = typeof target === 'string' ? document.querySelector(target) : target;
    if (!el) throw new Error(`mask3: no element found for ${String(target)}.`);
    return new Mask3(el as Field, normalizeOptions(options));
}
