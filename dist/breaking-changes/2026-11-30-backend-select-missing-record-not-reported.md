# A backend selector no longer reports a missing selected record to error tracking; isRecordNotFoundError tells it apart

- **Date:** 2026-11-30
- **Kind:** behavior
- **Scope:** `backend-components/Selector` (`BackendSingleSelect`, `BackendMultiSelect`,
  `BackendMultipleSelect`, `BackendMultiSelectWithTags`, and what is built on them: the
  form selectors, `CrudMultiSelect`, the model renderers, the data grid's backend select
  filters), `backend-integration` (new exports `isRecordNotFoundError` and
  `RequestBatchingError`)

## What changed

- **Error tracking:** a backend selector's lookups of its selected records no longer report
  a record the backend did not return to error tracking (`captureError`, source
  `Model.getRaw`). With request batching (the default) such a lookup fails with a
  `RequestBatchingError`, which used to be reported for every dangling reference a field
  opened. The selector labels or drops the entry (see `onLoadError`), as its LRU lookups
  already did. Other failures are reported as before; a `BackendError`, such as the 404 of a
  lookup without batching, is not reported by the default policy, as before.
- **`isRecordNotFoundError(error)`** (new, package root) tells whether loading a record
  failed because the backend has no such record (or none the user may see), the same way
  with and without request batching: it is true for the `RequestBatchingError` of a batched
  load whose batch did not return the record, and for a `BackendError` with the HTTP status
  404 of a load without batching.
- **`RequestBatchingError`** is exported from the package root.

## Why

The error an `onLoadError` handler gets for a missing record depended on whether the field
batched its lookups, and the batched one was not exported: a handler that dropped missing
records by the backend's error worked only on fields with `disableRequestBatching`. A
selected record that no longer exists is a reference the field shows as such or drops, not
a defect to track.

## Migration

**Required for any app whose `onLoadError` drops a missing record by checking the error's
backend code (e.g. a `BackendError` with a not-found code) or its name:** check
`isRecordNotFoundError(error)` instead. Without it, the drop works only on fields with
`disableRequestBatching`; on a batched field the handler gets a `RequestBatchingError` and
shows its other label.

```ts
import { isRecordNotFoundError } from "components-care";

const onLoadError = (error: Error, id: string) => {
	if (isRecordNotFoundError(error)) return null; // drop it
	return undefined; // the default label
};
```

An app that relied on error tracking to learn about dangling references no longer gets
those events from the selectors.
