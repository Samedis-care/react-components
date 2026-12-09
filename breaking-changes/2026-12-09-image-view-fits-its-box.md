# An image field's read-only view shows the picture in a box of at least 100px

- **Date:** 2026-12-09
- **Kind:** behavior, theme
- **Scope:** the form renderer of `TypeImage` (`ModelDataTypeImageRenderer`) with a
  visibility that is not editable: its read-only view (e.g. `ModelVisibilityView`) and
  its grid cells (`ModelVisibilityGridView`)

## What changed

- **The read-only view is full width and fills a parent of definite height.** Its MUI
  FormControl is full width and `height: 100%`: in a parent of definite height the
  picture's box takes what the label leaves, at least 100px; in a parent without a height
  the box is 100px tall. Before, the FormControl was as tall as its label and the picture,
  and the picture was limited only by the column's width: a portrait photo (3000x4000)
  showed 600x800 in a 600px column, also in a parent of 160px.
- **The picture is scaled down to fit its box**, keeping its aspect ratio, and never
  enlarged: a picture smaller than its box shows at its own pixel size. It sits in the
  box's top start corner, below the label. The placeholder is shown the same way.
- **Grid cells look as before:** the picture is scaled down into the cell's content box,
  at the cell's start.
- **The parts are styled through the theme name `CcRendererImage`**
  (`RendererImageClassKey`): `root` (the read-only view), `box` (the picture's box in the
  read-only view), `image` (the picture in the read-only view) and `cellImage` (the
  picture in a grid cell). Before, the picture had an inline style that a theme could not
  change.
- A field without a picture and without a placeholder still shows "No image present"
  (`backend-integration.model.types.renderers.image.not-set`), in the read-only view
  below the label as before.

## Why

The picture's pixel size says nothing about the space the field has: a photo from a
phone camera is thousands of pixels tall. The layout around the field decides its size,
as it does for the editable field's frame, and the picture is scaled into it.

## Migration

Nothing to do for an app that shows image fields only as editable fields (an editable
visibility, also with `readOnly`) and in grid cells.

Required for an app that shows an image field's read-only view in a parent without a
height and wants the picture larger than 100px: give the field's parent a height, or
give the box another size in the theme, e.g. a minimum height or an aspect ratio. The
picture is scaled down into it, never enlarged beyond its pixel size.

```ts
createTheme({
	components: {
		CcRendererImage: {
			styleOverrides: {
				box: { minHeight: 240 },
			},
		},
	},
});
```

Required for an app that places a read-only image field in a parent of definite height
and wants the field only as tall as its content: wrap the field in an element without a
height, otherwise the field fills the parent.
