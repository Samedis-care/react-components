# The default Back button follows a CSS-variables theme's color scheme

- **Date:** 2026-11-27
- **Kind:** behavior
- **Scope:** `backend-components/Form` (`BackActionButton`, `DefaultFormPageButtons`, `FlowEngineBackButton`)

## What changed

With CSS theme variables (`createTheme({ cssVariables: …, colorSchemes: { light: true, dark: true } })`),
an enabled `BackActionButton` without a `color` (the Back of `DefaultFormPage` and
`FlowEngineBackButton` included) takes the greys of the active color scheme: in the light
scheme `grey[300]` (#e0e0e0), `grey.A100` (#f5f5f5) under a pointer, with dark text; in the
dark scheme `grey[800]` (#424242), `grey[700]` (#616161) under a pointer, with white text.

Before, every scheme had the greys of the theme's default scheme, so in the dark scheme of a
light-first theme Back stayed light grey with dark text on the dark page. A theme without CSS
variables is unchanged: the light palette gets the light greys, a dark palette the dark ones.

The dark scheme's greys sit under that scheme's selector (`theme.applyStyles("dark", …)`),
which adds no specificity for a media query, class or data-attribute selector, so a theme that
restyles the button with `&.${BackButtonDefaultColorClass}:not(.Mui-disabled)` in
`components.CcDefaultFormPageButtons.styleOverrides.backButton` keeps its colors in every
scheme.

## Why

With CSS theme variables, `theme.palette` stays the default scheme's palette while another
scheme is active, and the greys were picked from `theme.palette.mode`.

## Migration

Nothing to do. An app with CSS theme variables and a dark scheme sees the dark Back there.
