# IntegerInputField reports an edit when the user is done, and the number inputs are read-only without onChange

- **Date:** 2026-12-04
- **Kind:** behavior
- **Scope:** `standalone/UIKit/InputControls` (`IntegerInputField`, `DecimalInputField`,
  `CurrencyInput`), and the renderers built on them (`ModelDataTypeIntegerRendererCC`,
  `ModelDataTypeDecimalRendererCC`, `ModelDataTypeDecimalCurrencyRendererCC`)

## What changed

The three number inputs follow one commit model.

- `IntegerInputField` calls `onChange` once the user is done with an edit, as
  `DecimalInputField` and `CurrencyInput` do: on the blur after the edit, on Enter after it
  (before a form around the field submits), and when the field unmounts with an edit. Before,
  every keystroke called it. A blur, Enter or unmount without an edit calls nothing, and
  `onBlur` runs before `onChange` on a blur.
  - While the user types, the field shows the typed number grouped, and digits after a decimal
    separator, a minus without a digit and a number out of range as typed, as before. A new
    `value` from the parent replaces the typed text.
  - The touch Clear button empties the field like typing does; the blur after it reports
    `null`.
  - A number out of range is still never reported: the field keeps it with its message on a
    blur and on Enter, and an unmount drops it.
- `evt` is the last change event of the edit in all three. `DecimalInputField` passed the blur
  event, or the keydown event of Enter, typed as a change event (on unmount already the last
  change event). `evt.target` is the input in every case, so `evt.target.name` still works.
- Without `onChange`, all three are read-only: the input has `readonly`, so screen readers
  announce it, it takes no typing and shows no touch Clear button. Before, `IntegerInputField`
  and `CurrencyInput` silently ignored typing, and `DecimalInputField` took typing and kept
  the text without reporting it. A field whose `onChange` is removed during an edit shows its
  value again and drops the typed text.

## Why

The three inputs reported at different moments and with different events: a parent saw every
keystroke of an integer, but a decimal or an amount only when the user left the field. Code
that renders one or the other by a flag saw a different behavior for the same field, and the
numbers passed through while typing an integer (1, 12, 123) reached forms, validation and
derived values. The date pickers report when the user is done too.

## Migration

Nothing to do for a CC Form, the model renderers, or code that only keeps the value
`onChange` reports.

- A CC Form sees a typed integer when the user leaves the field or presses Enter: its dirty
  state, validation and a model field's `onChange` update then. A form whose only change is a
  typed integer stays clean until the user leaves the field, so a Save button that is
  disabled while the form is clean needs the click that leaves the field first, as for dates,
  decimals and amounts.
- Required for any app that derives something from an `IntegerInputField` while the user
  types (a total, a preview, a request): it now updates when the user leaves the field or
  presses Enter. A button that is disabled until the integer is set needs a first click that
  only leaves the field; keep such a button enabled and check the value in its click handler:

  ```tsx
  <Button onClick={() => (count == null ? showError() : save(count))}>
  	Save
  </Button>
  ```

- Required for any app that reads `evt` of a `DecimalInputField` as the blur or keydown event
  (`evt.type`, `evt.relatedTarget`, `evt.key`): pass `onBlur` or `onKeyDown` for that.
- Required for any app that renders one of the three inputs without `onChange` and expects
  the user to type into it: pass `onChange`. A field that only shows a number needs nothing.
