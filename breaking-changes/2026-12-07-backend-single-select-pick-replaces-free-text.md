# BackendSingleSelect reports the free text as cleared when a record replaces it

- **Date:** 2026-12-07
- **Kind:** behavior
- **Scope:** `backend-components/Selector` (`BackendSingleSelect` with `freeSolo`)

## What changed

While a BackendSingleSelect shows free text (`selectedFreeSolo` is a non-empty string),
picking a record or clearing the field now calls `onSelectFreeSolo("")` first, then
`onSelect` with the record's id (or `null`), as before.

Committing free text is unchanged: it calls `onSelectFreeSolo` with the text only, and the
parent clears the id there.

## Why

The free text is shown instead of `selected`. A parent that stores the id and the text
apart, as a form with an id field and a name field does, kept showing the old text after
the user picked a record, as only `onSelect` was called; the field could not be cleared
either. Now each change of the field tells the parent which of the two it holds.

## Migration

Nothing to do for a handler that stores the text: it stores `""`, and the field shows the
picked record. A handler that also clears the id needs no change either: `onSelect` follows
with the picked id.

**Required for any app whose `onSelectFreeSolo` acts on the text beyond storing it**
(checks it, asks the user): skip that for `""`, which means "no free text".

```tsx
const handleSelectFreeSolo = (text: string) => {
	setName(text);
	if (text === "") return; // a record or a clear replaced the free text
	setId(null);
	validateName(text);
};
```
