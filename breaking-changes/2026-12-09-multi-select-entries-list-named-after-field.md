# MultiSelect's entries and MultiSelectWithoutGroup's chips are a list named after the field

- **Date:** 2026-12-09
- **Kind:** behavior, type
- **Scope:** `standalone/Selector` (`MultiSelect`, `MultiSelectWithoutGroup`, and the
  selectors built on them, e.g. `BackendMultiSelect` and the entries field of
  `MultiSelectWithTags`)

## What changed

- MultiSelect's list of selected entries is named by the field's `label`, as the search
  field is: a screen reader announces it as the list "Fruits" with its number of
  entries. Before, only the read-only MultiSelect named it.
- MultiSelectWithoutGroup's chips are the items of one list, named by the search field's
  `label`. The list is a `<ul role="list">`, the new slot and `classes` key `list`
  (without markers, margin or padding), rendered only while there are chips. Each chip,
  the `outlined` slot, is an `<li>` in it; it was a `<div>` among the other chips. The
  chips look as before.
- `MultiSelectWithoutGroupClassKey` has the new key `list`.

## Why

Screen readers did not tie the entries to their field: MultiSelect's list had no name,
and the chips of MultiSelectWithoutGroup were no list at all, only loose text and
"Remove …" buttons, so a screen-reader user heard neither how many entries a field holds
nor which field they belong to (WCAG 1.3.1 Info and Relationships).

## Migration

- Nothing to do for the look: a theme's `styleOverrides.outlined` and `classes.outlined`
  still style each chip.
- Styles or tests that select a chip by its element (`div.CcMultiSelectWithoutGroup-outlined`)
  or as a child of the switch container's content (`.CcInlineSwitch-root > div > …`) have
  to use the slot classes (`classes.outlined`, `classes.list`) or the roles (`list`,
  `listitem`) instead.
