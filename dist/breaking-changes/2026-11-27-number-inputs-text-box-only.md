# The number inputs take no `type`, `multiline` or `select`

- **Date:** 2026-11-27
- **Kind:** type, behavior
- **Scope:** `standalone/UIKit/InputControls` (`CurrencyInput`, `DecimalInputField`,
  `IntegerInputField`) and the renderers built on them (`ModelDataTypeDecimalCurrencyRendererCC`,
  `ModelDataTypeDecimalRendererCC`, `ModelDataTypeIntegerRendererCC`)

## What changed

- The props of `CurrencyInput`, `DecimalInputField` and `IntegerInputField` leave out MUI's
  `type`, `multiline` and `select`. The options of their three model renderers leave out `type`
  and `select` (they already left out `multiline`).
- The input of each is a single-line `<input type="text">`, also when one of these props still
  arrives (from a spread of `TextFieldProps` or untyped props) and when `slotProps.htmlInput`
  sets a `type`.

## Why

The inputs show their value formatted ("1,234.5", "€19.99"), and that text is no value of a
number input: with `type="number"` the browser dropped it and the field showed empty, also
after an edit. `multiline` and `select` turned the field into a text area or a select, which
don't fit a formatted number either.

## Migration

- Nothing to do for an app that passes none of these props: the inputs look and work as before.
- Required for any app that passes `type`, `multiline` or `select` to one of the inputs, or
  `type` or `select` to one of the renderers: remove the prop, or the app no longer compiles.
  The field is a single-line text box with the formatted number either way, and its input
  already asks touch devices for a number keypad (`inputmode="decimal"`, `"numeric"` in
  `IntegerInputField`).

  ```tsx
  // before
  <DecimalInputField type="number" value={value} onChange={onChange} />
  // after
  <DecimalInputField value={value} onChange={onChange} />
  ```
