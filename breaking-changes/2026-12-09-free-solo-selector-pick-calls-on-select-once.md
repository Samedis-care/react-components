# A freeSolo selector calls onSelect once per pick

- **Date:** 2026-12-09
- **Kind:** behavior
- **Scope:** `standalone/Selector`, `backend-components/Selector`

## What changed

A single select blurs its input when the user picks an entry, and with `freeSolo` leaving
the field commits what it holds. The blur that comes with the pick was taken for the user
leaving the field and committed a second time, from the field's state before the pick:

- Clicking an option, picking it with the arrow keys and Enter, or committing typed text
  with Enter called `onSelect` twice with the same entry.
- Clicking an option the pointer had not moved over (as some screen readers do) called
  `onSelect` with the option, then with the typed text as free text, which replaced the
  option.
- Clicking "Create" called `onSelect` with the typed text as free text while `onAddNew`
  was still running, then with the created record.

Each pick now calls `onSelect` once, with the picked entry: the blur that comes with a
pick commits nothing. Leaving the field later commits as before. BackendSingleSelect calls
its `onSelect` or `onSelectFreeSolo` once per pick accordingly.

## Why

A pick is one change of the value. The second call ran the caller's handling of the
change again, including asynchronous checks and dialogs.

## Migration

Nothing is required. Code that drops a second `onSelect` call for the same entry within a
short time, to work around the double call, is no longer needed and can be removed.
