# A signature field's read-only view and grid cells scale the signature to fit

- **Date:** 2026-12-02
- **Kind:** behavior
- **Scope:** the form renderer of `TypeSignature` (`ModelDataTypeSignatureRenderer`) with
  a visibility that is not editable: its read-only view (e.g. `ModelVisibilityView`) and
  its grid cells (`ModelVisibilityGridView`)

## What changed

- **The read-only view takes the place of the editable field.** Its MUI FormControl is
  full width and `height: 100%`, as the editable field's: in a parent of definite height
  the signature's box takes what the label leaves, at least 100px; in a parent without a
  height the box is 100px tall. Before, the FormControl was as wide and as tall as its
  label and the stored image: a portrait signature (450x900, as a phone saves it) made
  the field 923px tall, also in a 160px cell.
- **The signature is scaled down to fit its box**, keeping its aspect ratio, and never
  enlarged: an image smaller than its box shows at its own pixel size. It sits in the
  box's top start corner, below the label. Before, it was drawn at its pixel size.
- **In a grid cell the box is the cell.** The signature is scaled down into the cell's
  content box, so the whole signature shows in the row. Before, it was drawn at its pixel
  size and the cell clipped it, showing only its top left corner.
- An unsigned field still shows "Not set"
  (`backend-integration.model.types.renderers.signature.not-set`), in the read-only view
  below the label as before.

## Why

The stored PNG's pixel size depends on the device it was signed on (its CSS size times
the device pixel ratio), so it says nothing about the space the field has. The layout
around the field decides its size, as it does for the editable field's tile, and the
signature is scaled into it.

## Migration

Nothing to do for an app whose read-only signatures sit in a parent without a height:
they are 100px tall now, at most as wide as the field.

Required for an app that places a read-only signature field in a parent of definite
height and wants the field only as tall as its content: wrap the field in an element
without a height, otherwise the field fills the parent.

```tsx
<Cell sx={{ height: 400 }}>
	<div>
		<FormField name={"signature"} />
	</div>
</Cell>
```

Required for an app that shows a read-only signature larger than 100px (e.g. a page to
print): give the field's parent that height; the signature is scaled down into it, never
enlarged beyond its pixel size.
