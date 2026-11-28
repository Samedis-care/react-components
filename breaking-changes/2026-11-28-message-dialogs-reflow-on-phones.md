# A message dialog breaks long words and wraps its buttons onto more rows

- **Date:** 2026-11-28
- **Kind:** behavior
- **Scope:** `non-standalone/Dialog`: `ErrorDialog`, `InfoDialog`, `ConfirmDialog`,
  `InputDialog`, `FormDialog` (also the dialogs of `showErrorDialog`, `showInfoDialog`,
  `showConfirmDialog`, `showConfirmDialogBool` and `showInputDialog`)

## What changed

- A word wider than its line (a URL in an error message, a long compound word) breaks where
  it has to (`overflow-wrap: anywhere`) in the dialog's title, in its message and in its
  button labels. Text without such a word wraps between words only, as before.
- Buttons that do not fit in one row wrap onto further rows (`flex-wrap: wrap` on the
  `DialogActions`), `theme.spacing(1)` apart and aligned at the end of the row, as MUI
  aligns them. Before, they stayed in one row and squeezed their labels, breaking them over
  several lines.

The inputs of `FormDialog` keep their own layout. Dialogs whose title, message and buttons
fit look exactly as before.

## Why

At 320px wide (a phone, or a desktop browser zoomed to 400%) a URL in an error message made
the message about 1000px wide in a 256px dialog, and three longer button labels made the
button row wider than the dialog, so the dialog scrolled sideways and a label took four
lines (WCAG 1.4.10 Reflow).

## Migration

Nothing to do. Expect buttons on more than one row and long words broken across lines in
screenshots of these dialogs on phones.
