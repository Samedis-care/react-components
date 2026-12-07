# BackendMultiSelectWithTags sends rows with its searches and looks its LRU entries up batched

- **Date:** 2026-12-07
- **Kind:** behavior
- **Scope:** `backend-components/Selector` (`BackendMultiSelectWithTags`,
  `CrudMultiSelectWithGroups`, the model renderer `RendererBackendMultiSelectWithTags`)

## What changed

BackendMultiSelectWithTags takes the options of the other backend selectors:

- `searchResultLimit` (default 25): both searches now send it as `rows`. Before, they sent
  no `rows`, so the connector's page size applied.
- `disableRequestBatching`: by default the LRU entries of both fields (`lruGroup`,
  `lruData`) are now looked up batched, as overview records, as the selected records
  already were, whatever the models' `enableRequestBatching` says. Before, they were loaded
  as the models said, which for a model without `enableRequestBatching` is one `read` per
  entry. With `disableRequestBatching` the selected records, the LRU entries and the
  picked group's record are loaded with the connector's `read`.
- `onLoadError`, as BackendMultiSelect's, for a selected id whose record fails to load.
- `groupModelFetch` and `dataModelFetch`, as BackendMultiSelect's `modelFetch`: the models
  the group and the data records are loaded through, while `groupModel` and `dataModel`
  serve the searches. They default to `groupModel` and `dataModel`.

## Why

The selected records were looked up batched, while the LRU entries and the picked group
followed the models' own setting, and the field had none of the other selectors' options
to change that, to label or drop a record that fails to load, or to limit its searches.

## Migration

**Required for any app that renders BackendMultiSelectWithTags (or
CrudMultiSelectWithGroups) over a model whose index does not support the `id inSet`
filter**: pass `disableRequestBatching`. The LRU entries are now looked up with that
filter, as the selected records were.

An app whose searches relied on the connector's page size passes it as
`searchResultLimit`.
