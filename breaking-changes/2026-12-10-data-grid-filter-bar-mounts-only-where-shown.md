# The DataGrid's filter bar mounts only where it is shown

- **Date:** 2026-12-10
- **Kind:** behavior
- **Scope:** `standalone/DataGrid` (the header's filter bar), and through it `BackendDataGrid`
  and the CRUD grids

## What changed

The header measures the room for the app's `filterBar` before the browser paints, and only
then renders the bar or the "Filter" button. A grid whose bar has less room than
`enableFilterDialogWidth` (600px unless set: on a phone, in a narrow dialog) no longer mounts
the `filterBar` for one render before it shows the "Filter" button. The `filterBar` mounts
when the header shows it (once the grid is wide enough) or when the filter panel opens.

A grid that is hidden when it mounts (`display: none`, e.g. in an inactive tab that stays
mounted) shows the bar until it is shown and measured, as before.

When the bar replaces the "Filter" button while the panel is closed, the grid state is no
longer replaced with an equal copy, so the whole grid no longer renders once more.

## Why

On every mount of a narrow grid, the bar's filters started their work (a backend selector
loads its options) for a component that was removed in the next render, and the grid
rendered once more for nothing.

## Migration

Required for any app whose `filterBar` sets custom data from an effect when it mounts, e.g.
to add a default that the stored custom data lacks: on a grid that starts narrower than
`enableFilterDialogWidth`, that effect now runs only once the bar or the panel is shown. Set
defaults with `defaultCustomData` instead. Nothing to do otherwise.
