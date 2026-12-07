# Text with a mark the format doesn't write is no number

- **Date:** 2026-12-07
- **Kind:** behavior
- **Scope:** `utils` (`delocalizeNumber`, `parseLocalizedNumber`), and the inputs that parse with
  them (`DecimalInputField`, `CurrencyInput`, and the renderers built on them)

## What changed

A text with a character that is no part of a number and no part of the format's own symbols no
longer parses, as [a letter](2026-12-04-number-inputs-letters-are-no-number.md) already didn't:
`parseLocalizedNumber` returns `NaN`, and `delocalizeNumber` returns `"NaN"`. That is the symbol
of another currency ("$5" or "£5" in a field that shows "€5.00"), a percent sign where the format
writes none ("75%" in a decimal field), a dash that is no minus sign ("–5"), and other marks
("#5", "5/2", "(5)"). Before, these characters were dropped: "$5" was read as 5 euros, "–5" as 5.

Part of a number are digits, blanks, the separators `.` and `,`, the locale's own separators
(an apostrophe that groups, as in de-CH, in either form: "1'234.5" or "1’234.5"), the minus
signs `-` and `−`, the plus sign `+`, and invisible formatting characters such as the
left-to-right mark (U+200E). The format's own symbols may still be typed or left out: "€" of a
euro format, "%" of a percent format, a unit.

`DecimalInputField` and `CurrencyInput` flag such text as they flag letters: they don't call
`onChange`, keep the text and the previous value, and show "Enter a number, such as 1,234.56" (in
the field's format and the components-care language) in place of `helperText`, until a valid edit
or a new value.

| Locale | Options | Input     | Before | Now     |
| ------ | ------- | --------- | ------ | ------- |
| en     | EUR     | `$5`      | 5      | invalid |
| en     | EUR     | `£5`      | 5      | invalid |
| de     | EUR     | `5 ₽`     | 5      | invalid |
| en     |         | `€5`      | 5      | invalid |
| en     |         | `75%`     | 75     | invalid |
| en     |         | `–5`      | 5      | invalid |
| en     |         | `(5)`     | 5      | invalid |
| en     |         | `5/2`     | 52     | invalid |
| en     |         | `1'234.5` | 1234.5 | invalid |
| en     | USD     | `$5`      | 5      | 5       |
| en     | EUR     | `€-5`     | -5     | -5      |
| en     |         | `+5`      | 5      | 5       |
| de-CH  |         | `1'234.5` | 1234.5 | 1234.5  |
| de-CH  |         | `1’234.5` | 1234.5 | 1234.5  |

## Why

The number inputs read their text as the number it shows. A symbol the field doesn't write means
something the field can't store, and dropping it saved another number without notice: "$5" in a
euro field was saved as €5.00, "–5" as 5, "5/2" as 52.

## Migration

Nothing to do in code.

- In a `DecimalInputField` with a symbol beside the input (an input adornment such as "%" or "$"),
  a user who types the symbol ("75%") now sees the message and types the number alone. To accept
  the typed symbol, format with it instead, `format={{ style: "percent" }}` or
  `format={{ style: "currency", currency: "USD" }}`: the field then writes the symbol in its text
  and reads it back, but shows no symbol while it is empty.
- Code that calls `parseLocalizedNumber` or `delocalizeNumber` on text from elsewhere (an import,
  a paste) gets `NaN` for text with a symbol its options don't write: pass the options the text is
  formatted with.
- Values typed with such marks before may have been saved as a different number, e.g. "$5" in a
  euro field as €5.00 and "–5" as 5.
