# The date pickers report a blur when focus leaves a mobile dialog opened from outside the field

- **Date:** 2026-11-27
- **Kind:** behavior
- **Scope:** `standalone/LocalizedDateTimePickers`, `standalone/UIKit`

## What changed

`LocalizedKeyboardDatePicker`, `LocalizedDatePicker` and `LocalizedDateTimePicker`, and
the components built on them, now call `onBlur` (the prop and
`slotProps.textField.onBlur`) when focus leaves the open mobile dialog for an element
outside the field, as they do for the desktop popup. Before, a mobile dialog that a
controlled `open` opened while focus was elsewhere (a button outside the field) reported
nothing when the user picked a date and closed it.

- The dialog hands focus back, when it closes, to the element that had it before it
  opened. When that element is outside the field, `onBlur` is called once, as it gets
  focus, with the same event as for the desktop popup: `currentTarget` is the field's
  input root (`role="group"`), `target` the element of the dialog that had focus,
  `relatedTarget` the element that got it.
- When no element had focus before the dialog opened, the dialog hands focus back to
  none, and `onBlur` is called once the next element outside the field gets focus.
- A dialog opened from the field hands focus back to the field, which is not leaving;
  leaving the field from there calls `onBlur` as before.
- The root of the mobile dialog carries a `data-cc-picker-dialog` attribute, by which the
  picker knows its own dialog. A dialog component an app passes as `slots.dialog` has to
  pass it on to its root element, as MUI's `Dialog` does; a caller's `slotProps.dialog`
  is kept.

## Why

The calendar counts as part of the field, in the desktop popup and in the mobile dialog
alike. A form that opens a picker's mobile dialog from a button of its own never learnt
that the user had been in the field: `onBlur`, with which a form marks the field touched,
was not called.

## Migration

Nothing to do in the usual case: an `onBlur` that marks a field touched now also runs when
the user closes a mobile dialog that the app opened through `open`. An app that passes its
own `slots.dialog` passes the props it gets on to the dialog's root.
