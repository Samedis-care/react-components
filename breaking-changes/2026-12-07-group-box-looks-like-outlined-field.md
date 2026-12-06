# GroupBox looks like an outlined field: its border in the outline's colour, its title like the shrunk label

- **Date:** 2026-12-07
- **Kind:** behavior, theme
- **Scope:** `standalone/GroupBox`, and the frames built on it: FileUpload, MultiImage,
  ImageSelector, CrudFileUpload, the files and string list renderers, HowToBox

## What changed

- The frame's border has the colour of an outlined MUI field's outline, taken from the
  palette: `rgba(0, 0, 0, 0.23)` in a light palette, `rgba(255, 255, 255, 0.23)` in a dark
  one, and `common.onBackground` at 0.23 with CSS theme variables, so it follows the color
  scheme in effect. Before, it was a fixed `lightgrey` (`#d3d3d3`) in every palette.
- The title is in `palette.text.secondary`, the colour of a field's label. Before, it
  inherited the text colour (`text.primary` under `CssBaseline`).
- `smallLabel` defaults to `true`: the title is at 0.75em of the inherited font size (12px
  in 16px text), the size of an outlined field's shrunk label. Before, it defaulted to
  `false`, the title at the inherited size. So by default the legend has the class
  `CcGroupBox-smallLabel` and `classes.smallLabel` and gets the theme's
  `styleOverrides.smallLabel`, and theme `variants` keyed on `smallLabel` see `true` when it
  is not set. `smallLabel={false}` gives the full-size title.
- The frames of FileUpload, MultiImage, ImageSelector, CrudFileUpload, the files and string
  list renderers and HowToBox are GroupBoxes and get the same look. FileUpload,
  ImageSelector and CrudFileUpload pass their `smallLabel` on to the frame, so
  `smallLabel={false}` there gives the full-size title too.

## Why

A framed control, such as a files, image or string list field, sits among outlined fields.
It had a lighter border and a larger, darker title than the outlined fields next to it, and
its border stayed a bright line on a dark palette. Now the frame draws its border and its
title as an outlined field draws its outline and its shrunk label, from the theme's palette.

## Migration

- Nothing required for an app whose theme sets the frame's border colour and the legend's
  colour and size in `components.CcGroupBox.styleOverrides` (`root` and `legend`): those
  overrides still replace the new defaults. An override that only reproduces the new look
  (a legend in `text.secondary` at 0.75rem, a border in the outlined fields' outline
  colour) can be removed.
- Required for any app that wants a frame's title at full size, e.g. a larger title over a
  section: pass `smallLabel={false}` to the GroupBox (or to FileUpload, ImageSelector or
  CrudFileUpload), or set `components.CcGroupBox.defaultProps.smallLabel` to `false` to keep
  the full-size title on every frame that does not pass `smallLabel`.
- Required for any app with a `CcGroupBox` theme variant keyed on `smallLabel`, or with
  `styleOverrides.smallLabel`: they now apply to every frame that does not pass
  `smallLabel={false}`. Check that this is intended, or key the variant on
  `smallLabel: false` for the full-size frames.
- A HowToBox's title is small and in `text.secondary` too, unless the theme styles it. An
  app that wants it to read as a heading over the steps styles it through
  `components.CcHowToBox.styleOverrides.legend`, e.g.
  `legend: ({ theme }) => ({ ...theme.typography.subtitle2, color: theme.palette.text.primary })`.
- Expect frames with a darker border and smaller, grey titles in screenshots of screens
  whose theme does not style them.
