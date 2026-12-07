# BackendSingleSelect's freeSolo is no theme default

- **Date:** 2026-12-07
- **Kind:** type
- **Scope:** `backend-components/Selector` (`BackendSingleSelectThemeProps`, the theme's
  `CcBackendSingleSelect` defaults)

## What changed

`BackendSingleSelectThemeProps` leaves out `freeSolo`, as it already left out
`selectedFreeSolo` and `onSelectFreeSolo`. A theme that sets
`components.CcBackendSingleSelect.defaultProps.freeSolo` is now a compile error.

## Why

A BackendSingleSelect with `freeSolo` throws while rendering unless it gets an
`onSelectFreeSolo` of its own, which a theme cannot give it. A theme default
`freeSolo: true` made every field without `onSelectFreeSolo` throw.

## Migration

**Required for any app whose theme sets `freeSolo` for `CcBackendSingleSelect`**: remove
it, and pass `freeSolo` together with `selectedFreeSolo` and `onSelectFreeSolo` to each
field that takes free text.
