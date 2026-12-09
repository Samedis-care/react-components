# WeeklySchedule announces a failed week in an alert

- **Date:** 2026-12-10
- **Kind:** behavior
- **Scope:** `standalone/Schedule` (WeeklySchedule, `WeekView`)

## What changed

When `loadData` rejects, the line with the error's `message` that replaces the week is an
alert (`role="alert"`): screen readers announce it at once, also while the focus stays on
"Next week" or another control of the header. Each failed call shows a new alert element,
so a failure is announced again when its message is the same as the one before, also when
`loadData` rejects at once and no spinner shows in between. The schedule looks as before.

## Why

The message was a plain paragraph. A screen-reader user who pressed "Next week" was not
told that the week failed to load (WCAG 4.1.3 Status Messages).

## Migration

Nothing is required.

- Where an app reports a failed load itself (a toast or its own alert) and then rethrows
  the error to WeeklySchedule, screen readers now hear the failure twice: keep one of the
  two.
- Tests can find the error by its role: `getByRole("alert")`. A test that expects a single
  alert on a page with a failed week now finds the schedule's as well.
