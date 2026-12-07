# The date-time pickers take times on the clock the date-time renderers show them on

- **Date:** 2026-12-07
- **Kind:** behavior
- **Scope:** `framework/CCI18nProvider` and `Framework`'s date-time picker
  (`LocalizedDateTimePicker` and what is built on it: `DateTimeInput`, the model's date-time
  renderers, the DataGrid's date-time filters); moment's global locale

## What changed

`CCI18nProvider` (which `Framework` renders) sets moment's time formats (`LT`, `LTS`) of the
current locale to the ones the date-time renderers display times in (`toLocaleString`): Intl's
12- or 24-hour clock, where AM/PM goes, whether the hour has a leading zero, and the text
between the parts, with plain spaces where Intl writes no-break ones. It does so as it sets
moment's short date format (`L`) since
[2026-11-26](2026-11-26-date-pickers-take-dates-as-shown.md). MUI's date-time picker reads
its default clock (`ampm`) from `LT`, so its field, its time columns, its validation message
and the name of its calendar button use the clock the renderers show the time on.

- 24 hours where moment fell back to en's 12-hour `h:mm A`: en-ZA, en-NG, en-KE, en-TZ,
  en-UG, en-MT, en-ZW and 27 more English regions (`HH:mm`), en-DK and en-ID (`HH.mm`).
- 12 hours (`h:mm A`) where moment had 24: es-MX, es-AR, es-CL, es-CO, es-PE, es-VE and 11
  more Latin American regions, en-SG, fr-TN, fr-DJ, fr-MR, fr-SY, fr-TD and fr-VU.
- A leading zero or other text between the parts: ru-RU and the other Russian regions
  `HH:mm` (was `H:mm`), en-IL `H:mm`, es-BR and es-BZ `HH:mm`, fr-CA `HH[ h ]mm`
  (`13 h 30`).
- Where moment's `LT` and `LTS` already are the renderers' (en-US, en-GB, de, fr, it, nl, uz,
  es-ES and most of their regions), nothing changes.
- AM/PM is written in moment's text of the language (`PM`), also where the renderers show
  Intl's (`p.m.`).
- A region whose formats now differ from its language's gets a moment locale of its own name,
  based on the language's: `moment.locale()` gives `"ru-ru"` in ru-RU (was `"ru"`).

The picker's field writes the time as MUI's does, with a colon (`L HH:mm`, `L hh:mm A`), also
where the renderers separate hours and minutes otherwise (`13.30`, `13 h 30`); it takes the
digits of each part the same way.

## Why

The renderers and grids show times with Intl, the date-time pickers on the clock of moment's
`LT`. Where the two differed, a time typed as it was shown became another time or no valid
time: in en-ZA the grid showed `13:30` and the field expected `01:30 PM` (13 typed into its
hour gave no 13:30), in es-MX the grid showed `1:30 p.m.` and the field expected `13:30`
(1 typed into its hour gave 01:30 at night).

## Migration

Nothing to do. An app that formats with moment's `LT` or `LTS` under the global locale
(`moment(value).format("L LT")`) gets the time as the library's renderers show it in these
locales. An app that compares `moment.locale()` with a language code gets the region's name
in these regions (`"ru-ru"`). An app that wants another clock in a picker passes `ampm`.
