# A button in a date field's adornment keeps the focus when it is activated

- **Date:** 2026-12-07
- **Kind:** behavior
- **Scope:** `standalone/UIKit` (`PickersTextFieldWithHelp` and the inputs built on it:
  `DateInput`, `DateTimeInput`, `LocalizedKeyboardDatePicker` with it as
  `slots.textField`, and with them the UIKit renderers `RendererDate`,
  `RendererDateNullable`, `RendererDateTime` and `RendererDateTimeNullable`)

## What changed

Clicking a button in a date field's adornment, or pressing Enter or Space on it, leaves
the focus on that button. This covers the info button of `openInfo` and any button a
caller puts into `slotProps.textField.slotProps.input.startAdornment` or `endAdornment`.
A dialog the button opens returns the focus to the button when it closes. Before, MUI
X's field took the click as one into the date and moved the focus to the date's first
section once the button's handler had run.

A click in an adornment no longer reaches the field's `onClick`, so an `onClick` passed
through `slotProps.textField` runs only for clicks on the date's sections and on the
field's own padding, as MUI X already does for its own open button. Clicks on the
sections and on the padding still move the focus into the date.

## Why

A keyboard user who opened the info dialog found the focus on the date's first section
after closing it, not on the button, and the next digit typed overwrote that section. A
screen reader announced the date instead of the button. Text fields
(`TextFieldWithHelp`) already kept the focus on their info button.

## Migration

Nothing to do. An app that passes an `onClick` through `slotProps.textField` and needs
it for clicks on its own adornment buttons puts that code into the button's `onClick`.
