# A selected initialData record whose conversion fails is shown as a failed load in BackendSingleSelect

- **Date:** 2026-12-10
- **Kind:** behavior
- **Scope:** `backend-components/Selector` (`BackendSingleSelect`, and so also
  `FormBackendSingleSelect` and the model renderer `RendererBackendSingleSelect`)

## What changed

When `modelToSelectorData` throws or rejects for the `initialData` record of the selected
id, the field now shows that id like a record that failed to load, as it already did for a
record loaded through `modelFetch`, and as `BackendMultiSelect` does since 2026-11-26:

- `onLoadError` is called with the error and the id. Its label is shown, and `null` drops
  the id: `onSelect(null)`, and the field is empty.
- Without `onLoadError` the entry reads "Error while fetching data".
- The field is marked as erroneous (`aria-invalid="true"`) and no longer busy.
- The record is not looked up instead.

Before, the field read "Loading…" and stayed busy for as long as it was mounted, and the
rejection was unhandled.

## Why

An app's `initialData` record that lacks a field its `modelToSelectorData` reads, or an
asynchronous conversion that fails, left the field loading for good without any message,
while the same failure for a loaded record was explained in the entry.

## Migration

Nothing to do. An `onLoadError` now also receives the errors `modelToSelectorData` raises
for `initialData` records, as it already did for loaded ones.
