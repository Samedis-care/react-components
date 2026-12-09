# MultiImage's edit dialog is titled after the field, and the full-screen view is named after the image it shows

- **Date:** 2026-12-09
- **Kind:** behavior, i18n, theme
- **Scope:** `standalone/FileUpload/MultiImage` (`MultiImage`, `ImageBox`), and so
  `CrudMultiImage`

## What changed

- MultiImage's edit dialog shows a title, "<label>: edit images", with the field's `label`
  as it is passed in (an element keeps its markup), or "Edit images" for an empty label
  (`null`, `undefined`, a boolean or `""`). The title is the dialog's heading (an `h2`) and
  its accessible name. Close sits beside the title, no longer inside the heading; on a wide
  screen it stays where it was. A long title wraps, and Close stays at its top.
- The title row and the title are the new slots `dialogTitleRow` and `dialogTitle` of
  `CcMultiImage`, for `classes` and the theme's `styleOverrides`.
- The full-screen view that an `ImageBox` opens (the page preview, the edit dialog's
  images, a bare `ImageBox`) is named by its image, whose `alt` is the `fileName`, or
  "Image" without one. After Previous or Next, both name the image now shown.
- New texts `standalone.file-upload.multi-image.edit-dialog-title` ("{{LABEL}}: edit
  images"), `standalone.file-upload.multi-image.edit-dialog-title-unnamed` ("Edit images")
  and `standalone.file-upload.multi-image.image-unnamed` ("Image"), in every locale.

## Why

The edit dialog's heading held only the Close button, so a screen reader announced the
dialog as "Close" and listed a heading "Close"; nothing said which field the dialog edits,
and sighted users saw no title. The full-screen view had no name (its `aria-labelledby`
pointed at an id no element carried) and its image was `alt=""`, so the picture shown was
never announced.

## Migration

- Nothing is required. Expect the title in screenshots of the edit dialog.
- The `label` is rendered into the title as it is: pass the field's name, and put anything
  else (an info button, a hint) next to the field rather than into its label.
- Tests that look up the edit dialog with `getByRole("dialog")` keep working; with a `name`
  option they match the title, no longer "Close". The full-screen view's name is the shown
  image's file name.
