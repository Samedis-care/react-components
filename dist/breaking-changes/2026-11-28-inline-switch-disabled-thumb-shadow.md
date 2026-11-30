# A disabled InlineSwitch's thumb has the shadow of MUI's Switch thumb

- **Date:** 2026-11-28
- **Kind:** behavior
- **Scope:** `standalone/InlineSwitch`, and so the switch of the selectors (`displaySwitch`)

## What changed

While the switch is `disabled`, its thumb, off and on, has the shadow of MUI's `Switch`
thumb: the theme's `shadows[1]`, read through `theme.vars` with a theme of CSS variables.
An enabled thumb stays flat, without a shadow.

## Why

A disabled thumb has the pale colors of MUI's disabled `Switch` (`grey[100]` off in the
light palette). MUI's `Switch` outlines that thumb with its shadow; without it, the off thumb
had 1.09:1 against a white page on the faded track, so a disabled switch hardly showed
where its thumb was, and so whether it was off or on. The disabled thumb now looks like
the thumb of MUI's disabled `Switch`.

## Migration

Nothing to do; expect the shadow under a disabled switch's thumb in screenshots. A theme
that wants the flat thumb back sets it in `CcInlineSwitch` `styleOverrides.switch`:
`switch: { "& .MuiSwitch-switchBase.Mui-disabled .MuiSwitch-thumb": { boxShadow: "none" } }`.
