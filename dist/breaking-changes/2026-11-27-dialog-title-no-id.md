# DialogTitle takes no `id`: the Dialog's `aria-labelledby` sets the heading's id

- **Date:** 2026-11-27
- **Kind:** type
- **Scope:** `non-standalone/Dialog/DialogTitle` (`DialogTitle`, `DialogTitleProps`, the theme's `CcDialogTitle.defaultProps`)

## What changed

`DialogTitleProps` has no `id` any more. Passing `id` to `DialogTitle`, or setting it in
`CcDialogTitle.defaultProps`, no longer compiles (TS2322, "Property 'id' does not exist").
An `id` passed anyway, from JavaScript or a spread of untyped props, is ignored.

The heading (the `h2` that holds the title) always has the id that MUI's `Dialog` points
`aria-labelledby` at. To choose that id, pass it as `aria-labelledby` to the `Dialog`, as
with MUI's own `DialogTitle`.

## Why

`id` replaced the heading's id without changing the `Dialog`'s `aria-labelledby`, which then
pointed at an element that did not exist: the dialog had no name, and screen readers announced
only "dialog" (WCAG 4.1.2 Name, Role, Value). The `Dialog`'s `aria-labelledby` already sets
the heading's id, so the dialog and its heading can no longer disagree.

## Migration

**Required for any app that passes `id` to `DialogTitle`:** the app no longer compiles until
the `id` moves to the `Dialog` as `aria-labelledby`. The heading gets that id, so anything
that refers to the title by its id keeps working, and the dialog is named by its title.

```tsx
// before
<Dialog open={open} aria-labelledby="device-dialog-title">
	<DialogTitle id="device-dialog-title" onClose={close}>
		{t("device.dialog.title")}
	</DialogTitle>
</Dialog>

// after
<Dialog open={open} aria-labelledby="device-dialog-title">
	<DialogTitle onClose={close}>{t("device.dialog.title")}</DialogTitle>
</Dialog>
```

**Required for any app whose theme sets `id` in `CcDialogTitle.defaultProps`:** remove it.
It gave every dialog's heading the same id; each `Dialog` now gives its heading its own.
