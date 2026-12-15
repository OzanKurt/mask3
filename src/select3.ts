/**
 * select3 + mask3: mask the tag input and only create tags that pass the mask.
 *
 *   const plates = createSelect3('#plates', { tags: true });
 *   maskSelect3(plates, 'plate-tr');
 *
 * select3 is not imported: any object with `search` and `config.createFilter` works.
 * Keep the mask's literals out of select3's `tokenSeparators` (a space-separated mask needs a "," separator).
 */
import { check } from './core/api';
import { Mask3, normalizeOptions } from './core/Mask3';
import type { Mask3Options, MaskInput } from './types';

export interface Select3Like {
    search: HTMLInputElement;
    config: { createFilter: (input: string) => boolean };
}

export function maskSelect3(select3: Select3Like, options: Mask3Options | MaskInput): { mask: Mask3; destroy(): void } {
    const opts = normalizeOptions(options);
    const mask = new Mask3(select3.search, { placeholder: false, validate: false, ...opts });
    const prev = select3.config.createFilter;
    select3.config.createFilter = (text) => {
        const r = check(text, opts.mask, { locale: opts.locale });
        return r.complete && r.valid && prev(text);
    };
    return {
        mask,
        destroy() {
            mask.destroy();
            select3.config.createFilter = prev;
        },
    };
}
