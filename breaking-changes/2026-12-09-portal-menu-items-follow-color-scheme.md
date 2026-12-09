# Portal menu entries follow a CSS-variables theme's color scheme

- **Date:** 2026-12-09
- **Kind:** behavior
- **Scope:** `standalone/Portal` (`MaterialMenuItem`, `JumboReactLightMenuItem`, `JumboReactDarkMenuItem`)

## What changed

With CSS theme variables (`createTheme({ cssVariables: …, colorSchemes: { light: true, dark: true } })`),
the menu entries take their colors from the active color scheme:

- the keyboard focus ring of all three renderers: the scheme's `primary.main`;
- the active entry of the two Jumbo renderers: a pill in the scheme's `primary.main`,
  with its text, dot and focus ring in the scheme's `primary.contrastText`;
- the hover text of `JumboReactLightMenuItem`: the scheme's `primary.main`.

Before, every scheme had the colors of the theme's default scheme, so in the dark scheme of
a light-first theme the active Jumbo entry stayed a `#1976d2` pill with white text, and the
focus rings stayed `#1976d2` on the dark menu.

The text, dot and focus ring on the active Jumbo entry's pill are now the theme's
`palette.primary.contrastText`, as on MUI's contained buttons, instead of a contrast color
computed from `primary.main`. Both are the same unless the theme sets
`palette.primary.contrastText` itself; such a theme now gets its own color on the pill, with
or without CSS variables.

## Why

With CSS theme variables, `theme.palette` stays the default scheme's palette while another
scheme is active; only the variables (`theme.vars.palette`) follow the scheme.

## Migration

Nothing to do. A theme that sets `palette.primary.contrastText` sees it on the active Jumbo
entry; keep it at least 4.5:1 against `primary.main`.
