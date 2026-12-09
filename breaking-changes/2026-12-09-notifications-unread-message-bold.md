# Notifications: the default row shows the message of an unread notification in bold

- **Date:** 2026-12-09
- **Kind:** behavior
- **Scope:** `standalone/Notifications`, the default row (without a `notificationRenderer`)

## What changed

The default row shows the `message` of an unread notification in bold, the theme's
`typography.fontWeightBold`. A read notification's row stays dimmed to 70% opacity, and
its message keeps the regular weight. The origin and the age keep their look in both.

## Why

An unread row differed from a read one only by lightness: the read row's text was a lighter
gray, 2.7:1 apart from the unread row's, at the same weight and size. Users with low vision
or a color vision deficiency could not pick out the new notifications (WCAG 1.4.1 Use of
Color).

## Migration

- Nothing required. Expect bold messages on unread rows in screenshots of the default row.
- Apps with a `notificationRenderer` are not affected.
