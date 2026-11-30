# DataGrid's "Reset all" loads once and keeps a controlled selection

- **Date:** 2026-11-28
- **Kind:** behavior
- **Scope:** `standalone/DataGrid`, `backend-components/DataGrid`, `backend-components/Selector` (`BackendDataGridMultiSelect`)

## What changed

- Reset → "Reset all" loads the grid once, at once, with the default query. It used
  to start that load and then, 500ms later, wipe the rows and load the same query
  again whenever the search, a filter, a sort or the custom data had changed, and
  also with nothing changed when the grid has no `defaultCustomData`. Without the
  `selection` prop, `onSelectionChange(false, [])` is now reported once instead of
  twice.
- A grid with the `selection` prop keeps its selection on "Reset all", as it does on
  a reload, and calls no `onSelectionChange`. It used to clear the selection and
  report `onSelectionChange(false, [])`, so a `BackendDataGridMultiSelect` field lost
  its value.
- Without the `selection` prop nothing else changes: "Reset all" clears the selection
  and reports it.
- In general, a query change that comes in the same update as a fresh load no longer
  queues the debounced reload of its own, and a reload still waiting for its debounce
  is dropped then: that load already reads the new query.

## Why

On a slow backend the user saw the loader, the rows, the loader and the rows again
after "Reset all". A controlled selection is the parent's value, as a picker's value
is (see [A controlled DataGrid selection survives reloads](2026-11-05-data-grid-controlled-selection-survives-reloads.md)):
"Reset all" resets the grid's view (search, filters, sorts, columns, widths), not the
value of a form field that shows a grid.

## Migration

Nothing to do. A grid that passes `selection` now keeps it across "Reset all" as
across every reload; Delete, Edit and the custom data action buttons may then act on
rows the reset result does not show.
