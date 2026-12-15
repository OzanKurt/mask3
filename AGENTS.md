# AGENTS.md

Guide for coding agents and contributors working on this repository. Users of the library want [skills/mask3/SKILL.md](skills/mask3/SKILL.md) instead.

## What this is

`@ozankurt/mask3`: input masks with validation, zero runtime dependencies and zero third-party requests, plus `ozankurt/laravel-mask3` in `packages/laravel`. Sibling of `@ozankurt/tel3` and `@ozankurt/select3`; integrations with them are duck-typed and never import them.

## Hard rules

- **No third-party requests and no runtime dependencies** in the published package.
- **PHP namespace is `OzanKurt\Mask3`** (capital K).
- Checksums exist twice (`src/presets/checksums.ts`, `packages/laravel/src/Checksums.php`); change both and their tests together.
- The pattern syntax exists twice too (`src/core/pattern.ts`, `packages/laravel/src/Pattern.php`).
- Escape every value the Blade component computes (`e()`): `ComponentAttributeBag` prints values as given.
- Code comments and Git content in English. No AI attribution in commits.

## Map

| Path | What |
|---|---|
| `src/core/pattern.ts` | pattern parser and compiler to an instruction program |
| `src/core/conform.ts` | NFA that runs text through a program; template |
| `src/core/number.ts` | number, currency, percent masker (Intl) |
| `src/core/masker.ts` | `Masker` interface, pattern and dynamic maskers, preset registry |
| `src/core/api.ts` | `format`, `formatUnmasked`, `unformat`, `check`, `describe` |
| `src/core/Mask3.ts` | the controller: events, caret, deletion through literals, validity, hidden input |
| `src/presets/` | built-in presets and checksums |
| `src/form.ts`, `src/tel3.ts`, `src/select3.ts`, `src/auto.ts` | form validator, integrations, `data-mask` setup |
| `src/frameworks/` | React, Vue, Alpine, Svelte, jQuery, Angular adapters |
| `packages/laravel/` | rules, unmask helper, Blade component, asset route |

## Invariants

- Conforming is idempotent: `conform(conform(x)) === conform(x)`. The controller relies on it to reformat the whole field on every edit.
- The caret is mapped by counting slot characters before it, never by string positions.
- Eager literals are added only when every live path agrees on them.
- Empty values are valid everywhere; `required` handles emptiness.

## Commands

```bash
npm test                 # vitest (jsdom)
npx tsc --noEmit -p .    # typecheck (Angular is excluded; it builds with ngc)
npm run build            # tsup, ngc, assets, size report; rewrites packages/laravel/resources/dist
cd packages/laravel && vendor/bin/pest
```

On Windows run PHP as `php.exe` from Git Bash. Browser checks go through the Laragon vhost `http://mask3.localhost/examples/` (docroot is the repo root); do not start an ad-hoc dev server.

## Conventions

- New preset: a factory in `src/presets/index.ts` with a `description`, a row in the README table, a test in `tests/engine.spec.ts`, and a Laravel rule if it has a checksum.
- New option: `Mask3Options` in `src/types.ts` with a one-line doc, `DEFAULTS` in `Mask3.ts`, `CONTROLLER_KEYS`, the README options table.
- New message: all five locales in `src/i18n/index.ts` (and `packages/laravel/lang/*` for server messages).
