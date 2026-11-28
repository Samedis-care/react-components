# DataGrid's column filter labels its condition select and its value fields

- **Date:** 2026-11-28
- **Kind:** behavior
- **Scope:** `standalone/DataGrid` (the column filter popup), and the grids built on it
  (`BackendDataGrid`, `CRUD`)

## What changed

- The condition select of a text, number, date and date-time filter shows the label
  "Condition". A chained condition's select is "Condition 2", "Condition 3" and so on.
  It is a MUI `TextField` with `select` now, so it takes the theme's `MuiTextField`
  default props (such as `variant`), as the value field next to it does, and its label
  matches its look.
- The value field shows the label "Value", and the two fields of "In range" show "From"
  and "To". The date and date-time pickers show their names ("Date", "Date and time",
  "From", "To") as visible labels too, where they had them only as `aria-label`.
- The radio group of a boolean filter is named "Value", by a `FormLabel` shown above
  "Any", "Yes" and "No".
- The search field of an enum filter with more than 10 entries shows the label "Search
  values". Its placeholder "Search…" stays, and shows once the field has focus, as in MUI.
- The labelled fields and pickers get `margin="dense"` (8px above, 4px below), so a label
  in the outline does not run into the field above it. The popup is taller by that much.
- New translation keys, in every locale:
  `standalone.data-grid.content.filter-condition.label` ("Condition"),
  `standalone.data-grid.content.filter-condition.numbered` ("Condition {{NUMBER}}"),
  `standalone.data-grid.content.filter-value.value` ("Value") and
  `standalone.data-grid.content.set-filter.search-label` ("Search values").

## Why

The condition select, the value fields and the boolean radio group had no accessible
name, so a screen reader said "combobox" and "edit text" with nothing telling what they
are for, twice once a chained condition appeared. The two fields of a range could not be
told apart, by sighted users either. The enum search was named only by its placeholder,
which goes away while typing and is too pale to read (WCAG 4.1.2, 1.3.1, 3.3.2).

## Migration

Nothing to do for the apps. Expect the labels, and the taller popup, in screenshots.
Tests can find the fields by name: `getByRole("combobox", { name: "Condition" })`,
`getByRole("textbox", { name: "Value" })`, `getByRole("radiogroup", { name: "Value" })`.
Theme overrides or CSS that select the condition select as a direct child of the popup's
grid item find it inside a `.MuiTextField-root` now. An app whose theme gives
`MuiTextField` and `MuiSelect` different `variant`s sees the condition select in the
`MuiTextField` one.
