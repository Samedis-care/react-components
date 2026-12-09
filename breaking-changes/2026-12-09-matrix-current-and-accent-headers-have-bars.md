# The Matrix marks today's column header with a bar, and keeps both marks in forced colors

- **Date:** 2026-12-09
- **Kind:** behavior
- **Scope:** `standalone/Matrix` (`MatrixGrid`)

## What changed

- **A bar on today's header.** The header of a column with the variant `"current"` (today, in
  the columns `buildDateColumns` builds) has a 3px bar along its top edge, next to its tint and
  its label color. Its color is `palette.warning.main`, darkened (in a dark theme: lightened)
  until it has 3:1 on the header's tint: `rgb(213, 97, 1)` in MUI's default light theme; MUI's
  default dark theme keeps `warning.main`.
- **The accent day's underline is a border.** The 3px bar along the bottom edge of an
  `"accent"` column's header was an inset `box-shadow` on the header; it is now a border of the
  header's `::after`, as today's bar is. Its color is `palette.info.main`, darkened or lightened
  the same way until it has 3:1 on the header's tint; MUI's default themes keep `info.main`.
- **Forced colors.** In forced-colors mode (Windows contrast themes), which draws no tints and
  no box shadows, both bars stay: today's in the `Highlight` system color, the accent day's in
  `CanvasText`.
- The bars' colors are the custom properties `--cc-matrix-current-mark-color` and
  `--cc-matrix-accent-mark-color` on the grid root (exported as `matrixVars.currentMarkColor`
  and `matrixVars.accentMarkColor`).
- Both bars belong to the header cell, not to its contents, so a header drawn by
  `renderColumnHeader` has them too.

## Why

Today's header differed from the other days by its tint (about 1.1:1 against the paper) and
its label color alone (WCAG 1.4.1 Use of Color). In forced-colors mode the tints and the
accent day's underline were dropped, so today, the accent day and the weekends looked like any
other day.

## Migration

Nothing to do. Expect in screenshots and visual tests: a bar on top of today's column header.

An app that restyles the marks (a theme `styleOverrides.columnHeader` rule or
`classes.columnHeader`) does it on `&.CcMatrixGrid-columnCurrent::after` and
`&.CcMatrixGrid-columnAccent::after`; a rule that set or removed the accent day's underline
through `box-shadow` no longer reaches it. The colors alone can be set through the two custom
properties on the grid root (`classes.root` or `styleOverrides.root`).
