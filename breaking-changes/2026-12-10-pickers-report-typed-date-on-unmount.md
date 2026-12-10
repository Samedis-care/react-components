# The date pickers report a typed date when they unmount

- **Date:** 2026-12-10
- **Kind:** behavior
- **Scope:** `standalone/LocalizedDateTimePickers` (`LocalizedKeyboardDatePicker`,
  `LocalizedDatePicker`, `LocalizedDateTimePicker`), `standalone/UIKit` (`DateInput`,
  `DateTimeInput`), the model date and date/time renderers, `standalone/DataGrid` (date
  filters)

## What changed

A picker that unmounts before the user is done with the date (typed, then neither a blur nor
Enter) now calls `onChange`, and then `onAccept`, with that date as it unmounts, as focus
leaving the field would have. Before, the date was dropped without notice, and the parent
kept the previous one.

- The rules of leaving the field apply: only a date the picker accepts, or `null` for an
  emptied field, and only if it differs from the date reported last or handed in as `value`
  since. An unmount without an edit, or after leaving the field, Enter or the calendar
  reported the date, calls nothing. An entry the picker rejects is dropped, and the parent
  keeps the previous date.
- A day picked in the mobile dialog while it is still open is reported, as closing the dialog
  with Escape reports it.
- `onBlur` is not called.
- The `onChange` and `onAccept` of the picker's last render are called. A parent that
  unmounts together with the picker drops the state update, as React does for any unmounted
  component.
- An `<Activity>` that hides the picker counts as an unmount.

## Why

React fires no blur when it removes a focused field. Closing a dialog with a keyboard
shortcut, a navigation, or a page that stops rendering the field so lost the typed date,
while leaving the field any other way kept it. `DecimalInputField` and `CurrencyInput` report
a typed number on unmount the same way.

## Migration

Nothing to do for a CC Form, or for code that only keeps the value `onChange` reports: a date
field the form stops rendering now leaves its typed date in the form's values.

Required for any app whose `onChange` or `onAccept` of these pickers does more than keep the
value (saves, navigates, opens a dialog): it can now also run while the picker unmounts, e.g.
during a navigation. Keep such work out of these handlers, or check there that the view is
still shown.
