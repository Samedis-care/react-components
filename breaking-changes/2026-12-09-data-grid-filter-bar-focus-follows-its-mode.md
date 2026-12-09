# Focus stays in the DataGrid's filter bar when it turns into the Filter button

- **Date:** 2026-12-09
- **Kind:** behavior
- **Scope:** `standalone/DataGrid` (the header's filter bar), and through it `BackendDataGrid`
  and the CRUD grids

## What changed

The header shows the app's `filterBar` while it has `enableFilterDialogWidth` of room, and the
"Filter" button that opens the bar in a panel when it has less. When the width crosses the
threshold (a zoom, a smaller or larger window, a rotated tablet) while keyboard focus is in
the bar or on the button, the focus now moves to what replaces it:

- focus in one of the bar's filters moves to the "Filter" button;
- focus on the "Filter" button moves to the bar's first filter.

The same applies when the app's `filterBar` removes the control that has the focus: the focus
moves to the bar's first filter. Focus that is elsewhere (the search field, the rows) stays
where it is.

## Why

The focused control was removed and the focus fell to the page: no focus indicator, and a
screen reader lost its place (WCAG 2.4.3).

## Migration

Nothing to do. Expect the Filter button's or the first filter's focus indicator in screenshots
taken after the grid was resized while the bar had the focus.
