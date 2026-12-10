import {
	ToDateLocaleStringOptions,
	ToLocaleStringCalendarOptions,
} from "../../constants";

/**
 * The ways to write a time of day, tried in this order until one can't be
 * misread (see `createTimeFormat`)
 */
const TIME_OPTIONS: readonly Intl.DateTimeFormatOptions[] = [
	// the locale's own, as `toLocaleString` writes it
	{ hour: "numeric", minute: "numeric", second: "numeric" },
	// with minutes and seconds in two digits, Intl writes es-AR's 12-hour time
	// with its AM/PM, as es-AR's medium time format does (`1:30:00 p. m.`).
	// Only where the locale's own has none: in others it drops the hour's
	// leading zero (de-DE: `9:05:00` for `09:05:00`)
	{ hour: "numeric", minute: "2-digit", second: "2-digit" },
	// 24 hours, which need no AM/PM
	{ hour: "numeric", minute: "numeric", second: "numeric", hourCycle: "h23" },
];

/** A time to tell whether a format writes an AM/PM: any time does */
const SAMPLE_TIME = new Date(0);

/**
 * Whether a formatter writes a time that can't be misread: on a 24-hour
 * clock, or on a 12-hour one with its AM/PM
 * @param formatter The formatter
 * @returns Whether 13:30 and 01:30 are written differently
 */
const writesClearTime = (formatter: Intl.DateTimeFormat): boolean => {
	const { hourCycle } = formatter.resolvedOptions();
	if (hourCycle !== "h11" && hourCycle !== "h12") return true;
	return formatter
		.formatToParts(SAMPLE_TIME)
		.some((part) => part.type === "dayPeriod");
};

/**
 * Creates the formatter the library writes a time of day with in a locale:
 * the time of the model's date-time renderers (see `formatDateTime`), which
 * moment's `LT` and `LTS` follow (see `applyMomentLocale`). It writes the time
 * as the locale does (Intl's, as `toLocaleString` writes it: the hour, the
 * minutes and the seconds) in Latin digits, so that it can't be misread:
 * - where Intl writes the locale's time on a 12-hour clock without its AM/PM
 *   (es-AR: 13:30 as `01:30:00`, as 01:30), it writes it with minutes and
 *   seconds in two digits, with which Intl writes the AM/PM
 *   (`1:30:00 p. m.`);
 * - where that has no AM/PM either, it writes it on 24 hours (`13:30:00`).
 * @param locale The locale, e.g. "es-AR"
 * @param options The other options: the parts of the date
 * (`ToDateLocaleStringOptions`), `second: undefined` for a time without
 * seconds, a `timeZone`
 * @returns The formatter
 */
export const createTimeFormat = (
	locale: string,
	options?: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormat => {
	const create = (time: Intl.DateTimeFormatOptions) =>
		new Intl.DateTimeFormat(locale, {
			...ToLocaleStringCalendarOptions,
			...time,
			...options,
		});
	const [own, ...others] = TIME_OPTIONS;
	let formatter = create(own);
	for (const time of others) {
		if (writesClearTime(formatter)) break;
		formatter = create(time);
	}
	return formatter;
};

/**
 * Writes a date and time as the model's date-time renderers show it: the
 * short date the date renderers show (`ToDateLocaleStringOptions`, day and
 * month in two digits) and the time as `createTimeFormat` writes it, in the
 * Gregorian calendar and Latin digits: `01/05/2026, 1:30:07 PM` in en-US,
 * `05.01.2026, 13:30:07` in de-DE, `05/01/2026, 1:30:07 p. m.` in es-AR.
 * @param value The date and time
 * @param locale The locale to write it in (see `getCurrentLocale`)
 * @returns The text; "Invalid Date" for an invalid date, as `toLocaleString`
 * writes it
 */
export const formatDateTime = (value: Date, locale: string): string => {
	// the formatter throws a RangeError for it
	if (Number.isNaN(value.getTime())) return String(value);
	return createTimeFormat(locale, ToDateLocaleStringOptions).format(value);
};
