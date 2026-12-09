# A field's Clear and info buttons draw a keyboard focus ring

- **Date:** 2026-12-09
- **Kind:** behavior
- **Scope:** `standalone/UIKit` (`TextFieldWithHelp`, `PickersTextFieldWithHelp`) and the
  fields built on them, among them `IntegerInputField`, `DecimalInputField`, `CurrencyInput`,
  `ColorInput`, `DateInput`, `DateTimeInput`, `LocalizedKeyboardDatePicker` with
  `PickersTextFieldWithHelp` as `slots.textField`, the UIKit string and date renderers
  and the DataGrid's search field.

## What changed

The touch Clear button and the info button of `openInfo` show keyboard focus as a 2px
solid outline in `palette.primary.main`, along the outside of the button's round edge.
MUI's focus ripple stays. A mouse click or a tap shows no ring.

When the theme sets MUI's `focusVisible` option, MUI draws that ring on the two buttons,
as on its own controls, and CC adds none of its own.

## Why

MUI marked keyboard focus on the two buttons only by a pulsing grey ripple, about 1.5:1
against the field, and forced colors showed nothing at all (WCAG 2.4.7, 1.4.11). The
outline contrasts with the field like `primary.main` does, and forced colors keep
outlines. The date fields' open button and ColorInput's open button beside them already
drew this ring.

## Migration

Nothing to do, but expect the ring in screenshots of a field whose Clear or info button
has keyboard focus. To give MUI's and CC's controls one ring of your own, set MUI's
`focusVisible` theme option.
