# PortalLayout's mobile view has a header with the burger also without `headerContent`

- **Date:** 2026-11-28
- **Kind:** behavior
- **Scope:** `standalone/Portal/Layout` (`PortalLayout`)

## What changed

In mobile view (below `collapseBreakpoint`, with `collapseMenu`, or while
`mobileViewCondition` matches) with a `menuContent`, PortalLayout renders its header
also when `headerContent` is falsy (`null`, `undefined`, `false`, `""`): an MUI AppBar
holding only the burger button that opens the menu drawer. `customClasses.header`
applies to it as to any header, and `headerId` is on the element around it.

Before, a falsy `headerContent` rendered no header, so there was no burger: on a phone
the menu could only be opened by a component inside the layout calling
`usePortalLayoutContext().setMenuOpen(true)`.

On desktop, and in mobile view without `menuContent`, a falsy `headerContent` still
renders no header.

## Why

The burger is the layout's control that opens the menu drawer. Without it, a user of a
layout without a title bar had no way to reach the menu in mobile view.

## Migration

Required for any app that passes a falsy `headerContent` together with `menuContent`
and opens the drawer with a button of its own: in mobile view the layout now shows its
burger in an AppBar (the height of MUI's Toolbar, 56px on a phone) above the content.
Remove the app's own button, or the page has two buttons that open the menu:

```tsx
// remove: the layout's header now holds the burger
const OpenMenuButton = () => {
	const { mobile, setMenuOpen } = usePortalLayoutContext();
	if (!mobile) return null;
	return (
		<IconButton aria-label={"Menu"} onClick={() => setMenuOpen(true)}>
			<MenuIcon />
		</IconButton>
	);
};
```

Other apps that pass a falsy `headerContent` with `menuContent`: nothing to do, but
expect the new bar at the top of mobile views in screenshots.

Apps that pass a `headerContent`: nothing changes.
