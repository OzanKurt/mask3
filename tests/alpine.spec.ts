import { describe, expect, it } from 'vitest';
import Alpine from 'alpinejs';
import { mask3Plugin } from '../src/frameworks/alpine';
import { typeInto } from './helpers';

const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

describe('alpine', () => {
    it('masks with x-mask3, feeds x-model and binds the unmasked value both ways', async () => {
        document.body.innerHTML = `
            <div x-data="{ iban: '', price: '1234.5' }">
                <input id="i" x-mask3="'iban'" x-model="iban">
                <span id="s" x-text="iban"></span>
                <input id="p" x-mask3="{ mask: 'decimal', locale: 'tr' }" x-mask3:model="price">
                <span id="ps" x-text="price"></span>
                <button id="b" @click="price = '7.25'"></button>
                <span id="msg" x-text="$mask3(document.getElementById('i'))?.error"></span>
            </div>`;
        Alpine.plugin(mask3Plugin as never);
        Alpine.start();
        await tick();
        const i = document.getElementById('i') as HTMLInputElement;
        const p = document.getElementById('p') as HTMLInputElement;
        expect(p.value).toBe('1.234,5');
        typeInto(i, 'tr33');
        await tick();
        expect([i.value, document.getElementById('s')!.textContent]).toEqual(['TR33', 'TR33']);
        typeInto(p, '6');
        await tick();
        expect(document.getElementById('ps')!.textContent).toBe('1234.56');
        (document.getElementById('b') as HTMLButtonElement).click();
        await tick();
        expect(p.value).toBe('7,25');
    });
});
