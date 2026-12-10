# A save succeeds when the model's onCreateOrUpdate hook or a mutate listener throws

- **Date:** 2026-12-10
- **Kind:** behavior
- **Scope:** `backend-integration/Model` (`useModelMutation`, `Model.triggerMutationEvent`, so
  `Form`, `BackendDataGrid`'s inline edits and the CRUD import)

## What changed

An exception that a model's `hooks.onCreateOrUpdate` or a `"mutate"` listener
(`addEventHandler`) throws after the connector saved a record no longer makes the save fail:

- `useModelMutation`'s mutation succeeds with the saved record (`mutateAsync` resolves with
  it), so a `Form` saves as usual, and an inline edit in `BackendDataGrid` keeps the new
  value without an error dialog.
- The model's cache is updated and the `"mutate"` event fires although the hook threw, and
  the listeners after a throwing listener are still called. `Model.triggerMutationEvent`
  doesn't throw.
- What was thrown is logged (`console.error`) and reported through `captureError`, with the
  source `"Model.hooks.onCreateOrUpdate"` or `"Model.triggerMutationEvent"`, the model's id as
  `extra.model` and the record's id as `extra.id`.

Before, the exception rejected the mutation: the `Form` showed its save error and an inline
edit said "The change to … was not saved", although the record was saved, and the cache update
and the remaining listeners were skipped.

## Why

The record was saved. A failure in what the app does afterwards (invalidating other caches,
refreshing counters) must not tell the user that the save failed, which leads them to save
again.

## Migration

Nothing to do for an app whose `onCreateOrUpdate` hooks and `"mutate"` listeners don't throw.

Required for any app that throws from `onCreateOrUpdate` or a `"mutate"` listener to refuse a
save: the save now succeeds, and the throw only reaches the error reporting. Refuse the values
before they are sent instead, with a field's `validate` or the `Form`'s `preSubmit`:

```ts
validate: (value) => (isAllowed(value) ? null : "Not allowed"),
```

Required for any app whose error reports or console show errors with the source
`"Model.hooks.onCreateOrUpdate"` or `"Model.triggerMutationEvent"`: each is a hook or listener
that failed after a save, so whatever it should have done afterwards didn't happen. Fix the
function that throws.
