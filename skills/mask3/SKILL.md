---
name: mask3
description: Use when adding an input mask, formatted input or masked field validation with @ozankurt/mask3 or ozankurt/laravel-mask3 - phone-like patterns, IBAN, card numbers, TCKN, VKN, Turkish plates, dates, times, money, percent, IP or MAC - in plain JS, data attributes, React, Vue, Alpine, Svelte, Angular, jQuery, Laravel Blade or Livewire. Also when validating such values on the server, or combining masks with tel3 phones or select3 tags.
---

# mask3

Masks format while typing and validate. Pick the shortest form that does the job.

## Decide

| Need | Use |
|---|---|
| Server-rendered page, Blade, Livewire, no build | `<input data-mask="iban">` + `@mask3Scripts` (or the global script) |
| JS app | `createMask3(el, mask)` or the framework adapter |
| Format/validate a string, no input (tables, emails, Zod) | `format`, `formatUnmasked`, `unformat`, `check` |
| Show errors for a whole form | `validateForm(form, { invalidClass, feedbackClass })` |
| Phone numbers | tel3, not a mask; add `tel3Field(phone)` to `validateForm` |
| Card number + expiry + CVC as one form | `card({ number, expiry, cvc })` from `@ozankurt/mask3/card`, `<div data-mask3-card>`, `<x-mask3::card />`; card data is then in your page (PCI DSS scope): prefer the payment provider's hosted fields for payments |
| Tags that must match a format | `maskSelect3(select3, mask)` |
| Server rule | `tckn`, `vkn`, `iban:TR`, `card:visa,troy`, `plate_tr`, `isbn`, `ean13`, `imei`, `postal_tr`, `swift`, `new Mask('99-99')` |

## Choosing the mask

1. A preset fits? Use its name: `integer decimal currency percent date time time12 datetime month expiry iban card cvc tckn vkn mersis plate-tr postal-tr isbn ean13 imei swift vin uuid hex-color ipv4 ipv6 mac zip-us ssn-us`. Run `describe('name')` if unsure what it accepts.
2. Otherwise write a pattern: `9` digit, `a` letter, `A` letter uppercased, `*` letter or digit, `&` uppercased, `H` hex, `[..]` optional, `{2,4}` repeat, `(x|y)` either, `\9` literal 9. Parentheses without `|` or `{n}` are literal.
3. Numbers in a range per part (day, hour, province): a block `{name}` with `blocks: { name: { range: [1, 31] } }`.
4. Several layouts: an array, or `{ mask: [{ mask, match: /^3[47]/ }, ...] }`.

Options may be flat: `{ mask: 'currency', currency: 'TRY', locale: 'tr', hiddenName: 'price' }`. In HTML: `data-mask="currency" data-mask-currency="TRY" data-mask-hidden-name="price"`, or a JSON value in `data-mask`.

## Values

- `value`: what the user sees.
- `unmaskedValue`: what to store. Digits, ISO date (`2026-12-15`), plain decimal (`1234.5`), IBAN without spaces.
- `typedValue`: number, `Date`, or string; `null` when empty or impossible.
- Post the stored value with `hiddenName` (or `<x-mask3::input unmasked>`); keep the visible input unnamed.
- Set a stored value with `m.unmaskedValue = '...'`, never by writing the formatted text yourself.

## Validation

- Empty is valid; add `required` for mandatory fields.
- Error codes: `incomplete`, `invalid`, `checksum`, `min`, `max`, `date`. Messages are localized from `locale` (en, tr, de, fr, es).
- The browser's `checkValidity()` and `:invalid` already reflect mask errors.
- Always validate again on the server: the Laravel rules use the same checksums.

## Gotchas

- `format()` reads text in the locale: `format('1234.5', 'decimal', { locale: 'tr' })` is `12.345`. Use `formatUnmasked` for stored numbers.
- Currency needs a code: `{ mask: 'currency', currency: 'TRY' }`.
- select3 `tokenSeparators` must not contain the mask's literals (a plate mask has spaces: use `','`).
- With React, `MaskInput` is uncontrolled internally; pass `value` (and `unmasked`) and listen with `onAccept`.
- `showMask: 'always'` puts template characters into `el.value`; read `m.value` / `m.unmaskedValue`, not the raw input, and expect forms to post the clean value.
- IP addresses keep their dots/colons in the unmasked value.
- Do not load mask3 from a CDN; serve it from the app (KVKK/GDPR).

## Laravel

```blade
@mask3Scripts
<x-mask3::input name="iban" mask="iban" class="form-control" required />
<x-mask3::input name="price" :mask="['mask' => 'currency', 'currency' => 'TRY']" unmasked wire:model="price" />
```

```php
$request->validate(['iban' => ['required', 'iban:TR'], 'tc' => ['required', 'tckn'], 'card' => [Card::make()->brands('visa', 'troy')]]);
Mask3::unmask('₺1.234,50', 'currency', ',', '.'); // "1234.50"
```
