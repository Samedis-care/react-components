# Focus stays in the grid when scrolling unrenders the element that has it

- **Date:** 2026-11-27
- **Kind:** behavior
- **Scope:** `standalone/Virtualized`, `standalone/DataGrid`

## What changed

The grid renders cells only while they are in or near its visible part. When the element that
has the keyboard focus is unrendered, the focus moves to the grid's tab stop (the scrolling
pane, or the header pane while there are no data rows) instead of falling to the page. This
covers a row's selection checkbox, a column header's button or other content of a cell that
Page Down, the wheel, `globalScrollListener` or the scrollbar moves out of the rendered range,
and the scrolling pane itself when the last data row goes.

The focus moves without scrolling (`preventScroll`): neither the grid nor the page moves. After
keyboard use the tab stop shows its focus ring, and Page Down and the arrow keys go on scrolling
the grid. Focus that left the grid before (Tab, a click elsewhere) or went to another element
by then stays where it is.

## Why

The focus fell to the page: Space toggled nothing and a screen reader announced nothing useful
(WCAG 2.4.3).

## Migration

Nothing to do. Expect the tab stop's focus ring in screenshots taken after the keyboard
scrolled a focused cell out of view.
