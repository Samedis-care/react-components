# FormDialogDefaultRenderer calls onClose without arguments on Escape and a backdrop click

- **Date:** 2026-12-09
- **Kind:** behavior
- **Scope:** `backend-components/Form/FormDialog` (`FormDialogDefaultRenderer`)

## What changed

Escape and a click on the backdrop call the `onClose` given to `FormDialogDefaultRenderer`
without arguments, as its close (X) button does. They passed on what MUI's Dialog passes, the
event and the reason (`"escapeKeyDown"` or `"backdropClick"`), although `onClose` is typed
`() => void`.

## Why

An `onClose` with an optional parameter got the event as that parameter, but only when the
dialog was closed with Escape or a backdrop click, not with the X: `onClose={reject}` rejected
with the event object.

## Migration

- Required for any app with a custom FullFormDialog `renderer` that renders
  `FormDialogDefaultRenderer` with an `onClose` of its own that uses its arguments (a function
  with an optional parameter, or a promise's `resolve` or `reject` passed directly): the
  arguments are `undefined` now, no longer the event and the reason. Check that the function
  handles `undefined`; `onClose={reject}` rejects with `undefined`.
- A renderer that passes on the `onClose` it gets from FullFormDialog has nothing to do: that
  one ignores its arguments.
