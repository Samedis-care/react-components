# A pinch over an image viewer zooms only the image

- **Date:** 2026-11-28
- **Kind:** behavior
- **Scope:** `utils/useImageZoomPan`, and the viewers built on it: `ImagePreviewDialog` (also
  opened by `ImageSelector` in the `modern` variant) and the full-screen view of `ImageBox`
  (`MultiImage`, `CrudMultiImage`)

## What changed

- `useImageZoomPan` sets the container's inline `touch-action` as soon as the container is
  attached: `pan-x pan-y` at 1× (it was left unset there), `none` while zoomed in (as
  before). Over the image the browser's own pinch zoom and double-tap zoom are off at every
  zoom level. One finger at 1× still pans the page, or a parent's swipe, as before.
- A two-finger pinch over the image zooms the image only. At 1× the first pinch used to zoom
  the image and the page together, on a phone whose page can be zoomed.
- Being inline, the hook's `touch-action` wins over a `touch-action` set on the container in
  CSS, now also at 1×.

## Why

The hook called `preventDefault()` in React's `onTouchMove` to keep the pinch from the
browser, but React registers its touch listeners as passive, so the call was ignored. At 1×
nothing else stopped the browser: the first pinch in the preview zoomed the whole page along
with the image. `touch-action` is how a page tells the browser which gestures it handles
itself, and the hook already set `none` once the image was zoomed in.

## Migration

Nothing to do for apps that use `ImagePreviewDialog`, `ImageBox` or `MultiImage`.

- Custom viewers built on `useImageZoomPan` get the same through `containerRef`. A viewer that
  set `touch-action: pan-x pan-y` on its container to keep the browser's pinch zoom out may
  drop that rule; it does no harm either.
- Required for a viewer that sets another `touch-action` on its container (e.g. `pan-y`, so a
  horizontal swipe never starts there): the hook's inline value now replaces it at 1× too.
  Move the rule to an element between the container and the element that scrolls. The
  browser allows only the gestures that every element from the touched one up to the
  scrolling one allows:

  ```tsx
  <Box sx={{ touchAction: "pan-y" }}>
  	<Box ref={containerRef} {...containerProps}>
  		<img ref={imgRef} src={src} alt={alt} />
  	</Box>
  </Box>
  ```
