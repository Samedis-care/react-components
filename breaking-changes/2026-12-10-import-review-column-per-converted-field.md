# The import review shows a column for every field the import converts

- **Date:** 2026-12-10
- **Kind:** behavior
- **Scope:** CRUD import wizard (`backend-components/CRUD/Import`): the review
  (Step3ValidateReview) and `GenericDataPreview`

## What changed

The review (step 3, Validation & Review) shows a column for every field the import converts
(an importable field with an `importConfig` entry or a script typed in Connect data), also
for one whose conversion finds no value in any row: its cells stay empty. These columns are
in the model's order, after the two error columns.

`GenericDataPreview` takes `fields`, the columns to show in this order whether or not a row
has a value for them; the other keys of the data follow. Without it, it shows a column for
each key of the data, as before.

## Why

The review showed a column only for a key some row had a value for. When a renamed header
left a required field without a value in every row, the review reported "First Name: The
First Name field is required" for each row but had no First Name column to show the empty
cells.

## Migration

Nothing to do in the apps' code. Expect a column in the review for each converted field
without a value, and the review's columns in the model's order, in screenshots.
