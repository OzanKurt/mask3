<?php

namespace OzanKurt\Mask3\Rules;

use OzanKurt\Mask3\Checksums;

/** ISBN-13 with check digit. Hyphens and spaces are ignored. */
class Isbn extends Rule
{
    protected function error(string $value): ?string
    {
        $v = preg_replace('/[\s-]/', '', $value);

        return Checksums::isbn($v) ? null : 'isbn';
    }
}
