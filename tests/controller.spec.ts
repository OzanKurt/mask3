import { afterEach, describe, expect, it, vi } from 'vitest';
import { Mask3, createMask3 } from '../src';
import { backspace, caret, paste, typeInto } from './helpers';

const input = (attrs = ''): HTMLInputElement => {
    document.body.innerHTML = `<form><input id="f" ${attrs}></form>`;
    return document.getElementById('f') as HTMLInputElement;
};

afterEach(() => {
    document.body.innerHTML = '';
});

describe('typing', () => {
    it('formats as you type with eager literals', () => {
        const el = input();
        createMask3(el, { mask: '(999) 999 99 99', locale: 'en' });
        typeInto(el, '532');
        expect(el.value).toBe('(532) ');
        expect(el.selectionStart).toBe(6);
        typeInto(el, '1234567');
        expect(el.value).toBe('(532) 123 45 67');
    });

    it('backspace over a literal removes the digit before it', () => {
        const el = input();
        createMask3(el, '(999) 999');
        typeInto(el, '5321');
        expect(el.value).toBe('(532) 1');
        backspace(el);
        expect(el.value).toBe('(532');
        backspace(el);
        expect(el.value).toBe('(53');
        expect(el.selectionStart).toBe(3);
    });

    it('backspace on a literal in the middle shifts the rest', () => {
        const el = input();
        createMask3(el, '(999) 999');
        typeInto(el, '532123');
        caret(el, 6); // after ") "
        backspace(el);
        expect(el.value).toBe('(531) 23');
        expect(el.selectionStart).toBe(3);
    });

    it('inserting in the middle keeps the caret after the new character', () => {
        const el = input();
        createMask3(el, '9999 9999');
        typeInto(el, '1234567');
        caret(el, 2);
        typeInto(el, '9');
        expect(el.value).toBe('1293 4567');
        expect(el.selectionStart).toBe(3);
    });

    it('refuses a character that does not fit and emits reject', () => {
        const el = input();
        const m = createMask3(el, '999');
        const onReject = vi.fn();
        m.on('reject', onReject);
        typeInto(el, '1a');
        expect(el.value).toBe('1');
        expect(onReject).toHaveBeenCalledOnce();
    });

    it('pastes a formatted or raw value', () => {
        const el = input();
        createMask3(el, 'iban');
        paste(el, 'tr33 0006 1005 1978 6457 8413 26');
        expect(el.value).toBe('TR33 0006 1005 1978 6457 8413 26');
        expect(Mask3.get(el)!.isValid()).toBe(true);
    });

    it('refuses edits past the IBAN length of the country', () => {
        const el = input();
        createMask3(el, 'iban');
        paste(el, 'TR330006100519786457841326');
        typeInto(el, '9');
        expect(el.value).toBe('TR33 0006 1005 1978 6457 8413 26');
    });
});

describe('numbers', () => {
    it('maps "." to the Turkish decimal comma and groups', () => {
        const el = input();
        const m = createMask3(el, { mask: 'decimal', locale: 'tr' });
        typeInto(el, '1234.5');
        expect(el.value).toBe('1.234,5');
        expect(m.unmaskedValue).toBe('1234.5');
        expect(m.typedValue).toBe(1234.5);
    });

    it('pads currency on blur and refuses digits above max', () => {
        const el = input();
        const m = createMask3(el, { mask: 'currency', currency: 'TRY', locale: 'tr', max: 1000 });
        typeInto(el, '12');
        el.dispatchEvent(new FocusEvent('blur'));
        expect(el.value).toBe('₺12,00');
        m.value = '';
        typeInto(el, '10001');
        expect(m.typedValue).toBe(1000);
    });

    it('sets unmaskedValue from storage', () => {
        const el = input();
        const m = createMask3(el, { mask: 'currency', currency: 'EUR', locale: 'de' });
        m.unmaskedValue = '1234.5';
        expect(el.value).toBe('1.234,50\u00a0€');
    });
});

