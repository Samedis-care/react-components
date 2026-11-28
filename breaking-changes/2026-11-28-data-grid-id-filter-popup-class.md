# DataGrid applies `classes.columnHeaderFilterPopupId` to an id column's filter popup

- **Date:** 2026-11-28
- **Kind:** behavior
- **Scope:** `standalone/DataGrid`

## What changed

The filter popup of a column of type `"id"` gets `classes.columnHeaderFilterPopupId`, and no
longer `classes.columnHeaderFilterPopup`. The popups of the other column types keep their keys:
`columnHeaderFilterPopupDateTime` for `"datetime"`, `columnHeaderFilterPopupEnum` for
`"enum"`, `columnHeaderFilterPopup` for the rest.

Before, `classes.columnHeaderFilterPopupId` was accepted and typed, but its class name was
dropped, and an id column's popup got `classes.columnHeaderFilterPopup` instead. The theme's
`styleOverrides.columnHeaderFilterPopupId` applied before and still does.

## Why

The id popup has its own theme slot and its own width (300px), and the datetime and enum popups
already got their own keys. With the generic key on it, styles meant for the popups of text and
number columns (such as a narrower width) changed the id popup too, and the id popup could not
be styled alone through `classes`.

## Migration

Nothing required. A DataGrid that passes `classes.columnHeaderFilterPopup`, as a prop or through
the theme's `defaultProps.classes`, no longer styles the filter popup of its id columns with
it: if those styles are meant for the id popup too, pass them as
`classes.columnHeaderFilterPopupId` as well. A DataGrid that passes
`classes.columnHeaderFilterPopupId` gets its styles on the id popup now: check that it looks as
intended.
