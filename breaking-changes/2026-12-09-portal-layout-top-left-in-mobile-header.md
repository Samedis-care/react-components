# PortalLayout's `topLeft` is in the header in mobile view

- **Date:** 2026-12-09
- **Kind:** behavior
- **Scope:** `standalone/Portal/Layout` (`PortalLayout`, variant `"basic"`)

## What changed

In mobile view (below `collapseBreakpoint`, with `collapseMenu`, or while
`mobileViewCondition` matches), variant `"basic"` renders `topLeft` in the header: in
the AppBar's Toolbar, after the burger and 16px before `headerContent`. It is visible
while the drawer is closed, and also without `menuContent`. The header is rendered for
it also when `headerContent` is falsy.

The drawer no longer has a `topLeft` row: it starts with the menu, as in variant
`"no-top-left"`, and its close button, shown while it has keyboard focus, sits over the
first entry.

Before, `topLeft` was the first row of the drawer, 56px high: visible only while the
drawer was open, and without `menuContent` not rendered at all.

The `mobileTopLeft` slot of `CcPortalRenderLayout` is now the box around `topLeft` in
the header. It has no fixed height (the Toolbar grows with a taller `topLeft`) and a
16px end margin.

On desktop nothing changes: `topLeft` stays in its cell above the menu.

## Why

`topLeft` usually holds the app's name or logo. On a phone it was hidden behind the
burger, and lost entirely in a layout without a menu. In the header it stays on screen
on every page, next to the burger, as the desktop cell does.

## Migration

Required for any app that uses variant `"basic"`: in mobile view `topLeft` sits on the
AppBar (`primary` color by default) and inherits the AppBar's text color, as
`headerContent` does. Content that sets a color of its own for the page's background (a
dark text color, a link color, a logo image for a light background) can become
unreadable there. Use `color: "inherit"` for text and links (and `currentColor` in an
SVG logo), or switch an image logo in mobile view; `topLeft` is rendered inside the
layout, so it can read the view from the layout context:

```tsx
import { usePortalLayoutContext } from "components-care/dist/standalone/Portal/Layout";

const AppLogo = () => {
	const { mobile } = usePortalLayoutContext();
	// the AppBar's background in mobile view, the page's background on desktop
	return <img src={mobile ? logoOnAppBar : logo} alt={"MyApp"} height={32} />;
};

<PortalLayout variant={"basic"} topLeft={<AppLogo />} … />;
```

Required for any app whose theme styles `CcPortalRenderLayout`'s `mobileTopLeft` slot:
those `styleOverrides` now apply to the box in the header, not to a row of the drawer.
Adjust or remove them.

Apps that use variant `"no-top-left"`: nothing changes.
