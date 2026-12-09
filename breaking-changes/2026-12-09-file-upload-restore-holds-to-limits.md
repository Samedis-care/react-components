# A restore holds to maxFiles and maxTotalFileSize, and undoes the pick that replaced the file

- **Date:** 2026-12-09
- **Kind:** behavior
- **Scope:** `standalone/FileUpload`: `FileUploadGeneric` (its `restoreFile`, also as a
  custom variant's renderer prop, and `onRestoreFile`), and so `CrudFileUpload`

## What changed

- A restore is checked as a pick is. Where the list it makes would hold more files than
  `maxFiles`, it is refused with `files.selector.limit-reached` ("Maximum amount of allowed
  files reached"), the error the Upload button gives at the limit; where it would go over
  `maxTotalFileSize`, with `files.selector.too-large`. The file stays removed. It used to be
  restored regardless, e.g. two files kept on a field with `maxFiles={1}`.
- Unless `allowDuplicates` is set, a restored file replaces the kept files of its name, as a
  pick of that name does. Restoring a file that a pick replaced takes that pick out of the
  list again; it used to keep both, so the owner uploaded the new file and kept the old
  one. The limits are counted after this, so restoring the stored file in place of its
  replacement works on a full field too.
- With `onRestoreFile`, the control runs the same checks first: a refused restore is
  reported to `handleError` and the callback is not called. Where the restored file
  replaces files of its name, `onChange` reports the list without them before the callback.
  `CrudFileUpload` with a `LazyConnector` then cancels the replacement's queued upload and
  the queued delete of the restored file, so the save sends neither.

## Why

Restore is the way back from a removal, not a way around the field's limits or around
`allowDuplicates={false}`, which allows one file of a name.

## Migration

- Nothing to do in most apps: a restore that fits the limits works as before.
- Tests that restore a removed file on a full field: expect the `handleError` call and the
  file still removed.
- Tests that restore a file a same-named pick replaced: expect the pick to leave the list
  (with `CrudFileUpload`, its queued upload to be cancelled), not both files kept.
- An `onRestoreFile` handler that checked the limits itself can drop that check.
