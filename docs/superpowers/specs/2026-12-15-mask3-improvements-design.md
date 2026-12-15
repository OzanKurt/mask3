# mask3 improvements

Ozan, 2026-12-15: "farklı farklı masklar ve improvementların hepsini yap", no questions. Calls below are mine.

## New presets

- `isbn` (ISBN-13 with check digit, 978/979), `ean13` (check digit), `imei` (15 digits, Luhn), `uuid`, `hex-color` (`#RRGGBB[AA]`), `swift` (BIC, 8 or 11), `vin` (17, no I/O/Q), `postal-tr` (01000-81999), `zip-us`, `ssn-us`, `mersis` (16 digits), `month` (MM/YYYY), `time12` (hh:mm AM/PM), `ipv6` (full form, eight groups).
- Phones stay with tel3.

## Controller

- `showMask: 'never' | 'focus' | 'always'` (default never): the rest of the template is shown inside the value (`(53_) ___ __ __`); typing, caret and deletion ignore it.
- `overwrite` (default from the preset: on for date, time, expiry, month): typing in the middle replaces the next slot instead of shifting.
- Undo and redo (Ctrl+Z / Ctrl+Y) with an own history, because programmatic edits clear the browser's.
- Numbers: ArrowUp/ArrowDown change the value by `step` (default 1) within min/max; paste understands `1,234.56`, `1.234,56` and `1234.56` whatever the locale.
- `autocomplete` hints for card (`cc-number`), expiry (`cc-exp`), CVC (`cc-csc`) when the input has none.
- `accept` events carry `meta` (card brand changes are visible without extra calls).
- Rejected characters set `data-mask3-reject` for 300 ms; `mask3.css` gives a short shake, off under `prefers-reduced-motion`.

## Laravel

- Rules `isbn`, `ean13`, `imei`, `postal_tr`, `swift` with the same checks as the browser.

## Tests and docs

- Tests for every preset and controller feature, an Alpine adapter test, examples page with every preset, README and SKILL updates.

## Non-goals

- IPv6 `::` compression (needs a parser, not a mask), email, phone masks.
