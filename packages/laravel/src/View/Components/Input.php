<?php

namespace OzanKurt\Mask3\View\Components;

use Illuminate\Contracts\View\View;
use Illuminate\View\Component;

/**
 * <x-mask3::input name="iban" mask="iban" class="form-control" />
 * <x-mask3::input name="price" :mask="['mask' => 'currency', 'currency' => 'TRY']" unmasked />
 *
 * Renders an <input data-mask>. With `unmasked`, the form posts the stored value (digits, ISO date,
 * "1234.5") under `name` through a hidden input and the visible input has no name; old() and `value`
 * are then stored values too. wire:model goes on the posted input.
 */
class Input extends Component
{
    /**
     * @param  string|array<string, mixed>  $mask  pattern, preset name, or spec with options
     */
    public function __construct(
        public string $name,
        public string|array $mask,
        public ?string $value = null,
        public bool $unmasked = false,
    ) {
    }

    /** "rows[0][iban]" => "rows.0.iban", the key old() understands. */
    public static function dotted(string $name): string
    {
        return trim(str_replace(['[]', '[', ']'], ['', '.', ''], $name), '.');
    }

    public function maskAttribute(): string
    {
        return is_array($this->mask) ? json_encode($this->mask, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) : $this->mask;
    }

    public function render(): View
    {
        return view('mask3::components.input');
    }
}
