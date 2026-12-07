# A filled field's warning label is darkened against the input's grey

- **Date:** 2026-12-07
- **Kind:** behavior
- **Scope:** `standalone/UIKit` (`withMuiFieldState`: `TextFieldWithHelp`, `TextFieldCC`,
  the date pickers, `DateInput`, `DateTimeInput` and every other control wrapped in it;
  the model renderers that pass `warning`), only with `variant="filled"`

## What changed

With `warning`, the label of a filled field is darkened (on a dark background: lightened)
by the smallest amount that gives 4.5:1 against the grey the filled input lays over the
page, at rest and while the pointer is on the field. It used to get the same colour as
every other warning text, which reaches 4.5:1 against `palette.background.paper` and
`palette.background.default` only.

- MUI's default theme: the label becomes `rgb(171, 77, 1)` instead of `rgb(193, 88, 1)`.

The greys are MUI's own (`rgba(0, 0, 0, 0.06)` and `rgba(0, 0, 0, 0.09)` in a light
theme), or the palette's `FilledInput.bg` and `FilledInput.hoverBg` in a theme with CSS
variables, where the filled input takes them from. The helper text below the field, the
labels of standard and outlined fields, the underline and the outline are unchanged.

## Why

A filled field's label sits on the input's grey, not on the page. There the warning
colour fell below the 4.5:1 that text needs (3.95:1 at rest and 3.68:1 hovered with MUI's
default orange, WCAG 1.4.3), and axe's `color-contrast` rule failed on it.

## Migration

Nothing to do. Expect a slightly darker warning label on filled fields in screenshots. A
theme that gives the filled input another background through a style override
(`MuiFilledInput`, `MuiPickersFilledInput`) sets a label colour to match in the
`CcFieldState` theme slot, with the selector `& > .MuiInputLabel-filled:not(.Mui-error)`.
