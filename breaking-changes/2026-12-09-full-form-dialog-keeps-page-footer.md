# A form page in a FullFormDialog no longer hides the footer of the page the dialog was opened from

- **Date:** 2026-12-09
- **Kind:** behavior
- **Scope:** `backend-components/Form/FormDialog` (`FullFormDialog`), `backend-components/Form/BasicFormPage` (`BasicFormPageNestingContext`)

## What changed

A FullFormDialog provides `BasicFormPageNestingContext` null to its content, so a form page in
the dialog is not nested in the form page the dialog was opened from or is rendered in. That
page keeps its footer (Save, Back) and its busy overlay while the dialog is open.

Before, a form page in a FullFormDialog hid them while it was mounted when the dialog rendered
in that page's body: a dialog pushed through a `DialogContextProvider` placed in the page's
body (such as one around the header actions of a page layout), or a FullFormDialog rendered in
the body without `pushDialog`. They came back when the dialog closed.

A layout that provides `BasicFormPageNestingContext` itself is no longer called by a form page
in a FullFormDialog inside it either.

## Why

A dialog is not part of the page's body: the form page in it has its own footer in the dialog.
The page behind the backdrop lost its Save and Back for as long as the dialog was open.

## Migration

Nothing to do. Expect the footer of a form page to stay in screenshots behind the backdrop of a
dialog opened from it.
