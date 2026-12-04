# ColorInput's picker: the color areas are sliders the keyboard moves, and the format switch is a named button

- **Date:** 2026-12-04
- **Kind:** behavior
- **Scope:** `standalone/UIKit` (ColorInput), and through it every model field of the
  color type (`ModelDataTypeColorRendererCC`)

## What changed

ColorInput's color picker is built by the library from react-color's parts. It looks
as before (react-color's ChromePicker), with these differences:

- The saturation and brightness area, the hue track and the opacity (alpha) track are
  sliders (`role="slider"`), each a Tab stop, named in the library's language
  ("Saturation and brightness", "Hue", "Opacity"), with `aria-valuenow` and, for the
  area and the opacity, `aria-valuetext` ("Saturation 67%, brightness 60%", "50%").
  An arrow key moves a slider by 1 (percent, or degree of hue), with Shift by 10;
  Page Up and Page Down move it by 10, Home and End to its ends. In the area, Left,
  Right, Home and End move the saturation, Up, Down and the page keys the brightness.
  Each key reports the color through `onChange`, as a pointer does.
- Keyboard focus on a slider draws a 2px outline in `palette.primary.main`, or the
  theme's `focusVisible` ring when it sets one. On the area the ring is drawn inside
  its edges, over its colors; the library's own ring has a white band inside it there.
- The switch between the hex, RGB and HSL fields is an `IconButton` named "Change color
  format", with MUI's `UnfoldMore` icon in MUI's action color, its hover and its
  ripple, in place of react-color's unnamed icon that only a pointer could use.
- Tab goes through an open picker's area, hue, opacity, text fields and format button;
  before, it reached only the text fields. A click into the area or a track focuses it,
  so the keys go on from there.
- While the field's value is the color the picker reported last, the picker shows the
  color as it was picked, not as read back from the reported text, which is rounded
  to whole channels: a key that changes a dark or greyish color by less than a channel
  still moves the slider.
- The picker's root keeps react-color's class `chrome-picker`; its parts are styled with
  `CcColorInputPicker-…` and `CcColorInputPickerFields-…` classes instead of inline
  styles.

## Why

Inside the picker, only the hex field was reachable by keyboard: the color areas had no
role, no Tab stop and no value, and the format switch was an unnamed image that the
keyboard could not reach, so the RGB and HSL fields could not be reached either
(WCAG 2.1.1 Keyboard, 4.1.2 Name, Role, Value, 1.1.1 Non-text Content).

## Migration

Nothing to do. Expect four more Tab stops in an open picker (three with
`disableAlpha`), and the format button's hover and focus ring and the sliders' focus
rings in screenshots of one.
