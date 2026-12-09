# The import review refuses a result that is not of its field's type, an Invalid Date and `NaN`

- **Date:** 2026-12-09
- **Kind:** behavior, i18n
- **Scope:** CRUD import wizard (`backend-components/CRUD/Import`): the review
  (Step3ValidateReview, `useImportStep3Logic`) and Connect data (Step2ConnectData,
  `useImportStep2Logic`)

## What changed

The review (step 3, Validation & Review) now checks that each conversion result is a value
of its field's type, as Connect data (step 2) checks a typed script, and refuses the row
otherwise:

- a text or enum field takes a string, a multi-enum (ModelDataTypeEnumMultiSelectRenderer)
  an array of strings, a number field a number, a date field a Date, a boolean field `true`
  or `false`. `null` passes, except for a multi-enum.
- A number must be finite: `NaN` (as `Number("abc")` gives) and `Infinity` are refused.
- A Date must be valid, for any field: an Invalid Date (as `new Date("n/a")` gives) is
  refused.
- A currency field (ModelDataTypeCurrency) refuses every value but `null`: it cannot be
  imported yet.

The row's validation errors in the review say why ("Born: Result must be a valid date or
null"), and Next stays disabled until the file or the conversion is fixed. A refused value is
not handed to its field's validators (its type's `validate` and the field's own);
`importValidate` still gets the record with it, and the refusal replaces what it returns for
that field.

Connect data runs the same check: it now also refuses `NaN`, `Infinity` and an Invalid Date,
and accepts an array of strings for a multi-enum field, which it refused before.

New translation keys, in every locale: `backend-components.crud.import.validations.string_array`
and `backend-components.crud.import.validations.valid_date`.

## Why

The review passed values the import cannot write. A row with an Invalid Date failed during
the import with "RangeError: Invalid time value", a string for a date field with
"value.toISOString is not a function", and `NaN` was sent as `null`, so "abc" in a number
column silently cleared the field. The import is not transactional, so the other rows were
written. Connect data's check did not run in the guided importer (`importConfig`) and did not
hold the unguided one back.

## Migration

Nothing to do in the apps' code: no app passes `importConfig` or `importValidate`.

For a conversion (an `importConfig` entry or a script typed in Connect data) that returns a
value of another type, such as the text of a cell for a number field: convert it
(`Number(record.Count)`, `new Date(record.Born)`, `record.Tags.split(",")`), and return
`null` for an empty cell (`record.Count ? Number(record.Count) : null`), or `undefined` to
leave the field as it is.
