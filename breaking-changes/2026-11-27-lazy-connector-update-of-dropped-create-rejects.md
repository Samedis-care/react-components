# LazyConnector: `update` of a record whose create was dropped rejects instead of queueing

- **Date:** 2026-11-27
- **Kind:** behavior
- **Scope:** `backend-integration` `LazyConnector.update`

## What changed

`LazyConnector.update` of a record created through the connector whose create was dropped
before the save (the record was removed again, or its create undone with
`cancelQueuedOperation`) now returns a rejected promise, "[Components-Care] [LazyConnector]
Record not found: fake-id-N", and queues nothing. `read` of that id rejects with the same
error.

Before, it queued an update under the record's client-side id (`fake-id-N`): `index` listed it
as a row, and the save sent it to the backend, which refused it, so the save rejected.

## Why

The backend cannot have a record whose create was never sent, so the queued update could
only fail, and it failed the whole save rather than the call that asked for it.

## Migration

Nothing required for the library's controls and for `Model`, which never update a record
removed this way, or which await `update` and handle its rejection.

Required for any app that calls `LazyConnector.update` directly without handling the returned
promise: handle its rejection, otherwise an update of a removed record is an unhandled
rejection.

```ts
try {
	await lazy.update({ id, ...changes }, model);
} catch (e) {
	// also reached for a record whose create was dropped before the save
}
```
