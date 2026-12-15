<?php

namespace OzanKurt\Mask3\Rules;

use OzanKurt\Mask3\Pattern;

/** The formatted value matches a mask3 pattern: new Mask('(999) 999 99 99'). */
class Mask extends Rule
{
    private Pattern $pattern;

    public function __construct(private string $mask)
    {
        $this->pattern = new Pattern($mask);
    }

    protected function error(string $value): ?string
    {
        return $this->pattern->matches($value) ? null : 'mask';
    }

    protected function replacements(): array
    {
        return ['mask' => $this->mask];
    }
}
