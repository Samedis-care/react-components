# A removal that waits for canUnselect or the confirm question is applied to the selection as it is once allowed

- **Date:** 2026-11-28
- **Kind:** behavior
- **Scope:** `standalone/Selector` (`MultiSelect`, `MultiSelectWithoutGroup`, and the selectors
  built on them: `MultiSelectWithTags`, `BackendMultiSelect`, `BackendMultiSelectWithTags`,
  the CRUD multi selects)

## What changed

When the removal of an entry waits for its `MultiSelectorData.canUnselect` or for
MultiSelect's `confirmDelete` question, and is allowed:

- The entry is removed from `selected` as it is at that moment, and the result is reported
  to the `onSelect` passed last. Both used to be those of the render in which the entry's
  remove button was clicked.
- Nothing is reported if the entry is no longer in `selected` by then, for example because
  a second click on its remove button already removed it. The selection of the click
  without the entry used to be reported again.
- MultiSelectWithoutGroup finds the entry in `selected` by its `value`, as MultiSelect does.
  It used to compare the objects, so an entry handed again as a new object meanwhile stayed
  selected.

## Why

A removal computed from the selection of its click undid every change made while its check
was pending: removing two entries quickly brought the first one back, and an entry picked
meanwhile was dropped again.

## Migration

Nothing to do.
