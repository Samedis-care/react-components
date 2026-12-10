# ImageSelector's read-only modern variant offers no upload

- **Date:** 2026-12-09
- **Kind:** behavior
- **Scope:** `ImageSelector` with `variant="modern"` and `readOnly`, also through a
  `TypeImage` field (`RendererImage`) whose visibility is read-only

## What changed

A read-only modern field no longer shows controls for an upload it cannot do:

- With a picture or a placeholder: no upload and camera buttons in its corner, and no "Drag
  & drop file here" (or `uploadLabel`) tooltip on hover. A click on the picture still opens
  the preview. A click on the placeholder does nothing, as before, and neither the
  placeholder nor the field shows a pointer.
- Empty, without a placeholder: the field says "No image present" (the new key
  `standalone.file-upload.no-image`, in every locale), as FileUpload says "No attachments
  available", instead of the call to action ("Drag & drop file here or click for an upload
  dialog", or `uploadLabel`) and "Allowed file formats:" (or `formatsLabel`).

For themes: the new `modernNoImageLabel` slot is that text. While read-only, the modern
root (`rootModern`) has the class `CcImageSelector-readOnly`, and a placeholder's
`previewModern` element has the class `CcImageSelector-placeholder` in every state.

## Why

The read-only field showed the upload buttons enabled and focusable, but clicking them or
pressing Enter did nothing, because a read-only field has no file input. The empty field
asked for a drop or a click that did nothing as well. The normal variant already hides its
buttons in read-only.

## Migration

Nothing to do. Expect the changed read-only fields in screenshots and tests: a test that
looked for the call to action or the upload buttons of a read-only modern field finds "No
image present", or no button.
