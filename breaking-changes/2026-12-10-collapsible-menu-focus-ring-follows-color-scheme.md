# CollapsibleMenu's collapse button focus ring follows a CSS-variables theme's color scheme

- **Date:** 2026-12-10
- **Kind:** behavior
- **Scope:** `standalone/Portal` (`CollapsibleMenu`)

## What changed

With CSS theme variables (`createTheme({ cssVariables: …, colorSchemes: { light: true, dark: true } })`),
the keyboard focus ring of CollapsibleMenu's "Collapse menu" / "Expand menu" button is the
active color scheme's `primary.main`, as the menu entries' rings are.

Before, every scheme had the ring of the theme's default scheme, so in the dark scheme of a
light-first theme it stayed `#1976d2` on the dark menu. A theme without CSS variables is
unchanged.

## Why

With CSS theme variables, `theme.palette` stays the default scheme's palette while another
scheme is active; only the variables (`theme.vars.palette`) follow the scheme.

## Migration

Nothing to do.
