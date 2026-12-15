<?php

namespace OzanKurt\Mask3\Rules;

use OzanKurt\Mask3\Checksums;

/** IMEI: 15 digits, Luhn checked. Spaces are ignored. */
class Imei extends Rule
{
    protected function error(string $value): ?string
    {
        $v = preg_replace('/[\s-]/', '', $value);

        return Checksums::imei($v) ? null : 'imei';
    }
}
