# MaterialMenuItem applies typographyProps to its title

- **Date:** 2026-11-28
- **Kind:** behavior
- **Scope:** `standalone/Portal` (`MaterialMenuItem`, theme slot `CcMenuItemMaterial`)

## What changed

`MaterialMenuItem` declared `typographyProps`, also settable through
`components.CcMenuItemMaterial.defaultProps`, but never used it: the title always had
ListItemText's default look (`body1`, `body2` in a dense List). The prop now goes to the
title's Typography (ListItemText's `primary` slot), as it does in
`JumboReactLightMenuItem` and `JumboReactDarkMenuItem`. A `typographyProps` prop replaces
the theme's `defaultProps` value as a whole.

The title stays a `<span>` whatever the `variant`, so a heading variant such as `h6`
styles the title without making the entry a heading. Set `component` in
`typographyProps` to render another element. Without `typographyProps` nothing changes.

## Why

The prop was in the public type and in the theme's `defaultProps` type and silently did
nothing.

## Migration

Required for any app that passes `typographyProps` to `MaterialMenuItem` or sets it in
`components.CcMenuItemMaterial.defaultProps`: the menu titles now take that look (variant,
color, weight and so on). Remove the setting to keep the default look:

```tsx
// before: ignored, the titles looked like ListItemText's default
<MaterialMenuItem {...props} typographyProps={{ variant: "h6" }} />
// now: the titles are h6-sized; drop typographyProps for the default look
<MaterialMenuItem {...props} />
```

Apps that set neither have nothing to do.
