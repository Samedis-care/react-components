# The enum multi select marks a held invisible value `isDisabled`

- **Date:** 2026-12-10
- **Kind:** behavior
- **Scope:** `ModelDataTypeEnumMultiSelectRenderer` (`backend-integration`), while the field is editable

## What changed

While the field holds an enum value with `invisible: true`, the entry that
`ModelDataTypeEnumMultiSelectRenderer` hands to its `MultiSelect` for that value has
`isDisabled: true`, the flag the selectors read, as `ModelDataTypeEnumSelectRenderer` sets it.
Before, the entry had a `disabled` key, which nothing reads, so it was not marked disabled. A
value's own `isDisabled` is kept, as before.

The default list of selected entries looks and works as before: the value is listed with the
other selected values and has its remove button. It is not among the options while the field
holds it, and once removed it is not offered again.

A `selectedEntryRenderer` passed to the renderer gets `data.isDisabled === true` for such a
value, and no `data.disabled`.

## Why

`invisible` marks a value that users no longer pick but that records may still hold. The enum
selects show such a value disabled while the field holds it. The multi select set that mark
under a key nothing reads.

## Migration

Nothing to do for an app that passes no `selectedEntryRenderer` to
`ModelDataTypeEnumMultiSelectRenderer`, or whose enum values don't set `invisible`.

Required for any app whose `selectedEntryRenderer` for this renderer reads `data.disabled`: read
`data.isDisabled` instead. A `selectedEntryRenderer` that acts on `data.isDisabled` now does so
for a held invisible value too. `MultiSelect` still passes it `handleDelete` for that value: keep
offering it, so that users can remove a value that is no longer picked from a record.

```tsx
// in a selectedEntryRenderer passed to ModelDataTypeEnumMultiSelectRenderer
const disabled = !!props.data.isDisabled; // was: props.data.disabled
```
