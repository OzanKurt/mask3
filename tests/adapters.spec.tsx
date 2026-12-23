import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { createApp, h, nextTick, ref } from 'vue';
import $ from 'jquery';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Mask3 } from '../src';
import { useRef } from 'react';
import { MaskInput, useMask3Card } from '../src/frameworks/react';
import { Mask3Input, useMask3Card as useVueCard, vMask3 } from '../src/frameworks/vue';
import { mask3 } from '../src/frameworks/svelte';
import { install } from '../src/frameworks/jquery';
import { typeInto } from './helpers';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
    document.body.innerHTML = '';
});

describe('react', () => {
    it('formats, reports state and accepts outside values', async () => {
        const host = document.createElement('div');
        document.body.append(host);
        const root = createRoot(host);
        const onAccept = vi.fn();
        await act(async () => root.render(<MaskInput mask="date" options={{ locale: 'tr' }} unmasked value="2026-12-15" onAccept={onAccept} />));
        const el = host.querySelector('input')!;
        expect(el.value).toBe('15.12.2026');
        await act(async () => root.render(<MaskInput mask="date" options={{ locale: 'tr' }} unmasked value="2027-01-02" onAccept={onAccept} />));
        expect(el.value).toBe('02.01.2027');
        el.value = '';
        typeInto(el, '01022028');
        expect(onAccept.mock.lastCall![0]).toMatchObject({ unmasked: '2028-02-01', complete: true });
        await act(async () => root.unmount());
        expect(Mask3.get(el)).toBeUndefined();
    });
});

describe('vue', () => {
    it('directive and v-model component', async () => {
        const host = document.createElement('div');
        document.body.append(host);
        const model = ref('1234.5');
        const app = createApp({
            setup: () => () => [
                h('input', { id: 'd', 'data-x': 1, ...{} }, []),
                h(Mask3Input, { id: 'c', mask: 'decimal', options: { locale: 'tr' }, unmasked: true, modelValue: model.value, 'onUpdate:modelValue': (v: string) => (model.value = v) }),
            ],
        });
        app.directive('mask3', vMask3);
        app.mount(host);
        await nextTick();
        const c = host.querySelector<HTMLInputElement>('#c')!;
        expect(c.value).toBe('1.234,5');
        typeInto(c, '6');
        expect(model.value).toBe('1234.56');
        model.value = '7';
        await nextTick();
        expect(c.value).toBe('7');
        app.unmount();
    });
});

describe('card group adapters', () => {
    it('react useMask3Card', async () => {
        const host = document.createElement('div');
        document.body.append(host);
        const root = createRoot(host);
        const onChange = vi.fn();
        let group: ReturnType<typeof useMask3Card> | undefined;
        function Form() {
            const number = useRef<HTMLInputElement>(null);
            const expiry = useRef<HTMLInputElement>(null);
            const cvc = useRef<HTMLInputElement>(null);
            group = useMask3Card({ number, expiry, cvc }, { onChange });
            return (
                <>
                    <input ref={number} />
                    <input ref={expiry} />
                    <input ref={cvc} />
                </>
            );
        }
        await act(async () => root.render(<Form />));
        const [number, expiry] = Array.from(host.querySelectorAll('input'));
        typeInto(number!, '4242424242424242');
        expect(group!.current!.brand).toBe('visa');
        expect(document.activeElement).toBe(expiry);
        expect(onChange.mock.lastCall![0]).toMatchObject({ number: '4242424242424242', brand: 'visa' });
        await act(async () => root.unmount());
        expect(Mask3.get(number!)).toBeUndefined();
    });

    it('vue useMask3Card', async () => {
        const host = document.createElement('div');
        document.body.append(host);
        let state: ReturnType<typeof useVueCard> | undefined;
        const app = createApp({
            setup() {
                const number = ref<HTMLInputElement | null>(null);
                const expiry = ref<HTMLInputElement | null>(null);
                const cvc = ref<HTMLInputElement | null>(null);
                state = useVueCard(number, expiry, cvc);
                return () => [h('input', { ref: number }), h('input', { ref: expiry }), h('input', { ref: cvc })];
            },
        });
        app.mount(host);
        await nextTick();
        const [number, expiry, cvc] = Array.from(host.querySelectorAll('input'));
        typeInto(number!, '378282246310005');
        typeInto(expiry!, '1230');
        typeInto(cvc!, '1234');
        expect(state!.value.value).toEqual({ number: '378282246310005', brand: 'amex', expMonth: 12, expYear: 2030, cvc: '1234' });
        expect(state!.valid.value).toBe(true);
        app.unmount();
        expect(Mask3.get(number!)).toBeUndefined();
    });
});

describe('svelte action', () => {
    it('creates, updates and destroys', () => {
        const el = document.createElement('input');
        document.body.append(el);
        const onAccept = vi.fn();
        const action = mask3(el, { mask: '999-999', value: '123456', onAccept });
        expect(el.value).toBe('123-456');
        action.update({ mask: '99 99', value: '1234', onAccept });
        expect(el.value).toBe('12 34');
        action.destroy();
        expect(Mask3.get(el)).toBeUndefined();
    });
});

describe('jquery', () => {
    it('plugin with getters and methods', () => {
        install($ as never);
        document.body.innerHTML = '<input id="j">';
        const $el = $('#j') as unknown as { mask3: (...a: unknown[]) => unknown };
        $el.mask3({ mask: 'card' });
        typeInto(document.getElementById('j') as HTMLInputElement, '4111111111111111');
        expect($el.mask3('value')).toBe('4111 1111 1111 1111');
        expect($el.mask3('meta')).toEqual({ brand: 'visa' });
        expect($el.mask3('isValid')).toBe(true);
        $el.mask3('unmaskedValue', '5500000000000004');
        expect($el.mask3('value')).toBe('5500 0000 0000 0004');
        expect(() => ($('<input>') as unknown as { mask3: (a: string) => unknown }).mask3('value')).toThrow(/without a mask/);
    });
});
