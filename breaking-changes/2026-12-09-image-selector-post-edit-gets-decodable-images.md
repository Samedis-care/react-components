# ImageSelector calls postEditCallback only with images the browser can decode

- **Date:** 2026-12-09
- **Kind:** behavior
- **Scope:** `ImageSelector` with a `postEditCallback`, also through a `TypeImage` field
  whose params set one

## What changed

A picked or dropped file is loaded by the browser before `postEditCallback` gets it, as
the selector's processing loads it. A file the browser cannot decode (HEIC outside Safari,
a dropped PDF, a corrupt file) goes to `onError`, or to the error dialog without one, with
"The image could not be loaded. The format is not supported by your browser or the file is
damaged" (`standalone.file-upload.error.image-load-failed`), and the callback is not
called. Before, the callback got every picked or dropped file.

The callback still gets the file as it was picked, at full size, and `convertImagesTo` and
`downscale` apply to what it returns.

## Why

A callback that shows the image, such as a crop dialog, cannot load such a file: the
dialog showed its loader until the user cancelled it, and the user never read why the image
was refused.

## Migration

Nothing to do for a callback that shows or edits the image: it gets only images the browser
loads, so its own handling of an image that fails to load is no longer reached.

An app whose `postEditCallback` converted files the browser cannot decode (e.g. HEIC to
JPEG) no longer gets them: they are refused with the error above.
