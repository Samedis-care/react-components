# ScrollableSchedule fills its parent's height

- **Date:** 2026-12-09
- **Kind:** type, behavior
- **Scope:** `standalone/Schedule` (ScrollableSchedule: its root, the list below the header
  bar, `wrapperClass`, the `root` slot)

## What changed

ScrollableSchedule's root takes its parent's height (`height: 100%`) and is a column: the
header bar on top, the list (the scroll container) below it. The list takes the height left
below the header bar (`flex: 1 1 auto; min-height: 0`), so a parent with a height bounds the
view and the list scrolls. In a flex column, e.g. a card below its title, the root shrinks to
the space left (`min-height: 0`).

- `wrapperClass` is optional. It still styles the list, as `classes.scroller` does. A height
  it gives the list is the list's height where the view's parent has no height of its own.
  In a parent with a height, the list grows or shrinks to end at the parent's bottom edge.
- The root is a theme slot: `CcScrollableSchedule.styleOverrides.root` and `classes.root`
  apply to it (with `className`). Before, the root had no slot.
- The list is a child of the root. The Grid item it sat in is gone.

A parent without a height of its own (`height: auto`, e.g. a page section or a grid item)
gives the root none either: there, the list still needs a height of its own, from
`wrapperClass`, `classes.scroller` or the `scroller` slot, as before.

## Why

The list needs a bounded height to scroll. Before, it sat in a grid item of auto height, so
a height relative to the view's parent (`height: 100%` in a card, or `flex: 1`) did not
bound it: the list grew with its weeks and spilled out of the parent, and since its content
never overflowed it, `loadWeekCallback` was called for one week after the other, about ten
times a second, without end. Only a fixed height on the list itself (px, vh) worked. Now the
view fits a parent of fixed height, as MUI X's DataGrid and the library's DataGrid do.

## Migration

Nothing is required for a view whose parent has no height of its own, the usual case on a
page: the list keeps the height `wrapperClass` gives it (e.g. `50vh`).

- Required for any app that renders ScrollableSchedule in a parent with a height (px, vh,
  a percentage of a parent with a height, or a flex item) and gives the list a smaller
  height through `wrapperClass` or the theme: the list now grows to the parent's bottom
  edge. Drop the list's height to let the view fill the parent, or add `flex: none` next to
  it to keep the list at its own height:

  ```tsx
  <ScrollableSchedule
  	wrapperClass={css({ height: "50vh", flex: "none" })}
  	loadWeekCallback={loadWeek}
  />
  ```

- A view in a parent of fixed height can drop `wrapperClass` (and its height).
- A selector that reached the list through the Grid item around it (e.g.
  `.MuiGrid-root > .MuiGrid-root:last-child > *`) no longer matches: style the list through
  `wrapperClass`, `classes.scroller` or the `scroller` slot.
