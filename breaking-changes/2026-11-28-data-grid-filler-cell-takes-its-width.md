# The DataGrid's filler column takes exactly the width the columns leave

- **Date:** 2026-11-28
- **Kind:** behavior, theme
- **Scope:** `standalone/DataGrid` (`DataGridCell`, theme slot `cell`), and
  `backend-components/DataGrid`, which renders it

## What changed

- The empty column after a grid's last column, which takes the width the columns leave,
  has no padding and no left or right border. Its cells carry the class
  `CcDataGrid-fillerCell`, next to the classes they had: `CcDataGrid-headerCell` or
  `CcDataGrid-dataCell`, `CcDataGrid-rowEven` / `CcDataGrid-rowOdd`,
  `CcDataGrid-dataCellSelected` and `classes.cell`.
- The rule that removes the padding and the side borders
  (`.CcDataGrid-dataCell.CcDataGrid-fillerCell`,
  `.CcDataGrid-headerCell.CcDataGrid-fillerCell`) is more specific than a theme's
  `&.CcDataGrid-dataCell` or `&.CcDataGrid-headerCell` override in
  `components.CcDataGrid.styleOverrides.cell`, so such an override no longer gives the
  filler padding or side borders. Background colors and the bottom border still apply to
  it, so a row's background and separator reach the grid's edge as before.
- In the default theme, a filler wider than 0px no longer draws a 1px line at the right
  end of the rows.

## Why

The first render shares the free width among the columns until the filler is left with
0px, and a user who widens columns until they fill the grid gets there too. A 0px filler
cell still rendered its padding and border (33px in a data row, 32px in the header), so
every row was 33px wider than the grid: a trackpad swipe or Shift+wheel moved the whole
grid sideways, classic scrollbars showed a horizontal scrollbar, and scrolled to the end
the header was 1px off its columns. Columns that fit no longer scroll.

## Migration

- Nothing required. Expect grids whose columns fill them to have no horizontal scrollbar
  any more (screenshots, visual tests).
- A theme that wants to style the filler cells specifically selects them with
  `&.CcDataGrid-fillerCell` in `components.CcDataGrid.styleOverrides.cell`. Giving them
  padding or side borders brings back the sideways scrolling.
