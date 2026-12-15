<?php

namespace OzanKurt\Mask3\Rules;

use OzanKurt\Mask3\Checksums;

/** Payment card number (Luhn, 12-19 digits). Card::make()->brands('visa', 'mastercard', 'troy') limits brands. */
class Card extends Rule
{
    /** @var list<string> */
    private array $brands = [];

    public static function make(): static
    {
        return new static();
    }

    public function brands(string ...$brands): static
    {
        $this->brands = array_map('strtolower', $brands);

        return $this;
    }

    protected function error(string $value): ?string
    {
        $digits = preg_replace('/[\s-]+/', '', $value);
        if (! preg_match('/^\d{12,19}$/', $digits) || ! Checksums::luhn($digits)) {
            return 'card';
        }
        if ($this->brands && ! in_array(Checksums::cardBrand($digits), $this->brands, true)) {
            return 'card_brand';
        }

        return null;
    }

    protected function replacements(): array
    {
        return ['brands' => implode(', ', $this->brands)];
    }
}
