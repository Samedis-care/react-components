# ScrollableSchedule's header buttons draw a focus ring

- **Date:** 2026-12-07
- **Kind:** behavior
- **Scope:** `standalone/Schedule` (ScrollableSchedule: the header bar's date button, gear
  and inline action, and the actions in its settings popup)

## What changed

While a button of ScrollableSchedule's header bar has keyboard focus (MUI's
`Mui-focusVisible`), that is the date button, the gear or a single inline action, it draws a
2px solid outline in the bar's text color, inside the button. With MUI's palettes that is
`primary.contrastText` on `primary.main`, or the text color a theme gives the bar through its
`today` slot. The bar draws this ring also when the theme sets MUI's `focusVisible` option.
MUI's pulsating focus ripple stays, and a mouse click shows no ring.

The date button and the gear are buttons with `color="inherit"`, as the inline action
already is: they take the bar's text color. The date's hover background is now MUI's for an
inherit-colored text button, a light tint of `text.primary`; before, it was `primary.main`
at 4 %, which did not show on the bar. The gear's ripple is in the bar's text color too. The
gear icon keeps its own color (the `filterSettingsBtn` slot).

The actions in the settings popup draw the library's usual focus ring: a 2px solid outline
in `palette.primary.main`, 2px outside the button, or MUI's ring when the theme sets
`focusVisible`.

## Why

MUI's focus ripple was the only sign of keyboard focus: white at 30 % on the primary bar
(1.65:1), and on the gear its dark icon button color (1.33:1). Forced colors (Windows High
Contrast) do not draw it, so there no button of the header showed focus (WCAG 2.4.7, 1.4.11).
The bar's text color contrasts with the bar also when a theme restyles it, where a ring in
the primary color would have the default bar's own color. The ring is inside the button
because the date button is flush with the bar's edges: outside, it would be drawn on the page
and covered by the list below.

## Migration

Nothing is required. Expect the ring in screenshots of a header button that has keyboard
focus, and the new hover tint on the date button.

- To restyle the ring, override `"& .Mui-focusVisible"` in the `today` slot of
  `CcScrollableSchedule` (`theme.components.CcScrollableSchedule.styleOverrides.today`).
- A color a theme sets in `MuiButton.defaultProps.color` or `MuiIconButton.defaultProps.color`
  no longer reaches the date button and the gear. Change the bar's `color` (the `today` slot)
  instead: the date, and the gear's ring and ripple, follow it. The gear icon's color is its
  `filterSettingsBtn` slot.
