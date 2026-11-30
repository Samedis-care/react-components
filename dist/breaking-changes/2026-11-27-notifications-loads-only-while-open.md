# Notifications loads only while the popover is open, and renders its rows only when they change

- **Date:** 2026-11-27
- **Kind:** behavior
- **Scope:** `standalone/Notifications`

## What changed

- `loadRead` and `loadUnread` are called only while the popover is open. Closing it no
  longer calls `loadRead`, also not a call that still waited when it closed, and a popover
  kept mounted while closed (`PopoverProps.keepMounted`) does not load then.
- The rows, the default ones and those of a `notificationRenderer`, render again when
  `notifications`, `notificationRenderer` or the list's `classes` change, or a notification
  expires. Other renders of Notifications (an unread count, an announcement, a parent's
  render with the same notifications, the check for an expired notification) leave them as
  they are, and no longer make the list check whether it needs more.

## Why

A list that did not fill the popover called `loadRead` once to fill it when the popover
opened, and once more when it closed, for a list nobody sees. Every other render while it
was open called it again. An app whose `loadRead` does not stop once nothing is left loaded
the same page each time.

## Migration

Nothing to do for an app that passes a new `notifications` array when its notifications
change.

- **For any app that changes a notification in place** and passes the same array again:
  pass a new array with a new object for that notification, or the row keeps showing it
  as it was.
- **For any app whose `notificationRenderer` shows something that changes without new
  props**, e.g. the age computed with `timestampToAge`: the renderer keeps it current
  itself, with `useAgeTick(notification.created)` for the age.
- Optional: keep the `notifications` array while nothing changed, e.g. a `loadLatest` that
  finds no new notification leaves its state as it was. A new array lets the list check
  again whether it needs more, which calls `loadRead` while the notifications do not fill
  the list.
