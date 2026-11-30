# ActionButton's outlined and text variants look like MUI's

- **Date:** 2026-11-28
- **Kind:** behavior
- **Scope:** `standalone/UIKit` (`ActionButton`), and the buttons that pass their props on to it:
  `FormPageSaveButton` and `BackActionButton`

## What changed

`<ActionButton variant="outlined">` and `<ActionButton variant="text">` look like MUI's
`Button` in that variant, in `palette.primary` or the palette color given in `color`:

| State    | Before                                                       | Now                                                                                         |
| -------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| at rest  | the contained button's primary fill and white label          | no fill; the label, and the outline at half opacity, in the palette color's `main`          |
| hover    | the contained button's hover fill                            | MUI's faint tint of the palette color's `main`; the outline in that `main`                  |
| disabled | filled with `palette.action.disabled`; outlined: white label | no fill, the label in `palette.action.disabled`, the outline in `action.disabledBackground` |

With a `color`, the resting and hover looks were already MUI's; only the disabled look changes.

A `variant` passed as `undefined` now gives the contained button, ActionButton's default.
Before, it gave MUI's default, the text variant, painted like a contained button.

The contained button, ActionButton's default, is unchanged.

## Why

ActionButton painted its own fill and label color on every variant, so the outlined and text
variants it accepts looked like the contained one, the outlined one with a border around the
fill.

## Migration

Nothing to do for an app that never passes `variant` to an ActionButton, `FormPageSaveButton`
or `BackActionButton`, and does not set it in `components.CcActionButton.defaultProps`.

Required for any app that passes `variant="outlined"` or `variant="text"` (directly or
through `defaultProps`) and relies on the filled look: those buttons lose their fill. Drop the
`variant` to keep the filled button.

An app whose `components.CcActionButton.styleOverrides.button` sets `border: "none"` or a
`backgroundColor` for every ActionButton applies them to outlined and text buttons too. To
use an outlined ActionButton under such a theme, scope those rules to the contained button:

```ts
CcActionButton: {
	styleOverrides: {
		button: {
			"&.MuiButton-contained": { border: "none" },
		},
	},
},
```
