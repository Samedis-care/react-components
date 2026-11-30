# WeeklySchedule's week label is a button

- **Date:** 2026-11-28
- **Kind:** behavior
- **Scope:** `standalone/Schedule` (WeeklySchedule, `WeekView`)

## What changed

The "Week N YYYY" label between the previous and next week buttons, which opens the week
picker, was a `span` with a click handler. It is now an MUI text `Button`:

- It is a tab stop after "Previous week". Enter or Space opens the week picker, with the
  focus on the selected day.
- Its accessible name is the week and what it does, e.g. "Week 42 2026, choose week"
  (the new translation key `standalone.schedule.choose-week`, in every locale). The visible
  text stays "Week 42 2026".
- It has `aria-haspopup="dialog"` and `aria-expanded`, which is `true` while the picker is
  open.
- It keeps the font and color of the header around it, without capitals. MUI's button
  padding makes it 36px high (with a 16px, 1.5 line-height font) and moves the arrows 16px
  apart. Hover and press show MUI's background and ripple, and keyboard focus shows a 2px
  outline in the primary color (MUI's own ring when the theme sets `focusVisible`).

## Why

Keyboard users could not reach the label, so jumping to a distant week took one "Next
week" press per week, and screen readers read it as plain text.

## Migration

Nothing is required.

- The `week` slot (theme `styleOverrides.week` of `CcWeekView`, and `classes.week`) now
  styles the root of an MUI `Button` instead of a `span`; the theme overrides of `MuiButton`
  reach it too.
- Tests or scripts that find the label by its text (`Week 42 2026`) still find it. By role
  it is a `button` named "Week 42 2026, choose week".
