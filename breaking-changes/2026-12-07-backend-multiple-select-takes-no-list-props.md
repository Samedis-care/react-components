# BackendMultipleSelect no longer takes the props of BackendMultiSelect's list

- **Date:** 2026-12-07
- **Kind:** type
- **Scope:** `backend-components/Selector` (`BackendMultipleSelectProps`,
  `BackendMultipleSelectThemeProps`, the theme's `CcBackendMultipleSelect` defaults)

## What changed

`BackendMultipleSelectProps` leaves out the props of the list of selected entries that
BackendMultiSelect shows below its field: `selectedEntryRenderer`, `selectedSort`,
`confirmDelete`, `added` and `removed` (`readOnly` was left out already). Passing one of
them is now a compile error.

`GridMultiSelectFilterBackendProps` keeps them: in the filter panel the data grid's backend
multi select filter lists the selection with BackendMultiSelect, where they apply.

## Why

BackendMultipleSelect shows the selection in its field (a BaseSelector with `multiple`), so
it has no list for these props: they were accepted and had no effect.

## Migration

**Required for any app that passes `selectedEntryRenderer`, `selectedSort`,
`confirmDelete`, `added` or `removed` to BackendMultipleSelect**, or sets them as its theme
defaults: remove them. The field looks and behaves the same, as they did nothing. To get
the list, render BackendMultiSelect instead.
