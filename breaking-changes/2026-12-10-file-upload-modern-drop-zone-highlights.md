# FileUpload's modern drop zone highlights while files are dragged, and takes the theme's `dropzone` slot

- **Date:** 2026-12-10
- **Kind:** behavior, theme
- **Scope:** `FileUploadGeneric` with `variant="modern"`, and so `RendererFiles` and
  `CrudFileUpload` in the modern variant

## What changed

- While files are dragged over the page, the modern drop zone has a 2px border in the
  theme's primary colour, as the classic drop zone already had. The zone carries the
  `Mui-active` class then, as before.
- The theme's `CcFileUpload` `styleOverrides.dropzone` applies to the modern drop zone
  too, not only to the classic one. `classes.dropzone` already reached both.

## Why

The modern variant gave no feedback while files were dragged: its drop zone got the
`Mui-active` class, but no style for it, and the theme's `dropzone` slot did not reach it.

## Migration

Required for any app whose theme sets `CcFileUpload` `styleOverrides.dropzone` and that
renders the modern variant: those styles now reach the modern drop zone as well, so check
that they suit it. Otherwise nothing to do; expect the border in screenshots and tests
taken while files are dragged.
