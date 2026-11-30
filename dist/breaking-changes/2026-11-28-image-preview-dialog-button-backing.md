# The image preview's buttons sit on a backing

- **Date:** 2026-11-28
- **Kind:** behavior
- **Scope:** `standalone/FileUpload/Image/ImagePreviewDialog`, and `ImageSelector` in the
  `modern` variant, which opens it

## What changed

- Close, the rotate buttons and the zoom buttons of `ImagePreviewDialog` each sit on a round
  backing: the theme's `palette.background.paper` at 70% opacity. With a theme of CSS
  variables it follows the color scheme. On hover, MUI's hover tint is drawn over the
  backing; a touch screen, which keeps the hover state after a tap, keeps the backing without
  the tint.
- The buttons in the toolbar (top left) are `theme.spacing(0.5)` apart, so their backings
  don't touch: the `toolbar`, `rotateButtons` and `zoomButtons` slots have a `gap`.

## Why

The buttons were MUI's default IconButtons, a 54% black icon on a transparent background,
placed over the photo. A photo that fills the screen (a portrait photo on a phone) or any
zoomed photo lies beneath them, and over a dark photo the icons measured 1:1, so Close could
not be found, and a phone has no Escape key to leave the full-screen dialog. WCAG 1.4.11 asks
for 3:1. On the backing the icons measure 3.7:1 or more over any photo in MUI's light palette
(4.6:1 over a white one), and 7:1 or more in the dark palette.

## Migration

Nothing to do. Expect the backings in screenshots of the preview.

- A theme that wants another backing sets `backgroundColor`, also under `&:hover`, in
  `CcImagePreviewDialog.styleOverrides` for `closeButton`, `rotateLeftButton`,
  `rotateRightButton`, `zoomInButton`, `zoomOutButton` and `resetZoomButton`. Check that the
  icon keeps 3:1 against it over a dark and over a light photo.
