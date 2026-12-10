# A form does not save while a nested form is loading

- **Date:** 2026-12-10
- **Kind:** behavior, type
- **Scope:** `Form` (`FormContextData.nestedFormsLoading` and `setNestedFormLoading`, new;
  `nestedFormsLoading` is in the lite context too), `DefaultFormPage`'s Save,
  `FlowEngineSaveButton`, `FormPageSaveButton`, `FormAutoSave`; new translation key
  `backend-components.form.nested-loading`

## What changed

While a nested form (`FormProps.nestedFormName`) of a form, or a form nested in one, is still
loading its record, the form does not save:

- `submit` and `safeSubmit` reject (`safeSubmit` resolves `false`) without saving, with an
  `Error` whose message is "The form can be saved once it has fully loaded" in the library's
  language. The form's `errorComponent` shows it, as it shows other submit errors
  (`DefaultErrorComponent`: an error dialog). This also holds for a flow form's stage changes
  (`goToStage`), which submit. A form that has nothing to save resolves `false` as before.
- The Save of `DefaultFormPage` and `FlowEngineSaveButton` are disabled, and
  `FormPageSaveButton` says why: the text above is its accessible description and shows in its
  tooltip.
- `FormAutoSave` waits, as it does while the form is busy, and saves once the nested form has
  loaded.

Once every nested form has loaded, the form saves as before, nested forms included. A nested
form whose record failed to load (deleted meanwhile, no permission) does not hold the save up:
it shows the error, and the form saves without it. Nor does one with `disableNestedSubmit`.

Before, the save went ahead: it saved the form without the nested form, or failed on it
("serverData is null" after the form's own update request, "No server data (initialValues)"
before it), depending on how far the nested form had loaded.

`FormContextData.nestedFormsLoading` tells whether a nested form is still loading. Each nested
form reports itself with `setNestedFormLoading`.

## Why

A save before the nested form had loaded left out what the user was about to enter there, while
the same save a moment later validated and saved it. When the user may save is now the same
every time: once all of the form has loaded.

## Migration

Nothing to do for apps that save with `DefaultFormPage`, `FlowEngineSaveButton` or
`FormAutoSave`.

- Required for any app with a Save button of its own in a form that has nested forms: disable
  it while `nestedFormsLoading` is true (from `useFormContextLite` or `useFormContext`), next to
  `submitting`. Otherwise a click while a nested form loads shows the refusal in the form's
  `errorComponent` instead of saving.
- Required for any app that calls `submit` from its own code right after the form mounted (an
  approval set and saved in one step, for example): expect the rejection while a nested form
  loads, or wait until `nestedFormsLoading` is false.
- Required for any app that builds a `FormContextData` or `FormContextDataLite` object typed as
  such, without a cast (a test double, a wrapper that provides the form context): add
  `nestedFormsLoading` (and `setNestedFormLoading` to the full context), or it does not compile.
