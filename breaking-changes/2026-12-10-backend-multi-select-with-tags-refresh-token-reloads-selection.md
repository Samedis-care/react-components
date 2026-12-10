# BackendMultiSelectWithTags loads the listed records again for a new `refreshToken`

- **Date:** 2026-12-10
- **Kind:** behavior
- **Scope:** `BackendMultiSelectWithTags` (`backend-components/Selector`), and what renders it:
  `CrudMultiSelectWithGroups`, `ModelDataTypeBackendMultiSelectWithTagsRenderer`

## What changed

A new `refreshToken` makes `BackendMultiSelectWithTags` load the records of the selected
entries again through `dataModelFetch.getCached`, as `BackendMultiSelect` does through its
`modelFetch` since
[The backend selectors convert their shown entries again for a new modelToSelectorData, and load them again for another modelFetch or a new refreshToken](2026-11-27-backend-selectors-shown-entries-follow-props.md),
which listed this field but did not apply to its `refreshToken`. Before, the field ignored a
new `refreshToken`.

The entries stay listed while their records load; there is no "Loading…" in between. A record
that fails to load again is handled as on the first load: `onLoadError` labels or drops it.
`getCached` reads the model's cache while the record there is fresh (the model's `staleTime`),
so a changed record shows only once the app has invalidated it. The group and data searches
do not reload for a new `refreshToken`, as before.

## Why

A record renamed in an edit dialog kept its old name among the field's selected entries after
the app invalidated the model and changed `refreshToken`, while `BackendMultiSelect` showed
the new name.

## Migration

- An app that renames or deletes a record the field may list and wants the field to follow
  invalidates the model's cache for it (`model.invalidateCacheForId(id)` or
  `model.invalidateQueries()`) and then changes `refreshToken`.
- An app that passes a `refreshToken` that changes for another reason now also loads the
  listed records again on each change: one lookup per listed record (batched unless
  `disableRequestBatching`), answered from the model's cache while it is fresh. Nothing to do
  unless that matters.
