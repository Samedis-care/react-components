# ScrollableSchedule reads a week's days Sunday-first, as WeeklySchedule

- **Date:** 2026-11-30
- **Kind:** behavior
- **Scope:** `standalone/Schedule` (ScrollableSchedule, `LoadWeekCallback`)

## What changed

ScrollableSchedule reads the 7 days that `loadWeekCallback` returns by JS weekday
(`Date.getDay()`, moment's `day()`): [0] is Sunday, [1] Monday … [6] Saturday, in every
locale. WeeklySchedule reads its `loadData` result in this order already, so one callback
now puts each entry on the same day in both views. The rows still follow the locale's
week: where the week starts on Monday (de, fr, nl, ru, …), the first row, Monday, shows
[1] and the last row, Sunday, shows [0].

Before, ScrollableSchedule read the days in the order of the locale's week: [0] was the
first row. Where the week starts on Sunday (en), both orders are the same. Where it starts
on Monday, a Sunday-first result showed every entry one day late, Sunday's on Monday.

## Why

The two views take a callback of the same type, typically the same callback, with
WeeklySchedule on wide screens and ScrollableSchedule on narrow ones. Read in two orders,
the same entry showed on different days depending on the screen width.

## Migration

Required for any app whose `loadWeekCallback` returns the days in the order of the
locale's week, Monday first where the week starts on Monday: return them Sunday-first,
[0] = Sunday, in every locale. Without the change, in such locales its entries show one
day early, Monday's on the week's last day, Sunday. For example, from a response in the
locale's order:

```ts
const loadWeekCallback: LoadWeekCallback = async (weekOffset, filters) => {
	const days = await fetchWeekInLocaleOrder(weekOffset, filters);
	const firstDay = moment.localeData().firstDayOfWeek(); // 1 = Monday
	// [weekday] = the day at position (weekday - firstDay) of the locale's week
	return Array.from({ length: 7 }, (_, weekday) =>
		days[(weekday - firstDay + 7) % 7].map(toEntry),
	);
};
```

An app whose callback already returns the days Sunday-first, such as one that passes the
same callback to WeeklySchedule, has nothing to change: its ScrollableSchedule now shows
each entry on the day WeeklySchedule does.
