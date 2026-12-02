# DecimalInputField and CurrencyInput commit an edit when they unmount

- **Date:** 2026-12-02
- **Kind:** behavior
- **Scope:** `standalone/UIKit/InputControls` (`DecimalInputField`, `CurrencyInput`), and the
  renderers built on them (`ModelDataTypeDecimalRendererCC`,
  `ModelDataTypeDecimalCurrencyRendererCC`)

## What changed

A `DecimalInputField` or `CurrencyInput` that unmounts with an edit it has not committed yet
(typed, then neither a blur nor Enter) now calls `onChange` with the typed number as it
unmounts, as the blur would have. Before, the edit was dropped without notice.

- An unmount without an edit, or after a blur or Enter committed it, calls nothing.
- Text that does not parse is dropped on unmount, and the parent keeps the previous value,
  as after a blur.
- `evt` is the last change event of the edit on both inputs; `evt.target` is the input, so
  `evt.target.name` works. `onBlur` is not called.
- The `onChange` of the field's last render is called. A parent that unmounts together with
  the field drops the state update, as React does for any unmounted component.
- An `<Activity>` that hides the field counts as an unmount.

## Why

React fires no blur when it removes a focused input. Closing a dialog with a keyboard
shortcut, a navigation, or a page that stops rendering the field so lost the typed number,
while leaving the field any other way kept it.

## Migration

Nothing to do for a CC Form, or for code that only keeps the value `onChange` reports: a
field the form stops rendering now leaves its typed number in the form's values.

Required for any app whose `onChange` of these inputs does more than keep the value (saves,
navigates, opens a dialog): it can now also run while the field unmounts, e.g. during a
navigation. Keep such work out of `onChange`, or check there that the view is still shown.
