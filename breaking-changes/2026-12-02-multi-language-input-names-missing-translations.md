# MultiLanguageInput marks missing translations with a dot and names them

- **Date:** 2026-12-02
- **Kind:** behavior, i18n
- **Scope:** `standalone/UIKit/InputControls/MultiLanguageInput` in single-line mode (and so a single-line `ModelDataTypeLocalizedStringRenderer`)

## What changed

While an enabled language has no text (empty or only whitespace), the translate button at
the end of a single-line field now

- carries a dot at the top right of its icon (MUI's `Badge` with `variant="dot"`, in
  `palette.error.main`), also while the other languages are shown. The icon keeps its
  colours: red while the other languages are hidden, the primary colour while they are
  shown. In forced colors the dot is drawn in the text colour (`CanvasText`);
- is described by the languages without text, named in the UI language, e.g. "Missing
  translations: German, French" (new i18n key
  `standalone.uikit.multi-language-input.missing-translations`), which screen readers read
  after its name;
- shows that text in its tooltip, on a second line below its name.

Once every enabled language has text, the dot, the description and the second line go.
`disableIncompleteMarker` and `disabled` turn all of it off, as they turned off the red
icon. Multiline fields are unchanged.

## Why

The red icon was the only cue. Its luminance differs from the grey one's by 1.09:1, so a
user who does not see red could not tell a field with missing translations from a complete
one, a screen reader did not announce anything, and while the other languages were shown the
icon was in the primary colour whatever their state (WCAG 1.4.1 Use of Color, 1.3.1).

## Migration

Nothing to do, but expect the dot and the second tooltip line in screenshots of a field with
an empty language. A test of an app that matches the translate button's tooltip text exactly
sees the second line.
