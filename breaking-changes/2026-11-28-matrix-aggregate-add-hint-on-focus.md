# A Matrix aggregate cell shows its "+" on keyboard focus, in the color of MUI's default IconButton

- **Date:** 2026-11-28
- **Kind:** behavior
- **Scope:** `standalone/Matrix` (the "+" of the clickable cells of `MatrixGrid`'s `extraRows`)

## What changed

A cell of an aggregate row that reports clicks (`MatrixExtraRow.onCellClick`) and shows no
badge draws a "+" (`classes.extraCellAddHint`). It showed on hover, and at all times on a
touch-only device. It now also shows while the cell has the keyboard focus
(`:focus-visible`), inside the focus ring. A mouse click shows it no longer than the hover,
as before.

The "+" has the palette's `action.active` color, the color of MUI's default IconButton: 54%
black in MUI's light palette, white in the dark one. Before, it was `text.disabled`.

| Palette            | Before                 | Now                    |
| ------------------ | ---------------------- | ---------------------- |
| MUI default, light | 38% black, 2.63–2.68:1 | 54% black, 4.42–4.59:1 |
| MUI default, dark  | 50% white, 4.64–5.32:1 | white, 13.9–18.7:1     |

The ratios are those on the cell, on its hover and on the tints of the "muted", "current"
and "accent" columns.

## Why

The "+" is all that shows what the cell does. A keyboard user saw only the focus ring,
nothing that says what Enter does there, while a mouse user saw the "+". As the only sign of
the action it needs a contrast of at least 3:1 (WCAG 1.4.11); `text.disabled` had about
2.65:1 in the light palette, and is the color of what cannot be used.

## Migration

Nothing to do. Expect a darker "+" in screenshots of the light palette (on a touch-only
device in every clickable aggregate cell without a badge) and a white one in the dark
palette.

- A theme that wants another color sets it in
  `components.CcMatrixGrid.styleOverrides.extraCellAddHint`; check that it keeps 3:1 on the
  cell and on the column tints.
