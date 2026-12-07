# DateTimeInput's openInfo takes the place of slotProps.textField.openInfo

- **Date:** 2026-12-07
- **Kind:** behavior
- **Scope:** `standalone/UIKit/InputControls`: `DateTimeInput`

## What changed

When both are set, `DateTimeInput`'s `openInfo` prop takes the place of
`slotProps.textField.openInfo`: the info button calls `openInfo`. Before,
`slotProps.textField.openInfo` won and the prop was ignored. While `openInfo` is undefined,
`slotProps.textField.openInfo` is used, as before.

A text field passed as `slots.textField` gets `openInfo` only while it is set. Before, it
always got an `openInfo` prop, `undefined` when none was passed, and a text field that hands
its props to a DOM element, such as MUI's `PickersTextField`, made React log an unknown-prop
error.

## Why

`DateTimeInput` now treats `openInfo` as `DateInput` does, and as it treats its own
`helperText`: the component's prop wins over the same prop passed through the slot.

## Migration

Nothing to do for an app that does not pass both `openInfo` and `slotProps.textField.openInfo`
to a `DateTimeInput`.

**Required for any app that passes both and relies on `slotProps.textField.openInfo` being
called:** pass that callback as `openInfo` and drop it from `slotProps.textField`. The info
button calls `openInfo` from now on.
