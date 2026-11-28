# CenteredTypography centres its text, and takes the height of its text in a parent without a height

- **Date:** 2026-11-28
- **Kind:** behavior
- **Scope:** `standalone/UIKit` (`CenteredTypography`), `standalone/DataGrid` (the
  messages it shows in place of rows)

## What changed

CenteredTypography centres its text vertically, whatever the height of the text:

- One line of text sits in the middle of its parent. It used to sit at the top of a 70px
  box centred in the parent, about 20px above the middle for a line in `variant="h5"`.
- Taller text (several lines, a large variant such as `h1`, the DataGrid's "No data
  matched your filters." with its "Clear filters" button) is centred as a whole. It used
  to start 35px above the middle and run down from there, past the 70px box.
- Text taller than the parent makes the component taller, starting at the parent's top,
  so a scrolling parent shows all of it.
- In a parent without a definite height, the component is as tall as its text and takes
  that room in the flow. It used to be 0px tall, with its text painted 35px above its
  place, over the content before it.

The style slots changed with it:

- `root` is a flex container that centres `inner`: `display: flex`,
  `align-items: center`, `justify-content: center`, `min-height: 100%`, `width: 100%`.
  It was `position: relative`, `height: 100%`, `width: 100%`.
- `inner` is as tall as the text: `text-align: center`, `width: 100%`. It was an
  absolutely positioned box, 70px high, moved to the middle with `top: 50%` and
  `transform: translate(-50%, -50%)`.

## Why

What was centred was the fixed 70px box, not the text, so a message sat above the middle
of its area and a taller one ran out below it. In a parent without a height, the message
covered the content above it.

## Migration

- Nothing to do for a CenteredTypography in a parent with a height. Expect its message,
  and the DataGrid's "no data" and load error messages, at the middle of their area in
  screenshots: a line of text a little lower than before, taller content higher.
- Required for a theme (`components.CcCenteredTypography.styleOverrides`) or a `classes`
  prop that moves the `inner` or `root` slot to correct the old position (`top`,
  `margin-top`, `transform`, `height` of `inner`): remove those rules, otherwise they now
  move the centred text off the middle.
- In a parent without a height, content after a CenteredTypography moves down by the
  height of its text, which the component now takes.
