# ImageBox's buttons over the image sit on a backing

- **Date:** 2026-12-09
- **Kind:** behavior
- **Scope:** `standalone/FileUpload/MultiImage/ImageBox`, and so `MultiImage` and
  `CrudMultiImage`

## What changed

- The buttons that ImageBox places over the image each sit on a round backing: the theme's
  `palette.background.paper` at 70% opacity, as the image preview's buttons do since
  2026-11-28. These are Previous and Next on the box, and in the full-screen preview Close,
  the rotate buttons, the zoom buttons, Previous and Next. With a theme of CSS variables the
  backing follows the color scheme. On hover, MUI's hover tint is drawn over the backing; a
  touch screen, which keeps the hover state after a tap, keeps the backing without the tint.
- The buttons in the full-screen preview's toolbar (top left) are `theme.spacing(0.5)` apart,
  so their backings don't touch: the `fullScreenToolbar`, `fullScreenRotateButtons` and
  `fullScreenZoomButtons` slots have a `gap`.

## Why

The buttons were MUI's default IconButtons, a 54% black icon on a transparent background,
placed over the photo. Over a dark photo the icons measured 1:1, so Previous, Next and Close
could not be found; on a phone the full-screen preview's buttons always lie on the photo.
WCAG 1.4.11 asks for 3:1. On the backing the icons measure 3.7:1 or more over any photo in
MUI's light palette (4.6:1 over a white one), and 7:1 or more in the dark palette.

## Migration

Nothing to do. Expect the backings in screenshots of the field and of its full-screen view.

- A theme that wants another backing sets `backgroundColor`, also under `&:hover`, in
  `CcImageBox.styleOverrides` for `prevBtn`, `nextBtn`, `removeBtn` (the full-screen
  preview's Close), `rotateLeftBtn`, `rotateRightBtn`, `zoomInBtn`, `zoomOutBtn` and
  `resetZoomBtn`. Check that the icon keeps 3:1 against it over a dark and over a light
  photo.
