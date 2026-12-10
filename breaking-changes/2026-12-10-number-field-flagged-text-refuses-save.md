# Text a number field flags as no number refuses the form's save

- **Date:** 2026-12-10
- **Kind:** behavior, type
- **Scope:** `standalone/UIKit/InputControls` (`DecimalInputField`, `CurrencyInput`,
  `IntegerInputField`: `onError`, new), the model renderers built on them
  (`ModelDataTypeDecimalRendererCC`, `ModelDataTypeDecimalCurrencyRendererCC`,
  `ModelDataTypeIntegerRendererCC`)

## What changed

The number inputs flag text they can't read as a number: letters or marks in a decimal or
currency field ("5a3", "$5" in a euro field, a lone "."), a whole number beyond
±9,007,199,254,740,991 in an integer field. They keep the text and the previous value and show a
message, e.g. "Enter a number, such as 1,234.56". Now they also report it:

- **`onError(message | null)`**, new on all three: called with the message the field shows once
  it flags its text, again with the message in a new language, and with `null` once the message
  goes (a valid edit, a new `value`, `currency` or language, the loss of `onChange`, and an
  unmount, which drops the text). It takes the place of the DOM `onError` of `TextFieldProps` on
  these inputs.
- **In a form**, the model's decimal, currency and integer renderers pass it to the form as an
  error of the field (`setEntryError` of the render params, see
  [the date entry error](2026-12-09-date-entry-error-is-a-form-field-error.md)): the form
  refuses its save with the message until the text is fixed, replaced or the field stops showing
  its input. Before, the form saved the previous number without notice. Once the field is
  touched, the message shows under it as the field's message, in place of the model's message for
  the value (e.g. "Enter at least 10"), which showed beside the field's own message before.
- **`error` decides the message:** while a caller passes `error={true}`, the input shows the
  caller's `helperText` (or none) in place of its own message; it stays marked invalid. Before,
  its own message took the place of `helperText` whatever `error` said. The model renderers pass
  `error` while the form shows a message, so a model field shows its message once.
- The renderers' params (`ModelDataTypeDecimalRendererCCParams`,
  `ModelDataTypeDecimalCurrencyRendererCCParams`, `ModelDataTypeIntegerRendererCCParams`) take no
  `onError`: the form sets it.

## Why

A form saved the last number while its field showed text the user had typed in its place, and
said nothing about the text being dropped. The text is an error of the field, as a date its
picker rejects is.

## Migration

Nothing to do for model fields: expect the save to be refused, with the message under the field,
while a number field shows text it flags.

- Required for any app that renders one of the three inputs in its own form or dialog and saves
  the value it gets from `onChange`: refuse the save while the input reports a message, e.g.
  ```tsx
  const [amountError, setAmountError] = useState<string | null>(null);
  <DecimalInputField value={amount} onChange={handleAmount} onError={setAmountError} />
  <Button disabled={!!amountError} onClick={save}>Save</Button>
  ```
  Without it, the app saves the previous number while the field shows the flagged text.
- Any app that passes `error={true}` to one of the inputs while its text is flagged now shows its
  own `helperText` there instead of the input's message. To show the input's message, pass
  `error` only for the app's own error, or show the message from `onError` as `helperText`.
- Required for any app whose own renderer renders one of the three inputs: pass
  `onError={params.setEntryError}`, so the form refuses its save while the input flags its text.
