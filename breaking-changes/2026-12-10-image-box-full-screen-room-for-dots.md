# ImageBox's full-screen image leaves room for the dots only when it shows them

- **Date:** 2026-12-10
- **Kind:** behavior, theme
- **Scope:** `standalone/FileUpload/MultiImage` (`ImageBox`, `MultiImage`)

## What changed

- In the full-screen view of a MultiImage with two or more images, the image ends 48px above
  the bottom of the view, and the dots sit in that room under it. The image used to take the
  full height, and the dots were drawn over its bottom edge.
- A full-screen view without dots takes the full height for its image. It used to leave an
  empty 48px strip at the bottom. That is the full-screen view of an `ImageBox` without
  `imageDots` (an edit dialog entry, an ImageBox shown on its own) and of a MultiImage with one
  image (`ImageDots` shows nothing for fewer than two).
- Theme: the `ownerState.imageDots` that `CcImageBox`'s `image` slot receives in the
  full-screen view is now `true` while the view shows dots (`imageDots` set with a `total` of
  two or more). It used to be `true` when `imageDots` was not set.

## Why

The condition that reserves the room for the dots was inverted, so the dots covered the photo
where they are shown and the room was left empty where they are not.

## Migration

Nothing is required. Expect a slightly smaller full-screen image with dots under it, and a
taller one in views without dots, in screenshots. A theme `styleOverrides` function for
`CcImageBox.image` that reads `ownerState.imageDots` should be checked against its new meaning.
