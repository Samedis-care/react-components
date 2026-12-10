# The import reads a number shown with zeros in front, and a time without a date, as the cell shows them

- **Date:** 2026-12-10
- **Kind:** behavior
- **Scope:** CRUD import wizard (`backend-components/CRUD/Import`): the rows that step 1
  (Upload data, `useImportStep1FileUploadProps`) reads from the file, which every conversion
  (`ConversionScriptFn`: an `importConfig` entry or a script typed in the developer importer)
  gets as `record`

## What changed

Two kinds of cells arrive in `record` in a new form:

- A number whose format writes zeros in front of it, as for a code, arrives as the text the
  cell shows. Such a format has two or more `0` placeholders and no decimals, digit grouping,
  percent, fraction or exponent: `00000` (a postal code), `000000`, `000-00-0000`,
  `"D-"00000`. A locale tag without a currency (`[$-407]00000`) adds nothing, as in Excel.
- A time without a date (a date cell that holds less than one day, such as 08:30 typed into a
  cell) arrives as `hh:mm:ss`, also in a workbook that counts its dates from 1904.

| The cell shows | Number format             | Before                  | Now             |
| -------------- | ------------------------- | ----------------------- | --------------- |
| 01067          | `00000`                   | `"1067"`                | `"01067"`       |
| 012-34-5678    | `000-00-0000`             | `"12345678"`            | `"012-34-5678"` |
| D-01067        | `"D-"00000`               | `"1067"`                | `"D-01067"`     |
| 08:30          | `hh:mm`                   | `"1900-01-00T08:30:00"` | `"08:30:00"`    |
| 1:15 PM        | `h:mm AM/PM`              | `"1900-01-00T13:15:00"` | `"13:15:00"`    |
| 08:30          | `hh:mm`, 1904 date system | `"1904-01-01T08:30:00"` | `"08:30:00"`    |

Every other cell arrives as before: any other number as JavaScript writes it, without its
format (`"1234.5"` for 1.234,50 €, `"0.30000000000000004"` for a sum shown as 0,30,
`"4.917012345678901e+21"` from 10^21 on), a date with its time and without an offset
(`"2024-03-31T08:30:00"`, the same in every timezone), a boolean as `"TRUE"` or `"FALSE"`.
The documentation of `ConversionScriptFn` now says what `record` holds.

## Why

A postal code, an article number or another code that a sheet keeps as a number, with its
leading zeros shown by the format, lost them: 01067 arrived as "1067", and a conversion had to
know the code's length to pad it back. A time arrived as a date string of day 0,
"1900-01-00T08:30:00", which `new Date` cannot read (an Invalid Date).

## Migration

Required for any app with a conversion that reads a time cell or a number with such a format:

- A code: `record.Zip.padStart(5, "0")` and `Number(record.Zip)` still work for a format of
  zeros alone (`00000`). For a format with other characters (`000-00-0000`, `"D-"00000`) the
  value now holds them, so `Number(…)` gives `NaN`: take the text as it is, or remove them
  first (`record.Ssn.replace(/\D/g, "")`).
- A time: the value is the time itself. Replace code that cut it out of the old string, such
  as `record.Start.slice(11, 16)` or `record.Start.split("T")[1]`, with `record.Start`
  (`"08:30:00"`) or `record.Start.slice(0, 5)` (`"08:30"`).
