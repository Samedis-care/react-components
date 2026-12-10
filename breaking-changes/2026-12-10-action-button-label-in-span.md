# ActionButton: the label is in a `<span>`, not a `<div class="MuiBox-root">`

- **Date:** 2026-12-10
- **Kind:** behavior
- **Scope:** `standalone/UIKit/ActionButton`, every button that is not `small`

## What changed

ActionButton renders its label (`children`) in a `<span>` next to the icon. Before, a
button that was not `small` put it in a `<div class="MuiBox-root">`. The look stays the
same: as an item of the button's flex row, the span takes the box the div took. A `small`
button keeps its visually hidden label in `<span class="CcActionButton-hiddenLabel">`.

## Why

A `<button>` may hold only phrasing content, so the `<div>` made every ActionButton
invalid HTML, which HTML validators report.

## Migration

- Nothing required for the look.
- A theme, `styled()` or `sx` that styles the label of an ActionButton by its element or
  class (`& > div`, `& .MuiBox-root`) no longer matches it. Style the button itself (the
  label inherits its font and color), as on MUI's `Button`, which has no label element of
  its own; or pass the label in an element with a class of your own, a `<span>`, not a
  `<div>`.
