<?php

namespace OzanKurt\Mask3\Rules;

use OzanKurt\Mask3\Checksums;

/** Turkish postal code: 5 digits, province 01-81 first. */
class PostalTr extends Rule
{
    protected function error(string $value): ?string
    {
        $v = preg_replace('/[\s-]/', '', $value);

        return Checksums::postalTr($v) ? null : 'postal_tr';
    }
}
