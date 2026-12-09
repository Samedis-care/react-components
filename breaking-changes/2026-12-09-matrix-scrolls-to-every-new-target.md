# MatrixGrid scrolls to every new target column, even at the offset it scrolled to last

- **Date:** 2026-12-09
- **Kind:** behavior
- **Scope:** `standalone/Matrix` (`MatrixGrid`'s `scrollToColumn` and its default, the first
  column with the "current" variant)

## What changed

The grid scrolls to its target column whenever the target is new: a changed key, or a
target after columns without one. Before, it skipped a new target whose scroll offset
equaled the last one it had applied, and left the scroll wherever the user had put it.
These now scroll:

- A month view that opens at today, pages to a month without today and back (or a
  "Today" button that pages back): the month with today opens at today again, not where
  the user left the other month.
- Paged views that open each page at the same column through `scrollToColumn` (e.g. the
  first day of the selected week, always the third column): every new page opens there,
  even after the user scrolled the last one.
- A rolling window that keeps today at the same position: at the day change, the new
  today is scrolled to.

The grid still leaves the user's scroll alone while the target stays the same: columns
rebuilt with the same keys, a column added behind the target, or setting the key that is
already the target.

## Why

The grid remembered only the offset it had scrolled to last, so that it leaves a manual
scroll alone when it re-runs for the same target. A new target that sat at that offset
was taken for the old one.

## Migration

Nothing to do. An app that reads the grid's scroll position (`scrollRef`, a scroll
listener) sees it change in the cases above. An app that scrolled to the target itself
through `scrollRef` to work around this can drop that.
