# The Jumbo menu entries show their own hover look

- **Date:** 2026-11-28
- **Kind:** behavior
- **Scope:** `standalone/Portal` (`JumboReactLightMenuItem`, `JumboReactDarkMenuItem`)

## What changed

Under a pointer, the entries of `JumboReactLightMenuItem` and `JumboReactDarkMenuItem` show
the renderer's own hover look instead of MUI's default hover tint (4% black):

- `JumboReactLightMenuItem`: an entry's text turns `primary.main`, without a background. A
  group (an expandable entry) keeps its look.
- `JumboReactDarkMenuItem`: an entry's text turns white on `#1d1d1d`. A group's text turns
  white, without a background.
- The active entry keeps its primary pill and contrast text under the pointer, in both.

As with MUI's own hover, the look applies only on devices with a pointer that can hover
(`@media (hover: hover)`): after a tap on a touch screen the entry looks as it does at rest.

## Why

The hover rules targeted `.MuiListItemButton-button` below the entry, a class MUI no longer
renders, so they never applied.

## Migration

Nothing to do for most apps. Expect the new hover look in screenshots taken with the
pointer on a Jumbo entry.

Required for any app whose theme restyles the hover of these entries with a `"&:hover"`
rule in `components.CcMenuItemJumboReactLight.styleOverrides.root` or
`components.CcMenuItemJumboReactDark.styleOverrides.root`: the theme's rule still wins on a
plain entry, but on a group and on the active entry the library's rules (`&.Cc-expandable`
and `&.Mui-active` inside `&:hover`) are more specific and now win. To keep the theme's
look there, repeat it for those classes:

```ts
createTheme({
	components: {
		CcMenuItemJumboReactDark: {
			styleOverrides: {
				root: {
					"&:hover": {
						backgroundColor: "#333",
						"&.Cc-expandable": { backgroundColor: "#333" }, // new
					},
				},
			},
		},
	},
});
```
