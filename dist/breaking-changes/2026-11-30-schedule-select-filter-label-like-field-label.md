# A schedule's select filter label is drawn like a text field's label

- **Date:** 2026-11-30
- **Kind:** behavior, theme
- **Scope:** `standalone/Schedule` (the select filters of `WeeklySchedule` and
  `ScrollableSchedule`)

## What changed

- The label above a select filter is the theme's MUI `InputLabel`, shrunk, as a text
  field draws its label once it has a value: the theme's `body1` at 75 %, in
  `palette.text.secondary`. It used to take the theme's `caption` typography. In
  ScrollableSchedule's header bar it keeps the select's color,
  `palette.primary.contrastText`.
- The theme's `MuiInputLabel` and `MuiFormLabel` style overrides apply to it, as they do
  to every text field's label.
- Like a text field's label, it stays on one line: where its place is too narrow, it ends
  in an ellipsis instead of wrapping.

## Why

`caption` has the size of a shrunk field label only in MUI's default theme. A theme with a
larger caption, e.g. `1rem` for labels it shows at 75 %, drew the filter label at the full
caption size: larger than the select's text and than every field label around it.

## Migration

Nothing to do. In an app whose theme sets `typography.caption` larger than MUI's
`0.75rem`, expect a smaller label above the select filter in screenshots of the schedule's
header and settings popup, the size of the app's other field labels. With MUI's default
typography the label keeps its size.
