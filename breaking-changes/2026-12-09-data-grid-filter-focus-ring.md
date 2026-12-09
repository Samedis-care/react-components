# The DataGrid's column filters and filter panel draw a keyboard focus ring

- **Date:** 2026-12-09
- **Kind:** behavior
- **Scope:** `standalone/DataGrid`: the column filter popups, the filter bar's "Filter"
  button and the filter panel, with `GridSingleSelectFilter` and `GridMultiSelectFilter`

## What changed

A keyboard-focused control (MUI's `Mui-focusVisible`) now draws a 2px solid outline in
`palette.primary.main`:

- the checkboxes of an enum column's filter ("Select all", "Show all except…" and the
  values), the "Show all except…" checkbox of an id column's filter, and the checkboxes of
  `GridMultiSelectFilter` in the filter panel: around the box, 2px away from the icon, with
  the theme's corner radius;
- the radios of a boolean column's filter ("Any", "Yes", "No") and the radios of
  `GridSingleSelectFilter` in the filter panel: around the circle, 2px away from the icon;
- AND and OR between two conditions of a column filter: 2px outside the word's button;
- the "Filter" button that opens the filter panel, and the panel's "Reset" and "Show
  results": 2px outside the button.

A mouse click shows no ring. MUI's focus ripple stays.

When the theme sets MUI's `focusVisible` option, MUI draws that ring on these controls, as
it does on its own, and the DataGrid adds none of its own.

## Why

Keyboard focus on these controls was shown only by MUI's focus ripple, a change of about
1.5:1 (an enum value's checkbox 1.53:1, a boolean radio 1.50:1, the "Filter" button
1.50:1), so a keyboard user moving through a list of values could not see which one had
focus, and forced colors (Windows High Contrast) show nothing of it (WCAG 2.4.7, 1.4.11).
The outline contrasts with the popup like `primary.main` does, and forced colors keep
outlines.

## Migration

Nothing to do, but expect the ring in screenshots of keyboard-focused DataGrid filters. To
restyle the ring of AND and OR, override `& .MuiToggleButton-root.Mui-focusVisible` in
`theme.components.CcDataGrid.styleOverrides.filterCombinator`; to give MUI's and the
library's controls one ring of your own, set MUI's `focusVisible` theme option.
