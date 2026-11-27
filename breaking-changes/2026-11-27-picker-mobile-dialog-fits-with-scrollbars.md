# The date pickers' mobile dialog fits its width with a scrollbar that takes room

- **Date:** 2026-11-27
- **Kind:** behavior
- **Scope:** `standalone/LocalizedDateTimePickers` (`LocalizedKeyboardDatePicker`,
  `LocalizedDatePicker`, `LocalizedDateTimePicker`), and through them `DateInput`,
  `DateTimeInput`, the date renderers of the model types and the DataGrid's date and
  date-time filters.

## What changed

The content of the pickers' mobile dialog takes the width the dialog has. MUI lays it
out for 320px; where the dialog scrolls up and down and its scrollbar takes room
(classic scrollbars, as on Windows), a 320px dialog has about 305px for it. There:

- the calendar, the clock, the year and month lists, the tabs and the action bar take
  the 305px, where they kept 320px and the dialog scrolled sideways, with the time tab,
  the next month arrow and the last button of the action bar under the scrollbar;
- the date and time picker's toolbar puts its time below its date where the two do not
  fit side by side at least 8px apart, where the date ran into the time ("Aug 1210:30").

A dialog with 320px or more for its content looks as before; MUI leaves about 16px
between the toolbar's date and time there. The desktop popup keeps MUI's layout.

The styles go into the `sx` of the dialog's paper (`slotProps.mobilePaper.sx`); an `sx`
the caller passes there comes after them. As in MUI, a caller's
`slotProps.dialog.slotProps.paper` takes the place of `slotProps.mobilePaper`, and with it
of these styles.

The date and time picker opens the mobile dialog below 600px with a mouse too (see
[2026-11-13](2026-11-13-date-time-picker-mobile-dialog-below-600px.md)), so this is the
dialog a 320px window, or 400% zoom of a 1280px one, shows. The date pickers open it on
touch screens.

## Why

At 320px with scrollbars that take room, the mobile dialog scrolled sideways and part of
its controls were only reachable by scrolling (WCAG 1.4.10 Reflow).

## Migration

Nothing to do. Expect the toolbar's time below its date in screenshots of a narrow mobile
date and time dialog.
