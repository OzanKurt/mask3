/**
 * Form validation that shows every field's error the same way: masked inputs, tel3 phones,
 * and plain inputs with native rules (required, type=email, pattern, min, max).
 *
 *   validateForm('#signup', { invalidClass: 'is-invalid', feedbackClass: 'invalid-feedback d-block', fields: [tel3Field(phone)] });
 *
 * Errors appear after a submit attempt or when the user leaves a field, then update while typing.
 * An invalid submit is stopped before any other submit handler (Livewire, fetch code) runs.
 */
import { defaultLocale, messagesFor } from './i18n';
import type { Messages } from './types';

/** A field the form cannot judge on its own, e.g. `tel3Field(instance)`. */
export interface FormField {
    el: HTMLElement;
    /** Error message, or null when valid. */
    check(): string | null;
    /** Element the error message goes after (default: el). */
    anchor?: HTMLElement;
    /** Extra events (on el) that should re-check the field. */
    events?: string[];
}

export interface ValidateFormOptions {
    /** Class for invalid fields. Default 'mask3-invalid'; Bootstrap: 'is-invalid'. */
    invalidClass?: string;
    /** Class for the message element. Default 'mask3-feedback'; Bootstrap: 'invalid-feedback d-block'. */
    feedbackClass?: string;
    /** Fields with their own logic (tel3, custom widgets). */
    fields?: FormField[];
    /** Move focus to the first invalid field on submit. Default true. */
    focus?: boolean;
    /** Language of the "required" message. Default <html lang>. */
    locale?: string;
    messages?: Partial<Messages>;
}

export interface FormError {
    el: HTMLElement;
    message: string;
}

export interface FormValidator {
    /** Check everything and show all errors; true when the form is valid. */
    validate(): boolean;
    /** Current errors without showing them. */
    errors(): FormError[];
    add(field: FormField): void;
    destroy(): void;
}

type Validatable = HTMLElement & { willValidate: boolean; validity: ValidityState; validationMessage: string };

let uid = 0;

export function validateForm(target: string | HTMLFormElement, options: ValidateFormOptions = {}): FormValidator {
    const form = typeof target === 'string' ? document.querySelector<HTMLFormElement>(target) : target;
    if (!form) throw new Error(`mask3: no form found for ${String(target)}.`);
    const invalidClass = (options.invalidClass ?? 'mask3-invalid').split(/\s+/).filter(Boolean);
    const feedbackClass = (options.feedbackClass ?? 'mask3-feedback').split(/\s+/).filter(Boolean);
    const msgs = messagesFor(options.locale ?? defaultLocale(), options.messages);
    const extra: FormField[] = [...(options.fields ?? [])];
    const touched = new Set<HTMLElement>();
    let tried = false;
    const wasNoValidate = form.noValidate;
    form.noValidate = true;

    const native = (): Validatable[] =>
        (Array.from(form.elements) as Validatable[]).filter((el) => el.willValidate && !extra.some((f) => f.el === el));

    const messageOf = (el: Validatable): string | null => {
        if (el.validity.valid) return null;
        return el.validity.valueMissing ? msgs.required : el.validationMessage || msgs.invalid;
    };

    const all = (): Array<{ el: HTMLElement; anchor: HTMLElement; message: string | null }> => [
        ...native().map((el) => ({ el, anchor: el.closest<HTMLElement>('.tel3') ?? el, message: messageOf(el) })),
        ...extra.map((f) => ({ el: f.el, anchor: f.anchor ?? f.el, message: f.check() })),
    ];

    const feedbackFor = (el: HTMLElement): string => {
        if (!el.dataset.mask3Feedback) el.dataset.mask3Feedback = `${el.id || 'mask3-field-' + ++uid}-error`;
        return el.dataset.mask3Feedback;
    };

    const show = (el: HTMLElement, anchor: HTMLElement, message: string | null): void => {
        const id = feedbackFor(el);
        let fb = form.ownerDocument.getElementById(id);
        const described = (el.getAttribute('aria-describedby') ?? '').split(/\s+/).filter((x) => x && x !== id);
        el.classList.toggle(invalidClass[0]!, !!message);
        invalidClass.slice(1).forEach((c) => el.classList.toggle(c, !!message));
        if (message) {
            if (!fb) {
                fb = form.ownerDocument.createElement('div');
                fb.id = id;
                fb.classList.add(...feedbackClass);
                anchor.after(fb);
            }
            fb.textContent = message;
            el.setAttribute('aria-invalid', 'true');
            el.setAttribute('aria-describedby', [...described, id].join(' '));
        } else {
            fb?.remove();
            el.removeAttribute('aria-invalid');
            if (described.length) el.setAttribute('aria-describedby', described.join(' '));
            else el.removeAttribute('aria-describedby');
        }
    };

    const refresh = (only?: HTMLElement): void => {
        for (const f of all()) if ((!only || f.el === only) && (tried || touched.has(f.el))) show(f.el, f.anchor, f.message);
    };

    const validate = (): boolean => {
        tried = true;
        const list = all();
        list.forEach((f) => show(f.el, f.anchor, f.message));
        const first = list.find((f) => f.message);
        if (first && options.focus !== false) first.el.focus();
        return !first;
    };

    const fieldOf = (t: EventTarget | null): HTMLElement | null => {
        if (!(t instanceof HTMLElement)) return null;
        const own = extra.find((f) => f.el === t || f.el.contains(t))?.el;
        return own ?? ('willValidate' in t ? t : null);
    };

    const cleanups: Array<() => void> = [];
    const on = (el: EventTarget, type: string, fn: (e: Event) => void, capture = false): void => {
        el.addEventListener(type, fn, capture);
        cleanups.push(() => el.removeEventListener(type, fn, capture));
    };
    on(
        form,
        'submit',
        (e) => {
            if (!validate()) {
                e.preventDefault();
                e.stopImmediatePropagation();
            }
        },
        true,
    );
    on(form, 'focusout', (e) => {
        const el = fieldOf(e.target);
        if (el) {
            touched.add(el);
            refresh(el);
        }
    });
    for (const type of ['input', 'change', 'mask3:validate']) on(form, type, (e) => refresh(fieldOf(e.target) ?? undefined));
    on(form, 'reset', () => {
        tried = false;
        touched.clear();
        setTimeout(() => all().forEach((f) => show(f.el, f.anchor, null)));
    });
    const watch = (f: FormField): void => f.events?.forEach((type) => on(f.el, type, () => refresh(f.el)));
    extra.forEach(watch);

    return {
        validate,
        errors: () => all().filter((f) => f.message).map((f) => ({ el: f.el, message: f.message! })),
        add(field) {
            extra.push(field);
            watch(field);
        },
        destroy() {
            cleanups.forEach((fn) => fn());
            all().forEach((f) => show(f.el, f.anchor, null));
            form.noValidate = wasNoValidate;
        },
    };
}
