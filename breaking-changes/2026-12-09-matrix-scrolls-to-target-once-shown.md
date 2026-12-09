# MatrixGrid mounted in a hidden container scrolls to its target column once shown

- **Date:** 2026-12-09
- **Kind:** behavior
- **Scope:** `standalone/Matrix` (`MatrixGrid`'s `scrollToColumn` and its default, the first
  column with the "current" variant)

## What changed

A grid that mounts while it is not laid out, because it or a container has
`display: none` (a tab panel with `hidden` that stays mounted, a layout hidden at a
breakpoint, a closed `<dialog>`), now scrolls to its target column as soon as it is shown,
as it does when it mounts visible. Before, it stayed at the first column. If the target
changes while the grid is hidden, the grid scrolls to the target it has when it is shown.

A grid that was already shown, then hidden and shown again, is not scrolled again, as
before.

## Why

Under `display: none` every offset reads 0 and a scroller ignores a new position. The grid
measured its target there, took the scroll to the first column as done, and had no reason
to scroll again when it got a size.

## Migration

Nothing to do. An app that reads the grid's scroll position (`scrollRef`, a scroll
listener) sees it change once such a grid is shown. An app that scrolled a grid in a
hidden panel to its target itself when the panel opened can drop that.
