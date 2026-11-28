# A loading ActionButton hides its label under the spinner

- **Date:** 2026-11-28
- **Kind:** behavior
- **Scope:** `standalone/UIKit` (`ActionButton`), and the buttons that pass their props on to it:
  `FormPageSaveButton` and `BackActionButton`

## What changed

A contained ActionButton with `loading` (MUI's `Button` prop, which also disables the button)
hides its label and icon under MUI's centred spinner, as MUI's `Button` does. Before, the
label and icon stayed visible in the disabled label color (`background.paper`), and the
spinner was drawn over them.

The button keeps its accessible name from the hidden label, and the spinner is named by the
button. With `loadingPosition="start"` or `"end"` the label stays visible beside the spinner
in the disabled colors, as before and as on MUI's `Button`. The outlined and text variants
already hid their label.

## Why

ActionButton's disabled label color was more specific than MUI's rule that hides the label
while loading, so a loading ActionButton showed the spinner on top of its text.

## Migration

Nothing to do: a loading ActionButton now looks like MUI's loading `Button`.
