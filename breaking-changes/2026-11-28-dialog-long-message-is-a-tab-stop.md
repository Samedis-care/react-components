# A message dialog's message is a tab stop and a named region while it scrolls

- **Date:** 2026-11-28
- **Kind:** behavior
- **Scope:** `non-standalone/Dialog`: `ErrorDialog`, `InfoDialog`, `ConfirmDialog`,
  `InputDialog`, `FormDialog` (also the dialogs of `showErrorDialog`, `showInfoDialog`,
  `showConfirmDialog`, `showConfirmDialogBool` and `showInputDialog`)

## What changed

While the message of one of these dialogs is longer than the dialog (or, in `FormDialog`,
the message and the inputs), the content area it scrolls in (MUI's `DialogContent`) is a tab
stop (`tabindex="0"`) and a region (`role="region"`) named by the dialog's title. It comes
first in the dialog's tab order, before the text field of `InputDialog`, the inputs of
`FormDialog` and the buttons. With the focus there, the arrow, page, Home and End keys
scroll the message. It draws a 2px outline in
`palette.primary.main` 2px inside its edges while it has keyboard focus; when the theme sets
MUI's `focusVisible` option, MUI draws the theme's ring there instead.

The dialog watches the size of the content area and of its content, so the area becomes a
tab stop when the message starts to scroll (a longer message, a smaller window) and stops
being one when it fits again. While the area has the focus it stays a tab stop, until the
focus leaves it.

A message that fits adds no tab stop and no region, as before. The dialog itself is still
named by its title (`aria-labelledby`, now the title's own id) and described by the message.

## Why

A long message, such as a long list of validation errors, scrolled in an area keyboard
users could not reach in every browser: some do not make a scrolling area focusable at all,
so the rest of the message could not be read without a mouse (WCAG 2.1.1). Where the
browser did make it a tab stop, the tab stop had no name, so a screen reader announced
nothing useful there.

## Migration

Nothing is required. Expect one more tab stop in a dialog whose message scrolls (e.g. in a
test that counts Tab presses from the first button), and the focus ring on the message area
in screenshots of a dialog whose message has keyboard focus.
