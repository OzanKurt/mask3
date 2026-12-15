import { afterEach, describe, expect, it } from 'vitest';
import { Mask3, createMask3 } from '../src';
import { autoMask } from '../src/auto';
import { validateForm } from '../src/form';
import { maskSelect3 } from '../src/select3';
import { tel3Field } from '../src/tel3';
import { typeInto } from './helpers';

afterEach(() => {
    document.body.innerHTML = '';
});

const submit = (form: HTMLFormElement): boolean => form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));

describe('validateForm', () => {
    it('blocks an invalid submit, shows messages and focuses the first error', () => {
        document.body.innerHTML = `<form id="f"><input id="name" required><input id="iban"></form>`;
        const form = document.getElementById('f') as HTMLFormElement;
        createMask3('#iban', { mask: 'iban', locale: 'tr' });
        typeInto(document.getElementById('iban') as HTMLInputElement, 'TR33');
        let reached = false;
        form.addEventListener('submit', () => (reached = true));
        validateForm(form, { invalidClass: 'is-invalid', feedbackClass: 'invalid-feedback d-block', locale: 'tr' });
        expect(submit(form)).toBe(false);
        expect(reached).toBe(false);
        expect(document.getElementById('name-error')!.textContent).toBe('Bu alan zorunludur.');
        expect(document.getElementById('iban-error')!.textContent).toBe('Lütfen bu alanı eksiksiz doldurun.');
        expect(document.getElementById('name')!.classList.contains('is-invalid')).toBe(true);
        expect(document.getElementById('name')!.getAttribute('aria-describedby')).toBe('name-error');
        expect(document.activeElement!.id).toBe('name');
    });

    it('clears errors as fields become valid and lets a valid submit through', () => {
        document.body.innerHTML = `<form id="f"><input id="t"></form>`;
        const form = document.getElementById('f') as HTMLFormElement;
        const el = document.getElementById('t') as HTMLInputElement;
        createMask3(el, { mask: 'tckn', locale: 'tr' });
        validateForm(form);
        typeInto(el, '1000000014');
        expect(submit(form)).toBe(false);
        expect(document.getElementById('t-error')).not.toBeNull();
        typeInto(el, '6');
        expect(document.getElementById('t-error')).toBeNull();
        expect(el.hasAttribute('aria-invalid')).toBe(false);
        expect(submit(form)).toBe(true);
    });

    it('validates tel3 fields through tel3Field', () => {
        document.body.innerHTML = `<form id="f"><div class="tel3"><input id="phone" required></div></form>`;
        const input = document.getElementById('phone') as HTMLInputElement;
        let valid: boolean | null = false;
        const v = validateForm('#f', { fields: [tel3Field({ input, isValid: () => valid }, { locale: 'en' })] });
        expect(v.errors()).toEqual([{ el: input, message: 'This field is required.' }]);
        input.value = '123';
        expect(v.errors()[0]!.message).toBe('Enter a valid phone number.');
        expect(v.validate()).toBe(false);
        expect(input.closest('.tel3')!.nextElementSibling!.id).toBe('phone-error');
        valid = true;
        input.dispatchEvent(new CustomEvent('tel3:validate'));
        expect(document.getElementById('phone-error')).toBeNull();
    });
});

describe('select3', () => {
    it('masks the tag input and refuses tags that do not pass', () => {
        document.body.innerHTML = `<input id="s">`;
        const s3 = { search: document.getElementById('s') as HTMLInputElement, config: { createFilter: (_t: string) => true } };
        const { destroy } = maskSelect3(s3, 'plate-tr');
        typeInto(s3.search, '34abc123');
        expect(s3.search.value).toBe('34 ABC 123');
        expect(s3.config.createFilter('34 ABC 123')).toBe(true);
        expect(s3.config.createFilter('34 AB')).toBe(false);
        destroy();
        expect(s3.config.createFilter('34 AB')).toBe(true);
    });
});

describe('auto', () => {
    it('masks data-mask inputs, also ones added later, with data options', async () => {
        document.body.innerHTML = `<input id="a" data-mask="(999) 999">`;
        const stop = autoMask(document);
        expect(Mask3.get(document.getElementById('a'))).toBeDefined();
        document.body.insertAdjacentHTML('beforeend', `<input id="b" data-mask="currency" data-mask-currency="TRY" data-mask-locale="tr" data-mask-hidden-name="price">`);
        await Promise.resolve();
        const b = document.getElementById('b') as HTMLInputElement;
        expect(Mask3.get(b)).toBeDefined();
        typeInto(b, '1234');
        expect(b.value).toBe('₺1.234');
        expect(document.querySelector<HTMLInputElement>('input[name=price]')!.value).toBe('1234');
        stop();
    });
});
