# Date-times are shown with the date renderers' short date and a time that can't be misread

- **Date:** 2026-12-10
- **Kind:** behavior
- **Scope:** the model's date-time types and renderers (`ModelDataTypeDateTime`,
  `ModelDataTypeDateTimeNullable`, `ModelDataTypeDateTimeRendererCC`,
  `ModelDataTypeDateTimeNullableRendererCC`: grid cells, read-only views, `stringify`);
  `framework/CCI18nProvider` (moment's `LTS` in es-AR)

## What changed

The model's date-time renderers and `stringify` write the date as the date renderers do, with
the day and the month in two digits, and the time as the locale writes it, with its AM/PM on
a 12-hour clock. Before, they wrote Intl's default date and time (`toLocaleString(locale)`).

- The date has a two-digit day and month in every locale whose default has one digit: in
  en-US `01/05/2026, 1:30:07 PM` (was `1/5/2026, 1:30:07 PM`), in de-DE `05.01.2026, 13:30:07`
  (was `5.1.2026, 13:30:07`), in es-ES `05/01/2026, 13:30:07`, in nl-NL
  `05-01-2026, 13:30:07`. Locales whose default already had two digits (en-GB, fr-FR, it-IT,
  ru-RU, uz-UZ) don't change.
- In es-AR, the time has its AM/PM: 13:30 is `05/01/2026, 1:30:07 p. m.`, 01:30
  `05/01/2026, 1:30:07 a. m.`. Before, both were `5/1/2026, 01:30:07`: Intl's default writes
  es-AR's time on a 12-hour clock without AM/PM.
- In every other locale the time is written as before.
- In es-AR, moment's `LTS` is `h:mm:ss A` (was moment's `H:mm:ss` of es), the clock the
  renderers now show the time on; `LT` (`h:mm A`) and the date-time pickers' 12-hour clock
  stay as they were (see
  [2026-12-07](2026-12-07-date-time-pickers-take-times-on-the-clock-shown.md)).

## Why

The date-time renderers showed a date other than the date renderers and the date pickers
(`5.1.2026` next to `05.01.2026` in the same grid), and in es-AR a time that read the same at
01:30 and at 13:30.

## Migration

Nothing to do for an app that shows date-times through the model's date-time types.

An app that compares a date-time's `stringify` with a fixed text (in tests, or as a key)
gets the new text. An app that formats date-times itself (`toLocaleString(locale)`) still
writes one-digit days and months there, and es-AR's time without AM/PM; to write them as the
library does, call the type's `stringify`:

```ts
new ModelDataTypeDateTimeRendererCC().stringify(date);
```
