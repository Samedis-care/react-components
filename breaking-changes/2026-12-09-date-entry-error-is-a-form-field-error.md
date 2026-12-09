# A date the picker rejects is an error of the form's field, not of its type

- **Date:** 2026-12-09
- **Kind:** behavior, type
- **Scope:** `Form` (`FormContextData.setFieldEntryError`, new), `FormField`, `ModelRenderParams`
  (`setEntryError`, new), the model's date and date-time renderers and their types (`TypeDate`,
  `TypeDateNullable`, `TypeDateTime`, `TypeDateTimeNullable`)

## What changed

A date the field's picker rejects (after its `maxDate`, before its `minDate`, a disabled day, an
impossible date such as 02/31, a date emptied in a field that cannot be empty) stays in the
field but is not the field's value. The form now keeps it as an error of that form's field: the
date renderers report it through the new render param `setEntryError`, which `FormField` hands
them, and `validateForm` reports it as the field's error in place of the model's. Before, the
renderer kept it on the type instance (`this.error`), and `Model.validate` read it from the
model's own type.

- A field whose type comes from FormField `overrides`
  (`overrides={{ type: new ModelDataTypeDateNullableRendererCC({ maxDate }) }}`): the save is
  refused with "Please enter a valid date", and the field shows that message once it is
  touched. Before, nothing validated the override's error: the form saved the previous value,
  or refused it with the model's error for that value, e.g. "The Due field is required" under a
  date.
- Forms of one model (a model created at module level, whose type instance they all share): a
  rejected date refuses the save of its own form only. Before, it refused the save of every
  form of the model, until the picker's validation changed again.
- A rejected date goes with its field: once the FormField unmounts (another tab, another flow
  stage), the form no longer refuses the save for it. A form reset keeps it while the field
  still shows the date.
- While the field has no message (`errorMsg`), the picker shows its own invalid state and
  message, e.g. "Enter a date on or before 06/15/2020" for a loaded date after `maxDate` in a
  field that is not touched yet, and wherever no form is behind the renderer. Before, the
  renderers passed `error={false}`, which hid both. They pass `error` only while there is an
  `errorMsg`, which the field then shows, as before.
- `TypeDate`, `TypeDateNullable`, `TypeDateTime` and `TypeDateTimeNullable` have no `error`
  member any more, and their `validate` returns `null`.

## Why

The error belongs to what one form's field shows. A type instance is shared by every form of a
model created at module level, and validation never reaches the instance a FormField renders
from `overrides`.

## Migration

Nothing to do for apps that use the library's date renderers, also through a subclass that
renders with `super.render`.

- Required for any app whose own renderer, extending one of these types, sets `this.error` to
  refuse the save: call `params.setEntryError?.(message)` from the picker's `onError` instead,
  and `params.setEntryError?.(null)` once the entry is valid. `this.error` no longer exists.
- Expect the save to be refused where a type from `overrides` rejects the date the field shows,
  e.g. a stored date after the override's `maxDate`: the field shows the picker's message at
  once, and the form refuses the save until the date is changed, as it already did for the
  model's own type.
