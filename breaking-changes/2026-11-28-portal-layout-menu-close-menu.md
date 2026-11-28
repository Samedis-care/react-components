# The theme's `CcPortalLayoutMenu` defaultProps take `closeMenu` instead of `toggleMenu`

- **Date:** 2026-11-28
- **Kind:** type
- **Scope:** `standalone/Portal/Layout` (the menu part of PortalLayout, `CcPortalLayoutMenu`)

## What changed

The props of PortalLayout's menu part, which `components.CcPortalLayoutMenu.defaultProps`
in the theme is typed with, have `closeMenu` instead of `toggleMenu`. The drawer's
`onClose` (Escape, a click on the backdrop) and Escape pressed in the menu now call
`closeMenu`, which only ever closes the drawer. Before, they toggled it, so a double click
or double tap on the backdrop closed the drawer and opened it again.

## Why

Neither key ever took effect from a theme: PortalLayout always passes its own callback,
which overrides the theme's default. The key follows the callback PortalLayout passes.

## Migration

**Required for** a theme that sets `toggleMenu` in `components.CcPortalLayoutMenu.defaultProps`:
drop it. TypeScript reports it. It did nothing, so nothing changes at runtime.

Nothing to do otherwise.
