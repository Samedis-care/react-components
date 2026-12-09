# The Jumbo menu entries take their text and icon colors from the palette

- **Date:** 2026-12-09
- **Kind:** behavior
- **Scope:** `standalone/Portal` (`JumboReactDarkMenuItem`, `JumboReactLightMenuItem`)

## What changed

`JumboReactDarkMenuItem` takes its colors from the theme's palette:

- an inactive entry or group is `palette.text.secondary` (before: a fixed `#a1a1a1`);
- under the pointer an entry is `palette.text.primary` on `palette.action.hover` (before:
  white on `#1d1d1d`), a group `palette.text.primary` without a background (before: white).

On a dark palette this is the look it had on a dark menu: light gray entries that turn white
under the pointer. On a light palette the entries are dark gray, readable on a light menu
such as the default one of `PortalLayout`.

In `JumboReactLightMenuItem` the icon has the color of the entry's title, as in
`JumboReactDarkMenuItem`: `palette.text.primary` at rest (before: the lighter
`palette.action.active`), `palette.primary.contrastText` on the active entry's pill and
`palette.primary.main` under the pointer (before: `palette.action.active` in both). The icon
column is a new theme slot, `components.CcMenuItemJumboReactLight.styleOverrides.icon`.

## Why

`JumboReactDarkMenuItem` needed a dark menu that it had no way to get: on a light menu its
entries had 2.58:1 contrast, below the 4.5:1 that WCAG asks of text, and a group under the
pointer was white on white. The icon of `JumboReactLightMenuItem` stayed gray on the active
entry's pill (2.65:1 on the default primary) and when its title turned primary under the
pointer.

## Migration

Required for any app that renders `JumboReactDarkMenuItem` on a dark menu background with a
light palette (a dark menu set through `components.CcPortalLayoutMenu.styleOverrides`, `sx`
or its own CSS): its entries now are dark gray on the dark menu. Give the menu content a dark
palette, for example with the app's primary color:

```tsx
const darkMenuTheme = createTheme({
	palette: { mode: "dark", primary: { main: appTheme.palette.primary.main } },
});

<PortalLayout
	// …
	menuContent={
		<ThemeProvider theme={darkMenuTheme}>
			<RoutedMenu definition={menu} menuItem={JumboReactDarkMenuItem} />
		</ThemeProvider>
	}
/>;
```

With a CSS-variables theme whose dark color scheme is switched by a class or a data
attribute (`colorSchemeSelector: "class"` or `"data"`), the menu can use that scheme instead:
put the dark scheme's class or attribute on an element around the entries, e.g.
`<div className="dark">` with `colorSchemeSelector: "class"`.

Nothing to do for other apps. Expect slightly lighter gray entries in screenshots of a
`JumboReactDarkMenuItem` menu on a dark palette, and darker icons in a
`JumboReactLightMenuItem` menu.
