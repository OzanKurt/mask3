import { afterEach, describe, expect, it, vi } from 'vitest';
import { card, type CardValue } from '../src/card';
import { autoMask } from '../src/auto';
import { backspace, caret, paste, typeInto } from './helpers';

const VISA = '4242424242424242';
const MC = '5555555555554444';
const AMEX = '378282246310005';

function setup(html = '') {
    document.body.innerHTML = `<form><input id="cc" name="cc"><input id="exp" name="exp" ${html}><input id="cvc" name="cvc"></form>`;
    const [number, expiry, cvc] = ['cc', 'exp', 'cvc'].map((id) => document.getElementById(id) as HTMLInputElement) as [HTMLInputElement, HTMLInputElement, HTMLInputElement];
    return { number, expiry, cvc, group: card({ number, expiry, cvc, locale: 'en' }) };
}

// jsdom does not fire formdata when a FormData is built, so do what the browser does on submit.
function posted(form: HTMLFormElement): FormData {
    const formData = new FormData(form);
    form.dispatchEvent(Object.assign(new Event('formdata'), { formData }));
    return formData;
}

const icon = (el: HTMLInputElement): string => decodeURIComponent(el.style.getPropertyValue('--mask3-card-icon'));

afterEach(() => {
    document.body.innerHTML = '';
});

