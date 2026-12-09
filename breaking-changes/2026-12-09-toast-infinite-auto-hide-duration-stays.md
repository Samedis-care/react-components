# An autoHideDuration of Infinity keeps a toast until it is closed

- **Date:** 2026-12-09
- **Kind:** behavior
- **Scope:** `standalone/Toast` (also every toast shown through the Framework's `useToastContext`)

## What changed

A toast whose `autoHideDuration` is `Infinity`, `NaN` or above 2147483647 (about 24.8
days) now stays until it is closed, as with `null`. Before, it closed as soon as it
opened: a browser runs a timer longer than 2147483647 ms at once, and one of `NaN` ms
too. This holds wherever the duration comes from: the toast (or `showToast`), the theme's
`autoHideDurations` or the theme's `autoHideDuration`.

A theme variant of `CcToast` that matches on `autoHideDuration` sees `null` for such a
toast.

A duration of 0 or less still closes the toast at once.

## Why

`Infinity` is the natural way to say "never", and a toast that closes as it opens cannot
be read.

## Migration

Nothing required in app code. A toast with one of these durations, which closed at once
before, now stays until the user closes it (its close button, Escape) or the app does.
