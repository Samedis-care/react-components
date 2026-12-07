# A new value while the user types in a CurrencyInput is no longer reported back

- **Date:** 2026-12-07
- **Kind:** behavior
- **Scope:** `standalone/UIKit/InputControls` (`CurrencyInput`), and the renderer built on
  it (`ModelDataTypeDecimalCurrencyRendererCC`)

## What changed

A new `value`, `currency` or language that reaches a `CurrencyInput` while the user is
typing ends the edit: the field shows the new amount in place of the typed text, as it did
before, and the blur, Enter or unmount after it now report nothing. The next keystroke
starts a new edit. Before, the field stayed in edit mode, and the blur called `onChange`
with the amount it now showed: the parent's value, or after a new currency that value
rounded to the currency's minor units (3.45 reported as 3 after a switch from EUR to JPY).

`DecimalInputField` and `IntegerInputField` already work this way.

## Why

The report was an edit the user never made: it sent the parent its own value back, or
changed it by rounding, and an `onChange` that does more than keep the value (marks the
field touched, recalculates, saves) ran for it.

## Migration

Nothing to do for a CC Form, or for code that only keeps the value `onChange` reports.
