# LazyConnector: a queued advanced delete that names its records hides them, as `deleteMultiple` does

- **Date:** 2026-12-07
- **Kind:** behavior
- **Scope:** `backend-integration` `LazyConnector.deleteAdvanced`

## What changed

An advanced delete queued on a `LazyConnector` that names the records it deletes,
`deleteAdvanced([false, ids])` (not inverted, without a filter), is now tracked like a queued
`deleteMultiple` of those ids until the queue is worked:

- `index` no longer lists the records, and its `totalRows` and `filteredRows` leave them out.
  `getQueuedDeleteRecords` returns the records it hid.
- `read` and `update` of one of them return a promise rejected with "data has been deleted",
  and `update` queues nothing.
- `getQueuedOperation(id)` returns `"delete"` for each of them.
- `cancelQueuedOperation(id)` undoes the delete of that record and returns `true`. The save
  then sends the advanced delete for the others, or none once every record was cancelled.

The save still sends one advanced delete with the ids, as before.

An inverted advanced delete, or one with a filter (the backend `DataGrid`'s delete with
`enableDeleteAll` always passes its filter), is unchanged: only the backend knows which
records it deletes, so `index`, `read` and `update` serve them as before, and
`getQueuedOperation` returns `null` for its ids.

Before, `index` kept listing the records, `read` asked the backend for them,
`getQueuedOperation` returned `null`, `cancelQueuedOperation` returned `false`, and `update`
queued an update that the save sent after the delete, so the backend refused it and the save
rejected.

## Why

The records of such a request are known, as those of `delete` and `deleteMultiple` are,
which already behave this way. A record about to be deleted showed as still there, and an
update of it could only fail, and it failed the whole save rather than the call that asked
for it.

## Migration

Nothing required for the library's controls, none of which queues an advanced delete without
a filter, and for `Model`, which awaits `read` and `update` and rejects with their error.

Required for any app that calls `deleteAdvanced([false, ids])` on a `LazyConnector` (or on a
model whose connector is one) and then reads or updates one of those records before the save:
cancel the delete first if the record is to be kept, and handle the rejection of the returned
promise, otherwise such a read or update is an unhandled rejection.

```ts
if (lazy.getQueuedOperation(id) === "delete") lazy.cancelQueuedOperation(id);
try {
	await lazy.update({ id, ...changes }, model);
} catch (e) {
	// reached for a record whose delete is queued, also by deleteAdvanced([false, ids])
}
```
