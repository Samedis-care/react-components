# ColorInput's picker keeps its colors in forced-colors mode

- **Date:** 2026-12-09
- **Kind:** behavior
- **Scope:** `standalone/UIKit` (ColorInput), and through it every model field of the
  color type (`ModelDataTypeColorRendererCC`)

## What changed

In forced-colors mode (Windows high contrast and other contrast themes), ColorInput's
color picker shows its colors:

- The saturation and brightness area, the hue and opacity tracks, their markers and the
  swatch of the current color keep their own colors (`forced-color-adjust: none`).
- Each marker gets a 2px ring in the palette's text color (`CanvasText`) with a 2px band
  in its background color (`Canvas`) around it, so one of the two stands out on any
  color.
- The focus ring of the saturation area, which is drawn over its colors, takes the
  palette's focus color (`Highlight`) with a band of `Canvas` inside it, as it has a
  white band otherwise. The hue and opacity tracks follow the palette, so the browser
  draws their focus rings in its focus color, as before.

Outside forced colors the picker looks the same. Its markers are now the picker's own
elements (`.CcColorInputPicker-pointer`), which look like react-color's `ChromePointer`
and `ChromePointerCircle` that they replace.

## Why

Forced colors drop backgrounds, gradients and shadows, and react-color draws the
picker's colors and markers with them: the area, the tracks and the swatch turned into
the palette's background and the markers vanished. The picker was a blank box with a
text field, and the color was not visible anywhere in it.

## Migration

Nothing to do. Expect the picker's colors and the marker rings in forced-colors
screenshots of the open picker.
