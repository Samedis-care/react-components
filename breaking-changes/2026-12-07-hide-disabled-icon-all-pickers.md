# hideDisabledIcon removes the open button of disabled and read-only pickers, on all three pickers

- **Date:** 2026-12-07
- **Kind:** behavior
- **Scope:** `standalone/LocalizedDateTimePickers` (`LocalizedKeyboardDatePicker`,
  `LocalizedDatePicker`, `LocalizedDateTimePicker`), `standalone/UIKit/InputControls`
  (`DateInput`, `DateTimeInput`), the date and date-time renderers built on them, and the
  theme (`CcLocalizedDatePicker`, `CcLocalizedDateTimePicker`)

## What changed

- `hideDisabledIcon` renders no button that opens the calendar, as MUI's `disableOpenPicker`
  does. Before, it removed only the icon, and an empty, disabled "Choose date" button stayed in
  the field and in the accessibility tree. A caller's own `slots.openPickerButton` is not
  rendered either.
- It applies while the picker is `readOnly` as well as `disabled`. Before, a read-only picker
  kept its greyed calendar button.
- `LocalizedDatePicker`, `LocalizedDateTimePicker` and `DateTimeInput` take `hideDisabledIcon`
  too. Before, only `LocalizedKeyboardDatePicker` and `DateInput` did.
- `LocalizedDatePicker` and `LocalizedDateTimePicker` take their default props from the theme,
  from the new slots `components.CcLocalizedDatePicker.defaultProps` and
  `components.CcLocalizedDateTimePicker.defaultProps`, as `LocalizedKeyboardDatePicker` takes
  them from `CcLocalizedKeyboardDatePicker`. A prop passed to the picker takes their place.
- Without `hideDisabledIcon` nothing changes: a disabled or read-only picker shows a disabled
  button, as MUI's pickers do.

A field without `fullWidth` is as wide as its date needs, so a picker without its button is
narrower by the button's width, and one that turns disabled or read-only gets narrower.

## Why

The open button of a disabled or read-only picker cannot be pressed. An app that hid it with
`hideDisabledIcon` in the theme reached only `LocalizedKeyboardDatePicker`, and only while it
was disabled: date-time fields and read-only fields kept a greyed calendar button, and the
date picker left an empty button behind, which a screen reader listed as an unavailable
"Choose date" button.

## Migration

- Required for any app that sets `hideDisabledIcon` in
  `components.CcLocalizedKeyboardDatePicker.defaultProps` and wants no calendar button on
  inactive date-time fields (`DateTimeInput`, the date-time renderers) and
  `LocalizedDatePicker`s either: set it in the two new slots too.

  ```ts
  createTheme({
  	components: {
  		CcLocalizedKeyboardDatePicker: {
  			defaultProps: { hideDisabledIcon: true },
  		},
  		CcLocalizedDatePicker: { defaultProps: { hideDisabledIcon: true } },
  		CcLocalizedDateTimePicker: { defaultProps: { hideDisabledIcon: true } },
  	},
  });
  ```

- An app that sets `hideDisabledIcon` no longer shows the calendar button on read-only
  pickers either. Required for any app that wants one read-only picker to keep it: pass
  `hideDisabledIcon={false}` to that picker.
- Required for any app whose tests find the open button of a disabled picker with
  `hideDisabledIcon` (`getByRole("button", { name: /choose date/i })`): it is no longer
  rendered; use `queryByRole` and expect `null`.
- Nothing to do for an app that does not set `hideDisabledIcon`.
