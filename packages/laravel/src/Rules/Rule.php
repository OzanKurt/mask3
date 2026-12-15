<?php

namespace OzanKurt\Mask3\Rules;

use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

/** Base for the mask3 rules: empty values pass (pair with "required"), messages come from mask3::validation. */
abstract class Rule implements ValidationRule
{
    /** Message key in mask3::validation, or null when valid. */
    abstract protected function error(string $value): ?string;

    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        if (($key = $this->messageKey($value)) !== null) {
            $fail('mask3::validation.'.$key)->translate($this->replacements());
        }
    }

    /** Message key for a value (null when valid or empty). */
    public function messageKey(mixed $value): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }

        return is_string($value) || is_int($value) ? $this->error(trim((string) $value)) : 'invalid';
    }

    /** @return array<string, string> */
    protected function replacements(): array
    {
        return [];
    }
}
