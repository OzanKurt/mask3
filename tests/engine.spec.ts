import { describe, expect, it } from 'vitest';
import { check, describe as describeMask, format, formatUnmasked, unformat } from '../src';

const f = (v: string, m: Parameters<typeof format>[1]): string => format(v, m, { locale: 'tr' });

describe('pattern', () => {
    it('inserts literals and drops what does not fit', () => {
        expect(f('5321234567', '(999) 999 99 99')).toBe('(532) 123 45 67');
        expect(f('53x2', '(999) 999')).toBe('(532');
        expect(f('', '(999) 999')).toBe('');
    });

    it('is idempotent', () => {
        for (const [v, m] of [
            ['5321234567', '(999) 999 99 99'],
            ['19216811', 'ipv4'],
            ['TR330006100519786457841326', 'iban'],
            ['34abc123', 'plate-tr'],
            ['4111111111111111', 'card'],
        ] as const) {
            const once = f(v, m);
            expect(f(once, m)).toBe(once);
        }
    });

    it('accepts typed literals', () => {
        expect(f('(5', '(999)')).toBe('(5');
        expect(f('5', '(999)')).toBe('(5');
        expect(f('12', '(99|aa)')).toBe('12');
        expect(f('1.2.3.4', 'ipv4')).toBe('1.2.3.4');
    });

    it('handles optional parts, repeats and alternation', () => {
        expect(f('1234', '9999[-999]')).toBe('1234');
        expect(f('1234567', '9999[-999]')).toBe('1234-567');
        expect(f('12345', '9{2,4}-9')).toBe('1234-5');
        expect(f('ab12', '(aa-99|99-aa)')).toBe('ab-12');
        expect(f('12ab', '(aa-99|99-aa)')).toBe('12-ab');
    });

    it('uppercases and escapes', () => {
        expect(f('ab', 'AA')).toBe('AB');
        expect(f('5', '+\\9\\0 999')).toBe('+90 5');
        expect(f('905', '+\\9\\0 999')).toBe('+90 5');
    });

    it('reports syntax errors with the position', () => {
        expect(() => f('1', '99[9')).toThrow(/missing \]/);
        expect(() => f('1', '{nope}')).toThrow(/not defined/);
    });

    it('completes and validates', () => {
        expect(check('(532) 12', '(999) 999', { locale: 'en' })).toMatchObject({ complete: false, valid: false, error: 'incomplete' });
        expect(check('', '(999) 999')).toMatchObject({ valid: true, error: null });
        expect(check('12', '99%')).toMatchObject({ value: '12%', complete: true });
    });
});

describe('blocks', () => {
    it('refuses impossible digits and pads single ones', () => {
        expect(f('3', 'date')).toBe('3');
        expect(f('293', 'date')).toBe('29.03');
        expect(f('4', 'date')).toBe('04');
        expect(f('1.2.2024', 'date')).toBe('01.02.2024');
        expect(f('2913', 'date')).toBe('29.1');
        expect(f('256', 'ipv4')).toBe('25.6');
    });
});

describe('number', () => {
    it('groups with the locale', () => {
        expect(f('1234567', 'integer')).toBe('1.234.567');
        expect(format('1234567', 'integer', { locale: 'en' })).toBe('1,234,567');
        expect(f('1234,56', 'decimal')).toBe('1.234,56');
        expect(f('1234,567', 'decimal')).toBe('1.234,56');
        expect(f('-0012', 'integer')).toBe('-12');
    });

    it('formats currency and percent with Intl', () => {
        expect(f('1234,5', { mask: 'currency', currency: 'TRY' })).toBe('₺1.234,50');
        expect(format('1234,5', { mask: 'currency', currency: 'EUR' }, { locale: 'de' })).toBe('1.234,50 €');
        expect(format('12', 'percent', { locale: 'en' })).toBe('12%');
    });

    it('unmasks to a plain decimal and checks bounds', () => {
        expect(unformat('1.234,5', 'decimal', { locale: 'tr' })).toBe('1234.5');
        expect(formatUnmasked('1234.5', 'decimal', { locale: 'tr' })).toBe('1.234,5');
        expect(check('5', { mask: 'integer', min: 10 }, { locale: 'tr' })).toMatchObject({ error: 'min', message: 'En az 10 olmalı.' });
        expect(check('1.234', 'integer', { locale: 'tr' }).typed).toBe(1234);
    });
});

