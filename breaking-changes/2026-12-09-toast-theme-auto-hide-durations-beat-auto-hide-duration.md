# A theme's autoHideDurations win over the theme's autoHideDuration

- **Date:** 2026-12-09
- **Kind:** behavior
- **Scope:** `standalone/Toast` (also every toast shown through the Framework's `useToastContext`)

## What changed

A theme that sets both `autoHideDuration` and `autoHideDurations` in
`components.CcToast.defaultProps` now has its `autoHideDurations` take effect. A toast of a
severity the map names gets the map's duration, `null` (stays until closed) included; the
severities the map leaves out get the theme's `autoHideDuration`. Before, the theme's
`autoHideDuration` applied to every severity and its `autoHideDurations` were ignored: with
`{ autoHideDuration: 150, autoHideDurations: { error: null } }`, error toasts closed after
150 ms instead of staying until closed.

A toast's duration is now, from first to last:

1. the `autoHideDuration` passed to the toast (or to `showToast`), `null` included,
2. `autoHideDurations[severity]`,
3. the theme's `autoHideDuration`,
4. the severity's default: 4000 for success and info, `null` for warning and error.

## Why

The per-severity value is the more specific setting: a theme names a severity in
`autoHideDurations` to give its toasts a duration other than the rest.

## Migration

Nothing to do for an app whose theme sets only one of the two, or neither.

Required for any app whose theme sets both `autoHideDuration` and `autoHideDurations` for
`CcToast`: the durations in `autoHideDurations` now apply to the severities they name.
Remove a severity from the map whose toasts should keep the theme's `autoHideDuration`:

```ts
createTheme({
	components: {
		CcToast: {
			defaultProps: {
				autoHideDuration: 5000,
				// error toasts stay until closed; the other severities close after 5 s
				autoHideDurations: { error: null },
			},
		},
	},
});
```
