# DataGrid column settings list the columns in their order, offer "Show/Hide all", and the grid says "No columns" when every column is hidden

- **Date:** 2026-12-09
- **Kind:** behavior, i18n
- **Scope:** `standalone/DataGrid` and the grids built on it (`BackendDataGrid`, `CRUD`); new
  translation keys `standalone.data-grid.settings.show-hide-all`,
  `standalone.data-grid.content.no-columns` and `standalone.data-grid.content.no-columns-manage`

## What changed

- The column settings ("Columns") list the columns in the order of the `columns` prop, no
  longer sorted by name. Pinning a column leaves its row where it is. The column search keeps
  that order.
- The column settings end with a "Show/Hide all" checkbox next to "Close", as MUI X's columns
  panel does. It is ticked while every listed column is shown and mixed while some are; a click
  hides every listed column while all are shown, and shows them all otherwise. While the column
  search filters the list, it acts on the listed columns only. Like unticking "Visible", it
  keeps the columns' pins, sorts and filters and does not reload the grid.
- Every column can still be hidden. While no column is visible, the grid shows "No columns" in
  place of the rows (as a status message), with a "Manage columns" button that opens the column
  settings and moves focus to their search. The button is left out when the grid hides its
  column settings (`hideSettings`) or has no columns. The footer keeps counting the rows.

## Why

Sorted by name, the list did not match the grid the user looks at. Hiding every column left
rows of bare checkboxes with nothing pointing back to the settings, and showing a wide grid's
columns again took a click per column.

## Migration

Nothing to do; expect the new list order, the "Show/Hide all" checkbox and the "No columns"
message in screenshots. A test that reads the column settings in alphabetical order reads them
in the order of the `columns` prop now.
