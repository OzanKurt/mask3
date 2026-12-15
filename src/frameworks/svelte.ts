/**
 * Svelte action (Svelte 3, 4 and 5); plain function, no compiler needed.
 *
 *   <input use:mask3={{ mask: 'iban', value: iban, onAccept: (s) => (iban = s.unmasked), unmasked: true }} />
 */
import { Mask3 } from '../core/Mask3';
import type { CheckResult, Mask3Options } from '../types';

export interface Mask3ActionParams extends Mask3Options {
    /** Controlled value; with `unmasked`, a stored value. */
    value?: string;
    unmasked?: boolean;
    onAccept?: (state: CheckResult) => void;
    onComplete?: (state: CheckResult) => void;
    onReady?: (instance: Mask3) => void;
}

export function mask3(node: HTMLInputElement, params: Mask3ActionParams): { update(p: Mask3ActionParams): void; destroy(): void } {
    const split = (p: Mask3ActionParams): Mask3Options => {
        const { value: _v, unmasked: _u, onAccept: _a, onComplete: _c, onReady: _r, ...opts } = p;
        return opts;
    };
    let current = params;
    let key = JSON.stringify(split(params));
    const m = new Mask3(node, split(params));
    const push = (p: Mask3ActionParams): void => {
        if (p.value === undefined) return;
        if (p.unmasked ? p.value !== m.unmaskedValue : p.value !== m.value) {
            if (p.unmasked) m.unmaskedValue = p.value;
            else m.value = p.value;
        }
    };
    push(params);
    m.on('accept', () => current.onAccept?.(m.state));
    m.on('complete', () => current.onComplete?.(m.state));
    params.onReady?.(m);
    return {
        update(p) {
            current = p;
            const k = JSON.stringify(split(p));
            if (k !== key) {
                key = k;
                m.update(split(p));
            }
            push(p);
        },
        destroy: () => m.destroy(),
    };
}

export default mask3;
