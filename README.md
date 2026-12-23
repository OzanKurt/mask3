# mask3

Input masks with validation built in. Zero runtime dependencies, no third-party requests, about 10 KB gzip for the engine with every preset.

- **One pattern language**: `9` digit, `a` letter, `A` letter uppercased, `*` letter or digit, `&` letter or digit uppercased, `H` hex, `[...]` optional, `{n}` / `{n,m}` repeat, `(x|y)` either, `\` escape, `{name}` block. Plain parentheses stay literal, so `(999) 999 99 99` works as written.
- **Presets with checksums**: IBAN (mod 97, length per country), card (Luhn, brand-aware layout), TCKN, VKN, ISBN, EAN-13, IMEI, SWIFT/BIC, TR plates and postal codes, dates, months, 24 and 12-hour times, card expiry, CVC, IPv4, IPv6, MAC, UUID, VIN, hex colors, US ZIP and SSN, MERSIS, integer, decimal, currency, percent.
- **Locale aware**: numbers, currency and percent follow `Intl.NumberFormat`; dates follow the locale's day/month/year order. Typing `.` in a Turkish decimal field gives `,`.
- **Typed values**: `unmaskedValue` is what you store (digits, ISO date, `"1234.5"`), `typedValue` is a number or `Date`.
- **Validation mode**: errors go through `setCustomValidity`, `aria-invalid` appears once the user leaves the field, messages in en, tr, de, fr, es. `validateForm()` shows every field's error the same way, tel3 phones included.
- **Caret-safe editing**: insert, delete and paste anywhere; Backspace on a literal removes the character before it. Ctrl+Z / Ctrl+Y work, dates overwrite in place, ArrowUp / ArrowDown step numbers, pasted `1,234.56` and `1.234,56` both land right, and an optional visible template (`(53_) ___`).
- **Card group**: number, expiry and security code fields with a brand badge inside, brand-aware CVC length and auto-advance, like Stripe's card fields.
- **Every stack**: plain JS, `data-mask` attributes, React, Vue, Alpine, Svelte, Angular, jQuery, Laravel (rules + Blade component), Livewire.
- **Agent friendly**: JSON-serializable options, `describe(mask)` returns a plain-language summary, errors say how to fix the call. See [skills/mask3/SKILL.md](skills/mask3/SKILL.md).

![An IBAN field holding TR33 0006 1005 1978 6457 8413 26 in groups of four, with its unmasked value, country TR and "valid" underneath.](docs/images/iban.png)

Every image in this README is captured from `examples/showcase.html` with `npm run screenshots`.

## Install

```bash
npm i @ozankurt/mask3
```

```js
import { createMask3 } from '@ozankurt/mask3';
import '@ozankurt/mask3/css'; // only needed for validateForm's error styles

