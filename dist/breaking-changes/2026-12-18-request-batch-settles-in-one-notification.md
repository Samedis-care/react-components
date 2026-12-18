# The records of a request batch reach their queries in one notification

- **Date:** 2026-12-18
- **Kind:** behavior
- **Scope:** `backend-integration/Model` (`RequestBatching`, `getRaw`, `getCached`,
  `useModelGet`, and the index loads that cache records for batched gets: `index`, `index2`,
  `fetchAll`), and so `Form`

## What changed

- When a batch's index request has answered, `RequestBatching` deserializes the record of each
  of its gets and writes them into the gets' queries (`Model.getReactQueryKeyGet(id, options)`)
  with `setQueryData`, all inside one `notifyManager.batch`. Then the gets resolve. Before,
  each get resolved on its own and its query stored the record when its fetch settled.
- A query receives its record only if it exists and is fetching. A get outside a query
  (`getRaw`) still creates no cache entry and leaves a cached record that isn't fetching as it
  is.
- So a batched record is in its query a few microtasks before the get's promise resolves, and
  the query stores it twice: once from the batch (a manual write, while its `fetchStatus` is
  still `"fetching"`) and once more when its fetch settles with the same record. A query cache
  subscriber sees two `"success"` updates for it, and `dataUpdateCount` goes up by two.
- The records an index load caches for batched gets (`getReactQueryKey(id, true)`) are written
  inside one `notifyManager.batch` as well.
- Components that show the records of a batch or of an index load render them in one commit,
  however many records there are. Before, every record was its own react-query notification
  and its own React commit.
- `RequestBatching.get` takes the key of the query that loads the record as an optional fourth
  argument.

## Why

With React 19, more than 50 components that set state once their record has loaded (a `Form`
seeds its values) threw "Maximum update depth exceeded" when their records came from one batch:
React 19 counts a commit that leaves work pending as a nested update, and 50 of them in a row
are its limit.

## Migration

- Nothing to do for code that uses `useModelGet`, `getCached`, `getRaw` or `Form`.
- Code that subscribes to the query cache and counts the updates of a batched record's query
  sees one more of them.
