# The frames of FileUpload, MultiImage and ImageSelector get the `className` of `CcGroupBox`'s `defaultProps`

- **Date:** 2026-12-02
- **Kind:** behavior, theme
- **Scope:** `standalone/FileUpload` (FileUpload, MultiImage, ImageSelector)

## What changed

The frame of a FileUpload (classic and modern variants), of a MultiImage and of an
ImageSelector (normal and modern variants), their `<fieldset>`, gets the class name of
`components.CcGroupBox.defaultProps.className` when the component gives the frame no
class of its own, as a GroupBox without a `className` gets it. Before, that class name
never reached these frames.

The frame's own class replaces it, as a `className` replaces a GroupBox's default:

- FileUpload: `className` (also from `components.CcFileUpload.defaultProps.className`)
  or `slotProps.root.className`. `classes.root` is added in either case.
- MultiImage: `slotProps.groupBox.className`. MultiImage's `className` goes to the root
  around the frame and does not replace it.
- ImageSelector: `className` (also from
  `components.CcImageSelector.defaultProps.className`).

## Why

These frames are GroupBoxes, and the theme's other `CcGroupBox` settings
(`styleOverrides`, `variants`, `defaultProps.classes`) already reach them. Only the
default `className` was dropped, so a theme could not give every GroupBox frame of an
app a class, e.g. for app CSS, without also setting it on each of these fields. A
HowToBox's frame gets it since 2026-11-28.

## Migration

Nothing required. An app whose theme sets `components.CcGroupBox.defaultProps.className`
now finds that class on the frames of its file and image fields too: check that the CSS
bound to it looks as intended there. To keep such a frame without it, give the field a
class of its own as listed above.
