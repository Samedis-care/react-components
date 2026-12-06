# With `mergeClassNameAndStyle`, the CC components join className and style with the theme's

- **Date:** 2026-12-07
- **Kind:** behavior
- **Scope:** every CC component with theme default props (`components.Cc<Name>.defaultProps`),
  only in a theme that sets `components.mergeClassNameAndStyle`

## What changed

The CC components resolve their theme default props as MUI's own components do. In a theme
that sets `components.mergeClassNameAndStyle: true`, a `className` or `style` passed to a CC
component is now joined with the `className` or `style` of its `defaultProps`, also in each
`slotProps` entry: the element gets the classes of both, and a style property that both set
takes the prop's value. Before, the prop replaced the theme's value, as it still does without
the flag.

```tsx
const theme = createTheme({
	components: {
		mergeClassNameAndStyle: true,
		CcPageTitle: { defaultProps: { className: "page-title", style: { marginTop: 8 } } },
	},
});

<PageTitle className={"device-title"} style={{ color: "red" }}>Devices</PageTitle>
// class "page-title device-title", style { marginTop: 8, color: "red" }
// before: class "device-title", style { color: "red" }
```

A component that frames its content in a GroupBox (HowToBox, FileUpload, ImageSelector,
MultiImage) gives the frame the `className` of `CcGroupBox`'s `defaultProps` in that theme
too, also when the component is given a `className`, as a GroupBox gets it.

Without `mergeClassNameAndStyle` (the default), nothing changes.

## Why

`mergeClassNameAndStyle` makes MUI's components join a prop's `className` and `style` with
the theme's. The CC components ignored it, so in the same theme a MUI component kept the
theme's class and a CC component lost it.

## Migration

Nothing to do for an app whose theme does not set `components.mergeClassNameAndStyle`.

An app whose theme sets it: a CC component given a `className`, `style` or `slotProps` entry
now also gets the theme's `className` and `style` for it. Where the theme's class or style
must not apply to such an element, override the property in the prop's `style`, or move the
class from the theme's `defaultProps` to the call sites that want it.
