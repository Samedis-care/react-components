# Text with letters the format doesn't write is no number

- **Date:** 2026-12-04
- **Kind:** behavior
- **Scope:** `utils` (`delocalizeNumber`, `parseLocalizedNumber`), and the inputs that parse with
  them (`DecimalInputField`, `CurrencyInput`, and the renderers built on them)

## What changed

A text with a letter that is no part of the format's own symbols no longer parses:
`parseLocalizedNumber` returns `NaN`, and `delocalizeNumber` returns `"NaN"`. That is the symbol
of another currency or a unit ("kr. 5", "5 kg"), a currency code where the format writes a
symbol ("EUR 5" in a field that shows "€5.00"), and letters between the digits ("5a3"). Before,
the letters were dropped, and a `.` or `,` in them could be read as the decimal separator.

The format's own symbols may still be typed or left out: the currency symbol or code it writes
("€", "CHF", "Cg."), and the name of a unit or currency in each of its forms ("1 kilogram",
"5 kilograms"). Blanks between the digits are no letters ("1 234,5" in fr).

Every `.` and `,` now counts in the check whether the text fits the locale's format, also one
without a digit next to it: "1.234 . 5" in de is invalid.

`DecimalInputField` and `CurrencyInput` flag such text as they flag text without a number: they
don't call `onChange`, keep the text and the previous value, and show "Enter a number, such as
1,234.56" (in the field's format and the components-care language) in place of `helperText`,
until a valid edit or a new value.

| Locale | Options             | Input       | Before | Now     |
| ------ | ------------------- | ----------- | ------ | ------- |
| en     |                     | `kr. 5`     | 0.5    | invalid |
| en     | EUR                 | `kr. 5`     | 0.5    | invalid |
| en     | EUR                 | `EUR 5`     | 5      | invalid |
| de     |                     | `5 kg`      | 5      | invalid |
| de     |                     | `Fr. 7.5`   | 75     | invalid |
| en     |                     | `5a3`       | 53     | invalid |
| en     |                     | `5 kr 3`    | 53     | invalid |
| de     |                     | `1.234 . 5` | 12345  | invalid |
| en     |                     | `5 . 3`     | 5.3    | 5.3     |
| en     | CHF                 | `CHF 5.00`  | 5      | 5       |
| en     | unit `hour`, `long` | `5 hours`   | 5      | 5       |
| fr     |                     | `1 234,5`   | 1234.5 | 1234.5  |

## Why

The number inputs read their text as the number it shows. Letters the field doesn't write mean
something the field can't store, and dropping them saved another number without notice: "kr. 5"
was saved as 0.5, "5a3" as 53.

## Migration

Nothing to do in code.

- In a `DecimalInputField` with a unit beside the input (an input adornment), a user who types
  the unit ("5 kg") now sees the message and types the number alone. To accept the typed unit,
  format with it instead, `format={{ style: "unit", unit: "kilogram" }}`: the field then writes
  "5 kg" in its text and reads it back, but shows no unit while it is empty.
- Values typed with letters before may have been saved as a different number, e.g. "kr. 5" as
  0.5 and "5a3" as 53.
