# MultiSelectWithTags: a group pick leaves out the entries listed in filterIds

- **Date:** 2026-12-09
- **Kind:** behavior
- **Scope:** `standalone/Selector` (`MultiSelectWithTags`, and through it
  `BackendMultiSelectWithTags`, `CrudMultiSelectWithGroups` and the
  `ModelDataTypeBackendMultiSelectWithTagsRenderer` form field)

## What changed

- A group pick no longer adds the group's entries whose id (by `getIdOfData`) is in
  `filterIds`: `onChange` reports the selection with the group's other entries only. The
  `filterIds` as they are when the group's entries arrive apply.
- The group counts as fully selected without those entries: it stays out of the group
  field's options while its other entries are selected.
- An entry in `filterIds` that is selected already stays selected.
- `filterIds` is documented on `MultiSelectWithTagsProps` itself. Its type is unchanged.

## Why

`filterIds` keeps records out of the selection that the caller can't take, for example
a record the backend rejects on save. The data field already left them out of its
options, but picking a group that contains such a record still added it, so the save
failed.

## Migration

Nothing to do for callers that pass no `filterIds` to `MultiSelectWithTags`,
`BackendMultiSelectWithTags` or `CrudMultiSelectWithGroups`. Callers that do: a group
pick now leaves those records out. A caller that needs one of them in the selection
anyway removes its id from `filterIds`.
