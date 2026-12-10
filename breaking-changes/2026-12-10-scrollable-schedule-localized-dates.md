# ScrollableSchedule writes its dates in the locale's format

- **Date:** 2026-12-10
- **Kind:** behavior, i18n
- **Scope:** `standalone/Schedule` (ScrollableSchedule)

## What changed

ScrollableSchedule writes the date in its header bar, its week lines and its day
labels as `Intl.DateTimeFormat` writes them in components-care's locale (the language
of `ComponentsCareI18n`, as `useCurrentLocale` returns it), in the Gregorian calendar
with Latin digits. They used to be fixed moment formats, with the parts in the same
order in every locale.

- The header bar's date is the short weekday, the day and the month: "Wed, October 14"
  (en), "Mi., 14. Oktober" (de), "mer. 14 octobre" (fr). It used to be "Wed 14 October"
  and "Mi. 14 Oktober" (moment format `ddd DD MMMM`).
- The week line is one translated text, the new key `standalone.schedule.week-heading`
  ("Week {{WEEK}}, {{RANGE}}", in every locale), with the week's dates as the locale
  writes a range, with the year: "Week 42, Oct 11 – 17, 2026" (en), "Woche 42,
  12.–18. Okt. 2026" (de), "42-hafta, …" (uz); both months and both years where they
  differ, "Week 1, Dec 27, 2026 – Jan 2, 2027". It used to be the text of
  `standalone.schedule.week`, the number and "11 Oct - 17 Oct 2026". The key
  `standalone.schedule.week` stays: WeeklySchedule uses it.
- The day label's two lines (slots `dayNumber` and `weekday`) are the day of the month
  in two digits and the short weekday of the locale: "07" over "Mon" (en), "Mo" (de,
  where moment wrote "Mo."), "dom" (es, moment: "dom."), "wo" (nl, moment: "wo.").
  The label still fits in its column (`2.75em`) in every locale of the library.
- In some locales Intl writes the dash of a range with thin spaces around it (en:
  "Oct 11 – 17, 2026" with U+2009 on both sides of the en dash).
- Where the browser has no date names for the language (Chromium has none for Uzbek
  and writes October as "M10"), the three take the names of moment's locale and put
  the day before the month: "Чор, 14 октябр", "12 окт – 18 окт 2026".

The week's first day, the week number and each day row's full date (its accessible
name, "Wednesday, October 14, 2026") still follow moment's locale.

## Why

Each locale writes dates in its own order and with its own punctuation: English puts
the month before the day ("Wed, October 14"), German puts a period after the day and
a comma after the weekday ("Mi., 14. Oktober"). The fixed formats put the day first in
every locale, and translators could neither reorder nor reword the week line.

## Migration

Nothing is required for an app that does not read these texts. Expect the new dates in
screenshots.

Required for any app, or test of an app, that reads the header's date, a week line or
a day label's weekday, e.g. looks for the button "Wed 14 October", the text
"Week 42, 11 Oct - 17 Oct 2026" or the weekday "Mo.": expect the new texts, and compare
a week line with its whitespace normalized, since the range can hold thin spaces:

```ts
const plain = (text: string) => text.replace(/\s/gu, " ");
expect(plain(weekLine.textContent ?? "")).toBe("Week 42, Oct 11 – 17, 2026");
```

Required for any app that changes the text of ScrollableSchedule's week line through
its own translation of `standalone.schedule.week`: translate
`standalone.schedule.week-heading` instead, with `{{WEEK}}` (the week number) and
`{{RANGE}}` (the week's dates) where they go in the text.
