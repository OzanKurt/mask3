import type { Messages } from '../types';

/** Built-in messages. {min} and {max} are filled from the mask. */
export const MESSAGES: Record<string, Messages> = {
    en: {
        incomplete: 'Please complete this field.',
        invalid: 'This value is not valid.',
        checksum: 'This number is not valid. Check it for typos.',
        min: 'Must be {min} or later/higher.',
        max: 'Must be {max} or earlier/lower.',
        date: 'This date does not exist.',
        required: 'This field is required.',
        phone: 'Enter a valid phone number.',
    },
    tr: {
        incomplete: 'Lütfen bu alanı eksiksiz doldurun.',
        invalid: 'Bu değer geçerli değil.',
        checksum: 'Bu numara geçerli değil. Yazım hatası olup olmadığını kontrol edin.',
        min: 'En az {min} olmalı.',
        max: 'En fazla {max} olmalı.',
        date: 'Böyle bir tarih yok.',
        required: 'Bu alan zorunludur.',
        phone: 'Geçerli bir telefon numarası girin.',
    },
    de: {
        incomplete: 'Bitte füllen Sie dieses Feld vollständig aus.',
        invalid: 'Dieser Wert ist ungültig.',
        checksum: 'Diese Nummer ist ungültig. Bitte auf Tippfehler prüfen.',
        min: 'Mindestens {min}.',
        max: 'Höchstens {max}.',
        date: 'Dieses Datum existiert nicht.',
        required: 'Dieses Feld ist erforderlich.',
        phone: 'Bitte geben Sie eine gültige Telefonnummer ein.',
    },
    fr: {
        incomplete: 'Veuillez compléter ce champ.',
        invalid: "Cette valeur n'est pas valide.",
        checksum: "Ce numéro n'est pas valide. Vérifiez les fautes de frappe.",
        min: 'Doit être au minimum {min}.',
        max: 'Doit être au maximum {max}.',
        date: "Cette date n'existe pas.",
        required: 'Ce champ est obligatoire.',
        phone: 'Saisissez un numéro de téléphone valide.',
    },
    es: {
        incomplete: 'Complete este campo.',
        invalid: 'Este valor no es válido.',
        checksum: 'Este número no es válido. Revise si hay errores.',
        min: 'Debe ser como mínimo {min}.',
        max: 'Debe ser como máximo {max}.',
        date: 'Esta fecha no existe.',
        required: 'Este campo es obligatorio.',
        phone: 'Introduzca un número de teléfono válido.',
    },
};

/** Locale to use when none is given: <html lang>, then the browser, then en. */
export function defaultLocale(): string {
    const doc = typeof document !== 'undefined' ? document.documentElement.lang : '';
    return doc || (typeof navigator !== 'undefined' ? navigator.language : '') || 'en';
}

/** Messages for a locale ("tr-TR" uses tr), English for unknown languages, with overrides on top. */
export function messagesFor(locale: string, overrides?: Partial<Messages>): Messages {
    const base = MESSAGES[locale.toLowerCase().split(/[-_]/)[0]!] ?? MESSAGES.en!;
    return overrides ? { ...base, ...overrides } : base;
}

/** Add or replace a language. */
export function registerMessages(lang: string, messages: Messages): void {
    MESSAGES[lang.toLowerCase()] = messages;
}
