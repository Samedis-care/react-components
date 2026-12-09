# A modified string list shows the dirty marker on its frame

- **Date:** 2026-12-09
- **Kind:** behavior
- **Scope:** `ModelDataTypeStringArrayRendererCC` in a Form with `showDirtyState` or below a
  `DirtyStateProvider`

## What changed

A string list field that is marked as modified marks its frame with `GroupBox`'s `dirty`, as
the files and image fields do: the dirty marker's dot follows the frame's title (and the
asterisk of a required list), and its group's name ends in the visually hidden "(modified)" in
the user's language, e.g. "Tags (modified)".

Its entries no longer get `dirty`. They have no label of their own, so they showed nothing,
but each of them, the untouched ones and the empty one for a new entry included, had
`data-cc-dirty="true"` on its root.

## Why

The list passed `dirty` only to its entries, which have no label to carry the marker, so a
modified list showed no dot and a screen reader did not hear that it was modified, unlike the
other fields of a form that shows dirty state. A list is one field and is marked once, at its
label.

## Migration

Nothing to do, but expect the dot after the title of a modified string list in screenshots of
a form with `showDirtyState`, and "(modified)" at the end of its group's name in tests that
look the group up by its name.

Required for any app that selects a string list's entries by `data-cc-dirty`: they no longer
carry the attribute. Read the field's state with `useDirtyState(field)` instead.
