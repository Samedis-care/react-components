# A Matrix entry's secondary label and a tile's placeholder of false, true or "" draw nothing

- **Date:** 2026-12-10
- **Kind:** behavior
- **Scope:** `standalone/Matrix` (`MatrixTileItem.secondaryLabel`, `MatrixCellTile`'s `placeholder`)

## What changed

- A `secondaryLabel` that is `false`, `true` or `""` draws no arrow, the same as a missing
  or `null` one: the entry shows its label alone, and a screen reader says the label alone.
  It used to draw the arrow with nothing after it, read as "F to".
- A `placeholder` that is `false`, `true` or `""` draws no panel, the same as a missing or
  `null` one: the tile of a cell without entries stays blank. It used to draw an empty
  muted panel.

`0` still draws, as a secondary label with its arrow and as a placeholder on its panel.
These are the rules a corner in `MatrixTileItem.corners` already follows.

## Why

`isAssigned && target` and `absent && <Icon />`, the usual way to show something only where
it applies, give `false` everywhere else, and React renders nothing for `false`, `true` or
`""`. The tile drew the arrow or the panel around that nothing: an arrow pointing nowhere on
every entry that is not assigned, a muted panel on every day without an absence.

## Migration

**Required for apps that pass `true` or `""` as a `placeholder` to draw an empty panel as a
marker, or as a `secondaryLabel` to draw a bare arrow:** the panel or the arrow is gone.
Pass visible content instead, such as a symbol:

```tsx
<MatrixCellTile items={[]} placeholder={"–"} />
```

Nothing to do otherwise. Apps that fill these props with `flag && node`, or with `""` where
there is nothing to show, draw blank tiles and arrow-less entries there now: expect that in
screenshots.
