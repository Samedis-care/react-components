export const ToDateLocaleStringOptions: Intl.DateTimeFormatOptions = {
	year: "numeric",
	month: "2-digit",
	day: "2-digit",
};

/**
 * The calendar and digits the library writes dates and times in: the
 * Gregorian calendar and Latin digits, the ones the date pickers take, also in
 * a locale whose own are others (Intl writes uz-AF's dates in the Persian
 * calendar and Eastern Arabic digits, ۱۴۰۴-۱۰-۱۵ for 2026-01-05). Spread it
 * before other options of a `toLocaleString`, `toLocaleDateString` or
 * `Intl.DateTimeFormat`.
 */
export const ToLocaleStringCalendarOptions: Intl.DateTimeFormatOptions = {
	calendar: "gregory",
	numberingSystem: "latn",
};
