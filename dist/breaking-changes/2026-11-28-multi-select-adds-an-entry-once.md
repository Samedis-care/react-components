# A pick of an entry that is already selected is not added again

- **Date:** 2026-11-28
- **Kind:** behavior
- **Scope:** `standalone/Selector` (`MultiSelect`, `MultiSelectWithoutGroup`, and the selectors
  built on them: `MultiSelectWithTags`, `BackendMultiSelect`, `BackendMultiSelectWithTags`,
  the CRUD multi selects)

## What changed

A pick of an entry whose id (`getIdOfData`, by default its `value`) is already in `selected`
calls no `onSelect`. It used to report `selected` with the entry appended a second time.
Free text (`freeSolo`) is compared by its `value` instead, as `getIdOfData` may give it no id.

An entry can be picked again while the options have not reloaded since its first pick (the
backend selectors debounce their loads), and with `freeSolo` the same text can be entered
again.

## Why

The id was stored twice and the entry listed twice, and one click on its remove button
removed both.

## Migration

Nothing to do.
