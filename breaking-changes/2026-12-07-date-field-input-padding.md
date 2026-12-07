# DateInput and DateTimeInput pad their input like TextFieldWithHelp

- **Date:** 2026-12-07
- **Kind:** behavior
- **Scope:** `standalone/UIKit` (`PickersTextFieldWithHelp`, so `DateInput`, `DateTimeInput`
  and the UIKit model date renderers)

## What changed

In the standard variant, the input of `DateInput` and `DateTimeInput` now has 16px padding
on the left and right, as the input of `TextFieldWithHelp` has. The date starts where the
text of the text fields above and below it starts, and the calendar button keeps 16px to the
field's right edge.

Before, the components-care text field of the pickers (`PickersTextFieldWithHelp`) styled
MUI's `Input` (`.MuiInput-root`), which the pickers never render: they have an input of
their own. The padding never applied, and a date started 16px left of the text in the field
above it.

The variant is the text field's `variant`, else the theme's
`MuiPickersTextField.defaultProps.variant`, as for MUI X's `PickersTextField`. The outlined
and filled variants keep MUI X's own padding, as `TextFieldWithHelp` keeps MUI's for them.
The localized pickers (`LocalizedKeyboardDatePicker` and the others) render MUI X's own text
field and are unchanged.

## Why

A form whose date fields don't line up with its text fields looks broken, and the padding
was always meant to apply to both.

## Migration

Nothing to do for an app whose standard picker inputs are already padded 16px on both sides
(for example through `MuiPickersInput.styleOverrides.root`): its date fields look as
before. Expect the dates of other apps' standard `DateInput` and `DateTimeInput` fields to
move 16px to the right.

The padding takes precedence over `MuiPickersInput.styleOverrides.root`, as the padding of
`TextFieldWithHelp` takes precedence over `MuiInput.styleOverrides.root`. The root of a
standard field carries the class `CcUiKitPickersTextField-standard`. An app that wants
another padding on these fields sets it with a selector more specific than
`.CcUiKitPickersTextField-standard .MuiPickersInputBase-root`.
