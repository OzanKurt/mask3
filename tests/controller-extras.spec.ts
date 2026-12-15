import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMask3 } from '../src';
import { backspace, caret, paste, typeInto } from './helpers';

const input = (attrs = ''): HTMLInputElement => {
    document.body.innerHTML = `<form><input id="f" name="f" ${attrs}><input id="other"></form>`;
    return document.getElementById('f') as HTMLInputElement;
};
const key = (el: HTMLElement, k: string, o: KeyboardEventInit = {}): void => {
    el.dispatchEvent(new KeyboardEvent('keydown', { key: k, cancelable: true, bubbles: true, ...o }));
};

afterEach(() => {
    document.body.innerHTML = '';
    vi.useRealTimers();
});

describe('showMask', () => {
    it('always shows the template and edits ignore it', () => {
        const el = input();
        const m = createMask3(el, { mask: '(999) 999', showMask: 'always' });
        expect(el.value).toBe('(___) ___');
        typeInto(el, '53');
        expect(el.value).toBe('(53_) ___');
        expect(el.selectionStart).toBe(3);
        expect(m.value).toBe('(53');
        typeInto(el, '2');
        expect(el.value).toBe('(532) ___');
        backspace(el, 2);
        expect([el.value, m.value]).toEqual(['(5__) ___', '(5']);
    });

    it('focus mode shows the template only while focused', () => {
        const el = input();
        createMask3(el, { mask: '99/99', showMask: 'focus' });
        expect(el.value).toBe('');
        typeInto(el, '1');
        expect(el.value).toBe('1_/__');
        (document.getElementById('other') as HTMLInputElement).focus();
        el.dispatchEvent(new Event('blur'));
        expect(el.value).toBe('1');
    });

    it('keeps required working and posts the value without the template', () => {
        const el = input('required');
        const m = createMask3(el, { mask: '999', showMask: 'always' });
        expect(el.validity.valid).toBe(false);
        typeInto(el, '12');
        expect(el.value).toBe('12_');
        m.destroy();
        expect(el.value).toBe('12');
    });
});

describe('overwrite', () => {
    it('replaces digits in the middle for dates', () => {
        const el = input();
        createMask3(el, { mask: 'date', locale: 'tr' });
        typeInto(el, '15032026');
        caret(el, 0);
        typeInto(el, '2');
        expect(el.value).toBe('25.03.2026');
        expect(el.selectionStart).toBe(1);
    });

    it('shifts by default for patterns', () => {
        const el = input();
        createMask3(el, '9999');
        typeInto(el, '123');
        caret(el, 0);
        typeInto(el, '9');
        expect(el.value).toBe('9123');
    });
});

describe('history', () => {
    it('undoes and redoes with ctrl+z / ctrl+y', () => {
        const el = input();
        createMask3(el, '999-999');
        typeInto(el, '1234');
        key(el, 'z', { ctrlKey: true });
        expect(el.value).toBe('123-');
        key(el, 'z', { ctrlKey: true });
        expect(el.value).toBe('12');
        key(el, 'y', { ctrlKey: true });
        expect(el.value).toBe('123-');
        typeInto(el, '9');
        key(el, 'y', { ctrlKey: true });
        expect(el.value).toBe('123-9');
    });
});

describe('numbers', () => {
    it('steps with arrow keys inside the bounds', () => {
        const el = input();
        const m = createMask3(el, { mask: 'decimal', locale: 'tr', max: 10, step: 0.5 });
        key(el, 'ArrowUp');
        expect(m.unmaskedValue).toBe('0.5');
        typeInto(el, '');
        m.unmaskedValue = '9.8';
        key(el, 'ArrowUp');
        expect([el.value, m.typedValue]).toEqual(['10', 10]);
        key(el, 'ArrowDown');
        expect(el.value).toBe('9,5');
    });

    it('understands pasted numbers in any common format', () => {
        const cases: Array<[string, string, string]> = [
            ['1,234.56', 'tr', '1234.56'],
            ['1.234,56', 'tr', '1234.56'],
            ['1.234', 'tr', '1234'],
            ['1234.5', 'tr', '1234.5'],
            ['1,234', 'en', '1234'],
            ['$ 1,234.50', 'en', '1234.50'],
        ];
        for (const [text, locale, expected] of cases) {
            const el = input();
            const m = createMask3(el, { mask: 'decimal', locale });
            paste(el, text);
            expect([text, m.unmaskedValue]).toEqual([text, expected]);
        }
    });
});

describe('hints and feedback', () => {
    it('sets autocomplete for card fields and restores it', () => {
        const el = input();
        const m = createMask3(el, 'card');
        expect(el.getAttribute('autocomplete')).toBe('cc-number');
        m.update({ mask: 'expiry' });
        expect(el.getAttribute('autocomplete')).toBe('cc-exp');
        m.destroy();
        expect(el.hasAttribute('autocomplete')).toBe(false);
        const own = input('autocomplete="off"');
        createMask3(own, 'cvc');
        expect(own.getAttribute('autocomplete')).toBe('off');
    });

    it('flags rejected characters briefly and sends meta with accept', () => {
        vi.useFakeTimers();
        const el = input();
        const m = createMask3(el, 'card');
        const metas: unknown[] = [];
        m.on('accept', (s) => metas.push(s.meta));
        typeInto(el, '4');
        expect(metas.at(-1)).toEqual({ brand: 'visa' });
        typeInto(el, 'x');
        expect(el.hasAttribute('data-mask3-reject')).toBe(true);
        vi.advanceTimersByTime(300);
        expect(el.hasAttribute('data-mask3-reject')).toBe(false);
    });
});
