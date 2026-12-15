<?php

namespace OzanKurt\Mask3;

/** The same checksum algorithms as the JavaScript presets, for server-side validation. */
final class Checksums
{
    /** IBAN lengths by country (SWIFT IBAN registry). */
    public const IBAN_LENGTHS = [
        'AD' => 24, 'AE' => 23, 'AL' => 28, 'AT' => 20, 'AZ' => 28, 'BA' => 20, 'BE' => 16, 'BG' => 22, 'BH' => 22, 'BI' => 27,
        'BR' => 29, 'BY' => 28, 'CH' => 21, 'CR' => 22, 'CY' => 28, 'CZ' => 24, 'DE' => 22, 'DJ' => 27, 'DK' => 18, 'DO' => 28,
        'EE' => 20, 'EG' => 29, 'ES' => 24, 'FI' => 18, 'FK' => 18, 'FO' => 18, 'FR' => 27, 'GB' => 22, 'GE' => 22, 'GI' => 23,
        'GL' => 18, 'GR' => 27, 'GT' => 28, 'HR' => 21, 'HU' => 28, 'IE' => 22, 'IL' => 23, 'IQ' => 23, 'IS' => 26, 'IT' => 27,
        'JO' => 30, 'KW' => 30, 'KZ' => 20, 'LB' => 28, 'LC' => 32, 'LI' => 21, 'LT' => 20, 'LU' => 20, 'LV' => 21, 'LY' => 25,
        'MC' => 27, 'MD' => 24, 'ME' => 22, 'MK' => 19, 'MN' => 20, 'MR' => 27, 'MT' => 31, 'MU' => 30, 'NI' => 28, 'NL' => 18,
        'NO' => 15, 'OM' => 23, 'PK' => 24, 'PL' => 28, 'PS' => 29, 'PT' => 25, 'QA' => 29, 'RO' => 24, 'RS' => 22, 'RU' => 33,
        'SA' => 24, 'SC' => 31, 'SD' => 18, 'SE' => 24, 'SI' => 19, 'SK' => 24, 'SM' => 27, 'SO' => 23, 'ST' => 25, 'SV' => 28,
        'TL' => 23, 'TN' => 24, 'TR' => 26, 'UA' => 29, 'VA' => 22, 'VG' => 24, 'XK' => 20, 'YE' => 30,
    ];

    private const BRANDS = [
        'amex' => '/^3[47]/',
        'diners' => '/^3(?:0[0-5]|[689])/',
        'jcb' => '/^35/',
        'troy' => '/^9792/',
        'visa' => '/^4/',
        'mastercard' => '/^(?:5[1-5]|2[2-7])/',
        'discover' => '/^6(?:011|5|4[4-9])/',
        'unionpay' => '/^62/',
        'maestro' => '/^(?:5[06-9]|6)/',
    ];

    public static function tckn(string $value): bool
    {
        if (! preg_match('/^[1-9]\d{10}$/', $value)) {
            return false;
        }
        $d = array_map('intval', str_split($value));
        $odd = $d[0] + $d[2] + $d[4] + $d[6] + $d[8];
        $even = $d[1] + $d[3] + $d[5] + $d[7];
        if (((($odd * 7 - $even) % 10) + 10) % 10 !== $d[9]) {
            return false;
        }

        return array_sum(array_slice($d, 0, 10)) % 10 === $d[10];
    }

    public static function vkn(string $value): bool
    {
        if (! preg_match('/^\d{10}$/', $value)) {
            return false;
        }
        $d = array_map('intval', str_split($value));
        $sum = 0;
        for ($i = 0; $i < 9; $i++) {
            $tmp = ($d[$i] + 9 - $i) % 10;
            $v = ($tmp * 2 ** (9 - $i)) % 9;
            if ($tmp !== 0 && $v === 0) {
                $v = 9;
            }
            $sum += $v;
        }

        return (10 - $sum % 10) % 10 === $d[9];
    }

    public static function luhn(string $value): bool
    {
        if (! preg_match('/^\d{2,}$/', $value)) {
            return false;
        }
        $sum = 0;
        $double = false;
        for ($i = strlen($value) - 1; $i >= 0; $i--) {
            $n = (int) $value[$i];
            if ($double && ($n *= 2) > 9) {
                $n -= 9;
            }
            $sum += $n;
            $double = ! $double;
        }

        return $sum % 10 === 0;
    }

    /** Spaces and case are ignored. */
    public static function iban(string $value): bool
    {
        $v = strtoupper(preg_replace('/\s+/', '', $value));
        if (! preg_match('/^[A-Z]{2}\d{2}[A-Z\d]+$/', $v) || (self::IBAN_LENGTHS[substr($v, 0, 2)] ?? null) !== strlen($v)) {
            return false;
        }
        $rem = 0;
        foreach (str_split(substr($v, 4).substr($v, 0, 4)) as $c) {
            foreach (str_split(ctype_alpha($c) ? (string) (ord($c) - 55) : $c) as $ch) {
                $rem = ($rem * 10 + (int) $ch) % 97;
            }
        }

        return $rem === 1;
    }

    public static function cardBrand(string $value): ?string
    {
        $digits = preg_replace('/\D/', '', $value);
        foreach (self::BRANDS as $brand => $re) {
            if (preg_match($re, $digits)) {
                return $brand;
            }
        }

        return null;
    }

    /** Province 01-81, then 1 letter + 4 digits, 2 letters + 3-4 digits or 3 letters + 2-3 digits. */
    public static function plateTr(string $value): bool
    {
        if (! preg_match('/^(\d{2}) ?(?:[A-Z] ?\d{4}|[A-Z]{2} ?\d{3,4}|[A-Z]{3} ?\d{2,3})$/', strtoupper(trim($value)), $m)) {
            return false;
        }

        return (int) $m[1] >= 1 && (int) $m[1] <= 81;
    }

    /** GTIN check digit (EAN-13, ISBN-13, EAN-8): weights 3 and 1 from the right. */
    public static function gtin(string $value): bool
    {
        if (! preg_match('/^(\d{8}|\d{12,14})$/', $value)) {
            return false;
        }
        $digits = array_map('intval', str_split($value));
        $check = array_pop($digits);
        $sum = 0;
        foreach (array_reverse($digits) as $i => $d) {
            $sum += $d * ($i % 2 ? 1 : 3);
        }

        return (10 - $sum % 10) % 10 === $check;
    }

    /** ISBN-13: a GTIN starting with 978 or 979. Hyphens and spaces are ignored. */
    public static function isbn(string $value): bool
    {
        $v = preg_replace('/[\s-]/', '', $value);

        return (bool) preg_match('/^97[89]\d{10}$/', $v) && self::gtin($v);
    }

    /** IMEI: 15 digits, Luhn. */
    public static function imei(string $value): bool
    {
        return (bool) preg_match('/^\d{15}$/', $value) && self::luhn($value);
    }

    /** Turkish postal code: 5 digits, province 01-81 first. */
    public static function postalTr(string $value): bool
    {
        return (bool) preg_match('/^\d{5}$/', $value) && (int) substr($value, 0, 2) >= 1 && (int) substr($value, 0, 2) <= 81;
    }

    /** SWIFT/BIC: 4 letters bank, 2 letters country, 2 letters or digits location, optional 3 for the branch. */
    public static function swift(string $value): bool
    {
        return (bool) preg_match('/^[A-Z]{6}[A-Z\d]{2}([A-Z\d]{3})?$/', strtoupper($value));
    }
}
