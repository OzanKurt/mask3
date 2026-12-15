<?php

namespace OzanKurt\Mask3\Rules;

use OzanKurt\Mask3\Checksums;

/** IBAN with the right length for its country and valid check digits. Iban::make()->countries('TR') limits countries. */
class Iban extends Rule
{
    /** @var list<string> */
    private array $countries = [];

    public static function make(): static
    {
        return new static();
    }

    public function countries(string ...$countries): static
    {
        $this->countries = array_map('strtoupper', $countries);

        return $this;
    }

    protected function error(string $value): ?string
    {
        $v = strtoupper(preg_replace('/\s+/', '', $value));
        if ($this->countries && ! in_array(substr($v, 0, 2), $this->countries, true)) {
            return 'iban_country';
        }

        return Checksums::iban($v) ? null : 'iban';
    }

    protected function replacements(): array
    {
        return ['countries' => implode(', ', $this->countries)];
    }
}
