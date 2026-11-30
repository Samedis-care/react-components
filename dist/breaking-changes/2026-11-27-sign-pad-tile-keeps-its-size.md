# The SignPad tile keeps its size, and its pen icon and info button sit beside the signature

- **Date:** 2026-11-27
- **Kind:** behavior
- **Scope:** `standalone/SignPad`, and through it `non-standalone/SignaturePad` and the
  form renderer of `TypeSignature`

## What changed

- **A form's signature field fills a parent of definite height.** The field of the
  `TypeSignature` renderer (its label, the tile and its message, in a MUI FormControl)
  is `height: 100%`: in a cell of a fixed height the tile takes what the label and the
  message leave, at least 100px. Before, the FormControl was as tall as its content, so
  the tile was 100px tall in a taller cell unless the app set the FormControl's height
  itself. In a parent without a height the field is as before.
- **What the tile shows never changes its size.** In a parent without a height, a signed
  tile is 100px tall, as an unsigned one. Before, the preview set its height there: a
  portrait signature (450x900, as a phone saves it) made a 240px wide tile 456px tall.
  The preview (slot `signPreview`) is absolutely positioned in its box (slot
  `imageDiv`) for this.
- **The pen icon and the info button sit beside the signature, never on it.** The pen
  icon stays in the bottom left corner; the preview is scaled into the space to its right.
  The info button (`openInfo`) moved from the bottom right, 20px above the bottom, to the
  right edge, vertically centered, in a column of its own, and the preview stays left of
  it. The tile's root is a flex row (the button, then the info button's box), no longer
  a flex column; the button is a flex row (the pen icon's box, then the preview's box),
  and the pen icon's box (slot `signTextDiv`) is in the flow instead of absolutely
  positioned. The info button's box (slot `infoDiv`) is rendered only with `openInfo`.
- **A signature is scaled down to fit, never enlarged** (`object-fit: scale-down`, was
  `contain`). A stored image smaller than its space is shown at its own pixel size,
  centered: a stray tap saved as a PNG of a few pixels stays a dot, and a short signature
  drawn on a desktop shows at the size it was drawn. A larger one (most signatures, and
  every one drawn on a phone, whose PNG has the device's pixel ratio) is scaled down as
  before.

## Why

The tile is a field: its size comes from the layout around it, not from the image it
shows, and nothing covers the signature it shows. A form's field fills the cell it is
given, as the bare tile fills its parent. A small stored image is shown at its size, so a
stray tap does not look like a signature.

## Migration

Nothing to do for an app whose signature cells give the field's FormControl the cell's
height (`"& > div": { height: "100%" }` on the cell): the field does that itself now, and
the rule can go.

Required for an app that places a form's signature field in a parent of definite height
and wants the field only as tall as its content (the default 100px tile in a taller
parent): wrap the field in an element without a height, otherwise the tile grows to fill
the parent.

```tsx
<Cell sx={{ height: 200 }}>
	<div>
		<FormField name={"signature"} />
	</div>
</Cell>
```

Required for a theme that styles the tile's slots in
`components.CcSignPad.styleOverrides`:

- Keep the root `display: flex` with its default row direction. This replaces the step of
  2026-11-20 ([The SignPad tile is a block](2026-11-20-sign-pad-tile-is-a-block.md)) to
  keep it a flex column: as a column, the info button no longer sits beside the
  signature.
- A position set on `signTextDiv` or `infoDiv` (e.g. `position: absolute` with an
  offset) takes them out of the row: the preview then runs under them again.
- A `width`, `height` or `objectFit` set on `signPreview` replaces the tile's own: keep
  `height: 100%` and `width: 100%`, or the preview no longer fits the tile.
