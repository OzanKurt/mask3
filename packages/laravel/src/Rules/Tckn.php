<?php

namespace OzanKurt\Mask3\Rules;

use OzanKurt\Mask3\Checksums;

/** T.C. Kimlik No: 11 digits with check digits. Spaces are ignored. */
class Tckn extends Rule
{
    protected function error(string $value): ?string
    {
        return Checksums::tckn(preg_replace('/\s+/', '', $value)) ? null : 'tckn';
    }
}