const iban = createMask3('#iban', 'iban');
iban.on('accept', ({ unmasked, complete }) => console.log(unmasked, complete));
```

Without a bundler, serve `dist/mask3.global.js` from your own domain (no CDN). It exposes `window.Mask3` and masks every `[data-mask]` input automatically:

```html
<script src="/vendor/mask3/mask3.global.js" defer></script>
<input name="iban" data-mask="iban" required>
<input data-mask="currency" data-mask-currency="TRY" data-mask-hidden-name="price">
<input data-mask='{"mask":"date","min":"2020-01-01"}'>
```

## Masks

`mask` accepts a pattern, a preset name, a spec object, or an array of patterns (the best fit wins).

```js
createMask3(el, '(999) 999 99 99');
createMask3(el, '9999[-999]');                     // optional part
createMask3(el, '9{1,3}.9{1,3}.9{1,3}.9{1,3}');    // repeat; a typed "." moves on
createMask3(el, '(aa-99|99-aa)');                  // either
createMask3(el, { mask: '{DD}.{MM}', blocks: { DD: { range: [1, 31] }, MM: { range: [1, 12] } } });
createMask3(el, { mask: 'currency', currency: 'EUR', locale: 'de', max: 10000 });
createMask3(el, { mask: 'iban', countries: ['TR'], hiddenName: 'iban' });
createMask3(el, ['9999 9999', '99 99 99 99 99']);
```

![A phone field mid-typing, showing (532) 1__ __ __ with the rest of the template still open and the unmasked value 5321 underneath.](docs/images/phone.png)

![An amount field formatted as Turkish lira, ₺1.250.000,50, with the unmasked value 1250000.50 underneath.](docs/images/currency.png)

| Preset | Options | Unmasked value |
|---|---|---|
| `integer`, `decimal` | `scale`, `min`, `max`, `thousands`, `radix`, `padFraction`, `prefix`, `suffix` | `"-1234.5"`, typed number |
| `currency` | `currency` (required), plus the number options | `"1234.50"` |
| `percent` | number options | `"15"` (not 0.15) |
| `date`, `datetime` | `format` (`DD.MM.YYYY`), `min`, `max` | ISO `2026-12-15`, typed `Date` |
| `time` | `seconds`, `min`, `max` | `09:30` |
| `time12` | | `21:30` from `09:30 PM` |
| `month` | `format` (`MM/YYYY`), `min`, `max` | `2026-12` |
| `expiry` | | `2027-04`; past months fail `min` |
| `iban` | `countries` | `TR330006100519786457841326`, `meta.country` |
| `card` | `brands` (`visa`, `mastercard`, `amex`, `troy`, ...) | digits, `meta.brand` |
| `cvc`, `tckn`, `vkn` | | digits |
| `plate-tr` | | `34ABC123` |
| `ipv4`, `ipv6` | | `192.168.1.10` (separators kept) |
| `mac`, `uuid`, `hex-color`, `vin` | | hex or letters without separators |
| `isbn`, `ean13`, `imei` | | digits, check digit verified |
| `swift` | | `AKBKTRISXXX`, `meta.country` |
| `postal-tr`, `mersis`, `zip-us`, `ssn-us` | | digits |

Range blocks refuse impossible digits and zero-pad: typing `4` in a day gives `04`, typing `1.` gives `01.`. Add your own preset with `registerPreset('plate-de', () => ({ mask: '...' }))`.

## Options

Options can be flat: controller keys stay, everything else goes to the mask spec.

| Option | Default | |
|---|---|---|
| `mask` | required | pattern, preset name, spec, or array |
| `locale` | `<html lang>` | messages and Intl formats |
| `messages` | | override single messages |
| `eager` | `true` | insert the next literals right after typing |
| `placeholder` | `true` | set the placeholder attribute to the template (`(___) ___`) when it has none |
| `placeholderChar` | `_` | |
| `validate` | `true` | `setCustomValidity` + `aria-invalid` |
| `clearIncomplete` | `false` | empty the field on blur when incomplete |
| `hiddenName` | | hidden input posting the unmasked value; reuses one the server rendered |
| `unmaskedValue` | | start from a stored value |
| `showMask` | `never` | `focus` or `always`: show the rest of the template inside the value; forms post the value without it |
| `overwrite` | preset | typing in the middle replaces instead of shifting (on for dates and times) |
| `step` | `1` | number masks: ArrowUp / ArrowDown change the value by this much |

![A card number field holding an American Express number grouped 4, 6 and 5 digits, with brand amex and "valid" underneath.](docs/images/card.png)

## Instance

```js
m.value; m.value = '5321234567';        // formatted text
m.unmaskedValue; m.unmaskedValue = '2026-12-15';
m.typedValue; m.meta; m.error; m.message; m.state;
m.isComplete(); m.isValid(); m.validate(); m.describe();
m.update({ mask: 'iban' }); m.destroy();
m.on('accept' | 'complete' | 'reject' | 'validate', fn); // also DOM events mask3:accept etc.
Mask3.get(el);
```

`inputmode` is set to `numeric` or `decimal` for digit masks, and `autocomplete` to `cc-number`, `cc-exp` or `cc-csc` for card fields, unless the input has them. `accept` events carry `meta` (card brand, IBAN country). A rejected character sets `data-mask3-reject` for 300 ms; `mask3.css` turns it into a short shake (off under `prefers-reduced-motion`).

## Without an input

```js
import { format, formatUnmasked, unformat, check, describe } from '@ozankurt/mask3';

format('tr330006100519786457841326', 'iban');            // "TR33 0006 1005 1978 6457 8413 26"
formatUnmasked('2026-12-15', 'date', { locale: 'tr' });   // "15.12.2026"
unformat('₺1.234,50', { mask: 'currency', currency: 'TRY' }, { locale: 'tr' }); // "1234.50"
check('TR34 0006 1005 1978 6457 8413 26', 'iban');       // { valid: false, error: 'checksum', message, ... }
describe('plate-tr');                                    // plain-language summary
```

`check` plugs into any validation library: `z.string().refine((v) => check(v, 'tckn').valid)`.

## Form validation

```js
import { validateForm } from '@ozankurt/mask3/form';

