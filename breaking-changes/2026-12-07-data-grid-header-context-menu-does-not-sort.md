# A right-click or long press on a DataGrid header no longer sorts

- **Date:** 2026-12-07
- **Kind:** behavior
- **Scope:** `standalone/DataGrid` (column headers of `sortable` columns), and the components
  that render it (`BackendDataGrid`, `CRUD`)

## What changed

On a device that reports a touch screen, a sortable column header used to take the
`contextmenu` event as Shift+click: it added the column as a further sort (or stepped or
removed its sort) and suppressed the browser's menu. That event comes from a long press on
Android, but also from a right-click with the mouse and from the keyboard's menu key, on every
laptop or desktop with a touch screen.

The header no longer handles the context menu, on any device:

- A right-click and the menu key open the browser's context menu, and the sort stays as it is.
- A long press on a header's label on a touch screen shows the label's tooltip (its full
  text), and the sort stays as it is.
- A further sort is added with Shift+click, or Shift+Enter on the header's sort button, as
  the `sortable` documentation already said. A tap or a plain click sorts as before.

## Why

The long press was bound by whether the device has a touch screen, not by the input the user
used: a mouse right-click on a touch-screen laptop changed the sort and took away the
browser's menu. It never worked on iPhone and iPad, whose browser sends no `contextmenu` for a
long press. On Android the same long press that shows a cut-off label's tooltip added a sort
first. Multi-sort by a modifier key, with the long press left to the tooltip, is how MUI's
data grid and Tooltip behave.

## Migration

- Nothing to change in code.
- On a touch screen without a keyboard, users sort by one column at a time: a tap on an
  unsorted header makes it the only sort, further taps step it to descending and to unsorted.
- Tests that fire `contextmenu` on a header to add a sort fire a Shift+click instead.
