# LazyConnector: a record removed while `workQueue` sends its create is deleted by the next save

- **Date:** 2026-12-09
- **Kind:** behavior
- **Scope:** `backend-integration` `LazyConnector.delete`, `LazyConnector.deleteMultiple`,
  `LazyConnector.deleteAdvanced`, `LazyConnector.cancelQueuedOperation`,
  `LazyConnector.workQueue`

## What changed

A record whose create `workQueue` is sending at that moment is now removed as a record the
backend has: by `delete`, by `deleteMultiple`, by an advanced delete that names it
(`deleteAdvanced([false, ids])`), and by `cancelQueuedOperation`, which undoes its create.

- Its delete is queued. `getQueuedOperation` returns `"delete"` for it, `index` no longer
  lists it (`getQueuedDeleteRecords` returns it), and `read` and `update` of it reject with
  "data has been deleted", by its fake id and, once the create went through, by its real one.
  `cancelQueuedOperation` of the create returns `true`.
- Once the create went through, the next `workQueue` sends the delete under the id the
  backend gave the record; a `deleteMultiple` or an advanced delete sends it in its one
  request with the other records.
- If the backend refused the create, the record is not on the backend: its delete leaves the
  queue without a request, and `workQueue` does not reject for that create. The other records
  of a `deleteMultiple` or an advanced delete are still deleted by the next `workQueue`.
- `cancelQueuedOperation` of that delete while the create is still being sent puts the create
  back in its place in the queue, so a refused create stays queued and `workQueue` rejects for
  it, as for any refused create.

A write removed or undone while `workQueue` runs, before `workQueue` sent it, is no longer
sent: the create of a record removed meanwhile, a delete or an update undone. When one record
of a queued `deleteMultiple` is undone while `workQueue` runs, the next `workQueue` deletes
the others.

Before, `workQueue` sent every write that was queued when it started, even one removed or
undone since. The create of a removed record went out, and the record stayed on the backend:
the queue ended empty, and no save deleted it.

## Why

Removing a record whose create is still queued drops the create, since the backend does not
have the record. Once the create is sent, only a delete removes it.

## Migration

Nothing to do. The library's controls do not write while their Form saves. An app that
removes records or undoes writes while its own `workQueue` runs gets the deletes sent by its
next `workQueue`; `isQueueEmpty()` tells whether a write is left.
