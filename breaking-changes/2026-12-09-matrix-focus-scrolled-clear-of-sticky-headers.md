# A cell that gets the keyboard focus in MatrixGrid is scrolled clear of the sticky headers

- **Date:** 2026-12-09
- **Kind:** behavior
- **Scope:** `standalone/Matrix` (`MatrixGrid`'s scroll container)

## What changed

When an element in the grid gets the keyboard focus (`:focus-visible`) while the sticky row
header column or the sticky column header row covers it, the grid scrolls it clear of
them: right next to the row header column (`rowHeaderWidth`), below the column header row
(`headerHeight`), with its focus ring.

This covers the cells of an aggregate row reached with the arrow keys, the entries of a
`MatrixCellTile` reached with Tab or Shift+Tab, an aggregate row on top
(`extraRowsPosition="top"`) reached with Tab, and anything focusable that `renderCell` or
`renderCellWrapper` renders. A button in a row header that the column header row covers
is scrolled down clear of it; the grid does not scroll sideways for it, since the row
header stays at the left edge.

The grid does not scroll for:

- a click: what gets the focus from the pointer is where the pointer is, and a grid moving
  under a press would move the cell away from a sweep or a drag starting on it;
- the focus in a popup opened from the grid, such as a menu from a row header, which is
  not in the grid;
- the focus in the corner, a column header or a row header on the axis that header sticks
  to.

## Why

A browser scrolls a newly focused element into view only when it is outside the scroll
container's visible area, and a cell under a sticky header is inside it. ArrowLeft in an
aggregate row moved the focus onto a cell completely hidden under the row header, and a
few presses in a row could leave the focus out of sight (WCAG 2.4.11 Focus Not Obscured).

## Migration

Nothing to do. An app that reads the grid's scroll position (`scrollRef`, a scroll
listener) sees it change when the keyboard focus moves onto a cell under a sticky header.
