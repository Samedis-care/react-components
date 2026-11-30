# DateTimeInput's touch Clear reports null, and the Clear button needs a handler

- **Date:** 2026-11-28
- **Kind:** behavior
- **Scope:** `standalone/UIKit` (`DateTimeInput`, `PickersTextFieldWithHelp`) and the
  date-time renderers built on `DateTimeInput` (`ModelDataTypeDateTimeRendererCC`,
  `ModelDataTypeDateTimeNullableRendererCC`)

## What changed

- On a touch device, the Clear button of `DateTimeInput` now empties the field and calls
  `onChange(null, context)` and then `onAccept(null, context)`, with the context
  `{ validationError: null, source: "unknown" }` that MUI's own clear button of the field
  reports. Until now the button did nothing.
- `DateTimeInput` takes `disableClearable`, which hides that button, as `DateInput` does.
  Until now the prop was not in its type, and passed anyway it was ignored.
- An uncontrolled `DateTimeInput` (`defaultValue` and no `value`) shows no Clear button:
  the picker holds its date itself, so the button could not empty the field.
- `PickersTextFieldWithHelp` shows its Clear button only when it gets `customHandleClear`,
  which is now optional in `PickersTextFieldWithHelpProps`. Until now a picker that used
  it as its `slots.textField` without that prop showed a Clear button that did nothing.
- Through `DateTimeInput`, the date-time renderers change with it: on a touch device, Clear
  empties a nullable date and time (`ModelDataTypeDateTimeNullableRendererCC`). The
  non-nullable `ModelDataTypeDateTimeRendererCC` gets `null` too, which it shows as its
  validation error while it keeps the stored value, as it does when the field is emptied
  from the keyboard.

## Why

The button was announced to screen readers and shown on every tablet, but clearing a date
and time was only possible from the keyboard. `DateTimeInput` now clears as `DateInput`
does, and a button without a handler is no longer rendered.

## Migration

- **Required for any app that renders a `DateTimeInput` whose `onChange` or `onAccept`
  cannot take `null`** (a date and time that must not be empty): pass `disableClearable`.
  Without it, a tap on Clear on a touch device now hands `null` to those callbacks.

  ```tsx
  <DateTimeInput value={start} onChange={setStart} disableClearable />
  ```

- **Required for any app that passes `disableClearable` to `DateTimeInput` with
  `@ts-expect-error`:** remove the directive. The prop is typed now, so the directive is
  unused and fails type checking. A cast can go as well.
- **Required for any app that uses `PickersTextFieldWithHelp` as the `slots.textField` of a
  picker of its own and wants a Clear button:** pass `customHandleClear` through
  `slotProps.textField`, a function that empties the picker's value. Without it the field
  now has no Clear button.

  ```tsx
  <LocalizedDateTimePicker
  	value={value}
  	onChange={setValue}
  	slots={{ textField: PickersTextFieldWithHelp }}
  	slotProps={{
  		textField: {
  			// @ts-expect-error the components-care text field's own prop
  			customHandleClear: () => setValue(null),
  		},
  	}}
  />
  ```

- Nothing to do for the model renderers. Expect a working Clear button in date-time
  fields on touch devices.
