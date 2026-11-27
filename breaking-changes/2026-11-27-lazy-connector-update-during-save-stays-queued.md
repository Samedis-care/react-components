# LazyConnector: an update made while `workQueue` sends the record's write stays queued

- **Date:** 2026-11-27
- **Kind:** behavior
- **Scope:** `backend-integration` `LazyConnector.update`, `LazyConnector.workQueue`

## What changed

`LazyConnector.update` of a record whose queued create or update `workQueue` is sending at
that moment is no longer lost. It is merged into that write as before, and the write now
stays queued when `workQueue` is done, for the next `workQueue` to send:

- after its create went through: as an update of the record under the id the backend gave
  it. `getQueuedOperation` reports `"update"` for it, and `index` and `read` lay the update
  over the record the backend lists, under the fake id the create handed out.
- after its update went through: as that update again, with the new data.
- after the backend refused it: as that write, with the new data, as before.

The queue listeners and the queue change handler hear of the write that is left when
`workQueue` is done, so a Form whose lazy control still has such a write queued stays dirty
after the save.

Before, `workQueue` sent the write as it went out and then removed it from the queue,
together with the update merged into it: the update was never sent, and the queue ended
empty.

## Why

A write queued while `workQueue` runs stays queued for the next one. An update merged into
the write being sent was the exception, and it was lost without an error.

## Migration

Nothing to do. The library's controls do not write while their Form saves. An app that
calls `LazyConnector.update` while its own `workQueue` runs gets the update sent by its next
`workQueue`; `isQueueEmpty()` tells whether a write is left.
