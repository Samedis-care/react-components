# ScrollableSchedule's day label is two lines, the day of the month over the weekday

- **Date:** 2026-12-10
- **Kind:** behavior, theme
- **Scope:** `standalone/Schedule` (ScrollableSchedule)

## What changed

A day row of ScrollableSchedule (`CcScrollableScheduleDay`) lays out its date label
and its entries differently, at every width:

- The date label (slot `label`) is two lines, the day of the month ("07") over the
  short weekday ("Mon"), both centered in a column at least `2.75em` wide. The day of
  the month and the weekday of each of the library's locales fit in that, also in bold
  (today's row), so the entries of all rows start at the same place; a wider label
  widens only its own row's column. The label used to be one text, "07 Mon", in 1 of
  12 grid columns, which is narrower than the label below about 760px: at 320px it was
  11px wide, and the label wrapped and ran into the entry buttons.
- The two lines are new slots: `dayNumber` (the day of the month, moment format `DD`)
  and `weekday` (the short weekday, `ddd`). Both are in the short label, which stays
  hidden from assistive technology; the row is still a group named by the full date.
  The short label's text is now two elements, so its `textContent` is "07Mon", no
  longer "07 Mon".
- The day of the month stands on the baseline of the first entry's title.
- The entries take the rest of the row: at 320px they are about 40px narrower than
  before (the label no longer runs into them), at 600px about 15px narrower, at 1200px
  about 35px wider.
- The row (slot `root`) has a padding of `spacing(1)` on both sides. It used to have
  it on the left only, so the entries ended at the scroll container's right edge.
- The week line ("Week N, …") and a failed week's alert start where the entries start:
  `2.75em` (in the list's font size) plus `spacing(1)` from the list's margin. They
  used to be indented by 1 of 12 columns.

## Why

At phone widths and with larger text, every date label wrapped and its weekday was
drawn over the entry buttons (WCAG 1.4.10 Reflow, 1.4.4 Resize Text). Two short lines
in a narrow column, as in the agenda views of phone calendars, fit beside the entries
at every width and every text size, since the column grows with the font, and leave
the entries most of the row.

## Migration

Nothing is required for an app that neither styles the day label nor reads its text.
Expect the day rows to look different in screenshots.

Required for any app whose theme styles the `label` slot of `CcScrollableScheduleDay`
for one line of text (`whiteSpace: "nowrap"`, a `width`, a `textAlign`): the label is
two lines now. Give the column a `minWidth`, not a `width` (it is sized to its wider
line), and style each line through its own slot:

```ts
components: {
	CcScrollableScheduleDay: {
		styleOverrides: {
			dayNumber: { fontSize: "1.25em" },
			weekday: { fontSize: "0.75em" },
		},
	},
},
```

The week line and the alert stay indented by `2.75em` of the list's font size, so
they line up with the entries only while the label's column keeps that width.

Required for any app, or test of an app, that reads the day label's text, e.g. looks
for "07 Mon": read the day from the row's accessible name, the full date ("Monday,
December 7, 2026"), or the two slots `dayNumber` and `weekday` one by one.
