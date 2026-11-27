# A press on a widget in a Matrix cell is left to the widget, and only the cell's contents count

- **Date:** 2026-11-27
- **Kind:** behavior
- **Scope:** `standalone/Matrix`

## What changed

In a selectable `MatrixGrid`, a press starts no range when it lands on something
interactive in the cell's contents, or on anything inside it. Besides links, buttons, form
fields, native drag sources and `role="button"`, that now includes:

- every element with a `tabindex`,
- a `label` and a `summary`,
- editable text in any form (`contenteditable` other than `false`, not only `true`),
- the elements with a widget role: `checkbox`, `combobox` (a MUI `Select`), `link`,
  `menuitem`, `menuitemcheckbox`, `menuitemradio`, `option`, `radio`, `scrollbar`,
  `searchbox`, `slider`, `spinbutton`, `switch`, `tab`, `textbox` and `treeitem`.

Such a press keeps its default (focus on click, the caret, a native drag), and the cell
reports nothing through `onSelectRange` for it.

Only the cell's contents count now. A grid placed inside a draggable element, an element
with `role="button"` or editable content used to start no range at all; it now selects as
anywhere else.

## Why

A widget in a cell lost the focus a click gives it, and one click both worked the widget
and reported the cell through `onSelectRange`: a MUI `Select` in a cell opened its menu and
the app's add action at once. And the check looked past the cell, so a grid inside a
draggable card could not select a range at all.

## Migration

Nothing required for cells drawn with `MatrixCellTile`. Required for any app whose
`renderCell` or `renderCellWrapper` wraps the whole cell in an element with a `tabindex`
or one of the roles above (for example a drag library's `role="button"`): a press on that
cell no longer starts a range. Take the `tabindex` and the role off the wrapper, and keep
them on the parts that act on a click.
