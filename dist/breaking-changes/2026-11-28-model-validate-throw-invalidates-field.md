# A field whose validation throws is invalid

- **Date:** 2026-11-28
- **Kind:** behavior
- **Scope:** `backend-integration/Model` (`Model.validate`, so `Form` and the CRUD import)

## What changed

`Model.validate` gives a field an error whenever its validation throws, in both modes
(`validate` and `validateHint`):

- A field's or its type's validate function that throws or rejects with an `Error` gives the
  field the error's message, as before. One that throws or rejects with a string gives the
  field that string.
- For any other thrown value (a plain object, `undefined`, an `Error` without a message, an
  empty string), and for a throw outside the validate functions (e.g. the field's visibility
  callback), the field gets the new text `backend-integration.model.validation-failed`:
  "The {{attribute}} field could not be validated", with the field's label.

Before, only an `Error` with a message made the field invalid: anything else left the field
valid, so a `Form` saved the value.

What was thrown is still logged and reported through `captureError` (source
`"Model.validate"`).

## Why

A validation that fails must not pass. A field that could not be checked is not known to be
valid, so the form refuses to save it, as it refuses a value its validate function rejects.

## Migration

Nothing to do for an app whose validate, validateHint and visibility functions throw only
`Error`s with a message, or never throw.

Required for any app whose validate or validateHint functions throw or reject with something
other than an `Error` with a message (`throw "required"`): the field now shows the thrown
string, or the generic text for any other value, and the form doesn't save. Return the message
instead of throwing it:

```ts
validate: (value) => (value ? null : "Required"),
```

Required for any app whose error reports or console show errors with the source
`"Model.validate"`: each is a field that now blocks saving with "The … field could not be
validated". Fix the function that throws.
