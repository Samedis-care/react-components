# A file's pending change is a text: an "Added" or "Removed" chip with its name

- **Date:** 2026-11-28
- **Kind:** behavior, type, theme
- **Scope:** `standalone/FileUpload`: FilePreview (the default export of `Generic/File`), and
  so `FileUploadGeneric` in both variants, `CrudFileUpload`, and custom variants that render
  FilePreview with `changeState`

## What changed

- A file with a pending change says so in an outlined MUI `Chip`, as `MultiSelect` marks its
  entries: **Added** for a file the user picked (or an upload `CrudFileUpload` has queued),
  **Removed** for a stored file marked for removal. In the rows it comes after the name (in
  `list` at the end of the row, in `icon-only` after the icon), on the middle of the name's
  line and before the remove or restore button. In the `box` variant it is centred under the
  name and at most as wide as the file: a narrow box shortens it with an ellipsis, as it does
  the name.
- The name, and in `icon-only` the icon when it opens the file, is described by that text
  (`aria-describedby`): a screen reader reads "budget.xlsx, link, Removed".
- The chip is shown in read-only mode too.
- The green name of an added file and the struck-through name of a removed one stay.
- Theme: the new slot `CcFile.changeState` (class key `changeState` of `FileClassKey`) is the
  chip; in the box variant it has the class `CcFile-changeState-box`.
- Texts: `standalone.file-upload.change.added` ("Added") and
  `standalone.file-upload.change.removed` ("Removed") are new in every locale.

## Why

A removed file stays listed until the form is saved, but a screen reader read it exactly like
a kept file, so the user could not tell which files would be deleted; in read-only mode not
even the restore button hinted at it. An added file was told apart by its text colour alone,
which forced-colors mode removes and which not every user can see.

## Migration

Nothing to do for `FileUploadGeneric`'s built-in variants and `CrudFileUpload`. Expect the
chips in screenshots: a row keeps its height, a box grows by the chip under its name.

Required for a custom `variant` that renders FilePreview for files with a pending change
(picks, files marked for removal, and the queued writes of a `CrudFileUpload` with a
`LazyConnector`, which keeps a removed file listed until the save): pass `changeState`, or a
removed file is still announced like a kept one and an added file has no mark but its colour.
`FileUploadGeneric` derives it from the file like this:

```tsx
<FilePreview
	// …
	changeState={
		data.changeState ??
		(data.delete ? "removed" : data.canBeUploaded ? "added" : undefined)
	}
/>
```
