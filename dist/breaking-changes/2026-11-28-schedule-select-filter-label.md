# A schedule's select filter needs a label, shown above the select

> **Changed on 2026-11-30:** the label is drawn like a text field's label, not in the
> theme's `caption` typography. See
> [A schedule's select filter label is drawn like a text field's label](2026-11-30-schedule-select-filter-label-like-field-label.md).

- **Date:** 2026-11-28
- **Kind:** type, behavior
- **Scope:** `standalone/Schedule` (`ScheduleFilterDefinitionSelect`, the filters of
  `WeeklySchedule` and `ScrollableSchedule`)

## What changed

- `ScheduleFilterDefinitionSelect` has a required `label: string`, like the checkbox
  filter's. A select filter without it no longer compiles (TS2741, "Property 'label' is
  missing").
- WeeklySchedule and ScrollableSchedule show the label as a `<label>` above the select,
  wherever the filter renders: in the header and in the settings menu. It is the select's
  accessible name. The label uses the theme's `caption` typography in
  `palette.text.secondary`, and in ScrollableSchedule's header bar the select's color,
  `palette.primary.contrastText`.

## Why

The select had no label and no accessible name: screen readers announced "combo box" and
its selected option only, and sighted users saw an option text without anything that says
what it filters (WCAG 1.3.1 Info and Relationships, 3.3.2 Labels or Instructions, 4.1.2
Name, Role, Value). The definition had no field for a name, so an app could not add one.

## Migration

**Required for any app that passes a filter with `type: "select"` to `WeeklySchedule` or
`ScrollableSchedule`:** the app no longer compiles until each select filter has a `label`.
Pass a translated text that says what the options filter by, with the key in every locale
of the app:

```ts
const filters: Record<string, ScheduleFilterDefinition> = {
	status: {
		type: "select",
		label: t("schedule.filter.status-label"), // e.g. "Status"
		options: { all: t("…"), open: t("…"), done: t("…") },
		defaultValue: "all",
	},
};
```

Expect the label above the select in screenshots of the schedule's header and of its
settings menu.
