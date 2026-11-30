# A CRUD's create form gives newPermissionHint as its read-only reason, not editPermissionHint

- **Date:** 2026-11-28
- **Kind:** behavior
- **Scope:** `backend-components/CRUD`

## What changed

A user without `newPermission` who opens the create form ("new") of a CRUD without
`forbiddenPage` gets it read-only, with a `permissions` read-only reason. The text of that
reason (Save's tooltip and accessible description) is now `newPermissionHint`. Before, it
was `editPermissionHint`, and without `editPermissionHint` the reason had no text, so
DefaultFormPage showed only Back, also when `newPermissionHint` was set.

| `newPermissionHint` | `editPermissionHint` | Before: the create form's Save            | Now                                      |
| ------------------- | -------------------- | ----------------------------------------- | ---------------------------------------- |
| set                 | set                  | disabled, `editPermissionHint` as tooltip | disabled, `newPermissionHint` as tooltip |
| set                 | not set              | not shown (only Back)                     | disabled, `newPermissionHint` as tooltip |
| not set             | set                  | disabled, `editPermissionHint` as tooltip | not shown (only Back)                    |
| not set             | not set              | not shown (only Back)                     | not shown (only Back)                    |

Unchanged: a record the user may not edit, also the record the create form has just saved,
gets `editPermissionHint`; a CRUD with `forbiddenPage` shows it instead of the create form
to these users, so they never see this reason.

## Why

The create form is read-only because the user may not create, so the reason has to explain
that permission. `editPermissionHint` explained a permission the user may well have, and
the grid already shows `newPermissionHint` to the same users on its disabled New.

## Migration

- Nothing to do for a CRUD with `forbiddenPage`, and for one whose users without
  `newPermission` never open "new" (the grid offers them no New that opens it).
- Required for any app that opens "new" without `forbiddenPage` for users without
  `newPermission` and passes `editPermissionHint` but no `newPermissionHint`: pass a
  `newPermissionHint`, or that create form shows only Back instead of a disabled Save that
  says why. The grid shows the same text on its disabled New, so write it for both, e.g.:

  ```tsx
  <CRUD
  	{...props}
  	editPermissionHint={t("records.no-edit")} // "You may not edit this record"
  	newPermissionHint={t("records.no-new")} // "You may not create records in this list"
  />
  ```

- Any app that passes both hints and opens "new" for these users: their create form's Save
  tooltip changes from `editPermissionHint` to `newPermissionHint`; nothing to do unless
  that text reads wrong on Save.
