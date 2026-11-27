# The data grid multi select form field reloads its rows for a relation model of other data

- **Date:** 2026-11-27
- **Kind:** behavior
- **Scope:** `backend-integration` (`ModelDataTypeBackendDataGridMultiSelectRenderer`)

## What changed

The form field puts the relation model's query key (`getReactQueryKeyFetchAll()`: the
model's name, cache keys and index cache keys) in front of the `forceRefreshToken` it
passes to `BackendDataGridMultiSelect`, as `ModelDataTypeBackendSingleSelectRenderer` does
with its `refreshToken`:

- A relation model for other data (another name or other cache keys, e.g. built from other
  record values through `getRelationModelValues`) reloads the rows after the grid's reload
  delay, with the search, filters and sort kept and the records selected then listed
  first. Before, the rows of the old relation model stayed under the new model's columns
  until the next search, filter change or refresh, and a tick on one of them put its id
  into the field's value.
- A relation model rebuilt for the same data (same name and cache keys, e.g. with the
  labels of another language) still keeps the rows and sends no request; its headers show
  at once.
- A `forceRefreshToken` passed to the renderer still reloads when it changes; the field's
  token is the query key followed by it.

## Why

`BackendDataGridMultiSelect` keeps the loaded rows when its model is a new instance, and a
model for other data needs a `key` or a `forceRefreshToken` change from its caller. In a
form, the field is that caller: the app cannot give it a key or a token per relation model.

## Migration

Nothing required. A field whose relation model gets other cache keys while the form stays
open now shows that data's rows instead of the old ones. The field's value keeps the ids
selected before: change it together with the values the relation model is built from,
if they no longer apply.
