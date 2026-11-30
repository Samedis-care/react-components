# BackendDataGrid: any rejected delete is a failure, and its reason always arrives as an Error

- **Date:** 2026-11-27
- **Kind:** behavior
- **Scope:** `backend-components` `BackendDataGrid` (`customDeleteErrorHandler`, `onDeleteSettled`), `useBackendDataGridDeleteHandler`

## What changed

A delete through the grid (the connector's `deleteMultiple`, or `deleteAdvanced` with
`enableDeleteAll`) fails whenever it rejects, whatever it rejects with:

- A rejection with `undefined` (`Promise.reject()`) is a failure. Before, it counted as a
  success: the grid showed "1 entry deleted" (or called `customDeleteSuccessHandler`), and
  `onDeleteSettled` got `undefined` as its error. Now `onDeleteSettled` gets an Error, and
  `customDeleteErrorHandler` or the built-in error dialog reports the failure.
- A reason that is not an Error (a string, `null`, a number, an object) reaches
  `customDeleteErrorHandler` and `onDeleteSettled` wrapped in an Error, with the reason as its
  `cause`. Its `message` is the reason if it is a non-empty string, and
  `common.dialogs.error-no-details` ("No further details are available. Try again.") in the
  user's language otherwise. Before, the raw reason was passed on, typed as an Error.
- The built-in error dialog shows that message after "Failed deleting the selected entries: ".
  An Error without a message shows "No further details are available. Try again." there.
  Before, a string reason or an Error without a message left the text after the colon empty.

An Error the connector rejects with (a `PartialDeleteError` too) still arrives as it is.

## Why

A delete that rejected without a reason announced a success, and the reload then showed the
rows still there. A string reason was lost: the dialog and every handler that reads
`error.message` showed nothing after the colon.

## Migration

Nothing required for an app whose connector rejects failed deletes with Errors, and whose
`customDeleteErrorHandler` and `onDeleteSettled` read the error as an Error.

Required for any app whose connector rejects a delete with `undefined` to mean "nothing to
report": that is now a failed delete, shown in the error dialog. Resolve instead when nothing
failed.

Required for any app whose `customDeleteErrorHandler` or `onDeleteSettled` checks for a
non-Error reason (`typeof error === "string"`): read the reason from the Error's `cause`.

```ts
customDeleteErrorHandler: (error) => {
	// what the connector rejected with, when that was not an Error
	const reason: unknown = error.cause ?? error;
	showMyErrorDialog(error.message, reason);
},
```