describe('validation', () => {
    it('uses native validity and aria-invalid after blur', () => {
        const el = input();
        const m = createMask3(el, { mask: 'tckn', locale: 'tr' });
        typeInto(el, '1234');
        expect(el.validity.valid).toBe(false);
        expect(el.validationMessage).toBe('Lütfen bu alanı eksiksiz doldurun.');
        expect(el.hasAttribute('aria-invalid')).toBe(false);
        el.dispatchEvent(new FocusEvent('blur'));
        expect(el.getAttribute('aria-invalid')).toBe('true');
        m.value = '10000000146';
        expect(el.validity.valid).toBe(true);
        expect(el.hasAttribute('aria-invalid')).toBe(false);
    });

    it('emits accept, complete and DOM events', () => {
        const el = input();
        const m = createMask3(el, '99');
        const complete = vi.fn();
        const dom = vi.fn();
        m.on('complete', complete);
        el.addEventListener('mask3:accept', dom);
        typeInto(el, '12');
        expect(complete).toHaveBeenCalledWith({ value: '12', unmasked: '12', typed: '12' });
        expect(dom).toHaveBeenCalledTimes(2);
    });

    it('posts the unmasked value through a hidden input', () => {
        const el = input();
        createMask3(el, { mask: 'date', locale: 'tr', hiddenName: 'birthday' });
        typeInto(el, '15122026');
        const hidden = document.querySelector<HTMLInputElement>('input[name="birthday"]')!;
        expect(hidden.value).toBe('2026-12-15');
    });

    it('reuses a server-rendered hidden input', () => {
        document.body.innerHTML = '<form><input id="f"><input type="hidden" name="rows[0][iban]" value="x" data-keep></form>';
        const el = document.getElementById('f') as HTMLInputElement;
        const m = createMask3(el, { mask: 'iban', hiddenName: 'rows[0][iban]' });
        typeInto(el, 'TR33');
        expect(document.querySelectorAll('input[type=hidden]')).toHaveLength(1);
        expect(document.querySelector<HTMLInputElement>('[data-keep]')!.value).toBe('TR33');
        m.destroy();
        expect(document.querySelector('[data-keep]')).not.toBeNull();
    });

    it('starts from a stored value', () => {
        const el = input();
        createMask3(el, { mask: 'date', locale: 'tr', unmaskedValue: '2026-12-15', hiddenName: 'd' });
        expect(el.value).toBe('15.12.2026');
        expect(document.querySelector<HTMLInputElement>('input[name="d"]')!.value).toBe('2026-12-15');
    });

    it('clears incomplete values on blur when asked', () => {
        const el = input();
        createMask3(el, { mask: '999', clearIncomplete: true });
        typeInto(el, '12');
        el.dispatchEvent(new FocusEvent('blur'));
        expect(el.value).toBe('');
    });
});

describe('lifecycle', () => {
    it('sets placeholder and inputmode, restores them on destroy', () => {
        const el = input();
        const m = createMask3(el, '(999) 999');
        expect(el.placeholder).toBe('(___) ___');
        expect(el.inputMode).toBe('numeric');
        m.destroy();
        expect(el.hasAttribute('placeholder')).toBe(false);
        expect(el.hasAttribute('inputmode')).toBe(false);
        typeInto(el, 'abc');
        expect(el.value).toBe('abc');
    });

    it('formats the initial value and replaces a previous instance', () => {
        const el = input('value="5321234567"');
        createMask3(el, '999 999 9999');
        expect(el.value).toBe('532 123 4567');
        const second = createMask3(el, '9999999999');
        expect(Mask3.get(el)).toBe(second);
        expect(el.value).toBe('5321234567');
    });

    it('explains bad options', () => {
        const el = input();
        expect(() => createMask3(el, { mask: '' })).toThrow(/"mask" option is required/);
        expect(() => createMask3('#missing', '999')).toThrow(/no element/);
    });
});
