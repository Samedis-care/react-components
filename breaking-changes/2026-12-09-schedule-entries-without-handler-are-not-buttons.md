# Schedule entries without a handler are not buttons

- **Date:** 2026-12-09
- **Kind:** behavior
- **Scope:** `standalone/Schedule` (WeeklySchedule, ScrollableSchedule: their entries,
  `IDayData`), `theme-def`: `components.CcDayContents`

## What changed

An entry without `onClick` and `onAuxClick` is no longer a `<button>`. It renders as a
`<div>` in the box of the entry buttons (MUI's small outlined Button): the same border,
padding, font and width, also in today's column of WeeklySchedule.

- It has no button role and is no tab stop: Tab goes past it to the next entry with a
  handler, and screen readers read it as text.
- It has no hover effect, and its text can be selected.
- Theme styles reach it as before: `classes.button` and `styleOverrides.button` of
  `CcDayContents` apply to every entry, and for this one `ownerState.unClickable` is
  `true`. Styles for a button's own states (`:hover`, `.Mui-focusVisible`) do not match
  it.

An entry with `onClick` or `onAuxClick` is still a button, as before.

## Why

An entry without a handler was a button that did nothing: a tab stop that screen readers
announced as a button, where Enter and Space did nothing and no focus indicator showed.

## Migration

Required for any app whose tests or scripts find an entry without a handler by the
`button` role or tag: find it by its text instead.

An entry that should react to a click or the keyboard needs an `onClick`. Nothing else is
required.
