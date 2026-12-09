# filterSortPaginate compares number filters as decimal numbers

- **Date:** 2026-12-09
- **Kind:** behavior
- **Scope:** `utils/filterSortPaginate`: `filterSortPaginate`, `filterSortPaginate2`

## What changed

The number conditions of a column filter compare decimal numbers: `lessThan`,
`lessThanOrEqual`, `greaterThan`, `greaterThanOrEqual`, `inRange`, and `equals` and `notEqual`
on a column of type `number`. A row's value and the filter's `value1` and `value2` are read with
`parseFloat`. They used to be read with `parseInt`, which drops the decimals, so only whole
numbers were compared:

- "Greater than 2.5" (`{ type: "greaterThan", value1: "2.5", value2: "" }`) left out a row with
  2.7, because both read as 2. Now it keeps 2.7 and drops 2.4.
- "Equals 2" kept the rows with 2.4 and 2.7. Now it keeps only the rows with 2.
- "In range 2.45 to 2.7" kept a row with 2.4. Now it keeps the rows from 2.45 to 2.7, the bounds
  included.

Whole numbers compare as before. A text is still read up to its first character that is not
part of a number, so "2,5" still reads as 2.

## Why

The DataGrid's filter popup lets the user type a decimal number into a number column's filter,
and a backend compares it as a decimal number. Rows filtered locally now match what a backend
returns for the same filter.

## Migration

Nothing to do for a `loadData` that passes the DataGrid's parameters on to `filterSortPaginate`:
its number filters now keep the rows the user asked for.

Required for a caller that builds a number filter itself and relies on the decimals being
dropped, such as an `equals 2` meant to keep 2.7: filter for the range instead, or the rows with
decimals drop out.

```ts
// before: kept 2, 2.4 and 2.7; now keeps only 2
fieldFilter: { amount: { type: "equals", value1: "2", value2: "" } }
// after: keeps 2, 2.4 and 2.7
fieldFilter: {
	amount: {
		type: "greaterThanOrEqual",
		value1: "2",
		value2: "",
		nextFilterType: "and",
		nextFilter: { type: "lessThan", value1: "3", value2: "" },
	},
}
```
