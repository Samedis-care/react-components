# A decimal field's read-only view and grid cells show the number in the field's `format`

- **Date:** 2026-12-07
- **Kind:** behavior
- **Scope:** `ModelDataTypeDecimalRendererCC` with a `format`, under a visibility that is not
  editable: its read-only view (e.g. `ModelVisibilityView`) and its grid cells
  (`ModelVisibilityGridView`, the backend data grid, the import preview)

## What changed

The read-only view and the grid cells format the number with the renderer's `format`, as its
`DecimalInputField` does while the field is editable. With `format: { style: "percent" }` the
value 0.75 of a field labeled "Rate" shows as "Rate: 75%" (in a grid cell "75%"), and with
`format: { minimumFractionDigits: 2, maximumFractionDigits: 2 }` 1234.5 shows as "1,234.50".
Before, both ignored `format` and showed the plain number: "0.75", "1,234.5".

## Why

A field showed one text while it was edited and another when it was not: a percentage read
"75%" in the edit form and "0.75" in the view and in the grid.

## Migration

Nothing to do for a `ModelDataTypeDecimalRendererCC` without `format`: its read-only view and
grid cells show the number as before. With a `format`, expect the formatted number in the
read-only view and the grid cells, also in screenshots.
