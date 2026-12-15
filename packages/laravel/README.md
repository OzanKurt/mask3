# laravel-mask3

Laravel companion for [@ozankurt/mask3](../../README.md): validation rules with the same checksums as the browser, an unmask helper, a Blade component and the assets served from your own domain (no CDN).

```bash
composer require ozankurt/laravel-mask3
```

## Assets

```blade
<head>
    @mask3Scripts
</head>
```

The package serves `mask3.global.js` and `mask3.css` under `/vendor/mask3` (`config/mask3.php`, `assets.route`). To serve them as static files instead: `php artisan vendor:publish --tag=mask3-assets`, then set `assets.url`.

## Blade component

```blade
<x-mask3::input name="iban" mask="iban" class="form-control" required />
<x-mask3::input name="birthday" mask="date" unmasked />
<x-mask3::input name="price" :mask="['mask' => 'currency', 'currency' => 'TRY', 'max' => 100000]" unmasked wire:model="price" />
```

- Without `unmasked` the visible input posts the formatted text under `name`.
- With `unmasked` the form posts the stored value (digits, ISO date, `1234.5`) under `name` through a hidden input, and `wire:model` moves to that hidden input. `value` and `old()` are stored values then.
- Every other attribute goes to the visible input; `config('mask3.defaults')` adds defaults such as `['class' => 'form-control']`.
- Add `data-mask3-validate` to the `<form>` to show client-side errors for every field.

## Rules

| String | Object | Passes |
|---|---|---|
| `tckn` | `new Tckn()` | T.C. Kimlik No with check digits |
| `vkn` | `new Vkn()` | Vergi Kimlik No with check digit |
| `iban`, `iban:TR,DE` | `Iban::make()->countries('TR')` | IBAN, length per country, mod 97 |
| `card`, `card:visa,troy` | `Card::make()->brands('visa')` | card number, Luhn, brand |
| `plate_tr` | `new PlateTr()` | Turkish plate, province 01-81 |
| `isbn` | `new Isbn()` | ISBN-13 (978/979) with check digit |
| `ean13` | `new Ean13()` | EAN-13 barcode with check digit |
| `imei` | `new Imei()` | IMEI, 15 digits, Luhn |
| `postal_tr` | `new PostalTr()` | Turkish postal code, province 01-81 |
| `swift` | `new Swift()` | SWIFT/BIC, 8 or 11 characters |
| | `new Mask('(999) 999 99 99')` | formatted value matches a mask3 pattern (blocks not supported) |

Empty values pass; combine with `required`. Messages ship in en, tr, de, fr, es (`php artisan vendor:publish --tag=mask3-lang`).

## Unmask

```php
use OzanKurt\Mask3\Mask3;

Mask3::unmask('tr33 0006 1005', 'iban');               // "TR3300061005"
Mask3::unmask('₺1.234,50', 'currency', ',', '.');       // "1234.50"
Mask3::unmask('(532) 123 45 67', '(999) 999 99 99');    // "5321234567"
```

Prefer the hidden input (`unmasked`) when you can: it posts exactly what the browser computed.

## Tests

```bash
composer install && vendor/bin/pest
```
