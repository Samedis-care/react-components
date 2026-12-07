# A Matrix entry's label keeps clear of its corners and of the "+N" marker

- **Date:** 2026-12-07
- **Kind:** behavior
- **Scope:** `standalone/Matrix` (`MatrixCellTile`, `MatrixTileItem.corners`)

## What changed

- **The label keeps clear of the corners.** An entry's label, arrow and `secondaryLabel` stay
  in the middle of the entry as long as they lie on none of its corners there. Where they
  would, they are drawn smaller, down to 8px as for content that does not fit, and moved off
  the middle where the room between the left and the right corners (or between the top and
  the bottom ones) holds them at a larger size. Content that is clear of the corners keeps its
  size and its place.
- **The label of the entry beneath the "+N" marker keeps clear of the marker** in the same
  way: the upper entry of a stacked pair, the right one of a pair side by side.
- An entry too small to hold its content clear of its corners even at 8px draws it at 8px,
  as far inside the entry as it fits, on the corners it has no room beside. The corners never
  move, shrink or hide.
- The offset is a CSS `translate` on the `itemContent` slot, set through the new custom
  property `matrixVars.tileShift` (`--cc-matrix-tile-shift`, unset while the content is in the
  middle), next to the scale in `matrixVars.tileFit`.

## Why

The corners are pinned into the entry over its centered label, and nothing kept room for
them. In a pair at `MatrixGrid`'s default sizes a 12px corner icon covered "F → ICU" in a
stacked entry and the label or secondary label of a split one, and the "+N" marker covered a
three-letter code in the upper entry of a stacked pair. In narrower columns it covered
shorter labels too.

## Migration

Nothing to do. Expect in screenshots and tests:

- Labels next to a corner or the marker, in pairs and narrow columns, drawn smaller or moved
  toward the side without corners, for example a stacked entry's "ICU" left of the "+N"
  marker, or "F → ICU" above its bottom corner.
- A theme `styleOverrides` entry that sets `translate` or `scale` on the `itemContent` slot
  replaces the placement: leave both alone. Corners moved further in than 1px from the
  entry's edges by a `corner` slot override are measured as if they were 1px in.
