# TextFieldCC's helper text stays in its description when slotProps.htmlInput adds to it

- **Date:** 2026-12-10
- **Kind:** behavior
- **Scope:** `standalone/UIKit/MuiFieldState`'s `TextFieldCC` and the MUI string renderer
  built on it (`ModelDataTypeStringRendererMUI`)

## What changed

An `aria-describedby` in `TextFieldCC`'s `slotProps.htmlInput` (an object or a function) is
added after the id of the field's helper text, as in `TextFieldWithHelp`. Until now it
replaced that id, as it does in MUI's `TextField`, so the helper text was no longer the
input's description. The input, or a select's combobox, is described by the helper text
first, as it is shown, then by the given ids. A list that already names the helper text is
kept as it is, and an empty or `undefined` `aria-describedby` there leaves the helper text as
the description. The helper text's id is the one `slotProps.formHelperText` gives it, else
`<id>-helper-text`.

`TextFieldCC` passes MUI an `id` in every case: the given one, else one from React's `useId`,
as MUI generated before.

In a `Form`, a `helperText` given in `ModelDataTypeStringRendererMUI`'s options now stays in
the field's description, before the form's message, once that message shows. The renderer
passes the form's description through `slotProps.htmlInput`, which until now replaced it.

## Why

A screen reader user heard a text field's hint, such as "Max 20 chars", until the form showed
a message about the field, and then only the message, though the hint was still shown.

## Migration

Nothing to do. An app that added the helper text's id to its `aria-describedby` by hand can
keep it (it is not repeated) or drop it. Tests that compare a field's whole description or its
`aria-describedby` find the helper text first.
