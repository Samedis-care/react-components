# ErrorDialog: the message is in a `<div>`, not a `<span>`

- **Date:** 2026-12-07
- **Kind:** behavior
- **Scope:** `non-standalone/Dialog`: `ErrorDialog`, `InfoDialog`, `ConfirmDialog` (also the
  dialogs of `showErrorDialog`, `showInfoDialog`, `showConfirmDialog` and
  `showConfirmDialogBool`)

## What changed

The message is in a `<div>` (the `message` slot, MUI's `DialogContentText` with
`component="div"`), as in `InputDialog` and `FormDialog`. Before, it was in a `<span>`. It
keeps its classes (`MuiDialogContentText-root`, `MuiTypography-body1`, `classes.message`)
and its look.

## Why

`message` is a React node and may be block content: a `Typography`, a `Stack`, a list or a
`Grid`, and `showErrorDialog` itself lists a `ValidationError`'s messages in a `<ul>`. A
`<span>` may hold only inline content, so a block message was invalid HTML, and these
dialogs wrapped their message differently from `InputDialog` and `FormDialog`.

## Migration

- Nothing required for the look.
- Styles on the message slot (`classes.message` or the theme's
  `components.CcErrorDialog.styleOverrides.message`) that only a block takes, such as a
  vertical margin, a `width` or a `height`, were ignored on the `<span>` and now take effect.
- A theme or `sx` that selects the message by its element (`& span`) no longer matches it.
  Select its class instead: `& .MuiDialogContentText-root`.
