<?php

namespace OzanKurt\Mask3\Rules;

use OzanKurt\Mask3\Checksums;

/** Vergi Kimlik No: 10 digits with a check digit. Spaces are ignored. */
class Vkn extends Rule
{
    protected function error(string $value): ?string
    {
        return Checksums::vkn(preg_replace('/\s+/', '', $value)) ? null : 'vkn';
    }
}
