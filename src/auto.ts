/**
 * Declarative setup: masks every `[data-mask]` input and validates every `form[data-mask3-validate]`,
 * now and whenever such elements appear later (Livewire, htmx, Turbo).
 *
 *   <input name="iban" data-mask="iban" data-mask-hidden-name="iban_raw">
 *   <form data-mask3-validate data-mask3-invalid-class="is-invalid" data-mask3-feedback-class="invalid-feedback d-block">
 *   <div data-mask3-card data-mask3-card-brands="visa,mastercard">  with inputs data-mask3-card="number|expiry|cvc"
 */
import { Mask3 } from './core/Mask3';
import { fromDataset } from './dataset';
import { validateForm, type FormValidator } from './form';
import type { CardBrand } from './presets/checksums';

const forms = new WeakMap<HTMLFormElement, FormValidator>();
const cards = new WeakSet<Element>();
const CARD = '[data-mask3-card]:not(input)';

function scan(root: ParentNode): void {
    const els = root instanceof Element && root.matches('[data-mask]') ? [root] : [];
    els.push(...Array.from(root.querySelectorAll('[data-mask]')));
    for (const el of els) {
        if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) || Mask3.get(el)) continue;
        try {
            const opts = fromDataset(el);
            if (opts) new Mask3(el, opts);
        } catch (err) {
            console.error(err);
        }
    }
    const fs = root instanceof HTMLFormElement && root.matches('[data-mask3-validate]') ? [root] : [];
    fs.push(...Array.from(root.querySelectorAll<HTMLFormElement>('form[data-mask3-validate]')));
    for (const form of fs) {
        if (forms.has(form)) continue;
        forms.set(form, validateForm(form, { invalidClass: form.dataset.mask3InvalidClass, feedbackClass: form.dataset.mask3FeedbackClass, locale: form.dataset.mask3Locale }));
    }
    // An input added later into a wrapper (Livewire, htmx) completes the group from its closest wrapper.
    const near = root instanceof Element ? root.closest<HTMLElement>(CARD) : null;
    const groups = near ? [near] : [];
    groups.push(...Array.from(root.querySelectorAll<HTMLElement>(CARD)));
    for (const g of groups) {
        const field = (role: string) => g.querySelector<HTMLInputElement>(`input[data-mask3-card="${role}"]`)!;
        if (cards.has(g) || !field('number') || !field('expiry') || !field('cvc')) continue;
        cards.add(g);
        // Loaded on demand: pages without a card group never download the card module.
        import('./card')
            .then(({ card }) => card({ number: field('number'), expiry: field('expiry'), cvc: field('cvc'), brands: g.dataset.mask3CardBrands?.split(',').map((b) => b.trim() as CardBrand), locale: g.dataset.mask3CardLocale }))
            .catch((err) => console.error(err));
    }
}

/** Mask `[data-mask]` inputs under `root` and keep watching for new ones. Returns a stop function. */
export function autoMask(root: ParentNode = document): () => void {
    scan(root);
    if (typeof MutationObserver === 'undefined') return () => {};
    const mo = new MutationObserver((records) => {
        for (const r of records) {
            if (r.type === 'attributes') {
                const el = r.target as HTMLInputElement;
                const opts = fromDataset(el);
                const inst = Mask3.get(el);
                if (inst && opts) inst.update(opts);
                else if (inst) inst.destroy();
                else scan(el);
            } else r.addedNodes.forEach((n) => n instanceof Element && scan(n));
        }
    });
    mo.observe(root instanceof Document ? root.documentElement : (root as Node), { subtree: true, childList: true, attributes: true, attributeFilter: ['data-mask'] });
    return () => mo.disconnect();
}

if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => autoMask(), { once: true });
    else autoMask();
}
