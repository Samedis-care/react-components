# A CRUD checks the permission of the view it opens: a record needs read or edit, "new" needs new

- **Date:** 2026-11-28
- **Kind:** behavior
- **Scope:** `backend-components/CRUD`

## What changed

A CRUD with `forbiddenPage` shows it instead of the record page when the user may not open
that view, routed and with `disableRouting`:

| View                                                           | Needs                                | Before                                                      |
| -------------------------------------------------------------- | ------------------------------------ | ----------------------------------------------------------- |
| a record: `<url>/<id>`, or the view `<id>` with disableRouting | `readPermission` or `editPermission` | routed: any of read, edit and new; disableRouting: no check |
| the create form: `<url>/new`, or the view `"new"`              | `newPermission`                      | routed: any of read, edit and new; disableRouting: no check |

With `disableRouting` this covers every way a view opens: `initialView`, `openView`, and the
record page's `open`. The import views already showed `forbiddenPage` in both modes.

The record the create form has just saved stays shown, until the next view switch, also to a
user who may only create: the create form moves on to it after the save, read-only without
`editPermission` as before. Opened again later (by URL, browser Back, `openView` or `open`),
it shows `forbiddenPage` to a user without read and edit.

Without `forbiddenPage` nothing changes: such a record, and "new", show the record page
read-only.

## Why

A user who may only create could open any record by its URL, read-only, although the grid
offers no way to open one without read or edit; `readPermission={false}` did not keep records
from users without the edit permission as soon as they could create. A user without the
create permission got an empty, read-only create form that could not be saved. With
`disableRouting` neither view was checked.

## Migration

- Nothing to do for a CRUD whose users open records only through its grid's Edit or View and
  the create form only through its New: the grid offers them only to users with these
  permissions.
- Required for any app that passes `forbiddenPage` and opens a record (a link to
  `<url>/<id>`, `openView(id)`, `open(id)`, `initialView={id}`) for users who have neither
  `readPermission` nor `editPermission` of that CRUD, and wants them to see it read-only: give
  that CRUD a `readPermission` these users have, or they get `forbiddenPage`. For example, a
  dialog that shows a record to everybody who can open the dialog:

  ```tsx
  <CRUD
  	{...props}
  	disableRouting
  	initialView={recordId}
  	readPermission={null}
  	editPermission={"records.writer"}
  />
  ```

- Where an app opens "new" for users without `newPermission`, they now get `forbiddenPage`
  instead of the empty, read-only create form; nothing to do unless these users should be
  able to create there, then pass a `newPermission` they have.
