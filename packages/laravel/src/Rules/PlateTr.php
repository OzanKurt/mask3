<?php

namespace OzanKurt\Mask3\Rules;

use OzanKurt\Mask3\Checksums;

/** Turkish licence plate such as "34 ABC 123" (spaces optional). */
class PlateTr extends Rule
{
    protected function error(string $value): ?string
    {
        return Checksums::plateTr($value) ? null : 'plate_tr';
    }
}
