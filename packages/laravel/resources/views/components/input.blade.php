@php
    $old = old(\OzanKurt\Mask3\View\Components\Input::dotted($name), $value);
    $old = is_scalar($old) ? (string) $old : null;
    $all = $attributes->getAttributes();
    $isWire = fn ($k) => str_starts_with($k, 'wire:model');
    // Defaults < the tag's own attributes < what the component computes. With `unmasked`, wire:model moves to the hidden input.
    // The bag prints values as they are; tag attributes arrive escaped, so escape what is computed here (old input is user data).
    $esc = fn (array $a) => array_map(fn ($v) => is_string($v) ? e($v) : $v, $a);
    $attrs = array_merge($esc(config('mask3.defaults', [])), array_filter($all, fn ($k) => ! ($unmasked && $isWire($k)), ARRAY_FILTER_USE_KEY), $esc(array_filter([
        'data-mask' => $maskAttribute(),
        'name' => $unmasked ? null : $name,
        'value' => $unmasked ? null : $old,
        'data-mask-unmasked-value' => $unmasked ? $old : null,
        'data-mask-hidden-name' => $unmasked ? $name : null,
    ], fn ($v) => $v !== null && $v !== '')));
    if ($unmasked) {
        unset($attrs['name']);
    }
    $hidden = array_filter($esc(['type' => 'hidden', 'name' => $name, 'value' => $old]) + array_filter($all, $isWire, ARRAY_FILTER_USE_KEY), fn ($v) => $v !== null);
@endphp
<input {{ new \Illuminate\View\ComponentAttributeBag($attrs) }}>
@if ($unmasked)
<input {{ new \Illuminate\View\ComponentAttributeBag($hidden) }}>
@endif