describe('presets', () => {
    it('date: ISO unmasked, real dates, bounds', () => {
        expect(unformat('15.12.2026', 'date', { locale: 'tr' })).toBe('2026-12-15');
        expect(formatUnmasked('2026-12-15', 'date', { locale: 'tr' })).toBe('15.12.2026');
        expect(format('12152026', 'date', { locale: 'en-US' })).toBe('12/15/2026');
        expect(check('31.02.2024', 'date', { locale: 'tr' })).toMatchObject({ error: 'date', typed: null });
        expect(check('01.01.2019', { mask: 'date', min: '2020-01-01' }, { locale: 'tr' })).toMatchObject({ error: 'min', message: 'En az 01.01.2020 olmalı.' });
        expect(check('15.12.2026', 'date', { locale: 'tr' }).typed).toBeInstanceOf(Date);
        expect(f('2359', 'time')).toBe('23:59');
        expect(f('24', 'time')).toBe('2');
    });

    it('iban: groups, length per country, mod 97', () => {
        expect(f('tr330006100519786457841326', 'iban')).toBe('TR33 0006 1005 1978 6457 8413 26');
        expect(check('TR33 0006 1005 1978 6457 8413 26', 'iban')).toMatchObject({ valid: true, meta: { country: 'TR' } });
        expect(check('TR34 0006 1005 1978 6457 8413 26', 'iban').error).toBe('checksum');
        expect(check('TR33 0006', 'iban').error).toBe('incomplete');
        expect(check('XX33 0006', 'iban').error).toBe('invalid');
        expect(check('DE89 3704 0044 0532 0130 00', { mask: 'iban', countries: ['TR'] }).error).toBe('invalid');
        expect(check('DE89 3704 0044 0532 0130 00', 'iban').valid).toBe(true);
    });

    it('card: layout by brand, Luhn', () => {
        expect(f('378282246310005', 'card')).toBe('3782 822463 10005');
        expect(check('4111 1111 1111 1111', 'card')).toMatchObject({ valid: true, meta: { brand: 'visa' } });
        expect(check('4111 1111 1111 1112', 'card').error).toBe('checksum');
        expect(check('3782 822463 10005', { mask: 'card', brands: ['visa'] }).error).toBe('invalid');
    });

    it('tckn and vkn checksums', () => {
        expect(check('10000000146', 'tckn').valid).toBe(true);
        expect(check('10000000147', 'tckn').error).toBe('checksum');
        expect(check('1234567890', 'vkn').valid).toBe(true);
        expect(check('1234567891', 'vkn').error).toBe('checksum');
    });

    it('plates, ip, mac', () => {
        expect(f('34abc123', 'plate-tr')).toBe('34 ABC 123');
        expect(f('6a1234', 'plate-tr')).toBe('06 A 1234');
        expect(f('99', 'plate-tr')).toBe('09');
        expect(f('192168001', 'ipv4')).toBe('192.168.0.0');
        expect(check('192168001', 'ipv4').unmasked).toBe('192.168.0.0');
        expect(f('aabbccddeeff', 'mac')).toBe('AA:BB:CC:DD:EE:FF');
    });

    it('describes every preset in plain words', () => {
        expect(describeMask('iban')).toMatch(/IBAN/);
        expect(describeMask('(999) 999')).toMatch(/9 = digit/);
        expect(() => describeMask('currency')).toThrow(/currency code/);
    });
});
