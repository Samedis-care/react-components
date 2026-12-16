# Localized numbers: the language's group separator is always ignored

- **Date:** 2026-12-16
- **Kind:** behavior
- **Scope:** `utils` (`parseLocalizedNumber`, `delocalizeNumber`), and the inputs that parse with
  them (`DecimalInputField`, `CurrencyInput`, and the renderers built on them,
  `ModelDataTypeDecimalRendererCC` and `ModelDataTypeDecimalCurrencyRendererCC`)

## What changed

- **The group separator of the components-care language is ignored** wherever it stands before the
  decimal separator, whatever the number of digits around it. In de, which groups with `.`, "1.5"
  is 15 and "1.2345" is 12345; in en, which groups with `,`, "1,5" is 15.
- **Only the language's decimal separator is one**: "1,5" in de and "1.5" in en are 1.5.

Before, a single group separator was read as the decimal separator unless the digits around it
formed a group ("1.234"), and several that didn't form the language's groups made the text no
number. This replaces these parts of
[Localized numbers take either . or , as decimal separator](2026-10-15-localized-numbers-take-either-decimal-separator.md)
and
[A number whose . and , don't fit the locale's format is invalid](2026-11-13-localized-numbers-mixed-separators-invalid.md).
`IntegerInputField` already read its text this way.

| Language | Text          | Before   | Now     |
| -------- | ------------- | -------- | ------- |
| de       | `1.2345`      | 1.2345   | 12345   |
| de       | `1.23`        | 1.23     | 123     |
| de       | `.234`        | 0.234    | 234     |
| de       | `1123.456`    | 1123.456 | 1123456 |
| de       | `1.5`         | 1.5      | 15      |
| de       | `0.500`       | 0.5      | 500     |
| de       | `1.234.5`     | invalid  | 12345   |
| de       | `1.2345,00 €` | invalid  | 12345   |
| en       | `1,2345`      | 1.2345   | 12345   |
| en       | `1,5`         | 1.5      | 15      |
| en-IN    | `1,234,567`   | invalid  | 1234567 |
| de       | `1.234`       | 1234     | 1234    |
| de       | `1,5`         | 1.5      | 1.5     |
| en       | `1.2345`      | 1.2345   | 1.2345  |

Unchanged:

- A `.` or `,` after the decimal separator makes the text no number: "1,234.5" in de, "1.234,5"
  and "1.234.5" in en.
- A `.` or `,` that is neither of the language's separators is read as the decimal separator:
  "1.5" is 1.5 in fr, ru and uz, which group with a blank, and "1,5" is 1.5 in de-CH.

The separators are those of the format the text is read with. In de-AT, which groups amounts of
money with `.` and other numbers with a blank, "1.5" is 15 in a `CurrencyInput` and 1.5 in a
`DecimalInputField`.

## Why

A `DecimalInputField` in de shows 1234 as "1.234". A 5 typed after it, meant as 12345, was saved
as 1.2345 without notice, and a Backspace saved 1.23. Both now save the number the user meant,
12345 and 123, and the field shows it grouped when the user leaves it.

## Migration

- Users whose keypad only offers the separator of another region, such as a phone set to an English
  region with the app in German, can't type decimals: "1.5" is 15, which the field shows once they
  leave it. The decimal separator of the keypad is that of the device's region.
- The same goes for a pasted number in another format: "1234.56" is 123456 in de.
- Required for any app that passes text in another format than the components-care language's to
  `parseLocalizedNumber` or `delocalizeNumber`, such as the "1234.56" of a file or an API: parse it
  with `Number`. Otherwise it gets 123456 while the language is de.
- Numbers of 1000 and more that users edited digit by digit before may have been saved as a
  fraction, e.g. 1.2345 for 12345.
