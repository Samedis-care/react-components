# An empty CurrencyInput shows its currency beside the input

- **Date:** 2026-11-27
- **Kind:** behavior
- **Scope:** `standalone/UIKit/InputControls/CurrencyInput` and the renderer built on it
  (`ModelDataTypeDecimalCurrencyRendererCC`, in edit mode)

## What changed

While a `CurrencyInput` holds no amount (`value` is `null`), it shows the currency beside the
input, as an `InputAdornment`, on the side where the components-care language puts it: before
the number in en ("€ ▏"), after it in de ("▏ €"). It shows the symbol, the code of a currency
`Intl` doesn't know, or the text of a malformed currency; nothing while the currency is missing.
The currency is also part of the input's description, so a screen reader announces "Price,
edit text, €": after the helper text, and before the ids the caller gives in
`slotProps.htmlInput["aria-describedby"]` (in a `Form`, the field's message).

It stays there while the user types into the empty field, and goes away once the field shows an
amount ("€1,234.50"), which names the currency in its own text, as before.

An adornment of the caller stays: the currency is shown after a start adornment of
`slotProps.input` and before the content of an end adornment, so it is always next to the text.

## Why

An empty currency field did not say which currency it takes, neither on screen nor to a screen
reader, until an amount was committed.

## Migration

- Nothing to do for most apps; expect the currency in empty currency fields in screenshots and
  visual tests.
- Required for any app that shows the currency of a `CurrencyInput` itself (in its own
  adornment, label or helper text, or as a placeholder such as "€0.00"): drop it, or an empty
  field shows the currency twice.
- Tests that compare the whole description or the `aria-describedby` of an empty currency field
  find the currency after the helper text, before a form's message ("€ Probe is wrong").
