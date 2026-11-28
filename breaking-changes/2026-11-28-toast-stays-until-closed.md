# A toast stays until it is closed, unless it has a duration

- **Date:** 2026-11-28
- **Kind:** behavior
- **Scope:** `standalone/Toast` (also every toast shown through the Framework's `useToastContext`, the DataGrid's toast after a delete included)

## What changed

- A toast without an `autoHideDuration`, and without a duration for its severity in the
  theme's `autoHideDurations`, no longer closes by itself. It stays until the user closes
  it (its close button, or Escape wherever focus is), the app closes it, or the next
  toast shown through `useToastContext` replaces it. This is the default of MUI's
  Snackbar (`autoHideDuration: null`). Before, success and info toasts closed after 4 s
  and warning and error toasts after 6 s.
- A duration set with `autoHideDuration` or the theme's `autoHideDurations` closes the
  toast as before, the toast's own `autoHideDuration` winning over the theme's.
- The DataGrid's toast after a delete ("3 entries deleted") has no duration: it now stays
  until it is closed or replaced.

## Why

A toast is the last element of the page. A keyboard user reaches it only after every
other control, and a screen reader user reading the page gets to it last; a toast that
closed after 4 to 6 seconds was often gone by then, a long message mid-read, with no way
to read it again (WCAG 2.2.1 Timing Adjustable). MUI's Snackbar closes by itself only
when it is given a duration.

## Migration

- **Required for any app that wants its toasts to keep closing by themselves:** set the
  durations app-wide in the theme, or per toast with `autoHideDuration`. A severity left
  out of the theme's map stays until closed.

  ```ts
  createTheme({
  	components: {
  		CcToast: {
  			defaultProps: {
  				// the durations before this change; leave out the severities that
  				// should stay until closed
  				autoHideDurations: {
  					success: 4000,
  					info: 4000,
  					warning: 6000,
  					error: 6000,
  				},
  			},
  		},
  	},
  });
  ```

- Nothing to do for an app that keeps the new default. What to expect: a toast stays in
  its corner (on phones, across the top or bottom of the screen) until it is closed or the
  next toast replaces it. Toasts that pass their own `autoHideDuration` are unchanged.
- An app test that waits for a toast to close by itself (fake timers advanced by 4 s or
  6 s) now finds it still open: close it in the test, or give the toast a duration.
