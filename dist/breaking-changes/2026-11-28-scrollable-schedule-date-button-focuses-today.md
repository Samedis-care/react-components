# ScrollableSchedule's date button moves the focus to today's row

- **Date:** 2026-11-28
- **Kind:** behavior
- **Scope:** `standalone/Schedule` (ScrollableSchedule)

## What changed

The date in the header bar (and a click on the bar next to it) still scrolls today's row
to the top of the list, and now also moves the keyboard focus to that row: the day's
group, named by its full date ("Saturday, November 28, 2026") and marked
`aria-current="date"`. The next Tab goes to today's first entry, or on to the next
entries when today has none.

- Today's row has `tabIndex={-1}`: it takes the focus from the date button, and from a
  click on the row outside its entries (which focused the scroll container before), but
  it is no tab stop. The other rows are unchanged.
- Focused by keyboard, today's row shows a focus ring inside its edges: a 2px outline in
  `palette.primary.main`, or the theme's `focusVisible` ring when the theme sets one.
- Used while today's week is still loading, the date button no longer does nothing: the
  jump is made once the week has loaded, unless the focus has moved elsewhere meanwhile.
  Today's row is then scrolled as far towards the top as the weeks loaded below it allow.

## Why

The date button scrolled the list but left the focus in the header bar, so the next Tab
went to the first entry of the topmost loaded week, and the browser scrolled that entry
into view: keyboard and screen-reader users could not get to today's entries through the
button (WCAG 2.4.3 Focus Order, 2.1.1 Keyboard). While today's week was loading, the
button did nothing at all.

## Migration

Nothing is required.

- Tests that press the date button and expect the focus to stay on it find it on today's
  row instead (`.CcScrollableScheduleDay-today`, a `role="group"` named by the date).
- A theme can style the focused row through `CcScrollableScheduleDay`'s `root` slot with
  `"&:focus-visible"` (only today's row takes the focus).
