# MultiSelectWithoutGroup adds typed text only with `freeSolo`

- **Date:** 2026-12-10
- **Kind:** behavior
- **Scope:** `standalone/Selector` (`MultiSelectWithoutGroup`, and through it
  `MultiSelectWithTags`, `BackendMultiSelectWithTags` and `CrudMultiSelectWithGroups`)

## What changed

- MultiSelectWithoutGroup's search field follows `freeSolo`, which is off by default. It
  used to turn it on whatever the caller passed, `freeSolo={false}` included.
- Without `freeSolo`, only options of the list are added: a click on an option, or Enter on
  the option the arrow keys highlight. Leaving the search field adds nothing and empties it.
  Enter while no option is highlighted adds nothing, also when the text is an option's
  exact label. Before, the typed text was added as an entry `{ value, label, freeSolo: true }`
  in all these cases.
- An option picked with the mouse is reported once. The click takes the focus out of the
  search field, and that used to report the option a second time.
- With `freeSolo`, typed text is added as an entry on Enter and when the field is left, as
  before.
- MultiSelectWithTags, BackendMultiSelectWithTags and CrudMultiSelectWithGroups do not pass
  `freeSolo` to their data field, so it adds only options of its list.

## Why

The search field is for finding records. Text typed only to search was added to the
selection as an entry no record backs: BackendMultiSelectWithTags reported the text as an
id, and CrudMultiSelectWithGroups created a join record for it.

## Migration

Required for any app that wants text typed into a MultiSelectWithoutGroup added as an entry:
pass `freeSolo`. Without it, the text is dropped when the user leaves the field.

```tsx
<MultiSelectWithoutGroup freeSolo selected={selected} onSelect={setSelected} … />
```

Nothing to do for MultiSelectWithTags, BackendMultiSelectWithTags and
CrudMultiSelectWithGroups.
