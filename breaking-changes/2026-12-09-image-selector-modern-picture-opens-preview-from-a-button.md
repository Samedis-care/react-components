# ImageSelector's modern picture opens its preview from a button

- **Date:** 2026-12-09
- **Kind:** behavior
- **Scope:** `ImageSelector` with `variant="modern"` and an image, editable and read-only,
  also through a `TypeImage` field (`RendererImage`) in the modern variant

## What changed

- The picture of a modern field with an image is inside a button now, in the new slot
  `previewModernButton` (a MUI `ButtonBase`, `type="button"`). Every modern image field with
  an image gets a tab stop before its upload and camera buttons, also while `readOnly`.
  Click, Enter and Space open the zoom and rotate preview, and focus returns to the button
  when the preview closes, also after a click in a browser that does not focus buttons on a
  click.
- The button is named after `alt`, with the texts MultiImage's images already use: "Open
  {alt} in full screen" (`standalone.file-upload.multi-image.open-full-screen`), or "Open
  image in full screen" (`…-unnamed`) when `alt` is empty. The tooltip of an editable field
  ("Drag & drop file here", or `uploadLabel`) is on the button now, whose name it does not
  replace, and no longer on the picture, which keeps `alt` as its name.
- The button fills the image area as the picture did and shows MUI's ripple on click and a
  2px `primary.main` focus ring around the image area on keyboard focus (the theme's own
  ring when the theme sets `focusVisible`). The picture keeps its `previewModern` slot,
  inside the button.
- Leaving the button calls `onBlur`, as leaving the upload buttons does, also when the
  preview opens from it. `RendererImage` passes the form's `handleBlur`, so opening the
  preview marks the field as touched.
- A placeholder is not inside a button: a click on it still opens the file dialog (read-only:
  nothing).

## Why

The preview, the only way to see the image large, opened only from a mouse click on the
picture, which was not focusable: Tab went from the field straight to the upload button, and
a read-only field had no tab stop at all. After a mouse user closed the preview, focus fell to
the page, so the next Tab started at its top.

## Migration

Nothing is required. A modern field with an image adds one stop to a form's Tab order, and
tests that count the buttons in such a field, or find the picture by the tooltip's text, see
the button around the picture and the picture named by `alt`. A theme override or style that
relied on the picture being a direct child of the `imgWrapper` slot needs to take the button
in between into account.
