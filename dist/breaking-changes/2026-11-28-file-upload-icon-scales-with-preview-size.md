# A file icon scales with the preview size

- **Date:** 2026-11-28
- **Kind:** behavior
- **Scope:** `standalone/FileUpload`: FilePreview's `size` (the default export of
  `Generic/File`) in every variant, and so `FileUploadGeneric`'s and `CrudFileUpload`'s
  `previewSize`

## What changed

- A file's type icon, shown where there is no image preview, is a square of `size` px, as an
  MUI icon with that `fontSize` is. It used to keep MUI's 24px width while only its box took
  the height, so the glyph stayed 24px wide with blank space above and below it. Image
  previews are unchanged.
- At `size` 24 nothing changes.
- In the `box` variant (classic) the icon's box is as wide as the file, so the glyph is
  centred over the name. In the list variants a size other than 24 makes the icon that wide,
  and the name moves with it.
- The icon's inline style sets `font-size` instead of `height`: a theme rule for the icon's
  `height` now takes effect, one for its `font-size` no longer does.

## Why

`size` is the size of the preview, and image previews grew with it, but a file icon only got
a taller box around a glyph of the same size.

## Migration

Nothing to do for an app that passes 24. An app that passes another size gets file icons of
that size: check the layout around them in screenshots.
