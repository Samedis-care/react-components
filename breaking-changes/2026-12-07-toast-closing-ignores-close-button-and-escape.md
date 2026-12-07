# A closing toast's close button and Escape do nothing

- **Date:** 2026-12-07
- **Kind:** behavior
- **Scope:** `standalone/Toast` (also every toast shown through the Framework's `useToastContext`)

## What changed

- While a toast is closing (`open` is false, during its close animation), its close
  button and Escape on it no longer call `onClose`. Through `useToastContext`, a click on
  the close button of a toast that a new toast was replacing closed it a second time,
  and that dropped the new toast waiting for it: the new toast was never shown. Now it
  shows once the old one has closed.
- The close button calls `onClose` without arguments, as Escape and the timer do. Before,
  it passed its click event, although `onClose` is typed `() => void`.

## Why

A user who reached for a toast's close button just as a new toast replaced it lost the
new toast, e.g. an error shown right after a success message. A toast that is closing
has been closed already; closing it again must not close anything else.

## Migration

Nothing required in app code. An app's `onClose` is no longer called for a toast it has
already closed: an app test that counts the `onClose` calls of a closing toast, or that
reads a click event from `onClose`'s argument, needs to expect the new behavior.
`closeToast()` called while a toast is closing still drops the toast waiting to replace
it.
