# On a touch device, a free Matrix cell that accepts an entry shows a "+"

- **Date:** 2026-12-07
- **Kind:** behavior
- **Scope:** `standalone/Matrix` (`MatrixGrid`)

## What changed

On a touch-only device (a coarse pointer and nothing that can hover: phones and tablets), a
free body cell that accepts an entry now shows a "+" in its middle, at rest. A free cell is
one `isCellOccupied` says renders nothing; it accepts an entry when the grid is `selectable`,
its row is not `selectable: false`, and `isCellSelectable` accepts it.

- It is the "+" the aggregate rows' clickable cells without a badge already show there: the
  same icon, 15px, in `palette.action.active`, which has 3:1 on the cell and on every column
  tint.
- It is only a mark. The whole cell stays the tap target, a tap on the "+" reaches the cell
  and reports it, and the "+" is hidden from assistive technology.
- It is a new slot, `touchAddHint` (`classes.touchAddHint`, theme
  `styleOverrides.touchAddHint`).
- Devices that can hover are unchanged: their free cells show the add hint on hover, as
  before. Occupied cells that accept an entry keep the add chip at rest on a touch device.

## Why

On a touch device nothing hovers, so the add hint never showed, and a free cell that accepts an
entry looked exactly like one that does not (a row with `selectable: false`, a day
`isCellSelectable` rejects). Occupied cells that accept an entry show the add chip at rest, and
the aggregate rows show a "+" on every empty clickable day, so users concluded that only
occupied days take entries.

## Migration

Nothing to do. Expect on phones and tablets: a grey "+" in the middle of every free cell that
accepts an entry.

An app that wants another mark restyles the slot (`classes.touchAddHint` or
`styleOverrides.touchAddHint`), or hides it with `display: "none"` there.
