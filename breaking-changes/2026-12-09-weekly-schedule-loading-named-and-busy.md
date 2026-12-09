# WeeklySchedule's loading spinner is named "Loading…", and the week is aria-busy while it loads

- **Date:** 2026-12-09
- **Kind:** behavior, DOM
- **Scope:** `standalone/Schedule` (WeeklySchedule, `WeekView`)

## What changed

- The spinner that replaces the day columns while a week loads (on mount, after a week or
  filter change, after a language change) is a `progressbar` named "Loading…" in the
  library's current language. It uses the Loader's key `standalone.loader.label`, which
  every locale has.
- The area below the header is a new element: a full-width MUI `Grid` container between
  the root and what it held before, the load error, the spinner or the day columns. It is
  `aria-busy="true"` while the week loads and has no `aria-busy` once the week or the
  error shows. The header (Today, the week navigation, the filters and actions) is outside
  it and never busy. The schedule looks as before.

## Why

The spinner was a `progressbar` without a name (axe `aria-progressbar-name`, serious,
WCAG 4.1.2), and nothing marked the week as loading, so assistive technology had no way to
tell that the columns were about to be replaced.

## Migration

Nothing is required.

- Tests can find the spinner by name: `getByRole("progressbar", { name: "Loading…" })`.
- CSS that reaches the day columns' row, the spinner's wrapper or the error as a direct
  child of the root (`.CcWeekView-root > …`) needs one more level now. The `root`,
  `loadWrapper` and the other slots keep their elements and class names.
