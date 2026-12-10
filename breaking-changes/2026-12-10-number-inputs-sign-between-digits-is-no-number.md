# Text with a sign between digits is no number

- **Date:** 2026-12-10
- **Kind:** behavior
- **Scope:** `utils` (`delocalizeNumber`, `parseLocalizedNumber`), and the inputs that parse with
  them (`DecimalInputField`, `CurrencyInput`, and the renderers built on them)

## What changed

A text with a minus or plus sign (`-`, `−` or `+`) between two digits no longer parses, as
[a letter](2026-12-04-number-inputs-letters-are-no-number.md) or
[a mark](2026-12-07-number-inputs-foreign-marks-are-no-number.md) between them already didn't:
`parseLocalizedNumber` returns `NaN`, and `delocalizeNumber` returns `"NaN"`. That is "5-3",
"5 - 3", "5+3" and "12.5-3", also with the format's symbols around them ("5-3 €"). Before, the
sign was dropped and the digits on both sides of it joined: "5-3" was read as 53, "12.5-3" as
12.53.

A sign before the first digit is still the number's sign ("-5", "+5", "€ -5,00", "CHF-5.00"),
and a sign after the last digit is still left out ("5-" is 5). No format of a locale with Latin
digits writes a sign between digits, so no input stops reading back a text it writes itself.

`DecimalInputField` and `CurrencyInput` flag such text as they flag letters: they don't call
`onChange`, keep the text and the previous value, and show "Enter a number, such as 1,234.56" (in
the field's format and the components-care language) in place of `helperText`, until a valid edit
or a new value.

| Locale | Options | Input     | Before | Now     |
| ------ | ------- | --------- | ------ | ------- |
| en     |         | `5-3`     | 53     | invalid |
| en     |         | `5 - 3`   | 53     | invalid |
| en     |         | `5+3`     | 53     | invalid |
| en     |         | `12.5-3`  | 12.53  | invalid |
| de     | EUR     | `5-3 €`   | 53     | invalid |
| en     |         | `-5`      | -5     | -5      |
| en     |         | `+5`      | 5      | 5       |
| nl     | EUR     | `€ -5,00` | -5     | -5      |
| en     |         | `5-`      | 5      | 5       |

## Why

The number inputs read their text as the number it shows. A sign between digits, such as a
subtraction typed into the field, means something the field can't store, and dropping it saved
another number without notice: "5-3" was saved as 53.

## Migration

Nothing to do in code.

- Code that calls `parseLocalizedNumber` or `delocalizeNumber` on text from elsewhere (an import,
  a paste) gets `NaN` for text with a sign between digits, such as a range ("5-10") or a phone
  number.
- Values typed with a sign between digits before may have been saved as a different number, e.g.
  "5-3" as 53.
