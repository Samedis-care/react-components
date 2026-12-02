# LazyConnector: with `fakeReads`, `update` of a record with nothing queued rejects instead of queueing

- **Date:** 2026-12-02
- **Kind:** behavior
- **Scope:** `backend-integration` `LazyConnector.update`

## What changed

With `fakeReads` set (`useLazyCrudConnector` sets it for a record that is not saved yet),
`LazyConnector.update` of a record that has nothing queued now returns a rejected promise,
"[Components-Care] [LazyConnector] Record not found: <id>", and queues nothing. `read` of that
record rejects with the same error, and `index` does not list it.

An update of a record created through the connector, whose create is queued, is merged into
that create as before. A record whose delete is queued rejects with "data has been deleted",
as before. Once `fakeReads` is cleared, as the save of the new record does, an update of any
other record is queued again.

Before, it queued an update of that record: `index` listed it as a row, and the save of the
new record sent the update to the new record's collection, where the record cannot be, so the
backend refused it and the save rejected.

## Why

A record that is not saved yet has no records under it except the ones created through the
connector, so the queued update could only fail, and it failed the whole save rather than the
call that asked for it.

## Migration

Nothing required for the library's controls, which only update the records a lazy connector
of a new record lists (the ones created through it), and for `Model`, which awaits `update`
and rejects with its error.

Required for any app that calls `LazyConnector.update` directly on the connector of a record
that is not saved yet, for a record not created through that connector: create the record
instead (`create`), or update it once the record is saved and `fakeReads` is cleared, and
handle the rejection of the returned promise, otherwise such an update is an unhandled
rejection.

```ts
try {
	await lazy.update({ id, ...changes }, model);
} catch (e) {
	// reached with fakeReads for a record the connector did not create
}
```
