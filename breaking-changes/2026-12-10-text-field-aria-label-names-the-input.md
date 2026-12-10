# A text field's aria-label and aria-labelledby name its input

- **Date:** 2026-12-10
- **Kind:** behavior
- **Scope:** `standalone/UIKit` (`TextFieldWithHelp`) and the fields that pass their props on
  to it: `IntegerInputField`, `DecimalInputField`, `CurrencyInput` and `ColorInput`.

## What changed

`aria-label` and `aria-labelledby` given to `TextFieldWithHelp` are set on its input (the
`<input>`, the `<textarea>` of a `multiline` field, a native `<select>`) through
`slotProps.htmlInput`, no longer on the root `FormControl` div. An `aria-label` or
`aria-labelledby` in `slotProps.htmlInput` wins over the component's; the slot's other
attributes stay.

In a `select` that is not native, `aria-label` names the combobox, and `aria-labelledby`
becomes `slotProps.select.labelId`, unless that slot sets its own: as with MUI's `labelId`,
the elements it refers to name the combobox and its list of options.

## Why

MUI's `TextField` puts both attributes on its root div, where they name nothing: a field
without a visible label, such as a search box, was announced as an unnamed edit field, and
the div carried an attribute a div without a role must not have (WCAG 4.1.2).

## Migration

Nothing to do for a field named this way: its input now has the name.
`slotProps.htmlInput["aria-label"]` keeps working.

- Required for any app that finds a field's root element by these attributes, in a test or
  a CSS selector such as `div[aria-label="Search"]`: look up the input instead, e.g.
  `getByRole("textbox", { name: "Search" })`.
- Required for any app that passes both `label` and `aria-label` to a field: the input is now
  named by the `aria-label`, as any input with both is, and no longer by the visible label
  (a `select` that is not native stays named by its label). Drop the `aria-label` where the
  label is the name the field should have.
