# MultiSelectWithoutGroup's search field uses getIdOfData and enableIcons

- **Date:** 2026-11-28
- **Kind:** behavior
- **Scope:** `standalone/Selector` (`MultiSelectWithoutGroup`, and the selectors built on it:
  `MultiSelectWithTags`, `BackendMultiSelectWithTags`, `CrudMultiSelectWithGroups`)

## What changed

`getIdOfData` and `enableIcons` reach MultiSelectWithoutGroup's search field, as they reach
MultiSelect's:

- The options are compared with the selection, the removed entries (`removed`) and `filterIds`
  by `getIdOfData`, and those are left out of the options. Where an entry's id differs from
  its `value`, the selected entries used to be listed, disabled and marked "Selected", and
  `filterIds` left nothing out.
- A pick is stored in the LRU (`lru`) by its `getIdOfData`, no longer by its `value`, so
  `lru.loadData` is called with that id. An entry stored by `value` before is passed to it as
  it is.
- With `enableIcons` the options show their icons, as the chips do.

## Why

`filterIds` and the LRU's `loadData` work with the ids `getIdOfData` returns, as in the other
selectors. Where they differed from `value`, the field left out nothing the caller filtered
and stored ids its LRU could not load.

## Migration

Nothing to do where `getIdOfData` returns `value` (the default).

Required for any app that passes MultiSelectWithoutGroup or MultiSelectWithTags a
`getIdOfData` that differs from `value` together with an `lru` (`lruData`) whose `loadData`
looks the entry up by `value`: look it up by the id `getIdOfData` returns, or the LRU shows
nothing.

```ts
lru={{ ...lruOptions, loadData: (id) => entries.find((entry) => getIdOfData(entry) === id) }}
```
