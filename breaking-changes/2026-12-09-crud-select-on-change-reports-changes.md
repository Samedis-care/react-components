# A CRUD select's onChange reports the selection only when it changed

- **Date:** 2026-12-09
- **Kind:** behavior
- **Scope:** `backend-components/Selector` (`CrudMultiSelect`, `CrudMultiSelectWithGroups`,
  and `FormCrudMultiSelect` through `CrudMultiSelect`)

## What changed

Before, `onChange` was called with an empty selection when the control mounted, before its
rows had loaded, then with the loaded rows, and then again with the same entries on every
render that passed a new function (an inline callback is a new function on every render). A
change that left the same entries, such as a pick whose create was refused or whose
`prepareNewEntry` resolved `null`, was reported as well.

Now `onChange` is called once the rows have loaded, with the loaded entries (an empty array
if there are none), and then after every change that leaves other entries selected: a pick, a
removal, an update or a restore that went through, or other content the field reported for an
entry. It is not called before the rows have loaded, nor when the load failed, nor for a
change that leaves the same entries: the same values in the same order, with the same content
compared as JSON, so a copy of an entry is no change. A new function is not called until the
entries change; then the function of the latest render is called.

## Why

A parent that kept the reported selection as a value saw it reset to empty at every mount,
and one that took a call for a change by the user saw a change on every render. A parent that
stored a new array from each call, with an inline callback, rendered again and again: each
render passed a new function, which was called again.

## Migration

Nothing to do for a parent that mirrors the selection (a count, a summary, the ids in another
field): it gets the loaded selection once and each change once. A parent that wants the user's
changes only skips the first call, which reports the load. A parent that relied on the call
with an empty selection at mount has to start from an empty selection itself.
