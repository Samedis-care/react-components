# The delete confirmation names the rows and counts what select all deletes; onDelete gets the selection's details

- **Date:** 2026-12-07
- **Kind:** behavior, type, i18n
- **Scope:** `standalone/DataGrid` (`DataGridProps.onDelete`, `DataGridSelectionDetails`);
  `backend-components/DataGrid` (`BackendDataGrid` and `CRUD` with `enableDelete`,
  `customDeleteConfirm`, `useBackendDataGridDeleteHandler`); the
  `backend-components.data-grid.delete.*` translation keys

## What changed

- The built-in delete confirmation lists the first five selected rows the grid has loaded,
  by their labels (`getRowLabel`, else the text of the first shown column, as each row's
  checkbox is named), and "and 2 more entries" for the others, below "Do you really want to
  delete 7 entries?". A row without a label is counted with the others; without any label
  there is no list.
- After select all it says how many entries the delete removes and which ones: "Do you
  really want to delete all 10 entries that match the current search and filters?" instead
  of "… everything except 2 entries?", which counted the entries that are kept.
- Its buttons read Delete and Cancel instead of Yes and No.
- The error dialog of a failed delete adds that some of the entries may have been deleted
  anyway and that the list has been reloaded. Its English text starts with "Deleting the
  selected entries failed:".
- `DataGridProps.onDelete` gets a fourth argument, `details`: the `DataGridSelectionDetails`
  a custom data action button gets (the filter, the number of rows the delete removes, the
  selected rows the grid has loaded). Its third argument, the filter, is
  `DataGridFilterParameters | undefined` instead of optional. `BackendDataGrid`'s
  `customDeleteConfirm` gets the same fourth argument, and so does the handler
  `useBackendDataGridDeleteHandler` returns, which needs it.
- `DataGridSelectionDetails` has `rowLabels`: the label of each of `rows`, at the same index.
  Custom data action buttons get it too.
- Translation keys in `backend-components.data-grid.delete.confirm-dialog`, in every locale:
  `messageInverted_*` is replaced by `messageAll_*` (the number of entries deleted, not
  kept), `more_*` is new ("and {{count}} more entries"), and `buttons.yes` / `buttons.no`
  are replaced by `buttons.delete` / `buttons.cancel`. `error-dialog.reloaded` is new.

## Why

The confirmation named no record. A sighted user could glance at the rows behind the
backdrop, a screen reader user could not (the dialog hides the grid), so they confirmed
without knowing what they delete. After select all the number was that of the rows kept, and
"everything" did not say that it meant the rows matching the search and filters. A failed
delete may have deleted some of the records, and the grid reloads behind the error dialog,
which the dialog did not say. A custom confirmation got neither the number nor the rows.

## Migration

Nothing to do for a grid with the built-in confirmation; expect the list, the new texts and
the Delete and Cancel buttons in screenshots. A grid whose rows the default label doesn't
identify (e.g. the first column shows a status) names them better with `getRowLabel`, which
also names each row's checkbox.

- Required for any app that calls the handler of `useBackendDataGridDeleteHandler` itself,
  e.g. to delete one record from a list outside the grid: pass the details as the fourth
  argument, or it doesn't compile. For one record:

  ```ts
  handleDelete(false, [record.id], filter, {
  	filter,
  	count: 1,
  	rows: [row],
  	rowLabels: [label],
  });
  ```

- Required for any app that builds a `DataGridSelectionDetails` itself, e.g. to call a custom
  data action button's `onClick` outside the grid: add `rowLabels` (the label of each row, `""`
  for one without), or it doesn't compile.
- Required for any app that renders these texts itself through the components-care i18n
  instance, e.g. a custom confirmation that reuses
  `backend-components.data-grid.delete.confirm-dialog.messageInverted` or `.buttons.yes` /
  `.buttons.no`: the old keys no longer exist, so asking for them shows the key itself. Use
  `messageAll` with the `count` of the details (the entries deleted, not kept), and
  `buttons.delete` / `buttons.cancel`.
- An app that overrides one of the replaced keys in the components-care i18n instance: rename
  the override, or it no longer has an effect.
- Optional: a `customDeleteConfirm` can now say how many entries the delete removes after
  select all (`details.count`) and name them (`details.rowLabels`).
