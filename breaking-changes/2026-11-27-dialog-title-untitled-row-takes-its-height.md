# An untitled DialogTitle's row takes its height, and the content starts below it

- **Date:** 2026-11-27
- **Kind:** behavior
- **Scope:** `non-standalone/Dialog/DialogTitle` (`noTitle`), and `backend-components/Form/FormDialog` (`FullFormDialog` and `FormDialogDefaultRenderer` while they show no title)

## What changed

With `noTitle`, DialogTitle's row (its `action` and the close button) is no longer positioned
over the dialog content. It is a row of its own at the top of the dialog, at the top right as
before (padding `theme.spacing(1)`), and as high as its controls: 48px with the close button
alone, 56px with a default-sized IconButton in `action`. The dialog content starts below it, as
it does below a title.

A FullFormDialog without a title, e.g. while its content loads and has not set its title yet,
renders that row. Its content now starts 48px lower (56px with controls in the title row), and
the dialog is that much taller. When the content then sets a title, the content moves down by
16px only, not by the whole height of the title row.

## Why

The row was taller than a short content: the dialog scrolled, and the controls sat on the
content's first line, over its text or its first field.

## Migration

Nothing to do. Expect the content of untitled dialogs lower, below the close button, in
screenshots.

- Content of an untitled dialog that keeps room for the close button that used to float over
  it (a right padding beside its first line, or a top margin) can drop it; the room is now
  added twice.
