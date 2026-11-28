# ColorInput's picker reports the alpha it shows, as `#rrggbbaa`

- **Date:** 2026-11-28
- **Kind:** behavior, type
- **Scope:** `standalone/UIKit` (ColorInput), and through it every model field of the
  color type (`ModelDataTypeColorRendererCC`)

## What changed

The color picker offers an alpha slider and an alpha field ("A" in its rgb view). A color
picked there with an alpha below 1 is now reported with that alpha, as lowercase
`#rrggbbaa`, and the picker stays on it:

- Opaque colors are still reported as lowercase `#rrggbb`.
- A value that has an alpha of its own (`#33669980`, `#3698`, `rgba(51, 102, 153, 0.5)`)
  keeps it when the color is changed in the picker, e.g. on the hue slider.
- The picker shows and reports an alpha in hundredths, its step: `#33669980` opens it on
  0.5, and `#336699cd` is reported as `#336699cc` after a change in the picker.
- Black at alpha 0 is reported as `#00000000`, no longer as `transparent`.

New prop `disableAlpha` (default `false`): hides the picker's alpha slider and field. The
picker then reports `#rrggbb`, except for a value that has an alpha of its own, which it
keeps. A model field passes it through its renderer:
`new ModelDataTypeColorRendererCC({ disableAlpha: true })`.

## Why

The picker reported every color without its alpha, and jumped back to opaque, so a
translucent color could not be picked, although the picker offered it. A stored
translucent color lost its alpha on the first change in the picker. `#rrggbbaa` is one of
the formats a model's color field accepts and MUI's palette reads.

## Migration

Nothing to do for an app that passes the reported color on as it is: MUI's palette and
color functions and CSS read `#rrggbbaa`.

**Required for any app that reads the parts of a reported color itself and expects six
hex digits** (e.g. `parseInt(color.slice(5, 7), 16)` for blue), or that compares it with
`transparent`: read the optional alpha digits too, and treat `#00000000` as transparent.

**Required for any app whose color fields must be opaque**, such as theme colors that
must not let the page show through: pass `disableAlpha`, and refuse a typed alpha with
`error` and `helperText` (in a model, with `validate`), since ColorInput checks no text.

```tsx
<ColorInput label={label} value={color} onChange={setColor} disableAlpha />

// in a model (`hasAlpha` stands for the app's own check)
primary_color: {
	type: new ModelDataTypeColorRendererCC({ disableAlpha: true }),
	validate: (value: string | null) =>
		value && hasAlpha(value) ? t("opaque-color-only") : null,
	// …
},
```
