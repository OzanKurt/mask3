import { describe, expect, it } from 'vitest';
import { check, format, formatUnmasked } from '../src';
import { isGtin, isIsbn, isSsn } from '../src/presets/checksums';

const r = (v: string, m: string) => {
    const c = check(v, m);
    return [format(v, m), c.unmasked, c.complete, c.error];
};

describe('more presets', () => {
    it.each([
        ['9780306406157', 'isbn', ['9780306406157', '9780306406157', true, null]],
        ['9780306406158', 'isbn', ['9780306406158', '9780306406158', true, 'checksum']],
        ['123', 'isbn', ['123', '123', false, 'invalid']],
        ['4006381333931', 'ean13', ['4006381333931', '4006381333931', true, null]],
        ['490154203237518', 'imei', ['490154203237518', '490154203237518', true, null]],
        ['490154203237519', 'imei', ['490154203237519', '490154203237519', true, 'checksum']],
        ['34710', 'postal-tr', ['34710', '34710', true, null]],
        ['99', 'postal-tr', ['099', '099', false, 'incomplete']],
        ['123456789', 'zip-us', ['12345-6789', '123456789', true, null]],
        ['12345', 'zip-us', ['12345', '12345', true, null]],
        ['123456789', 'ssn-us', ['123-45-6789', '123456789', true, null]],
        ['666123456', 'ssn-us', ['666-12-3456', '666123456', true, 'invalid']],
        ['akbktrisxxx', 'swift', ['AKBKTRISXXX', 'AKBKTRISXXX', true, null]],
        ['AKBKTRISX', 'swift', ['AKBKTRISX', 'AKBKTRISX', false, 'incomplete']],
        ['1hgcmi', 'vin', ['1HGCM', '1HGCM', false, 'incomplete']],
        ['550E8400E29B41D4A716446655440000', 'uuid', ['550e8400-e29b-41d4-a716-446655440000', '550e8400e29b41d4a716446655440000', true, null]],
        ['ff00aa', 'hex-color', ['#ff00aa', 'ff00aa', true, null]],
        ['#ff00a', 'hex-color', ['#ff00a', 'ff00a', false, 'incomplete']],
        ['2001:db8:0:0:0:ff00:42:8329', 'ipv6', ['2001:db8:0:0:0:ff00:42:8329', '2001:db8:0:0:0:ff00:42:8329', true, null]],
        ['192.168.1.10', 'ipv4', ['192.168.1.10', '192.168.1.10', true, null]],
        ['122026', 'month', ['12/2026', '2026-12', true, null]],
        ['0930p', 'time12', ['09:30 PM', '21:30', true, null]],
        ['1205a', 'time12', ['12:05 AM', '00:05', true, null]],
    ])('%s as %s', (v, m, expected) => expect(r(v, m)).toEqual(expected));

    it('formats stored values back', () => {
        expect(formatUnmasked('21:05', 'time12')).toBe('09:05 PM');
        expect(formatUnmasked('00:15', 'time12')).toBe('12:15 AM');
        expect(formatUnmasked('10.0.0.1', 'ipv4')).toBe('10.0.0.1');
        expect(formatUnmasked('2027-04', 'month')).toBe('04/2027');
    });

    it('exposes meta and checksum helpers', () => {
        expect(check('AKBKTRIS', 'swift').meta).toEqual({ country: 'TR' });
        expect(isGtin('96385074')).toBe(true);
        expect(isIsbn('978-0-306-40615-7')).toBe(true);
        expect([isSsn('123-45-6789'), isSsn('900-12-3456'), isSsn('123-00-4567')]).toEqual([true, false, false]);
    });
});
