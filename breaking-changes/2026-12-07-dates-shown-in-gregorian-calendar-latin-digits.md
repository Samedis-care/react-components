# Dates are shown in the Gregorian calendar and Latin digits, which the date pickers take

- **Date:** 2026-12-07
- **Kind:** behavior
- **Scope:** `utils/dateOnlyUtils` (`formatDateOnly`), the model's date and date-time types
  and renderers (`ModelDataTypeDate`, `ModelDataTypeDateNullable`, `ModelDataTypeDateTime`,
  `ModelDataTypeDateTimeNullable` and their Material-UI and UIKit renderers: grid cells,
  read-only views, `stringify`)

## What changed

`formatDateOnly` and the model's date-time renderers write dates in the Gregorian calendar
and Latin digits in every locale. Before, they wrote them in the locale's own calendar and
digits, as Intl does by default.

- Of the locales of the languages the library ships translations for, only uz-AF changes:
  2026-01-05 is shown as `2026-01-05`, no longer `۱۴۰۴-۱۰-۱۵` (the Persian calendar in
  Eastern Arabic digits); a date-time as `2026-01-05 13:30:07`, no longer
  `۱۴۰۴-۱۰-۱۵ ۱۳:۳۰:۰۷`. Every other of these locales already used both.
- A locale passed to `formatDateOnly` directly changes the same way: th-TH writes
  `05/01/2026`, no longer `05/01/2569` (Buddhist), fa-IR and ar-EG write Latin digits.
- `formatDateOnly`'s `options` can still choose another calendar or numbering system
  (`{ calendar: "persian", numberingSystem: "arabext" }`).

## Why

The date pickers (moment) take Gregorian dates in Latin digits only, and `CCI18nProvider`
gives them the order and separators the renderers show. In uz-AF the grid showed
`۱۴۰۴-۱۰-۱۵` while the picker showed and took `2026-01-05`, so a date could not be typed as
it was shown, and a date read in a grid was another one in a form.

## Migration

Nothing to do for an app that shows dates through the library's renderers or
`formatDateOnly`.

An app that formats dates itself (`toLocaleDateString(locale, options)`,
`toLocaleString(locale)`, `Intl.DateTimeFormat`) still writes uz-AF's own calendar and
digits there. To show the same dates as the library, pass
`calendar: "gregory", numberingSystem: "latn"` with its options, or format date-only values
with `formatDateOnly`.

```ts
date.toLocaleDateString(locale, {
	calendar: "gregory",
	numberingSystem: "latn",
	year: "numeric",
	month: "2-digit",
	day: "2-digit",
});
```
