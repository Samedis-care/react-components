# TextFieldWithHelp's info button keeps its click to itself, so ColorInput's picker stays closed

- **Date:** 2026-11-27
- **Kind:** behavior
- **Scope:** `standalone/UIKit` (TextFieldWithHelp), and the fields built on it that pass
  `openInfo` on: ColorInput, IntegerInputField, DecimalInputField, CurrencyInput

## What changed

A click on the info button that `openInfo` renders ("More information"), or Enter or Space
on it, calls `openInfo` and stops there, as a click on the touch Clear button already did:

- The click no longer reaches an `onClick` on the field or on its ancestors, nor a click
  listener on `document`.
- In ColorInput it no longer opens the color picker. Focus stays on the info button, so a
  dialog that `openInfo` opens gives focus back to the button when it closes.
- `openInfo` is called without arguments, as its type `() => void` says. It used to receive
  the click event.

## Why

In ColorInput the click went on to the field, whose click opens the picker: the help opened
on top of a second modal layer, the picker, and when the help closed, focus landed in the
picker instead of on the info button, so a second Escape was needed to get back to it
(WCAG 2.4.3 Focus Order).

## Migration

Nothing to do for an app whose `openInfo` only shows the information.

**Required for any app that handles the info button's click outside `openInfo`** (an
`onClick` on the field or on an ancestor that reacts to it, or an `openInfo` that reads the
click event): do that work in `openInfo` itself.

```tsx
<TextFieldWithHelp
	label={label}
	value={value}
	onChange={handleChange}
	openInfo={() => {
		trackHelpOpened(); // what the ancestor's onClick did for the info button
		showHelp();
	}}
/>
```
