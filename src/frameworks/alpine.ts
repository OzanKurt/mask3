/**
 * Alpine.js plugin: `x-mask3` directive and `$mask3` magic.
 *
 *   Alpine.plugin(mask3Plugin)
 *   <input x-mask3="'iban'" x-model="iban">                 (x-model gets the masked text)
 *   <input x-mask3="{ mask: 'currency', currency: 'TRY' }" x-mask3:model="price">  (price gets "1234.5")
 *   <span x-text="$mask3($refs.iban)?.message"></span>
 *
 * mask3 formats in a capture listener, so x-model always reads the formatted text.
 */
import { Mask3, normalizeOptions } from '../core/Mask3';
import type { Mask3Options, MaskInput } from '../types';

interface AlpineUtils {
    evaluate: (expression: string) => unknown;
    evaluateLater: (expression: string) => (cb: (v: unknown) => void) => void;
    effect: (fn: () => void) => void;
    cleanup: (fn: () => void) => void;
}
interface AlpineLike {
    directive(name: string, cb: (el: Element, d: { expression: string; value: string; modifiers: string[] }, u: AlpineUtils) => void): void;
    magic(name: string, cb: (el: Element) => unknown): void;
}

export const mask3Plugin = (Alpine: AlpineLike): void => {
    Alpine.directive('mask3', (el, { expression, value }, { evaluate, evaluateLater, effect, cleanup }) => {
        if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) return;
        if (value === 'model') {
            // x-mask3:model="prop": two-way binding of the unmasked value.
            const get = evaluateLater(expression);
            const set = (v: string): unknown => evaluate(`${expression} = ${JSON.stringify(v)}`);
            const bind = (): void => {
                const m = Mask3.get(el);
                if (!m) return void queueMicrotask(bind);
                const off = m.on('accept', ({ unmasked }) => set(unmasked));
                effect(() =>
                    get((v) => {
                        const s = v == null ? '' : String(v);
                        if (s !== m.unmaskedValue) m.unmaskedValue = s;
                    }),
                );
                cleanup(off);
            };
            bind();
            return;
        }
        const opts = evaluateLater(expression);
        let inst: Mask3 | null = null;
        effect(() =>
            opts((o) => {
                const normalized = normalizeOptions(o as Mask3Options | MaskInput);
                if (inst) inst.update(normalized);
                else inst = new Mask3(el, normalized);
            }),
        );
        cleanup(() => inst?.destroy());
    });
    Alpine.magic('mask3', (el) => (target?: Element) => Mask3.get(target ?? el) ?? null);
};

export default mask3Plugin;
