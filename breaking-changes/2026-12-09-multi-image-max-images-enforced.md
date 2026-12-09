# MultiImage's `maxImages` limits the number of images

- **Date:** 2026-12-09
- **Kind:** behavior
- **Scope:** `standalone/FileUpload/MultiImage` (`MultiImage`), and so `CrudMultiImage`

## What changed

- `maxImages` is the most images the field holds. Below it, the edit dialog shows its add
  and camera tiles, and the file picker takes several files while more than one image may
  still be added. At the limit the tiles are hidden. Unset or 0 is still no limit.
- A pick or drop (the add or camera tile, the page preview) with more images than may still
  be added is refused as a whole, with the texts FileUpload uses: "Too many files
  selected", or "Maximum amount of allowed files reached" when none may be added. The
  message goes to `onError`, with an Error named `CcMultiImageLimitError`, or without
  `onError` to an error dialog. A refusal is not reported to the error reporter. The images
  are counted when the selection arrives and again once it is processed.
- An added image takes its place from the moment it is added, also while the owner does not
  list it yet. `CrudMultiImage` lists an added image once its upload is done: until then its
  edit dialog hides the add and camera tiles when the last place is taken, and refuses
  another pick or drop. An upload the backend refuses gives its place back.
- MultiImage's `busy` says so: while it is true, the images added since it was last false
  count towards `maxImages`, whether `images` lists them yet or not.
- `MultiImageImage` has a new flag, `excludeFromLimits`: an image that has it is listed but
  not counted. `CrudMultiImage` sets it on its `additionalImages`, so its `maxImages` limits
  its own images only.
- When an added image fills the field while the add or camera tile has the keyboard focus,
  the tile goes and the focus moves to the dialog's Close button.

## Why

The limit was inverted: with fewer images than `maxImages` the edit dialog offered no add
tile and the picker took one file at a time, with more it offered both, and nothing limited
what a pick or drop added.

## Migration

None needed, unless a call site sets `maxImages`: its field now offers the add tile until
the limit is reached, and refuses what goes beyond it. An owner of a standalone
`MultiImage` that lists an added image only once it has written it sets `busy` from its
`onChange` until then; otherwise the field may take more images than `maxImages` meanwhile.
