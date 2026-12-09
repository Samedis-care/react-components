# A selector says that its options could not be loaded, and a failed "Create" shows an error

- **Date:** 2026-12-09
- **Kind:** behavior
- **Scope:** `standalone/Selector`, `backend-components/Selector`

## What changed

- When the latest `onLoad` call rejects or throws, loading ends and the list says "The
  options could not be loaded." (`standalone.selector.base-selector.load-error-text`, in
  every locale). Without other entries it is shown in place of `noOptionsText`, in the
  list's status. With other entries (the selection, "Create", LRU entries,
  `additionalOptions`), and always with `freeSolo`, it is a disabled entry above them, like
  the truncation notice. The error is logged to the console. The next load that succeeds
  lists its options again; a failure of an older call that a newer one replaced is dropped,
  as its result is. Before, the list kept showing "Loading…", or the options of an earlier
  search, until a later load succeeded, and each failure was an unhandled rejection.
- When `onAddNew` rejects or throws, the selection stays as it is, as when it returns
  `null`. The error is reported through `captureError` (source `"BaseSelector.onAddNew"`)
  and shown in an error dialog; outside a `DialogContext` it is logged to the console.
  Before, it was an unhandled rejection and the user saw nothing.

This applies to every selector built on BaseSelector, the backend selectors included:
their search fails when `model.index` or `modelToSelectorData` fails.

## Why

A data source that could not be reached or refused the search left the list loading for
good, so the user could not tell a failure from a slow search. A failing "Create" did
nothing visible. Both failures went unhandled.

## Migration

Nothing is required. Expect the new text in screenshots and tests of a selector whose load
fails. An `onAddNew` that catches its own errors keeps working as before; one that lets
them through now gets the library's error dialog.
