# ScrollableSchedule's inline action has the header bar's text color

- **Date:** 2026-11-28
- **Kind:** behavior
- **Scope:** `standalone/Schedule` (ScrollableSchedule, a single action in the header bar)

## What changed

When ScrollableSchedule has a single action and no filter, the action's button in the header
bar is a text Button with `color="inherit"`, as in MUI's AppBar examples: its text has the
header bar's text color, as the date beside it does. With MUI's palettes that is
`primary.contrastText` on `primary.main` (white on blue in the light palette, 4.6:1; dark text
on light blue in the dark one), or the color a theme gives the bar through its `today` slot.
Its hover background is MUI's for an inherit-colored text button, a light tint of
`text.primary`.

Before, the button was in Button's default `primary` color, or the color a theme sets in
`MuiButton.defaultProps.color`. That theme default no longer reaches the inline action. The
actions in the settings popup (two or more filters and actions) are unchanged: primary text
buttons on the popup's paper.

## Why

The header bar's background is `primary.main`, so a primary text button on it had the bar's
own color: 1:1, invisible except for its hover and focus backgrounds, in the light and in the
dark palette (WCAG 1.4.3 Contrast (Minimum) asks for 4.5:1).

## Migration

Nothing is required. Expect the action's label in white (or in the bar's text color) in
screenshots of a ScrollableSchedule with a single action.

- To change the action's color together with the date, change the header bar's `color` (the
  `today` slot of `CcScrollableSchedule`, in the theme or through `classes.today`).
- A rule of an app's own that gave the inline action the bar's text color, to make up for the
  old color, is no longer needed and can be removed.
