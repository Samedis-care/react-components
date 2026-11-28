# MultiGrid's no-content placeholder is a status message

- **Date:** 2026-11-28
- **Kind:** behavior
- **Scope:** `standalone/Virtualized`

## What changed

MultiGrid renders its `noContentRenderer` placeholder into a polite status region
(`role="status"`). The region is in the grid all along: while there are data rows it is an
empty element without a box, after the scrolling pane, and when the last data row goes the
placeholder appears in it. Screen readers announce the placeholder when it appears, e.g. after
a filter that matches nothing, and each time it changes, e.g. from a loading message to "no
data" or to an error. A placeholder that is there when the grid mounts is read as part of the
page as it loads, not announced.

The new prop `disableNoContentStatus` renders the placeholder into a plain element, as before.
DataGrid sets it: its placeholder has its own status and alert, and a "Clear filters" button.

While there are data rows the grid's root has one more child: the empty region, between the
scrolling pane and the focus ring.

## Why

Nothing was announced when the grid's rows gave way to its placeholder, so a screen-reader user
did not learn that a filter matched nothing or that loading failed (WCAG 4.1.3).

## Migration

- A DataGrid: nothing to do.
- Required for any app that renders MultiGrid itself with a placeholder that holds a live
  region of its own (`role="status"` or `"alert"`, a `Loader`) or a control, such as a retry
  button: pass `disableNoContentStatus`. Without it the live regions are nested, which screen
  readers read twice, and the control's label is read as part of the message.

  ```tsx
  <MultiGrid
  	{...gridProps}
  	noContentRenderer={EmptyStateWithRetryButton}
  	disableNoContentStatus
  />
  ```
