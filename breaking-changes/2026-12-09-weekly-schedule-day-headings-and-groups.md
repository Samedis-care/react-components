# WeeklySchedule's days are named groups, each starting with a heading

- **Date:** 2026-12-09
- **Kind:** behavior, theme
- **Scope:** `standalone/Schedule` (WeeklySchedule)

## What changed

- Each day column (the `paper` slot of `CcWeekViewDay`) is a group (`role="group"`)
  named by the day's full date, formatted `"dddd, LL"` in the day's moment locale
  ("Wednesday, October 14, 2026" in en, "Mittwoch, 14. Oktober 2026" in de). Today's
  column keeps `aria-current="date"`.
- The weekday at the top of a column is an `h3` heading; it was a `p`. It looks as
  before: the body text's font and no margins. It keeps the class
  `CcWeekViewDay-weekday`, and it names the column.
- The heading holds the full date, visually hidden; the shown weekday and the date line
  under it ("October 14", "15") are hidden from assistive technology, which reads the full
  date in their place. The heading's text content is therefore the weekday followed by
  the full date.
- `CcWeekViewDay` has two new slots: `weekday`, the heading (`position: relative`, so
  the hidden full date lies inside it), and `fullDate`, the visually hidden full date.

## Why

A screen reader read the entries' titles without their day or date, nothing marked the
step from one day's entries to the next, and heading navigation had nothing to jump
between. Now a screen reader names the day and its date when focus moves into a day, and
heading navigation goes from day to day.

## Migration

Nothing is required.

- The day headings are of level 3. On a page whose headings would then skip a level, put
  the schedule in a section with a heading of level 2.
- Tests or scripts that select the weekday as a `p` need the heading
  (`.CcWeekViewDay-weekday` or the role `heading`); its text content now ends with the
  full date. A day column can be found by its name, e.g. the role `group` named
  `/^Wednesday, /`.
- A theme can style the heading through `styleOverrides.weekday` of `CcWeekViewDay`;
  keep it positioned (`relative` or another position) so the hidden full date stays
  inside it.
