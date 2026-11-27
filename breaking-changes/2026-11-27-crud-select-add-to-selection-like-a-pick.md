# A CRUD select's addToSelection runs prepareNewEntry and reports its outcome in `error`, as a pick does

- **Date:** 2026-11-27
- **Kind:** behavior
- **Scope:** `backend-components/Selector` (`useCrudSelect`, and with it the ref of
  `CrudMultiSelect` and `CrudMultiSelectWithGroups`), `backend-components/Form/CrudControls`
  (the ref of `FormCrudMultiSelect`)

## What changed

`addToSelection`, which the ref of these controls offers, is now applied as a pick in the
field is:

- `prepareNewEntry` runs for its entry before the create, and the create sends what it
  returns. If it resolves `null`, nothing is created and `addToSelection` resolves.
- A failure is reported in `error`, so the control's `errorComponent` shows it: a create the
  connector refused or a `prepareNewEntry` that threw (a failure with the action `create`),
  and a `deserialize` that failed after the create went through (the action `read`). A
  create that goes through clears `error`; an entry that is not created because a selected
  entry has its `getIdOfData` leaves `error` as it is.
- `addToSelection` rejects with that same PartialApplyError. A refused create used to reject
  with the connector's error, which is now the failure's `error`.
- A call whose turn comes once the control has unmounted rejects with an Error named
  `AbortError`, as an aborted request does. It used to be named `Error`.

`addToSelection` used to create the entry without calling `prepareNewEntry`, and left `error`
as it was: a failure was shown only if the caller caught the rejection and showed it.

## Why

`prepareNewEntry` collects what a new entry needs before it is created, such as the start date
of an assignment; an entry added through the ref was created without it. A failed add was not
shown in the control, and a caller that did not catch the rejection left it unhandled.

## Migration

Required for any app that calls `addToSelection` on a control with a `prepareNewEntry` and
prepares the entry itself before the call: `prepareNewEntry` now runs for it too, so make it
pass such an entry through unchanged (for example, return it as it is when the data it
collects is already set).

Required for any app that reads the error `addToSelection` rejects with: it is a
PartialApplyError now, and the connector's error is in `failures[0].error`:

```ts
ref.current?.addToSelection(entry).catch((e: Error) => {
	if (e.name === "AbortError") return; // the control has unmounted
	const cause = isPartialApplyError(e) ? e.failures[0].error : e;
	// ...
});
```

Nothing else to do: the control shows the failure in its `errorComponent` already, so a caller
that showed it itself can stop doing so.
