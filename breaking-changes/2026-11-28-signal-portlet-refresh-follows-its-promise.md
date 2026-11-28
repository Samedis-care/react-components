# SignalPortlet's Refresh button follows the promise of its onRefresh

- **Date:** 2026-11-28
- **Kind:** behavior, type
- **Scope:** `standalone/SignalPortlet` (prop `onRefresh`, slot `refreshIconButton`)

## What changed

`onRefresh` is typed `() => void | Promise<unknown>` (was `() => void`). When it returns a
promise, the Refresh button follows that promise:

- Until the promise settles, the button shows a progress circle in place of its icon, has
  `aria-busy="true"`, `aria-disabled="true"` and the class `CcSignalPortlet-refreshing`, and
  ignores clicks and key presses, so `onRefresh` is not called again meanwhile. The button is
  not `disabled`: it stays focusable and keeps keyboard focus.
- Once the promise settles, a visually hidden polite status region (`role="status"`) next to
  the button says "Refreshed", or "Could not refresh" when the promise rejected or resolved
  with an object whose `isError` is true (what react-query's `refetch` resolves with when the
  fetch failed). The texts are the new translation keys `standalone.signal-portlet.refreshed`
  and `standalone.signal-portlet.refresh-failed`.
- A rejection is reported through the library's error reporting (`captureError`, source
  `"SignalPortlet.onRefresh"`) instead of being left unhandled.

A handler that returns no promise works as before: the button shows no progress, nothing is
announced, and every click calls it.

## Why

While a refresh ran, the button looked and announced the same as before, and every further
click started another refresh. When it ended, nothing was announced, so a screen reader user
who pressed Refresh had to read the card again to learn whether it had refreshed or failed.

## Migration

Nothing to do for a handler that returns the promise of its refresh, such as react-query's
`refetch` passed as it is or `() => query.refetch()`: expect the progress circle in the
button while the refresh runs.

Required for any app that passes a handler which drops the promise of its refresh (such as
`() => void query.refetch()` or `() => { query.refetch(); }`) and wants the progress and the
message: return the promise. Without it, the button shows no progress, a second click starts
another refresh, and nothing is announced.

```tsx
<SignalPortlet title={title} items={items} onRefresh={() => query.refetch()} />
```

Required for any app that returns a promise which settles later than its refresh, or never:
return the promise of the refresh itself. Without it, the button stays busy and ignores
clicks until that promise settles.

Required for any app that handled the rejection of its `onRefresh` through a global
`unhandledrejection` handler: the rejection now reaches `configureErrorReporting`'s `report`
instead.
