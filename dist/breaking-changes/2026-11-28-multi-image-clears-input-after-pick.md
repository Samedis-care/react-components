# MultiImage clears its file input after every pick

- **Date:** 2026-11-28
- **Kind:** behavior
- **Scope:** `standalone/FileUpload/MultiImage` (`MultiImage`: the placeholder on the page,
  the edit dialog's add tile and its camera tile, which share one file input), and so
  `CrudMultiImage` and `FormCrudMultiImage`

## What changed

After the user picks photos in the file dialog, the control takes a copy of them and
clears its hidden file input (`value = ""`) before it processes them. Picking the same
photo again is handled like any other pick: it is processed again and handed to
`onChange` again, also while it is still listed, as dropping it again always was.

## Why

Browsers fire no `change` event when the user picks the files the input already holds.
Picking a photo again after removing it, after an error ("The image could not be
loaded…"), or after a change the owner did not apply did nothing until the user first
picked a different file.

## Migration

- Nothing is required.
- `onChange` can add the same photo more than once, once per pick.
