# A backend selector looks an id its onLoadError dropped up again only for a new load key

- **Date:** 2026-11-30
- **Kind:** behavior
- **Scope:** `backend-components/Selector` (`BackendSingleSelect`, `BackendMultiSelect`,
  `BackendMultipleSelect`, and what is built on them and passes `onLoadError` on:
  `FormBackendSingleSelect`, `FormBackendMultiSelect`, `CrudMultiSelect`, the model
  renderers `RendererBackendSingleSelect` and `RendererBackendMultiSelect`)

## What changed

Once `onLoadError` has dropped a selected id (returned `null`), the field does not look the
id up again, call `onLoadError` for it again or report the drop through `onSelect` again
while it is mounted: not while `selected` keeps the id, and not when `selected` comes back
to it, e.g. a form reset to the stored value. The field shows nothing for the id meanwhile
(`BackendSingleSelect` is empty, the multi selects leave it out).

The id is looked up again under a new load key: a `modelFetch` with other react-query keys,
or a new `refreshToken`, also one that changed while the id was not selected. An id that has
an entry again, because the user picked it from the list, is looked up as any other id.

Before, a dropped id was looked up again and dropped again whenever `selected` changed
while it held the id.

## Why

A parent that keeps a dropped id in `selected`, or passes a new array on every render, had
the id looked up, handed to `onLoadError` and dropped again on every change, and a parent
that renders on every `onSelect` looped. The field now treats a dropped id as it treats an
id it has a label for: looked up once per load key.

## Migration

Nothing to do for a parent that applies the drop (a form, a filter that sets its selection
from `onSelect`).

**Required for any app that brings a dropped id back into `selected` and needs it dropped
again** (e.g. a form reset after the drop, whose next save must not keep the reference):
change `refreshToken`, or remount the field with a new `key`. Without it, the parent keeps
the id in its value while the field shows nothing for it.