describe('card group', () => {
    it('shows the brand badge and announces the brand', () => {
        const { number, group } = setup();
        expect(number.classList.contains('mask3-card-icon')).toBe(true);
        expect(icon(number)).toContain('<rect x=".75"');
        const live = document.getElementById(number.getAttribute('aria-describedby')!)!;
        expect(live.getAttribute('aria-live')).toBe('polite');
        expect(live.textContent).toBe('');
        const brands = vi.fn();
        group.on('brand', brands);

        typeInto(number, '42');
        expect(group.brand).toBe('visa');
        expect(icon(number)).toContain('>VISA<');
        expect(live.textContent).toBe('Card brand: Visa');
        typeInto(number, '42');
        expect(brands).toHaveBeenCalledTimes(1);

        group.number.value = MC;
        expect(group.brand).toBe('mastercard');
        expect(icon(number)).toContain('>MC<');
        expect(icon(number)).not.toContain('<circle');
        group.number.value = AMEX;
        expect(group.brand).toBe('amex');
        expect(icon(number)).toContain('>AMEX<');
        group.number.value = '';
        expect(group.brand).toBeNull();
        expect(icon(number)).toContain('<rect x=".75"');
        expect(live.textContent).toBe('');
        expect(brands.mock.calls.map((c) => c[0])).toEqual(['visa', 'mastercard', 'amex', null]);
    });

    it('announces in the page language', () => {
        document.body.innerHTML = '<input id="a"><input id="b"><input id="c">';
        const g = card({ number: '#a', expiry: '#b', cvc: '#c', locale: 'tr' });
        g.number.value = VISA;
        expect(document.querySelector('[aria-live]')!.textContent).toBe('Kart markası: Visa');
    });

    it('makes the security code 4 digits for Amex and 3 for other brands', () => {
        const { cvc, group } = setup();
        expect(icon(cvc)).toContain('>123<');
        group.number.value = AMEX;
        expect(icon(cvc)).toContain('>1234<');
        typeInto(cvc, '123');
        expect(group.cvc.isComplete()).toBe(false);
        typeInto(cvc, '4');
        expect(group.cvc.isComplete()).toBe(true);
        expect(group.cvc.value).toBe('1234');
        group.number.value = VISA;
        expect(group.cvc.value).toBe('123');
        expect(group.cvc.isComplete()).toBe(true);
        expect(icon(cvc)).toContain('>123<');
        expect(cvc.getAttribute('autocomplete')).toBe('cc-csc');
    });

    it('moves on to the next field when the user completes one', () => {
        const { number, expiry, cvc } = setup();
        typeInto(number, VISA);
        expect(document.activeElement).toBe(expiry);
        typeInto(expiry, '1230');
        expect(expiry.value).toBe('12 / 30');
        expect(document.activeElement).toBe(cvc);
    });

    it('does not move on for code changes, invalid values or an invalid paste', () => {
        const { number, expiry, group: g } = setup();
        number.focus();
        g.number.value = VISA;
        expect(document.activeElement).toBe(number);
        g.number.value = '';
        typeInto(number, '4242424242424241'); // fails Luhn
        expect(document.activeElement).toBe(number);
        g.number.value = '';
        paste(number, '4242 4242 4242 4241');
        expect(document.activeElement).toBe(number);
        g.number.value = '';
        paste(number, '4242 4242 4242 4242');
        expect(document.activeElement).toBe(expiry);
        typeInto(expiry, '0124'); // expired
        expect(document.activeElement).toBe(expiry);
    });

    it('moves on from the number only at the brand\'s longest length', () => {
        const { number, expiry, group } = setup();
        typeInto(number, '6212345678901232'); // UnionPay, Luhn-valid at 16, may have 19
        expect(group.brand).toBe('unionpay');
        expect(group.number.isValid()).toBe(true);
        expect(document.activeElement).toBe(number);
        group.number.value = '';
        typeInto(number, AMEX);
        expect(document.activeElement).toBe(expiry);
    });

    it('moves on when a valid number is pasted over another valid number', () => {
        const { number, expiry } = setup();
        typeInto(number, '6212345678901232'); // UnionPay, valid, stays: it may have 19 digits
        expect(document.activeElement).toBe(number);
        number.setSelectionRange(0, number.value.length);
        paste(number, VISA);
        expect(document.activeElement).toBe(expiry);
    });

    it('does not move on when a digit in the middle is corrected', () => {
        const { number, group } = setup();
        group.number.value = '4243424242424242'; // one wrong digit, fails Luhn
        caret(number, 4);
        backspace(number);
        typeInto(number, '2');
        expect(group.number.isValid()).toBe(true);
        expect(number.selectionStart).toBe(5); // after the eager space, still mid-value
        expect(document.activeElement).toBe(number);
    });

    it('turns a four-digit year from paste or autofill into two digits', () => {
        const { expiry, cvc, group } = setup();
        paste(expiry, '12/2030');
        expect(expiry.value).toBe('12 / 30');
        expect(group.expiry.unmaskedValue).toBe('2030-12');
        expect(document.activeElement).toBe(cvc);
        group.expiry.value = '';
        expiry.value = '1 / 2031'; // autofill writes the value and fires input
        expiry.dispatchEvent(new Event('input', { bubbles: true }));
        expect(expiry.value).toBe('01 / 31');
        group.expiry.value = '';
        paste(expiry, '122030');
        expect(group.expiry.unmaskedValue).toBe('2030-12');
        expect(posted(expiry.form!).get('exp')).toBe('12/30');
    });

    it('fires change once when a brand change shortens the code', () => {
        const { group } = setup();
        group.number.value = AMEX;
        group.cvc.value = '1234';
        const change = vi.fn();
        group.on('change', change);
        group.number.value = VISA;
        expect(change).toHaveBeenCalledTimes(1);
        expect(change.mock.calls[0]![0]).toMatchObject({ brand: 'visa', cvc: '123' });
    });

    it('ignores held Backspace and a second card() on the same inputs replaces the first', () => {
        const { number, expiry, cvc } = setup();
        cvc.focus();
        cvc.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', repeat: true, bubbles: true, cancelable: true }));
        expect(document.activeElement).toBe(cvc);
        const first = card({ number, expiry, cvc });
        const second = card({ number, expiry, cvc });
        expect(document.querySelectorAll('[aria-live]')).toHaveLength(1);
        first.destroy(); // late destroy of a replaced group leaves the live one intact
        expect(number.getAttribute('aria-describedby')).toContain(document.querySelector('[aria-live]')!.id);
        expect(number.style.length).toBeGreaterThan(0);
        second.destroy();
    });

    it('keeps the live region outside an input group', () => {
        document.body.innerHTML = '<div class="input-group"><input id="a"><span class="input-group-text">x</span></div><input id="b"><input id="c">';
        card({ number: '#a', expiry: '#b', cvc: '#c' });
        expect(document.querySelector('.input-group')!.nextElementSibling!.getAttribute('aria-live')).toBe('polite');
    });

    it('stays complete after deleting a 17th digit', () => {
        const { number, group } = setup();
        typeInto(number, VISA.slice(0, 15));
        number.focus();
        typeInto(number, '24');
        backspace(number);
        expect(group.number.value).toBe('4242 4242 4242 4242');
        expect(group.number.isComplete()).toBe(true);
        expect(group.number.isValid()).toBe(true);
    });

    it('goes back to the end of the previous field on Backspace in an empty one', () => {
        const { number, expiry, cvc, group } = setup();
        group.number.value = VISA;
        group.expiry.value = '1230';
        cvc.focus();
        cvc.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true }));
        expect(document.activeElement).toBe(expiry);
        expect(expiry.selectionStart).toBe(expiry.value.length);
        backspace(expiry, 4);
        expect(expiry.value).toBe('');
        expiry.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true }));
        expect(document.activeElement).toBe(number);
        // Not when the field has text.
        number.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true }));
        expect(document.activeElement).toBe(number);
    });

    it('reports one group state with change and complete events', () => {
        const { number, expiry, cvc, group } = setup();
        const changes: CardValue[] = [];
        const complete = vi.fn();
        group.on('change', (v) => changes.push(v));
        const off = group.on('complete', complete);
        const dom = vi.fn();
        number.addEventListener('mask3:card-complete', dom);

        typeInto(number, VISA);
        typeInto(expiry, '1230');
        expect(group.valid).toBe(false);
        expect(group.complete).toBe(false);
        typeInto(cvc, '12');
        expect(complete).not.toHaveBeenCalled();
        typeInto(cvc, '3');
        expect(group.valid).toBe(true);
        expect(group.complete).toBe(true);
        expect(complete).toHaveBeenCalledTimes(1);
        expect(dom).toHaveBeenCalledTimes(1);
        const value = { number: VISA, brand: 'visa', expMonth: 12, expYear: 2030, cvc: '123' };
        expect(complete).toHaveBeenCalledWith(value);
        expect(group.value).toEqual(value);
        expect(changes.at(-1)).toEqual(value);
        expect(changes.length).toBeGreaterThanOrEqual(VISA.length + 4 + 3);

        // Native validity stays per input.
        group.expiry.value = '0124';
        expect(group.valid).toBe(false);
        expect(expiry.validity.valid).toBe(false);
        expect(number.validity.valid).toBe(true);
        off();
        group.expiry.value = '1230';
        expect(complete).toHaveBeenCalledTimes(1);
    });

    it('calls onChange', () => {
        document.body.innerHTML = '<input id="a"><input id="b"><input id="c">';
        const onChange = vi.fn();
        const g = card({ number: '#a', expiry: '#b', cvc: '#c', onChange });
        g.cvc.value = '12';
        expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ cvc: '12', number: '' }));
    });

    it('shows expiry as MM / YY and posts what the expiry preset posts', () => {
        const { expiry, group } = setup();
        expect(expiry.getAttribute('placeholder')).toBe('MM / YY');
        expect(expiry.getAttribute('autocomplete')).toBe('cc-exp');
        typeInto(expiry, '0331');
        expect(expiry.value).toBe('03 / 31');
        expect(group.expiry.unmaskedValue).toBe('2031-03');
        expect(posted(expiry.form!).get('exp')).toBe('03/31');
        // The server sends back "03/31" through old(): it is shown with spaces again.
        group.expiry.value = '03/31';
        expect(expiry.value).toBe('03 / 31');
    });

    it('keeps a placeholder the page set', () => {
        const { expiry, group } = setup('placeholder="AA / YY"');
        expect(expiry.getAttribute('placeholder')).toBe('AA / YY');
        group.destroy();
        expect(expiry.getAttribute('placeholder')).toBe('AA / YY');
    });

    it('destroy removes icons, listeners and what it added', () => {
        document.body.innerHTML = '<form><input id="cc" aria-describedby="hint"><input id="exp" name="exp"><input id="cvc"></form>';
        const number = document.getElementById('cc') as HTMLInputElement;
        const expiry = document.getElementById('exp') as HTMLInputElement;
        const cvc = document.getElementById('cvc') as HTMLInputElement;
        const g = card({ number, expiry, cvc });
        const change = vi.fn();
        g.on('change', change);
        g.number.value = VISA;
        g.destroy();
        for (const el of [number, cvc]) {
            expect(el.hasAttribute('class')).toBe(false);
            expect(el.hasAttribute('style')).toBe(false);
        }
        expect(document.querySelector('[aria-live]')).toBeNull();
        expect(number.getAttribute('aria-describedby')).toBe('hint');
        for (const el of [number, expiry, cvc]) {
            expect(el.hasAttribute('placeholder')).toBe(false);
            expect(el.hasAttribute('autocomplete')).toBe(false);
            expect(el.hasAttribute('inputmode')).toBe(false);
        }
        change.mockClear();
        number.focus();
        typeInto(expiry, '1230');
        expect(expiry.value).toBe('1230');
        expect(change).not.toHaveBeenCalled();
        expiry.value = '';
        expiry.focus();
        expiry.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true }));
        expect(document.activeElement).toBe(expiry);
        expiry.value = '12 / 30';
        expect(posted(expiry.form!).get('exp')).toBe('12 / 30');
    });

    it('limits brands', () => {
        document.body.innerHTML = '<input id="a"><input id="b"><input id="c">';
        const g = card({ number: '#a', expiry: '#b', cvc: '#c', brands: ['visa'] });
        g.number.value = MC;
        expect(g.number.error).toBe('invalid');
        expect(g.valid).toBe(false);
    });

    it('sets itself up from data attributes', async () => {
        document.body.innerHTML = `<div data-mask3-card data-mask3-card-brands="visa, mastercard" data-mask3-card-locale="de">
            <input data-mask3-card="number"><input data-mask3-card="expiry"><input data-mask3-card="cvc"></div>`;
        const stop = autoMask();
        const [number, expiry] = Array.from(document.querySelectorAll('input'));
        await vi.waitFor(() => expect(number!.classList.contains('mask3-card-icon')).toBe(true));
        const events = vi.fn();
        number!.addEventListener('mask3:card-change', events);
        typeInto(number!, AMEX);
        expect(number!.validity.valid).toBe(false);
        expect(events).toHaveBeenCalled();
        expect(expiry!.getAttribute('placeholder')).toBe('MM / YY');
        expect(document.querySelector('[aria-live]')!.textContent).toBe('Kartenmarke: American Express');
        stop();
    });

    it('builds a data-attribute group once its last input arrives', async () => {
        document.body.innerHTML = '<div data-mask3-card><input data-mask3-card="number"><input data-mask3-card="expiry"></div>';
        const stop = autoMask();
        const cvc = document.createElement('input');
        cvc.dataset.mask3Card = 'cvc';
        document.querySelector('div')!.append(cvc);
        await vi.waitFor(() => expect(cvc.classList.contains('mask3-card-icon')).toBe(true));
        stop();
    });
});
