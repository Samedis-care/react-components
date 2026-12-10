import React, { useContext } from "react";
import type { Moment } from "moment";
import { ToLocaleStringCalendarOptions } from "../../../constants";
import throwError from "../../../utils/throwError";

/**
 * How ScrollableSchedule writes its dates, each in the order and with the
 * punctuation of the locale (see getScrollableScheduleDateFormats)
 */
export interface ScrollableScheduleDateFormats {
	/**
	 * The date in the header bar, the short weekday, the day and the month:
	 * "Wed, October 14" (en), "Mi., 14. Oktober" (de), "mer. 14 octobre" (fr)
	 */
	today: (date: Moment) => string;
	/**
	 * The first line of a day's label, the day of the month in two digits:
	 * "07"
	 */
	dayNumber: (date: Moment) => string;
	/**
	 * The second line of a day's label, the short weekday: "Wed" (en), "Mi"
	 * (de)
	 */
	weekday: (date: Moment) => string;
	/**
	 * The dates of a week, from its first to its last day, with the year:
	 * "Oct 11 – 17, 2026" (en), "11.–17. Okt. 2026" (de); both months and both
	 * years where they differ, "Dec 27, 2026 – Jan 2, 2027"
	 */
	weekRange: (start: Moment, end: Moment) => string;
}

/** a day in January: a browser without month names writes its month "M01" */
const JANUARY = new Date(2026, 0, 15, 12);

/**
 * Whether the browser has the date names of a locale's language. Chromium has
 * none for some languages: it writes Uzbek dates with the names of CLDR's root
 * locale ("M10" for October, "Wed" for Wednesday), and Armenian ones in
 * English. An invalid locale has none either.
 * @param locale The locale, e.g. "uz-UZ"
 */
const hasDateNames = (locale: string): boolean => {
	try {
		const month = new Intl.DateTimeFormat(locale, {
			...ToLocaleStringCalendarOptions,
			month: "long",
		});
		const resolved = new Intl.Locale(month.resolvedOptions().locale);
		return (
			resolved.language === new Intl.Locale(locale).language &&
			!/^M\d+$/.test(month.format(JANUARY))
		);
	} catch {
		return false;
	}
};

/**
 * The formats where the browser has no date names for the locale: moment's
 * names, in the moment's own locale, with the day before the month, the order
 * of most languages: "Чор, 14 октябр" and "12 окт – 18 окт 2026" in moment's
 * uz; the year of the first day too where it differs
 */
const MOMENT_FORMATS: ScrollableScheduleDateFormats = {
	today: (date) => date.format("ddd, D MMMM"),
	dayNumber: (date) => date.format("DD"),
	weekday: (date) => date.format("ddd"),
	weekRange: (start, end) =>
		`${start.format(start.year() === end.year() ? "D MMM" : "D MMM YYYY")} – ${end.format("D MMM YYYY")}`,
};

/**
 * The formats of ScrollableSchedule's dates in a locale: Intl's, in the
 * Gregorian calendar with Latin digits (`ToLocaleStringCalendarOptions`), as
 * the week's days are counted. Where the browser has no date names for the
 * locale's language (Chromium for Uzbek), moment's names in the moment's own
 * locale instead, so the dates name their weekday and month in the language
 * moment has for them, not as "M10" or in English.
 * @param locale The locale, e.g. "de-DE": components-care's current locale
 */
export const getScrollableScheduleDateFormats = (
	locale: string,
): ScrollableScheduleDateFormats => {
	if (!hasDateNames(locale)) return MOMENT_FORMATS;
	const intl = (options: Intl.DateTimeFormatOptions) =>
		new Intl.DateTimeFormat(locale, {
			...ToLocaleStringCalendarOptions,
			...options,
		});
	const today = intl({ weekday: "short", day: "numeric", month: "long" });
	const dayNumber = intl({ day: "2-digit" });
	const weekday = intl({ weekday: "short" });
	const weekRange = intl({ day: "numeric", month: "short", year: "numeric" });
	return {
		today: (date) => today.format(date.toDate()),
		dayNumber: (date) => dayNumber.format(date.toDate()),
		weekday: (date) => weekday.format(date.toDate()),
		weekRange: (start, end) =>
			weekRange.formatRange(start.toDate(), end.toDate()),
	};
};

/**
 * The date formats of the ScrollableSchedule around, for its weeks and day
 * rows; null outside one
 */
export const ScrollableScheduleDateFormatsContext =
	React.createContext<ScrollableScheduleDateFormats | null>(null);

/**
 * The date formats of the ScrollableSchedule around
 * @throws Error outside a ScrollableSchedule
 */
export const useScrollableScheduleDateFormats =
	(): ScrollableScheduleDateFormats =>
		useContext(ScrollableScheduleDateFormatsContext) ??
		throwError(
			"ScrollableSchedule: its weeks and day rows must be rendered inside it",
		);
