# The selectors take `busy`; a backend selector is busy while its selection loads and lists each entry as soon as it has loaded

- **Date:** 2026-11-27
- **Kind:** behavior
- **Scope:** `standalone/Selector` (`BaseSelector`, `SingleSelect`, `MultiSelect`,
  `MultiSelectWithoutGroup`, `MultiSelectWithTags`), `backend-components/Selector`
  (`BackendSingleSelect`, `BackendMultiSelect`, `BackendMultipleSelect`,
  `BackendMultiSelectWithTags`, and so also `CrudMultiSelect`, `FormBackendSingleSelect`,
  `FormBackendMultiSelect`, the model renderers `RendererBackendSingleSelect`,
  `RendererBackendMultiSelect` and `RendererBackendMultiSelectWithTags`, and the data
  grid's backend select filters)

## What changed

- The selectors have a new prop `busy` (default `false`) that marks the field
  `aria-busy="true"`: the combobox of `BaseSelector`, `SingleSelect` and
  `MultiSelectWithoutGroup`, the combobox and the list of entries of `MultiSelect`, and the
  group of `MultiSelectWithTags`, which so far was busy only while the entries of a picked
  group load. Nothing changes visually.
- A backend selector is busy while it shows a selected id as "Loading…": `BackendSingleSelect`
  until the selected record has loaded, the multi selectors until every listed record has.
  A `busy` passed in keeps the field busy also after that.
- `BackendMultiSelect`, `BackendMultipleSelect` and `BackendMultiSelectWithTags` list each
  selected entry as soon as its own record has loaded, or failed to load (with its error
  label), instead of all of them once the slowest lookup has finished. An id that
  `onLoadError` drops leaves the list as soon as its lookup has failed. `onSelect` reports
  the drops as before: those of the lookups that started together in one call, once these
  lookups have all finished, with the entries they loaded in `raw`.

## Why

While a selected record loaded, "Loading…" was presented as the field's value and nothing
told assistive technology that it was about to change. With request batching disabled or
a slow endpoint, every entry of a multi selector read "Loading…" until the slowest record
had loaded, so the user could neither see nor tell apart the entries that had long arrived.

## Migration

Nothing required. A test that expects every entry of a multi selector to read "Loading…"
while one of its records loads has to expect the entries that have loaded, and a snapshot
of a loading field the `aria-busy` attribute.
