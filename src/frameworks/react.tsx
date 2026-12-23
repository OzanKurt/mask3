/**
 * React adapter: a `<MaskInput>` component and a `useMask3` hook.
 *
 *   <MaskInput mask="iban" name="iban" onAccept={(s) => setIban(s.unmasked)} />
 *   <MaskInput mask={{ mask: 'currency', currency: 'TRY' }} value={price} unmasked onAccept={(s) => setPrice(s.unmasked)} />
 *
 * The input is uncontrolled for React: mask3 owns its text, `value` changes are pushed in with setValue.
 * Native onChange still fires and already sees the masked text.
 *
 *   const group = useMask3Card({ number, expiry, cvc }, { onChange: (v) => setCard(v) });  (three input refs)
 */
import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, type InputHTMLAttributes, type RefObject } from 'react';
import { card, type CardGroup, type CardOptions } from '../card';
import { Mask3 } from '../core/Mask3';
import type { CheckResult, Mask3Options, MaskInput as MaskValue } from '../types';

const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

type Extra = Omit<Mask3Options, 'mask'>;

export interface MaskInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'defaultValue' | 'placeholder'> {
    mask: MaskValue;
    /** Controller options: locale, eager, validate, hiddenName... */
    options?: Extra;
    /** Text to show; formatted for you. With `unmasked`, a stored value (digits, ISO date, "1234.5"). */
    value?: string;
    defaultValue?: string;
    unmasked?: boolean;
    placeholder?: string;
    onAccept?: (state: CheckResult) => void;
    onComplete?: (state: CheckResult) => void;
}

/** Attach a mask to an input ref; returns the instance ref. Options are compared by JSON, so inline objects are fine. */
export function useMask3(ref: RefObject<HTMLInputElement | null>, mask: MaskValue, options: Extra = {}): RefObject<Mask3 | null> {
    const inst = useRef<Mask3 | null>(null);
    const key = JSON.stringify([mask, options], (_k, v: unknown) => (typeof v === 'function' || v instanceof RegExp ? String(v) : v));
    useIsoLayoutEffect(() => {
        if (!ref.current) return;
        if (inst.current) inst.current.update({ ...options, mask });
        else inst.current = new Mask3(ref.current, { ...options, mask });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key]);
    useEffect(
        () => () => {
            inst.current?.destroy();
            inst.current = null;
        },
        [],
    );
    return inst;
}

/** Bind three input refs into a card group (see `@ozankurt/mask3/card`); rebuilt when brands or locale change. */
export function useMask3Card(
    refs: { number: RefObject<HTMLInputElement | null>; expiry: RefObject<HTMLInputElement | null>; cvc: RefObject<HTMLInputElement | null> },
    options: Omit<CardOptions, 'number' | 'expiry' | 'cvc'> = {},
): RefObject<CardGroup | null> {
    const group = useRef<CardGroup | null>(null);
    const opts = useRef(options);
    opts.current = options;
    useIsoLayoutEffect(() => {
        const [number, expiry, cvc] = [refs.number.current, refs.expiry.current, refs.cvc.current];
        if (!number || !expiry || !cvc) return;
        const g = card({ ...opts.current, number, expiry, cvc, onChange: (v) => opts.current.onChange?.(v) });
        group.current = g;
        return () => {
            g.destroy();
            group.current = null;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [JSON.stringify([options.brands, options.locale])]);
    return group;
}

export const MaskInput = forwardRef<Mask3 | null, MaskInputProps>(function MaskInput({ mask, options, value, defaultValue, unmasked, onAccept, onComplete, ...rest }, ref) {
    const el = useRef<HTMLInputElement | null>(null);
    const inst = useMask3(el, mask, options);
    const cbs = useRef({ onAccept, onComplete });
    cbs.current = { onAccept, onComplete };
    useImperativeHandle(ref, () => inst.current!, [inst.current]);

    useIsoLayoutEffect(() => {
        const m = inst.current;
        if (!m) return;
        if (defaultValue !== undefined && value === undefined) {
            if (unmasked) m.unmaskedValue = defaultValue;
            else m.value = defaultValue;
        }
        const offs = [m.on('accept', () => cbs.current.onAccept?.(m.state)), m.on('complete', () => cbs.current.onComplete?.(m.state))];
        return () => offs.forEach((off) => off());
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [inst.current]);

    useIsoLayoutEffect(() => {
        const m = inst.current;
        if (!m || value === undefined) return;
        // Our own onAccept round-trip comes back equal and changes nothing.
        if (unmasked ? m.unmaskedValue !== value : m.value !== value) {
            if (unmasked) m.unmaskedValue = value;
            else m.value = value;
        }
    }, [value, unmasked, inst.current]);

    return <input ref={el} {...rest} />;
});

export default MaskInput;
