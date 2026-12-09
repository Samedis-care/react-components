# MultiSelectWithTags: which groups the group field hides follows the selection

- **Date:** 2026-12-09
- **Kind:** behavior
- **Scope:** `standalone/Selector` (`MultiSelectWithTags`, and through it
  `BackendMultiSelectWithTags`, `CrudMultiSelectWithGroups` and the
  `ModelDataTypeBackendMultiSelectWithTagsRenderer` form field)

## What changed

The group field leaves a group the user picked out of its options while all of the
entries `loadGroupEntries` returned for it, without those in `filterIds`, are in
`selected`, and only then:

- A group whose pick the caller did not apply (its `onChange` kept the old selection)
  stays offered.
- A group for which `loadGroupEntries` returned no entries, or only entries listed in
  `filterIds`, stays offered.
- A group is hidden again once all of its entries are selected again, also when the user
  selects them one by one in the data field, and offered again as soon as one of them is
  removed.
- A change of `filterIds` decides anew whether a picked group is hidden.
- With `lruGroup`, a hidden group is left out of the last used groups as well.

## Why

The control hid a group as soon as it was picked, whether or not the caller applied the
pick, and offered it again only when one of its entries was removed. A group without
entries never came back, and the last used groups kept listing a hidden group, so it
could be picked a second time.

## Migration

Nothing to do.
