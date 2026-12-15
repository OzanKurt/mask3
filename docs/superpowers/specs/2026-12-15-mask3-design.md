# mask3 design

Approved by Ozan on 2026-12-15 (chat), Laravel package included in v1.

## Intent

An input mask library that takes the best of imask (typed values, blocks, dynamic masks, `pipe` style formatting, number masks) and Inputmask (short pattern syntax with optional parts, quantifiers and alternation, ready aliases, `data-` attribute setup, native-looking validation), with one clean API that is easy for users, developers and coding agents. It must work next to `@ozankurt/tel3` and `@ozankurt/select3`, and ship a Laravel companion that validates the same presets on the server.

## Goals

- Zero runtime dependencies, no third-party requests (KVKK/GDPR), ESM + IIFE builds, TypeScript types.
- One pattern language: `9` digit, `a` letter, `A` letter uppercased, `*` letter or digit, `&` letter or digit uppercased, `H` hex uppercased, `[...]` optional, `{n}` / `{n,m}` repeat, `(a|b)` alternation, `\` escape, `{name}` block.
- Blocks with `range` (auto zero padding: typing 3 in a month gives 03) and `validate` (called on every prefix).
- Number, currency and percent masks driven by `Intl.NumberFormat`; date and time masks driven by `Intl.DateTimeFormat`.
- Presets with checksums: IBAN (mod 97 + per-country length), TCKN, VKN, card (Luhn + brand), expiry, CVC, IPv4, MAC, TR plate, date, time, datetime, number, integer, decimal, currency, percent.
- Validation mode: native Constraint Validation (`setCustomValidity`), `aria-invalid` after the field is touched, stable error codes, messages in en/tr/de/fr/es.
- Pure functions for any validator stack: `format(value, mask)`, `unformat`, `check(value, mask)`, `describe(mask)`.
- Form validator (`validateForm`) that renders errors for every field of a form, masked or not, tel3 included.
- select3 integration: mask the tag input, only create tags that pass the mask.
- Adapters: React, Vue, Alpine, Svelte, jQuery, Angular; `data-mask` auto setup in the script-tag build.
- Laravel package `ozankurt/laravel-mask3` (namespace `OzanKurt\Mask3`): rules for every checksum preset plus a generic pattern rule, unmask helper, Blade component, `@mask3Scripts`, asset route.

## Non-goals

- Email mask (a mask is the wrong tool; use `type=email`).
- imask / Inputmask compatibility layer (can come later).
- Phone masks: tel3 owns phone input.

## Approach

A pattern compiles to a small instruction program (slot, literal, split, jump, block open/close). Conforming runs the program as a Thompson-style NFA over the typed text, keeping every live path in priority order. Literals are inserted automatically and also accepted when typed. Re-feeding a formatted value gives the same value, so the controller can always reformat the whole field and map the caret by counting slot characters. Deletions that land on a literal remove the nearest slot character instead.

Rejected: a per-character slot state machine (imask style) is larger and needs special cases for every mask type; regex-only validation (Inputmask style) cannot place literals while typing.

## Builder calls

- Presets ship inside the core bundle (small); no lazy loading.
- `eager` literal insertion on by default while typing forward, off while deleting.
- Custom element skipped: `data-mask` auto setup covers the declarative case and works with Livewire.
