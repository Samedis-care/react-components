# A hidden DataGrid column keeps its sort and filter, and the column settings mark them

- **Date:** 2026-11-28
- **Kind:** behavior
- **Scope:** `standalone/DataGrid` (the column settings that "Columns" opens)

## What changed

- Ticking or unticking "Visible" in the column settings no longer clears the column's filter. Showing or hiding a column leaves the grid's sort and filters as they are, so it does not reload the rows either:
  - A column the user hides keeps sorting and filtering the list.
  - A column hidden by default (`hidden: true`) keeps the filter a `defaultFilter` or `overrideFilter` puts on it when the user shows it. Before, showing it dropped that filter and reloaded the list.
- The column settings mark each column that sorts or filters the list, hidden or not, after its name: an arrow and the column's place among the sorts (as in its header), and a funnel for a filter. Assistive technology reads them as "Sort 1: descending", "Filtered" (translated in every locale), in the row header and as the description of the column's "Visible" checkbox.
- New theme slot and `classes` key `settingsColumnQuery`: the marks of one column.

"Reset filter", "Clear filters", "Reset sort settings" and "Reset all" clear or reset the sorts and filters of hidden columns as before.

## Why

As in MUI's data grid, column visibility and the query are separate: hiding a column changes what is shown, not which rows are loaded, so an app can sort or filter by a column it hides by default. The grid shows a column's sort and filter only in its header, so the column settings mark what a hidden column still does to the list.

## Migration

- Nothing to do. Expect the marks after the names of sorted and filtered columns in screenshots of the column settings.
- A theme can style the marks with `styleOverrides.settingsColumnQuery` of `CcDataGrid`, or a grid with `classes.settingsColumnQuery`.
