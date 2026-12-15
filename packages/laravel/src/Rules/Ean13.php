<?php

namespace OzanKurt\Mask3\Rules;

use OzanKurt\Mask3\Checksums;

/** EAN-13 barcode with check digit. Spaces are ignored. */
class Ean13 extends Rule
{
    protected function error(string $value): ?string
    {
        $v = preg_replace('/[\s-]/', '', $value);

        return Checksums::gtin($v) && strlen($v) === 13 ? null : 'ean13';
    }
}
