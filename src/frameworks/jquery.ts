/**
 * jQuery plugin. Installs itself on `window.jQuery` when present; otherwise call `install($)`.
 *
 *   $('#iban').mask3('iban');
 *   $('#price').mask3({ mask: 'currency', currency: 'TRY' });
 *   $('#iban').mask3('unmaskedValue');   // getters: first element's value
 *   $('#iban').mask3('instance');
 *   $('#iban').mask3('destroy');
 */
import { Mask3, normalizeOptions } from '../core/Mask3';
import type { Mask3Options, MaskInput } from '../types';

interface JQueryLike {
    fn: object;
}
interface JQueryCollection extends ArrayLike<HTMLElement> {
    each(fn: (this: HTMLElement, i: number, el: HTMLElement) => void): JQueryCollection;
}

const GETTERS = ['value', 'unmaskedValue', 'typedValue', 'meta', 'error', 'message', 'state'];
const METHODS = ['isValid', 'isComplete', 'validate', 'describe', 'destroy', 'update'];

export function install($: JQueryLike): void {
    ($.fn as Record<string, unknown>).mask3 = function (this: JQueryCollection, arg: Mask3Options | MaskInput | string, ...args: unknown[]): unknown {
        const els = Array.from(this);
        if (typeof arg === 'string' && (arg === 'instance' || GETTERS.includes(arg) || METHODS.includes(arg))) {
            if (arg === 'instance') return els[0] ? Mask3.get(els[0]) : undefined;
            const insts = els.map((el) => Mask3.get(el));
            if (insts.some((m) => !m)) throw new Error(`mask3: "${arg}" called on an element without a mask; call .mask3(options) first.`);
            if (GETTERS.includes(arg)) {
                if (args.length) {
                    insts.forEach((m) => ((m as unknown as Record<string, unknown>)[arg] = args[0]));
                    return this;
                }
                return (insts[0] as unknown as Record<string, unknown>)[arg];
            }
            let result: unknown;
            insts.forEach((m, i) => {
                const r = (m as unknown as Record<string, (...a: unknown[]) => unknown>)[arg]!(...args);
                if (i === 0) result = r;
            });
            return result === undefined ? this : result;
        }
        const opts = normalizeOptions(arg as Mask3Options | MaskInput);
        return this.each(function () {
            if (this instanceof HTMLInputElement || this instanceof HTMLTextAreaElement) new Mask3(this, opts);
        });
    };
}

const g = typeof window !== 'undefined' ? (window as unknown as { jQuery?: JQueryLike }) : undefined;
if (g?.jQuery) install(g.jQuery);

export default install;
