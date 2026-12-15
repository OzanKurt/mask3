<?php

namespace OzanKurt\Mask3;

/** Server-side helpers that mirror the JavaScript presets. */
final class Mask3
{
    /**
     * The value to store, as the browser's unmaskedValue gives it:
     * iban "TR330006...", tckn/vkn/card/cvc digits, plate "34ABC123", decimal "1234.5" (pass the locale's separators).
     * Any other mask keeps letters and digits only.
     */
    public static function unmask(?string $value, string $mask, string $decimal = '.', string $thousands = ','): string
    {
        $value = trim((string) $value);

        return match ($mask) {
            'iban', 'plate-tr' => strtoupper(preg_replace('/[^A-Za-z\d]/', '', $value)),
            'tckn', 'vkn', 'card', 'cvc' => preg_replace('/\D/', '', $value),
            'integer', 'decimal', 'currency', 'percent', 'number' => self::number($value, $decimal, $thousands),
            // shortcut: literal letters or digits in a custom pattern stay in the result; use the hidden input (hidden-name) for those.
            default => preg_replace('/[^\p{L}\p{N}]/u', '', $value),
        };
    }

    private static function number(string $value, string $decimal, string $thousands): string
    {
        $neg = str_contains($value, '-') || str_contains($value, "\u{2212}");
        $v = str_replace($thousands, '', $value);
        $v = preg_replace('/[^\d'.preg_quote($decimal, '/').']/', '', $v);
        [$int, $frac] = array_pad(explode($decimal, $v, 2), 2, '');
        $int = ltrim($int, '0');
        if ($int === '' && $frac === '') {
            return '';
        }

        return ($neg ? '-' : '').($int === '' ? '0' : $int).($frac !== '' ? '.'.$frac : '');
    }
}
