# MultiLanguageInput hides a single-line field's language code from assistive technology

- **Date:** 2026-12-07
- **Kind:** behavior
- **Scope:** `standalone/UIKit/InputControls/MultiLanguageInput` in single-line mode (and so the single-line localized string renderers, `RendererLocalizedString` and `RendererStringLocalizedSingle`)

## What changed

The language code before each single-line field ("en", "de") is `aria-hidden`, and its
`<span>` no longer carries the language's name ("German Deutsch") as an `aria-label`,
which MUI's Tooltip put there. The tooltip still shows the name on hover. While it is
closed, the span carries the name as a `title`, which MUI removes while the tooltip is
open (the Tooltip's `describeChild`).

Screen readers read the language in the field's name ("Title (German)"), as before.
Nothing changes visually. The multiline language buttons are unchanged: they are named
after their language ("German Deutsch") and show it as a tooltip on hover and on keyboard
focus.

## Why

ARIA does not allow a name on a `<span>` without a role (axe lists `aria-prohibited-attr`
for review on every code), so screen readers mostly ignored it and read the bare code
("de", "uz") before a field whose name already says its language.

## Migration

Tests or scripts that find a code by its name (`getByLabelText("German Deutsch")`) find
the field by its name ("Title (German)") instead, or the code by its text within the
field.
