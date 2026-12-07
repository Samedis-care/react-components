# SignPad's info icon and SignDialog's close icon have the color of MUI's default IconButton

- **Date:** 2026-12-07
- **Kind:** behavior
- **Scope:** `standalone/SignPad` (the info button of `openInfo`, also in SignaturePad),
  `non-standalone/Dialog/SignPadDialog` (SignDialog's close button)

## What changed

- The info icon of the SignPad tile has the color of its IconButton: the palette's
  `action.active` (54% black in MUI's light palette, white in the dark one), or the default
  color a theme gives IconButtons (`MuiIconButton.defaultProps.color`). Before, it had the
  palette's disabled color. It keeps that color on a disabled tile, whose info button keeps
  working.
- The X of SignDialog's close button has the palette's `action.active` color, as
  DialogTitle's close button does. With a theme of CSS variables it follows the color scheme.
  Before, it was `grey[500]` in both palettes. A theme's default IconButton color does not
  reach it.

## Why

WCAG 1.4.11 asks for 3:1 between a control's icon and its background. The disabled color on
the tile's grey has 1.87:1 and made the working info button look disabled; `grey[500]` on the
white dialog has 2.68:1. With `action.active` the info icon has 4.5:1 on the tile and the X
4.6:1 on the dialog.

## Migration

Nothing to do. Expect a darker info icon and X in screenshots of the light palette, and white
ones in the dark palette.

- A theme that wants another color sets it in `CcSignPad.styleOverrides.infoDiv` (e.g.
  `{ "& .MuiIconButton-root": { color: … } }`) or `CcSignPadDialog.styleOverrides.closeButton`;
  check that it keeps 3:1 against the tile and the dialog's paper.
