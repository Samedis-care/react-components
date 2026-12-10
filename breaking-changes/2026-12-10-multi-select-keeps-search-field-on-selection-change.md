# MultiSelect keeps its search field when the selection changes, and new filterIds reload a selector's options

- **Date:** 2026-12-10
- **Kind:** behavior
- **Scope:** `standalone/Selector` (`MultiSelect` and the selectors built on it, e.g.
  `BackendMultiSelect` and the CRUD multi selects; `filterIds` of every selector built on
  `BaseSelector`, e.g. `SingleSelect` and `BackendSingleSelect`)

## What changed

- MultiSelect's search field is no longer replaced when the selection changes: after a
  pick, a removal or a restore, and when the parent changes `selected` or `removed` (a
  save, a write that finishes, ids that cannot be resolved). The field keeps the focus and
  the typed search, and an open list stays open with the options matching the search,
  without the new selection, and closes with Escape or a click outside. Before, the field
  was remounted: the typed text was gone, focus fell to the page, and an open list stayed
  open with all options and could not be closed.
- `autoFocus` of a MultiSelect focuses the search field once, when it mounts. Before, every
  selection change mounted the field again, which took the focus from wherever it was.
- MultiSelect passes `refreshToken` on as it gets it. Before, it appended the selected ids,
  so every selection change remounted the field.
- A selector loads its options again when its `filterIds` change (compared by the ids,
  not by the array), for the search the field shows; a single select's own selection
  shown in the field is no search. The field is not remounted. Before, new `filterIds`
  took effect only with the next load (typing, a new selection, a new `refreshToken`).

## Why

A selection change while the user searched left an open list without a focused input:
neither Escape nor a click outside closed it, and keyboard users had to find the field
again (WCAG 2.4.3 Focus Order, 3.2.2 On Input). MultiSelect remounted its field only to
load the options without the new selection; the `filterIds` reload does that without
remounting.

## Migration

Nothing required in app code. A selector that is given a new `refreshToken` only to apply
new `filterIds`, e.g. `refreshToken={filterIds.join(",")}`, no longer needs it, and without
it the field keeps the focus and the typed text. An app test that expects a MultiSelect's
search field to be a new element, or empty, after a selection change, or `onLoad` to be
called with `""` after a selection change made while a search is typed, needs to expect
the new behavior: `onLoad` is called with the typed search.
