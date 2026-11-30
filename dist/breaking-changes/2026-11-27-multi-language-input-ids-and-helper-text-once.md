# MultiLanguageInput gives each language field its own id and shows the helper text once

- **Date:** 2026-11-27
- **Kind:** behavior
- **Scope:** `standalone/UIKit/InputControls/MultiLanguageInput` and the localized string
  renderer (`ModelDataTypeLocalizedStringRenderer`), which passes its params on to it

## What changed

MultiLanguageInput used to pass `id`, `helperText` and `inputRef` to every language field.
Now:

- `id` is the id of the default language's input (in multiline mode, of the textarea), which
  the label points to. The other languages' inputs get the id followed by their language:
  `title-de` and `title-fr` next to `title`. Without an `id`, one is generated. An `id` given
  in `slotProps.root`, `slotProps.input` or `slotProps.htmlInput` gets the language appended
  on the other languages' fields the same way.
- `helperText` is shown once, under the last language field shown: under the default
  language's field while the other languages are hidden, under the last of them while they
  are shown, and under the textarea in multiline mode. It describes every language field
  (`aria-describedby`). Its id is the field's id followed by `-helper-text`, or the one given
  in `slotProps.formHelperText`.
- An `aria-describedby` given in `slotProps.htmlInput` describes the fields after the helper
  text. It used to replace the helper text's id.
- `inputRef` is the default language's input (in multiline mode, the textarea, whichever
  language it edits), also while the other languages are shown and after they are hidden
  again.

## Why

With an `id`, the expanded fields repeated it on every input, label `for` and helper text, so
the ids were not unique. The helper text was shown under every field, and `inputRef` ended on
the last field rendered and was `null` after the other languages were hidden again, although
the default language's field was still there.

## Migration

Nothing to do for an app that passes none of `id`, `helperText`, `inputRef` or an id in
`slotProps` to MultiLanguageInput or to a localized string renderer. One that does gets the
default language's input under its `id` and in its `inputRef` as before, finds another
language's input as `` `${id}-${language}` ``, and sees its helper text once, below the
fields.
