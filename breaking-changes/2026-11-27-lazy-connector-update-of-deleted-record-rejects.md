# LazyConnector: `update` of a record whose delete is queued rejects instead of queueing

- **Date:** 2026-11-27
- **Kind:** behavior
- **Scope:** `backend-integration` `LazyConnector.update`

## What changed

`LazyConnector.update` of a record whose delete is queued (by `delete` or `deleteMultiple`,
not sent yet) now returns a promise rejected with "data has been deleted", as `read` of that
record does, and queues nothing. The record stays queued for deletion:
`getQueuedOperation(id)` still returns `"delete"`, `index` keeps hiding it, and the save
sends the delete alone.

Before, it queued an update next to the delete: `index` listed the record again with only
the fields of the update, `getQueuedOperation(id)` returned `"update"`, and the save sent the
delete and then the update of the deleted record, which the backend refused, so the save
rejected.

## Why

The queued delete removes the record before the update is sent, so the update could only
fail, and it failed the whole save rather than the call that asked for it.

## Migration

Nothing required for the library's controls and for `Model`, which never update a record
whose delete is queued, or which await `update` and handle its rejection. A control that
brings back a removed entry cancels its delete (`cancelQueuedOperation`) first, after which
the record can be updated as before.

Required for any app that calls `LazyConnector.update` directly for a record whose delete
it may have queued: cancel the delete first if the record is to be kept, and handle the
rejection of the returned promise, otherwise such an update is an unhandled rejection.

```ts
if (lazy.getQueuedOperation(id) === "delete") lazy.cancelQueuedOperation(id);
try {
	await lazy.update({ id, ...changes }, model);
} catch (e) {
	// reached for a record whose delete is queued
}
```
