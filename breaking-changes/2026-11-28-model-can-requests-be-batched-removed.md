# Model.canRequestsBeBatched is removed, and a batching model no longer warns about fields disabled in overview

- **Date:** 2026-11-28
- **Kind:** type, behavior
- **Scope:** `backend-integration/Model`

## What changed

- `Model.canRequestsBeBatched(printWarnings)` no longer exists.
- A model with `enableRequestBatching` no longer logs "[Components-Care]
  [Model(id = …).canRequestsBeBatched] Fields enabled in edit, but not in overview" when it is
  created while `Model.printDevWarnings` is on (by default in development).

## Why

A get that is batched only because of `enableRequestBatching` (a `Form`'s, `getCached(id)`,
`useModelGet(model, id)`) is deserialized with the edit visibility, so its record has the
fields that are disabled in overview (see
[A record batched by enableRequestBatching is deserialized for edit](2026-11-10-model-batched-get-deserialized-for-edit.md)).
The warning described a loss that no longer happens, and the method returned `false` for a
model that batches correctly. What `enableRequestBatching` does require, an index that returns
the same data as a show, cannot be read from the field definitions: the option's JSDoc states it.

## Migration

Nothing to do for an app that never calls `canRequestsBeBatched`.

Required for any app that calls `model.canRequestsBeBatched(…)`: the call no longer compiles,
and at runtime it throws "canRequestsBeBatched is not a function". Remove the call. Set
`enableRequestBatching` only on a model whose index returns what its show returns; where the
index returns less, leave it off and pass `batch: true` to the gets that may use an overview
record.
