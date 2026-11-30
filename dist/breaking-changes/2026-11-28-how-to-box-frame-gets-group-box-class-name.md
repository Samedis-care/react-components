# HowToBox's frame gets the `className` of `CcGroupBox`'s `defaultProps`

- **Date:** 2026-11-28
- **Kind:** behavior, theme
- **Scope:** `standalone/HowToBox`

## What changed

A HowToBox without a `className` gives its frame, the `<fieldset>`, the class name of
`components.CcGroupBox.defaultProps.className`, as a GroupBox without a `className` gets
it. Before, that class name never reached a HowToBox's frame.

A `className` of the HowToBox, from the prop or from
`components.CcHowToBox.defaultProps.className`, replaces it, as a `className` replaces a
GroupBox's default. `classes.root` is added to the frame in either case.

## Why

A HowToBox's frame is a GroupBox, and the theme's other `CcGroupBox` settings
(`styleOverrides`, `defaultProps.classes`) already reach it. Only the default
`className` was dropped, so a theme could not give every GroupBox frame of an app a
class, e.g. for app CSS, without also setting it on each HowToBox.

## Migration

Nothing required. An app whose theme sets `components.CcGroupBox.defaultProps.className`
now finds that class on the frames of its HowToBoxes too: check that the CSS bound to it
looks as intended there. To keep a HowToBox's frame without it, give the box a
`className` of its own, or set `components.CcHowToBox.defaultProps.className`.
