# LazyConnector: undoing the removal of a record brings back its queued update

- **Date:** 2026-12-09
- **Kind:** behavior
- **Scope:** `backend-integration` `LazyConnector.cancelQueuedOperation`,
  `LazyConnector.getQueuedDeleteRecords`; `backend-components` `FormCrudMultiSelect`, and
  `CrudMultiSelect` and `CrudMultiSelectWithGroups` with a `LazyConnector`

## What changed

A queued update of a record that is then removed (by `delete`, by `deleteMultiple`, or by an
advanced delete that names it, `deleteAdvanced([false, ids])`) comes back when the removal is
undone with `cancelQueuedOperation`:

- The update goes back in its place in the queue, and the next `workQueue` sends it.
  `getQueuedOperation` returns `"update"` for the record, and `index` and `read` serve the
  record with the update again.
- `getQueuedDeleteRecords` hands out a removed record with the fields of its update laid over
  it, as `index` listed it before the removal.
- An update that `workQueue` sent while the record was being removed is on the backend:
  undoing the removal afterwards does not send it again.

In a `FormCrudMultiSelect` (and a `CrudMultiSelect` or `CrudMultiSelectWithGroups` with a
`LazyConnector`), an entry that was changed, e.g. by an end adornment, then removed and
restored keeps its change: the Form stays dirty, and its save writes the change. A control
that was unmounted and mounted again lists the removed entry with its change.

Before, the delete dropped the update for good: the restored entry showed the change, but the
Form was clean and its save sent nothing for the entry. After an unmount, the removed entry
showed the saved data.

## Why

Undoing a removal leaves the queue as it was before the removal, so what a restored entry
shows is what the save writes.

## Migration

Nothing to do. An app that calls `cancelQueuedOperation` itself to undo the removal of a
record it had updated gets the update sent by the next `workQueue`; to drop the update as
well, call `cancelQueuedOperation` for the record once more.
