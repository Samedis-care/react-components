# Every goBack of a form page asks "Leave form page?", and FormDialogDispatch has close()

- **Date:** 2026-11-27
- **Kind:** behavior, type
- **Scope:** `backend-components/Form/Form`, `BasicFormPage` and the pages built on it
  (`DefaultFormPage`, `EditOnlyFormPage`, every CRUD record page), `FlowEngineBackButton`,
  `FullFormDialog` (`FormDialogDispatch`)

## What changed

A `goBack` function in the Form's `customProps` (a CRUD's `CrudFormProps.goBack`) used to
ask "Leave form page?" only in the footer of a form page: `BasicFormPage` swapped the
confirming goBack into its footer's `customProps`. Everywhere else it was the plain
`goBack`, which left a dirty form at once in a `disableRouting` CRUD (goBack changes state)
and in a FullFormDialog (goBack closes the dialog). That included the page component's
`props.customProps.goBack`, `useFormContext().customProps.goBack`,
`useFormContextLite().customProps.goBack`, `FlowEngineBackButton` and the back action of an
app's page layout.

Now the Form hands its `customProps` on with the confirming goBack everywhere: to its page
component (`PageProps.customProps`), in `useFormContext` and `useFormContextLite`, to its
`errorRenderer`, and so to the footer. It works as the footer's goBack did:

- it asks while a form page guards the form (from the first time one mounted in the Form on)
  and the form holds unsaved changes as the form engine sees them at the call, so a goBack
  right after a save that resolved does not ask. A Form without a form page does not ask;
- `goBack(forceRefresh, true)` (`forceNavigate`) leaves without asking;
- an error thrown by the `goBack` passed to the Form is reported (`captureError`, source
  `BasicFormPage.goBack`) and shown in an error dialog; the returned promise never rejects.

A routed CRUD asks once, as before: the navigation the confirmed goBack starts passes the
history block. After Yes, the question is closed before the goBack runs, so a goBack that
closes the top dialog (`popDialog`) closes the form's dialog, not the question.

`customProps` is a copy when it has a goBack function (with the prototype and own properties
of the object passed to the Form), not that object itself. `BasicFormPage` passes its
footer the `customProps` its page passes it.

`FormDialogDispatch` has a new member, `close(): Promise<void>`. It closes the dialog the way
its X does: while a form page in it holds unsaved changes it asks "Leave form page?" first,
then it calls `onClose` and closes the dialog. A Form's goBack that ends in `close()` asks
once. `useCloseThisDialog` still closes without asking.

## Why

The footer's Back asked, while every other back action on the same page lost the edits
without a word, depending on whether the app's CRUD was routed. Content of a FullFormDialog
had no way to close it with the dialog's own question.

## Migration

Nothing to do for a goBack. Expect "Leave form page?" from body buttons, flow Cancel buttons
and page-layout back actions on a dirty form in a `disableRouting` CRUD or a FullFormDialog,
where they used to leave at once. A back action that must leave without asking passes
`forceNavigate`: cast the customProps to `EnhancedCustomProps<CrudFormProps>` and call
`goBack(forceRefresh, true)`.

Required for any app that provides `FormDialogDispatchContext` itself (a custom dialog or a
test that renders content without a FullFormDialog): add `close` to the value, e.g.
`close: async () => setOpen(false)`. Without it the code does not compile.

Content of a FullFormDialog that closes it with a button of its own can call
`useContext(FormDialogDispatchContext)?.close()` to ask first, as the X does.
