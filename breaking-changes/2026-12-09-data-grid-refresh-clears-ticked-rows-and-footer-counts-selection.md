# DataGrid's Refresh clears the ticked rows, and the footer counts the selection

- **Date:** 2026-12-09
- **Kind:** behavior
- **Scope:** `standalone/DataGrid`, `backend-components/DataGrid` and CRUD built on it,
  `backend-components/Selector` (`BackendDataGridMultiSelect`)

## What changed

- Reset → "Refresh" clears the selected ids, as a search, a filter, a sort or a
  `forceRefreshToken` change does: an active select all stays on, the rows unticked from it
  are dropped, and `onSelectionChange` reports the change (nothing is reported when nothing
  was selected). It used to keep them, so Edit, Delete and the custom data action buttons
  still acted on rows the refreshed list no longer showed. A grid with the `selection` prop
  keeps its selection on "Refresh", as on every reload.
- After "Refresh", the select all checkbox of `limitSelectAll` is no longer checked for a
  kept selection: the first rows may have changed. A click selects the first rows again.
- While rows are selected, the footer's count starts with the number of selected rows:
  "Selected: 2 Total: 10" or "Selected: 2 Filtered: 3 Total: 10". On phones the short form
  starts with a check mark and the number ("✓2 #3/10"), and assistive technology reads the
  words. Two new texts in every language: `standalone.data-grid.footer.counts-selected` and
  `counts-filtered-selected`.
- With select all, the count (the footer's, `isDisabled`'s `numSelected`, `details.count` of a
  custom data action button) counts the rows that are not unticked once every matching row is
  loaded. An unticked id the query no longer returns (a `selection` prop keeps the ids across
  reloads) no longer lowers it: with one matching row the count is 1 and Edit edits that row,
  with two it is 2 and Edit is unavailable. Until every matching row is loaded, each unticked
  id counts as matching, as before.

## Why

A refreshed list no longer showed a ticked row that was deleted elsewhere, but Edit and
Delete still acted on it, and BackendDataGrid asked to delete entries the user could not
see. Nothing in the footer said how many rows Delete or an action applies to, which matters
most with select all.

## Migration

Nothing to do. Expect the selected count in the footer in screenshots. An app that wants
the ticks kept across "Refresh" passes `selection` and `onSelectionChange` and holds the
ids itself.
