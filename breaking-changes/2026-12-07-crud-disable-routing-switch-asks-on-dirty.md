# A disableRouting CRUD asks "Leave form page?" before a view switch drops unsaved changes

- **Date:** 2026-12-07
- **Kind:** behavior
- **Scope:** `backend-components/CRUD` (`CrudDispatch.openView` and `showOverview`, the
  page's `CrudFormProps.open`, `goBackCallback`)

## What changed

A `disableRouting` CRUD switched its view at once when code called `openView` or
`showOverview` (through the ref or `useCrudDispatchContext()`) or the page's
`customProps.open`. A record page with unsaved changes was replaced, and the edits were gone
without a word. A routed CRUD asks in the same situation, because the navigation meets the
form page's leave guard.

Now a `disableRouting` CRUD asks the leave guard of its record page before every view switch.
While the record page holds unsaved changes (once its form page has switched the guard on, as
`DefaultFormPage` does), "Leave form page?" shows, and the view switches only after Yes.
Without unsaved changes, and from the list or an importer, the view switches at once, as
before.

- What goes with the switch waits for the answer too: `goBackCallback` and the grid refresh of
  `forceRefresh`. After No neither runs, so a `goBackCallback` that closes a dialog leaves it
  open.
- The page's `goBack` asks once: the switch it starts after Yes does not ask again.
  `goBack(forceRefresh, true)` (`forceNavigate`) still leaves without asking.
- A switch made while the question is open does not ask again: the open question answers for
  it, and Yes shows the view of the latest switch, as in a routed CRUD.
- `goBackCallback` is read when the list shows, so a callback replaced while the question is
  open is not called.
- Leaving the create form while it saves asks too, as routed: the form holds unsaved changes
  until the save succeeds.
- While a record page is shown, an error thrown by `goBackCallback` is reported
  (`captureError`, source `BasicFormPage.goBack`) and shown in an error dialog, as one thrown
  by the page's `goBack` is. It no longer reaches the caller of `showOverview`.

## Why

Page code or code outside the CRUD that switched the view of a `disableRouting` CRUD (a list
embedded in a page, a tab or a dialog) dropped the user's edits, while a routed CRUD asked
first.

## Migration

Nothing to do. Expect "Leave form page?" where code switches away from a dirty record page of
a `disableRouting` CRUD. Code that reads the shown view right after `openView` or
`showOverview` sees the old one while the question is open. To switch after a save without
asking, await it first (`await submit()`): a form that is saved switches at once.
