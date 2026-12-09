# The import review shows the rows it could not validate, marked "Not validated"

- **Date:** 2026-12-09
- **Kind:** behavior, i18n
- **Scope:** CRUD import wizard (`backend-components/CRUD/Import`): the review
  (Step3ValidateReview, `useImportStep3Logic`)

## What changed

A row the review could not validate, because its conversion or the importer's `validate`
(CRUD's `importValidate`) threw, says "Not validated" in its "Validation errors" cell
instead of "-", unless it has validation errors to show (such as a value the import cannot
write). Its "Data conversion errors" cell still shows the error.

The review opens filtered to the rows whose validation errors are not "-", so it now opens
with these rows too, next to the rows with validation errors.

New translation key, in every locale: `backend-components.crud.import.not_validated`.

## Why

A row whose conversion threw had "-" as its validation errors, so the review's filter hid it
while it kept Next disabled. With only such rows, the review opened with "Filtered: 0" and
"The list does not contain any data", and the user saw no reason for the disabled Next.

## Migration

Nothing to do in the apps' code. Expect the rows whose conversion failed, with "Not
validated" and their error, in screenshots of the review.
