# An indeterminate Checkbox draws a dash in its box

- **Date:** 2026-12-07
- **Kind:** behavior
- **Scope:** `standalone/UIKit` (`Checkbox`), and everything that renders it indeterminate (the
  DataGrid's select all, in the footer and in the selection column header)

## What changed

`Checkbox` with `indeterminate` draws a horizontal dash, in the stroke and color of its tick,
centred in its own box. Before, it drew MUI's `IndeterminateCheckBox` icon inside the box: a
filled square with a white bar and a frame of its own.

## Why

The unchecked and checked states are a box with or without a tick, so the mixed state looked like
another control.

## Migration

Nothing to do, but expect the dash in screenshots of indeterminate checkboxes. To draw another
icon, pass `indeterminateIcon`, as a prop or through the theme's
`components.CcCheckbox.defaultProps`.
