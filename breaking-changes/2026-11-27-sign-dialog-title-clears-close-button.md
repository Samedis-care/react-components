# The sign dialog's title wraps before the close button, and the sign area gives way to a long title

- **Date:** 2026-11-27
- **Kind:** behavior
- **Scope:** `non-standalone/Dialog/SignPadDialog` (`SignDialog`), and so the dialog of
  `non-standalone/SignaturePad` and of the form renderer of `TypeSignature`

## What changed

- The title (slot `dialogTitle`) keeps the close button's width free at its end: its right
  padding is `theme.spacing(2)` plus 48px, and a word longer than its line breaks
  (`overflow-wrap: anywhere`). A title that ran under the close button now wraps onto one
  more line; at 320px wide "Sign here (Alice Müller)" takes two lines.
- The sign area (slot `signDiv`) is 300px tall, or, when the title and the buttons leave
  less height in the dialog, that height, down to 100px; only below that does the dialog
  scroll. It used to be `min(100vh - 192px, 300px)` tall whatever the title's height, so a
  title of several lines made the dialog scroll on a phone.
- The canvas bitmap follows every resize of the sign area, e.g. when the signer name
  changes while the dialog is open. It used to follow window resizes only.

## Why

The close button lies over the end of the title row, so a title that reached it ran under
it and was partly covered (WCAG 1.4.10 Reflow). On a phone a dialog that scrolls is hard to
scroll: touch moves on the canvas draw instead.

## Migration

Required for any app whose theme sets `padding` in
`components.CcSignPadDialog.styleOverrides.dialogTitle`: that padding replaces the room
kept for the close button, and the title runs under the button again. Set the right
padding after it:

```ts
CcSignPadDialog: {
	styleOverrides: {
		dialogTitle: ({ theme }) => ({
			padding: theme.spacing(1, 2), // the app's padding
			paddingRight: `calc(${theme.spacing(2)} + 48px)`,
		}),
	},
},
```

Other apps: nothing to do. Expect the title on more lines and a shorter sign area in
screenshots of the dialog on phones.