validateForm('#signup', { invalidClass: 'is-invalid', feedbackClass: 'invalid-feedback d-block' });
```

It validates every field (masks, `required`, `type=email`, `pattern`), shows messages after a submit attempt or when a field is left, updates them while typing, focuses the first error and stops an invalid submit before other submit handlers (Livewire, fetch code). Declarative: `<form data-mask3-validate data-mask3-invalid-class="is-invalid">`.

![A Turkish ID number field with a red border and the message "This number is not valid. Check it for typos." under it.](docs/images/tckn-invalid.png)

![Two fields in a dark scheme: a valid Turkish ID number, and a delivery date outlined in red with "Must be at least 01.01.2027." under it.](docs/images/dark.png)

### With tel3

```js
import { createTel3 } from '@ozankurt/tel3';
import { tel3Field } from '@ozankurt/mask3/tel3';

const phone = createTel3('#phone', { initialCountry: 'tr' });
validateForm('#signup', { fields: [tel3Field(phone)] });
```

### With select3

```js
import { createSelect3 } from '@ozankurt/select3';
import { maskSelect3 } from '@ozankurt/mask3/select3';

maskSelect3(createSelect3('#plates', { tags: true, tokenSeparators: [','] }), 'plate-tr');
```

The tag input is masked and only complete, valid values become tags. Keep the mask's literals out of `tokenSeparators`.

## Card group

Card number, expiry and security code fields that work as one, like Stripe's card fields.

![A card form with "Card number" holding 4242 4242 4242 4242 and a VISA badge inside the field on the right, an empty "Expiration (MM/YY)" field showing its MM / YY placeholder, and "Security code" holding 123 with a small card-back icon inside on the right.](docs/images/card-group.png)

```js
import { card } from '@ozankurt/mask3/card';
import '@ozankurt/mask3/css'; // positions the icons inside the inputs

const group = card({ number: '#cc', expiry: '#exp', cvc: '#cvc', brands: ['visa', 'mastercard', 'troy'], onChange: (v) => {} });
group.valid;     // all three complete and valid
group.complete;  // all three filled in
group.brand;     // 'visa', 'amex', ... or null
group.value;     // { number: '4242424242424242', brand: 'visa', expMonth: 3, expYear: 2031, cvc: '123' }
group.on('change' | 'complete' | 'brand', fn); // returns an unsubscribe; also DOM events mask3:card-change etc. on the number input
group.number; group.expiry; group.cvc;          // the Mask3 instances
group.destroy();
```

- **Number**: the `card` preset (Luhn, brand-aware grouping). A brand badge sits inside the field on the right (a generic card while unknown): visa, mastercard, amex, troy, discover, unionpay, jcb, diners, maestro. The badge is a background, so screen readers skip it; the brand is announced once in a polite live region the input is described by ("Card brand: Visa", in en, tr, de, fr, es).
- **Expiry**: the `expiry` preset shown as `03 / 31` with the placeholder `MM / YY` (unless the input has one). A pasted or autofilled four-digit year (`12/2030`, `122030`) becomes `12 / 30`. A native form submit and `new FormData(form)` still post `03/31`, what the preset posts on its own; anything that reads the input directly (`input.value`, `group.expiry.value`, jQuery `serialize()`, hand-built AJAX) gets `03 / 31`, so strip the spaces there or send `group.value` / `group.expiry.unmaskedValue` (`2031-03`). Past months are invalid.
- **Security code**: 4 digits for Amex (a card-front icon), 3 for every other brand (a card-back icon with "123"), 3 or 4 while the brand is unknown.
- **Focus**: when the user completes a field with a valid value at its end, focus moves on (number, expiry, code). The number moves on only at the brand's longest length (Amex 15, Diners 14, Visa, Mastercard and Troy 16, others 19), so a 16-digit UnionPay or Maestro stays focused and the user tabs on; Backspace in an empty field goes back to the end of the previous one. Values set from code and invalid pastes never move focus.
- Each input keeps its own native validity, so `required`, `checkValidity()` and `validateForm()` work as for any masked input.

The icons are small inline SVGs: plain text badges in brand-like colours (not the brands' logos) and neutral card outlines, set as data URIs; nothing is fetched. A strict Content Security Policy needs `img-src data:` for them. The icon sizes follow `--mask3-card-icon-width` (default `1.75em`); Bootstrap's `.is-invalid` icon takes the badge's place while a field is invalid.

![The same card form with an American Express number grouped 4, 6 and 5 digits and an AMEX badge, the expiry 12 / 30, and a 4-digit security code 1234 with a card-front icon.](docs/images/card-group-amex.png)

Without JavaScript setup, mark a wrapper and its three inputs; the global script (or `import '@ozankurt/mask3/auto'` together with `import '@ozankurt/mask3/css'` for the icons) sets them up and loads the card module only when such a group is on the page:

```html
<div data-mask3-card data-mask3-card-brands="visa,mastercard" data-mask3-card-locale="tr">
    <input name="cc_number" data-mask3-card="number">
    <input name="cc_exp" data-mask3-card="expiry">
    <input name="cc_cvc" data-mask3-card="cvc">
