# Enter in InputDialog's field acts as Yes

- **Date:** 2026-12-07
- **Kind:** behavior
- **Scope:** `non-standalone/Dialog` (`InputDialog`, `showInputDialog`)

## What changed

- Enter in the field does what Yes does. Once `textFieldValidator` accepts the value, the
  dialog closes and `handlerButtonYes` gets the value (`showInputDialog`'s promise
  resolves with it). Before, Enter did nothing.
- The field is in a form, and Yes is the form's submit button (`type="submit"`, tied to
  the form by its `form` attribute). `slotProps.yesButton` does not change either. Enter
  does nothing while Yes is disabled, and in a `multiline` field it starts a new line.
- While `textFieldValidator` rejects the value, Enter keeps the dialog open and focus in
  the field. The field is marked invalid and shows the error text, as on Yes, and a visually
  hidden status region (`role="status"`) reads the error text out. The region is the new
  slot `status` of `InputDialogClassKey`. A rejected Yes still moves focus to the field.
- The browser does not check the field's `required` or `type` (`slotProps.textField`) and
  shows no message of its own: `textFieldValidator` decides, on Enter as on Yes.
- An InputDialog rendered inside a form of the page (without `pushDialog`) does not submit
  that form.

## Why

A user who typed a value and pressed Enter, as in any other form, got no response.
Keyboard users had to Tab past No to reach Yes.

## Migration

Nothing to do. The dialog looks as before.
