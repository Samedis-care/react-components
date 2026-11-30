# Notifications: ages advance and expired notifications leave while it is mounted

- **Date:** 2026-11-27
- **Kind:** behavior
- **Scope:** `standalone/Notifications`

## What changed

- The default row's age ("5 minutes ago") advances while the row is shown: the row renders
  again whenever its age can have changed (`useAgeTick`).
- A notification leaves the list, and the unread count the badge infers from the
  notifications, when its `expires` time is reached, also while Notifications gets no new
  props. Notifications renders again then, and while an expiry is ahead it checks at least
  once a minute, so a timer the browser delayed (a background tab, a computer that slept)
  catches up within a minute. An `unreadCount` passed by the app is not reduced, as before.

## Why

Both were computed only when Notifications rendered. An app whose `loadLatest` keeps the
`notifications` array when nothing changed saw an open list keep "2 minutes ago" for good,
and kept showing and counting a notification after it expired.

## Migration

Nothing to do. A drop of the inferred count at an expiry is not announced (a falling count
never is). A test that renders Notifications with fake timers and advances them sees the
ages change and expired notifications leave.

**For any app whose `notificationRenderer` shows an age** computed during render (e.g. with
`timestampToAge`): call `useAgeTick(notification.created)` in the renderer to keep it
current, as the default row does. Notifications itself does not keep the ages current.
