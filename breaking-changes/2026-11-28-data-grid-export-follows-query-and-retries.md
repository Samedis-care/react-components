# An export entry follows the grid's query, and a failed export says why and tries again

- **Date:** 2026-11-28
- **Kind:** behavior
- **Scope:** `standalone/DataGrid` (the header's export menu, `IDataGridExporter`)

## What changed

- What an export menu entry holds is for the query the grid shows: the search, the column
  filters, the sort, the custom data (the source of the additional filters, compared by
  identity, as the grid's reload compares it) and the shown columns (their order, pinned or
  not). Once one of them changes:
  - a ready entry shows its `getLabel` again, and a click requests the export of the new
    query; the data of the old one is never handed to `onDownload`;
  - a request that still runs is dropped: when it resolves, the entry doesn't turn ready and
    `onDownload` is not called (also with `autoDownload`); when it rejects, the error still
    goes to `onError` and the console, but the entry doesn't show it;
  - a failed entry shows its `getLabel` again.

  Changing the query back doesn't bring a dropped export back. Closing the menu, a reload
  (Refresh, `forceRefreshToken`) and new column definitions of the same columns keep it.

- A failed entry shows the message of the error `onRequest` rejected with (with
  `autoDownload`, also of the error `onDownload` threw) as a second line below
  `getErrorLabel`, which also describes the entry (`aria-describedby`). Its status regions
  announce the label and the message. An error without a message (or a rejection with a
  value that is no error) shows the label alone.
- A click on a failed entry requests the export again, with the query the grid shows. It
  used to show `getLabel` again without a request.

## Why

A ready export outlived its query: after a new search, a filter or a column change, the
entry still offered the download, and a click downloaded the export of the earlier view.
An export now always matches what the grid shows, as in MUI X's export menu. A failed
export showed its label alone, without the reason, and a click on it did not try again.
The reason is shown as the grid shows a failed load's message.

## Migration

Nothing is required. The failed entry shows the error's message to the user: reject
`onRequest` with an error whose message is meant for the user, as the messages of the
library's `BackendError` and `NetworkError` are (and as `loadData`'s errors already are,
which the grid shows in place of its rows). A test that clicks a failed entry and expects
`getLabel` now finds the entry working on a new request; one that looks up the failed
entry's status with `toContain(label)` now finds the label and the message in it.
