# A CRUD takes "new", "import" and "devimport" in any case

- **Date:** 2026-12-10
- **Kind:** behavior
- **Scope:** `backend-components/CRUD` (`CrudSpecialIds`, `openView`, `open`, `initialView`, the record route)

## What changed

A CRUD reserves three view ids next to record ids (`CrudSpecialIds`): `new` (the create
form), `import` and `devimport` (the importers). An id now names one of them in any case,
routed and with `disableRouting`:

| Id                                                                                   | Before                                                | Now                                                                  |
| ------------------------------------------------------------------------------------ | ----------------------------------------------------- | -------------------------------------------------------------------- |
| `<url>/NEW`, `<url>/New`                                                             | the record page of the record `NEW`                   | the create form                                                      |
| `<url>/%6Eew` (percent-encoded)                                                      | the create form, which stayed at its URL after a save | the create form, which moves on to the saved record like `<url>/new` |
| `openView("NEW")`, `open("Import")`, `initialView="DevImport"` with `disableRouting` | the record page of that id                            | the create form or the importer                                      |

The create form opened this way needs `newPermission` like `new` (else `forbiddenPage`), and
after its first save it moves on to the saved record, on the same tab, like `new`.
`openView` and `open` navigate to the lower-case id (`openView("NEW")` opens `<url>/new`).

A record whose id is one of the three in any case can no longer be opened in a CRUD.

## Why

Routes compare their literal segments case-insensitively and percent-decoded, so
`<url>/IMPORT` already opened the importer, while `<url>/NEW` opened the record page of a
record `NEW`, which failed to load, and a create form opened at `<url>/%6Eew` stayed at that URL after its save
instead of moving on to the saved record. With `disableRouting` the same `openView` call
opened another view than routed.

## Migration

- Nothing to do for a CRUD whose record ids are never `new`, `import` or `devimport` in
  another case (generated ids, numbers).
- Required for any app that tells the create form or the importer from a record by
  comparing an id with `CrudSpecialIds` itself (`CrudSpecialIds.includes(id)`,
  `pathname.endsWith("/" + specialId)`): compare the lower-case id, or at `<url>/NEW` the
  app's page treats `NEW` as a record id while the CRUD shows the create form:

  ```ts
  const isSpecial = CrudSpecialIds.includes(id.toLowerCase());
  ```
