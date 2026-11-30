# The badges of a Matrix aggregate row are darkened until their text reaches 4.5:1

- **Date:** 2026-11-28
- **Kind:** behavior
- **Scope:** `standalone/Matrix` (the badges of `MatrixGrid`'s `extraRows`)

## What changed

A badge of an aggregate row (`MatrixExtraRow.badges`) keeps its fill, `palette.warning.main`,
only if its text (`palette.warning.contrastText`, unchanged) has at least 4.5:1 on it.
Otherwise the fill is darkened (behind dark text: lightened) by the smallest amount that
reaches 4.5:1, in the same hue:

| Palette                                          | Fill before         | Fill now                    |
| ------------------------------------------------ | ------------------- | --------------------------- |
| MUI default, light                               | `#ed6c02` (3.11:1)  | `rgb(193, 88, 1)` (4.50:1)  |
| a yellow `warning.main` such as `#FFCF00`, light | dark text, 11.6:1   | unchanged                   |
| MUI default, dark                                | dark text, 9.2:1    | unchanged                   |

Each aggregate row sets the fill as the custom property `matrixVars.badgeBackground`
(`--cc-matrix-badge-bg`), which the badge reads. A palette color that cannot be measured
(a CSS variable, a keyword) is used as it is.

## Why

The badge's text is 0.72rem bold, normal-size text, which needs a contrast of at least
4.5:1 (WCAG 1.4.3). MUI picks `warning.contrastText` against 3:1, so in MUI's default
light palette the white count on the orange badge had 3.11:1. The badge is all an
aggregate cell shows.

## Migration

Nothing to do. Expect darker orange badges in screenshots of apps that keep MUI's default
`warning` color. To give the badges another fill, set it in the theme
(`components.CcMatrixGrid.styleOverrides.badge`); a fill set there is not adjusted.
