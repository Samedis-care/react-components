# A theme's `CcFormDialog` content override reaches every FullFormDialog

- **Date:** 2026-12-07
- **Kind:** behavior, theme
- **Scope:** `backend-components/Form/FormDialog` (`FullFormDialog`, `FormDialogDefaultRenderer`, and custom renderers that render it); theme `components.CcFormDialog.styleOverrides.content`

## What changed

The content area of every FullFormDialog is the `content` slot of `CcFormDialog`. Before,
only the content of a dialog with `useCustomClasses` was: a theme's
`components.CcFormDialog.styleOverrides.content` styled those tall dialogs and did nothing for
the others.

`useCustomClasses` is a state of that slot now: the tall content also has the class
`CcFormDialog-tall`, and its height of 80vh is set under `"&.CcFormDialog-tall"`, which
outranks a `height` set directly in the `content` override.

Changing `useCustomClasses` on an open dialog keeps its content mounted. Before, the content
was mounted anew and lost its state.

## Why

`FormDialogClassKey` offers `content` as the slot of the dialog's content, and a theme that
sets it expects to style the content of its dialogs, not only of the tall ones.

## Migration

Required for any app whose theme sets `components.CcFormDialog.styleOverrides.content` and
whose dialogs without `useCustomClasses` should keep their look: move the override under
`"&.CcFormDialog-tall"`, so it styles the tall content only, as before. Without it, those
dialogs take the override too, e.g. its padding and its `display`.

```ts
CcFormDialog: {
	styleOverrides: {
		content: ({ theme }) => ({
			"&.CcFormDialog-tall": {
				display: "flex",
				flexDirection: "column",
				padding: theme.spacing(1),
			},
		}),
	},
},
```

An app whose override is meant for all its dialogs has nothing to do. Expect its dialogs
without `useCustomClasses` to change in screenshots: an override with `padding: 8px` replaces
MUI's 24px at the sides and 20px at the bottom (the top padding stays 16px, which is set under
four classes), and one with `display: flex` and `flexDirection: column` stretches a child
placed directly in the content, such as a lone button, to the full width, and stops the
margins of neighboring children from collapsing.

A theme that set the tall content's height with `height` in the `content` override sets it
under `"&.CcFormDialog-tall"` now.
