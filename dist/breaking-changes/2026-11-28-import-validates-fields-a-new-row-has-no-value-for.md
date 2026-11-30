# The import validates the fields a new row has no value for

- **Date:** 2026-11-28
- **Kind:** behavior, type
- **Scope:** CRUD import wizard (`backend-components/CRUD/Import`): the review
  (Step3ValidateReview, `useImportStep3Logic`), the import (Step4Import,
  `useImportStep4Logic`) and `convertImportRow`

## What changed

A conversion (an `importConfig` entry or a script typed in Connect data) returns `undefined`
when the row has no value for it: an empty cell, or a column the file doesn't have (a renamed
header, a header with a trailing space, a template downloaded in another language). Such a
field is still left out of the record the import writes, and now it is validated where the
row creates a record:

- **The review** (step 3) validates a row that creates a record with these fields empty: each
  gets its type's default value (`""` for text, `null` for a nullable type, `[]` for a
  multi-select, an enum's default value), as in a new record's form. A required field
  (`validatePresence` and the like) is now a validation error, and Next stays disabled. A
  field whose create visibility is disabled is not validated, as the create form doesn't ask
  for it. A row creates a record when the import has no update key (`importUpdateKey`), or
  when the row has no value for it (`undefined`, `null` or `""`).
- **A row with an update key value** may update a record and keep the stored values of these
  fields, so the review validates it as before. When the import (step 4) finds no record with
  that value, it validates these fields before it creates one: a row that lacks a required
  value counts as failed, its last error is `<Label>: <message>` (several joined by `; `), and
  nothing is written for it.
- `importValidate` still gets the record as it is written, without these fields.
- `convertImportRow` (deep import `backend-components/CRUD/Import/convertImportRow`) returns
  `{ record, unset }` instead of the record: `record` is the record as before, `unset` lists
  the importable fields whose conversion returned `undefined`.

## Why

Model validation skips a field without a value. So a required field whose conversion found
no value passed the review, and the import created every such record without it.

## Migration

Nothing to do for an app that imports with neither the library's importer (`CrudImport`) nor
its steps (`Step3ValidateReview`, `Step4Import`).

- Required for any app whose backend fills in a field on create that the model validates as
  required: give the field a create visibility that is disabled (the create form doesn't ask
  for it either), or the review refuses every new row whose conversion finds no value for it.
- Required for any code that imports `convertImportRow`: take the record from the result's
  `record`.

  ```ts
  const { record } = convertImportRow(model, conversionScripts, row);
  ```
