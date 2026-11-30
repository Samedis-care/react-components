# WeeklySchedule's week picker has no hidden field

- **Date:** 2026-11-28
- **Kind:** behavior, type, theme
- **Scope:** `standalone/Schedule` (WeeklySchedule, `WeekView`), `theme-def`:
  `components.CcWeekView`

## What changed

The week picker that the "Week N YYYY" button opens no longer renders a date field of its
own. A complete MUI X `DatePicker` field sat between the week button and "Next week" at
opacity 0: Tab stopped on its sections, its empty spin button and its "Choose date" button
without showing the focus, that button did nothing, and screen readers read the field,
including the text "II RRRR" of a date format the date adapter does not know.

- While it is closed, the picker adds nothing to the page, the tab order or the
  accessibility tree: Tab goes from the week button straight to "Next week".
- Its popup, the calendar, is anchored to the week button and opens below it, aligned with
  its left edge; the hidden field placed it further left. On touch devices it is still
  MUI's modal date dialog.
- The popup is named by the week button ("Week 42 2026, choose week"); it was named
  "Week", the hidden field's label. While it is open, the week button's `aria-controls`
  points to it.
- The `picker` slot is gone: `WeekViewClassKey` no longer has `"picker"`, so `classes.picker`
  and `styleOverrides.picker` of `CcWeekView` are no longer in the types. They styled the
  hidden field's wrapper.

## Why

Keyboard users tabbed through three invisible stops and a button that did nothing between
the week arrows, and screen readers read a field nobody could see.

## Migration

Required for any app that passes `classes.picker` to WeeklySchedule or sets
`styleOverrides.picker` on `CcWeekView` in its theme: remove it. It no longer compiles, and
there is no element left for it to style. To style the week picker's popup, use the theme
overrides of MUI X's picker popup (`MuiPickerPopper`), which reach every date picker of the
app.

Nothing else is required. Tests or scripts that looked for the hidden field's elements
next to the week label (a spin button, a "Choose date" button) find none.