</div>
```

React and Vue take three refs:

```jsx
import { useMask3Card } from '@ozankurt/mask3/react';
const group = useMask3Card({ number, expiry, cvc }, { onChange: setCard }); // group.current is the controller
```

```js
import { useMask3Card } from '@ozankurt/mask3/vue';
const { group, value, valid } = useMask3Card(numberRef, expiryRef, cvcRef);
```

In Alpine, Svelte, Angular and jQuery pages use the data attributes. In Laravel, `<x-mask3::card />` renders the three labelled inputs with `autocomplete` `cc-number`, `cc-exp` and `cc-csc`; the [laravel-mask3 README](https://github.com/OzanKurt/laravel-mask3#card-group) shows the server rules for the three posted values.

**Security note.** This group formats and validates card data in your own page. Unlike Stripe Elements, whose fields live in Stripe's iframe so the card number never touches your page (keeping you in the lightest PCI DSS scope, SAQ A), card data typed here is in your DOM and form. If you take payments, prefer your payment provider's hosted fields; use this where your system is meant to handle card data and is in PCI DSS scope for it. Never log or store the full number or CVC.

## Frameworks

```jsx
import { MaskInput } from '@ozankurt/mask3/react';
<MaskInput mask="date" options={{ locale: 'tr' }} unmasked value={date} onAccept={(s) => setDate(s.unmasked)} />
```

```vue
<script setup>
import { Mask3Input, vMask3 } from '@ozankurt/mask3/vue';
</script>
<input v-mask3="'iban'">
<Mask3Input v-model="price" :mask="{ mask: 'currency', currency: 'TRY' }" unmasked />
```

```html
<!-- Alpine.plugin(mask3Plugin) from '@ozankurt/mask3/alpine' -->
<input x-mask3="'iban'" x-model="iban">
<input x-mask3="{ mask: 'decimal' }" x-mask3:model="amount">
```

```svelte
<input use:mask3={{ mask: 'card', onAccept: (s) => (card = s.unmasked) }} />
```

```ts
// Angular: imports: [Mask3Directive] from '@ozankurt/mask3/angular'
<input [formControl]="iban" mask3="iban">
<input [formControl]="price" [mask3]="{ mask: 'currency', currency: 'TRY' }" [mask3Unmasked]="true">
```

```js
$('#iban').mask3('iban');
$('#iban').mask3('unmaskedValue');
```

mask3 formats in a capture-phase `input` listener, so `x-model`, `v-model` and React's `onChange` already see the masked text.

## Laravel

`ozankurt/laravel-mask3` adds `tckn`, `vkn`, `iban`, `card`, `plate_tr`, `isbn`, `ean13`, `imei`, `postal_tr` and `swift` rules (plus `Mask` for patterns), an unmask helper, `<x-mask3::input>`, `<x-mask3::card>` and `@mask3Scripts` served from your own domain. See [OzanKurt/laravel-mask3](https://github.com/OzanKurt/laravel-mask3).

## Where the ideas come from

- From **imask**: typed values, range blocks, dynamic masks picked by what was typed, a `pipe`-style formatter without an input.
- From **Inputmask**: one short pattern string with optional parts, repeats and alternation, ready aliases, setup through `data-` attributes.
- New here: checksummed presets, native validation with localized messages, a form validator that also covers tel3 and plain fields, select3 tag masking, and `describe()` for agents.

## Development

```bash
npm test          # vitest (jsdom)
npm run typecheck
npm run screenshots  # recapture docs/images/ from the showcase (run the build first; needs the mask3.localhost vhost or SCREENSHOT_BASE)
npm run build     # tsup, Angular ngc, assets, size report; also refreshes ../laravel-mask3/resources/dist if checked out there
cd ../laravel-mask3 && vendor/bin/pest
```
