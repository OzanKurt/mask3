<?php

namespace OzanKurt\Mask3\Rules;

use OzanKurt\Mask3\Checksums;

/** SWIFT/BIC code, 8 or 11 characters. Spaces are ignored. */
class Swift extends Rule
{
    protected function error(string $value): ?string
    {
        $v = preg_replace('/[\s-]/', '', $value);

        return Checksums::swift($v) ? null : 'swift';
    }
}
