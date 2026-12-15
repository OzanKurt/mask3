/**
 * tel3 + mask3: phones validated and shown like every other field of the form.
 *
 *   const phone = createTel3('#phone', { initialCountry: 'tr' });
 *   validateForm('#form', { fields: [tel3Field(phone)] });
 *
 * tel3 is not imported: any object with `input` and `isValid()` works.
 */
import type { FormField } from './form';
import { defaultLocale, messagesFor } from './i18n';
import type { Messages } from './types';

export interface Tel3Like {
    input: HTMLInputElement;
    /** null while the validation engine is still loading; treated as valid. */
    isValid(): boolean | null;
}

export function tel3Field(tel3: Tel3Like, options: { locale?: string; messages?: Partial<Messages> } = {}): FormField {
    const msgs = messagesFor(options.locale ?? defaultLocale(), options.messages);
    const input = tel3.input;
    return {
        el: input,
        anchor: input.closest<HTMLElement>('.tel3') ?? input,
        events: ['tel3:validate', 'tel3:countrychange'],
        check: () => {
            if (!input.value.trim()) return input.required ? msgs.required : null;
            return tel3.isValid() === false ? msgs.phone : null;
        },
    };
}
