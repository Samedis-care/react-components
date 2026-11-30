# MultiLanguageInput passes on all of its slotProps

- **Date:** 2026-11-27
- **Kind:** behavior
- **Scope:** `standalone/UIKit/InputControls/MultiLanguageInput` and the localized string
  renderer (`ModelDataTypeLocalizedStringRenderer`), which passes its params on to it

## What changed

MultiLanguageInput passes every entry of `slotProps` on to each language field's `TextField`,
as an object or a function. It used to keep only `inputLabel`, and only as an object, and drop
the rest, so these now take effect on every language field:

- `htmlInput`: attributes of the `<input>` or `<textarea>`, e.g. `maxLength`, `inputMode`,
  `autoComplete` or `aria-*`
- `input`: props of the input component, e.g. `readOnly`, or a `startAdornment` and an
  `endAdornment`, which show between the language code and the translate button
- `formHelperText`: props of the helper text
- `select` and `root`: props of MUI's `Select` and of the field's root `FormControl`
- `inputLabel` given as a function

The fields keep what the component sets: the language code and the translate button stay
in place, a field without a visible label keeps the `aria-label` that names it after its
language (one in `slotProps.htmlInput` names only the labelled field), and the label of a
multiline field stays shrunk.

## Why

TypeScript accepted these props, as on MUI's `TextField`, but the fields ignored them. As MUI's
`TextField` has no `inputProps` or `InputProps`, `slotProps.htmlInput` is the only way to put a
`maxLength` or an `inputMode` on the inputs.

## Migration

Nothing to do for an app that passes no `slotProps` to MultiLanguageInput or to a localized
string renderer. One that does now gets them applied on every language field.
