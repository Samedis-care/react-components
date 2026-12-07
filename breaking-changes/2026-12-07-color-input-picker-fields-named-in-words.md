# ColorInput's picker names its text fields in words, in the library's language

- **Date:** 2026-12-07
- **Kind:** behavior
- **Scope:** `standalone/UIKit` (ColorInput), and through it every model field of the
  color type (`ModelDataTypeColorRendererCC`)

## What changed

- The text fields of ColorInput's color picker have accessible names in words, in the
  library's language: "Hex code" in the hex view; "Red", "Green", "Blue" and "Alpha" in
  the RGB view; "Hue", "Saturation", "Lightness" and "Alpha" in the HSL view. Before,
  they were named by their captions, react-color's English abbreviations (`hex`, `r`,
  `g`, `b`, `a`, `h`, `s`, `l`).
- The captions below the fields look as before (HEX, R, G, B, A, H, S, L) and are still
  the fields' `<label>`s, so a click on one focuses its field. They are hidden from
  assistive technology, so a screen reader does not read them after the names.
- The library renders the fields itself instead of react-color's `EditableInput`. They
  show, take and report values as before, ArrowUp and ArrowDown included. Their inputs'
  ids come from React's `useId` instead of `rc-editable-input-<n>`.

New translation keys, in every locale: `standalone.uikit.color-input.fields.hex`,
`.red`, `.green`, `.blue`, `.alpha`, `.hue`, `.saturation` and `.lightness`.

## Why

A screen reader announced the fields as single letters ("r", "g", "b"), which mean
nothing spoken, and in English in every language of an app (WCAG 2.4.6 Headings and
Labels, 3.3.2 Labels or Instructions).

## Migration

Nothing to do. A test that finds a picker field by its accessible name finds it by the
word now (`getByRole("textbox", { name: "Red" })`, not `{ name: "r" }`);
`getByLabelText("r")`, which reads the caption, still finds it.
