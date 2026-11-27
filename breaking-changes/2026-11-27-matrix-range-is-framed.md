# A range swept in the Matrix is framed over its contents, and its tint is lighter

- **Date:** 2026-11-27
- **Kind:** behavior
- **Scope:** `standalone/Matrix` (`MatrixGrid`, `MatrixCellTile`)

## What changed

- **A frame around the range.** While the left button sweeps a range (`selectable`), the range
  has a 2px frame: a line along the top and the bottom of every cell of the range, and one at
  each of its ends. It is a layer over the cell's contents (the cell's `::after`, below the add
  hint and the add chip) that lets the pointer through to them, so it runs on through a cell
  the range covers with entries.
  - The first and the last cell of the range carry the new state classes
    `CcMatrixGrid-cellRangeStart` and `CcMatrixGrid-cellRangeEnd` (exported as
    `matrixClasses.cellRangeStart` and `matrixClasses.cellRangeEnd`), next to
    `CcMatrixGrid-cellSelected`.
  - Its color is the custom property `--cc-matrix-selection-color` (`matrixVars.selectionColor`)
    on the grid root: `palette.info.main`, darkened (in a dark theme: lightened) just enough
    for 3:1 on the paper, on each column's tint, on `palette.divider` and on the range's own
    tint. In MUI's default light theme that is `rgb(1, 129, 198)` (`info.main` is `#0288d1`);
    MUI's default dark theme keeps `info.main`.
  - In forced-colors mode (Windows contrast themes), which draws no tints, the frame is in the
    `Highlight` system color.
- **A lighter tint.** In a light theme a cell of the range is tinted with `info.main` at 14 %
  instead of 25 %; a dark theme keeps 35 %.
- **The highlight ring** of a `MatrixCellTile` entry keeps 3:1 on the range's tint too: its
  color (`warning.main`, darkened in a light theme until it has 3:1 on today's column) is now
  darkened until it has 3:1 on both. MUI's default themes keep the ring's color
  (`rgb(213, 97, 1)` in the light theme); a theme whose `info.main` is darker than MUI's gets
  a slightly darker ring.

## Why

The range was marked by its tint alone: 1.37:1 against the cells beside it, so where a range
stopped (at a cell it may not run through, for one) was hard to see. On a cell the range
covers with entries, the entries hid the tint but for a thin rim, so the range looked
interrupted there, and in forced-colors mode the range did not show at all (WCAG 1.4.11
Non-text Contrast, 1.4.1 Use of Color). The highlight ring had 2.77:1 on the old tint.

## Migration

Nothing to do. Expect in screenshots and visual tests: a frame around a held range, and a
lighter tint inside it.

An app that restyles the range (a theme `styleOverrides` rule on `.CcMatrixGrid-cellSelected`)
can recolor the frame by setting `--cc-matrix-selection-color` on the grid root
(`classes.root` or `styleOverrides.root`), or restyle it with a rule on
`.CcMatrixGrid-cellSelected::after`.
