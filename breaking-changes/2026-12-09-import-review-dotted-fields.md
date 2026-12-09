# The import review shows dotted fields in their own column and refuses a repeated dotted update key value

- **Date:** 2026-12-09
- **Kind:** behavior
- **Scope:** CRUD import wizard (`backend-components/CRUD/Import`): the review
  (Step3ValidateReview, `useImportStep3Logic`)

## What changed

A model field with a dotted name (`"contact.email"`), whose value the record holds nested
(`{ contact: { email } }`), shows in the review in its own column, headed by its label, with
its value. `useImportStep3Logic`'s `recordsNormalized` rows hold it under the field's name
(`"contact.email"`) instead of the nested object (`contact`). The record the importer's
`validate` gets and the import writes is still nested.

With a dotted update key (CRUD's `importUpdateKey`), two rows with the same value are both
refused in the review ("… is not unique in import dataset"), as they already were for an
update key without a dot.

## Why

The review showed one column per key of the record: a column "contact" whose cells read
"[object Object]", and the value nowhere. The check for repeated update key values read
`record["contact.email"]`, which a nested record doesn't have, so it found none; the import
then ran both rows at once, and each created a record of its own (or both updated the same
one).

## Migration

Nothing to do in the apps' code. Expect the dotted fields' columns, instead of the column
"[object Object]", in screenshots of the review. An import with a dotted update key whose file
repeats a key value now stops at the review.
