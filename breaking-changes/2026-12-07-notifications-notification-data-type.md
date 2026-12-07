# Notifications: the notification type is `NotificationData`, exported from the package root

- **Date:** 2026-12-07
- **Kind:** type
- **Scope:** `standalone/Notifications`

## What changed

- The type of one notification (the items of `notifications`, the props a
  `notificationRenderer` gets) is named `NotificationData`. It was `Notification`, which only
  the module `standalone/Notifications` exported.
- The package root exports `NotificationData`, `NotificationsProps` and
  `NotificationsClassKey` next to `Notifications`.

## Why

`Notification` is also the browser's global type of the Web Notifications API. A file that
used the name without importing it got the browser's type, and a renderer or a converter
typed with it failed with errors about the browser type's properties (`body`, `close`, …)
instead of a missing import. And every public component's types come from the package
root, so an app that writes a renderer or converts API records imports them from
`components-care`.

## Migration

**Required for** any app that imports `Notification` from
`components-care/dist/standalone/Notifications`: import `NotificationData` instead and
rename its uses. TypeScript reports each old import, but not a use of `Notification` left
behind once the import is gone: that one refers to the browser's type, so rename every use
in the file.

```tsx
// before
import {
	Notification,
	NotificationsProps,
} from "components-care/dist/standalone/Notifications";
const renderRow = (notification: Notification) => …;
// after
import { NotificationData, NotificationsProps } from "components-care";
const renderRow = (notification: NotificationData) => …;
```

Nothing else to do: the deep path `components-care/dist/standalone/Notifications` keeps
working for `NotificationsProps`, `NotificationsClassKey` and the component, and an app can
import them from `components-care` instead.
