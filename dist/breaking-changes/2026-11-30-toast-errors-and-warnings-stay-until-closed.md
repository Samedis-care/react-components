# Error and warning toasts stay until they are closed

- **Date:** 2026-11-30
- **Kind:** behavior
- **Scope:** `standalone/Toast` (also every toast shown through the Framework's `useToastContext`)

## What changed

- An error or warning toast without an `autoHideDuration`, and without a duration for
  its severity in the theme's `autoHideDurations`, no longer closes by itself. It stays
  until the user closes it (its close button, or Escape wherever focus is), the app
  closes it, or the next toast shown through `useToastContext` replaces it. This is the
  default of MUI's Snackbar (`autoHideDuration: null`). Before, it closed after 6 s.
- Success and info toasts still close by themselves after 4 s by default, the DataGrid's
  toast after a delete ("3 entries deleted") included.
- A duration set with `autoHideDuration` or the theme's `autoHideDurations` works as
  before: the toast's own wins over the theme's, the theme's over the default, and
  `null` in either keeps the toast until it is closed. As before, the timer waits while
  the pointer is over the toast or focus is in it, and then runs for half the duration.

## Why

A toast is the last element of the page. A keyboard user reaches it only after every
other control, and a screen reader user reading the page gets to it last; an error or a
warning that closed after 6 s was often gone by then, a long message mid-read, with no
way to read it again (WCAG 2.2.1 Timing Adjustable). Success and info toasts confirm
what the user just did, and screen readers announce them as they show.

## Migration

- **Required for any app that wants error or warning toasts to keep closing by
  themselves:** set their durations app-wide in the theme, or per toast with
  `autoHideDuration`.

  ```ts
  createTheme({
  	components: {
  		CcToast: {
  			defaultProps: {
  				// the durations before this change
  				autoHideDurations: { warning: 6000, error: 6000 },
  			},
  		},
  	},
  });
  ```

- **Any app that passes its own `autoHideDuration` to error or warning toasts:** those
  toasts keep closing after that duration. Drop the duration (or pass `null`) so that
  they stay until closed as well; a short duration on a long message is what makes it
  unreadable.
- Nothing to do for an app that keeps the new default. What to expect: an error or
  warning toast stays in its corner (on phones, across the top or bottom of the screen)
  until it is closed or the next toast replaces it.
- An app test that waits for an error or warning toast to close by itself (fake timers
  advanced by 6 s) now finds it still open: close it in the test, or give the toast a
  duration.
