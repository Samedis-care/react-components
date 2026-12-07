# A Form in a pushed dialog asks "Leave form page?" before exactly the navigations that close the dialog

- **Date:** 2026-12-07
- **Kind:** behavior
- **Scope:** `backend-components/Form` (the leave guard of a Form in a dialog shown with
  `pushDialog` or a `show…Dialog` helper, e.g. a `FullFormDialog`), `framework`
  (`DialogContextProvider`)

## What changed

- A Form with unsaved changes in a pushed dialog asks "Leave form page?" before exactly the
  navigations that close the dialog, those to another path:
  - A navigation that changes only the search or the hash, e.g. browser Back to the same page
    with another query, no longer asks about the dialog's form. The dialog stays open with the
    changes, which stay guarded: the next navigation to another path asks. It used to ask, and
    after Yes the dialog stayed open with the changes no longer guarded, so the next
    navigation closed it without asking.
  - A navigation to another path inside the page the dialog was opened on now asks first, e.g.
    browser Back between the routed tabs of a CRUD's record page behind a dialog opened from
    that page. It used to close the dialog without asking, and the changes were lost. Yes goes
    there and closes the dialog, No keeps it open with the changes.
- The pushed dialogs compare the paths percent-decoded, as Routes do: a navigation to the same
  path written another way (`/über/1` at `/%C3%BCber/1`) keeps them open. Under a memory
  history it used to close them.

## Why

The leave guard asked about a dialog's form when a navigation kept the dialog open, and did
not ask when a navigation closed it: it decided by the Routes around the Form, while a pushed
dialog closes on every navigation to another path and stays on every other one.

## Migration

- Nothing to do in an app.
- Tests that change only the search or the hash while a form in a pushed dialog has unsaved
  changes, and then answer "Leave form page?": no question shows anymore.
