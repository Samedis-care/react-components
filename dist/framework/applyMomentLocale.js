import moment from "moment";
import { ToDateLocaleStringOptions } from "../constants";
/** A date to read the format from: only the order of its parts matters */
const SAMPLE_DATE = new Date(Date.UTC(2026, 11, 31, 12));
/** The moment token for each part of a short date */
const TOKENS = {
    day: "DD",
    month: "MM",
    year: "YYYY",
};
/**
 * A time to read the format from: an hour, minutes and seconds below 10 tell
 * a part written in one digit from one in two
 */
const SAMPLE_TIME = new Date(Date.UTC(2026, 11, 31, 9, 5, 7));
/**
 * The moment token of an hour in one digit, for each of Intl's hour cycles
 * moment can write: 1–12, 0–23 and 1–24 (moment has none for 0–11)
 */
const HOUR_TOKENS = {
    h12: "h",
    h23: "H",
    h24: "k",
};
/**
 * The moment token for each part of a time but the hour, for the part in one
 * digit; the day period ("PM", "p.m.") is moment's AM/PM of the locale
 */
const TIME_TOKENS = {
    minute: "m",
    second: "s",
    dayPeriod: "A",
};
/**
 * The short date format the date renderers display dates in for a locale
 * (Intl's, with `ToDateLocaleStringOptions`), as a moment format: the order of
 * day, month and year and the text between them, of the locale's Gregorian
 * calendar.
 * @param locale The locale, e.g. "en-ZA"
 * @returns The moment format, e.g. "YYYY/MM/DD"; null where moment cannot
 * write it (a locale Intl rejects, other parts than day, month and year, or
 * Latin letters between them, which moment reads as tokens)
 */
const getIntlDateFormat = (locale) => {
    let parts;
    try {
        parts = new Intl.DateTimeFormat(locale, {
            ...ToDateLocaleStringOptions,
            calendar: "gregory",
            timeZone: "UTC",
        }).formatToParts(SAMPLE_DATE);
    }
    catch {
        return null;
    }
    const seen = new Set();
    let format = "";
    for (const { type, value } of parts) {
        if (type === "literal") {
            if (/[A-Za-z]/.test(value))
                return null;
            format += value;
            continue;
        }
        const token = TOKENS[type];
        if (!token || seen.has(type))
            return null;
        seen.add(type);
        format += token;
    }
    return seen.size === 3 ? format : null;
};
/**
 * The time format the date-time renderers display times in for a locale
 * (Intl's, as `toLocaleString` writes the time), as a moment format: its
 * 12- or 24-hour clock, where the AM/PM goes, whether the hour has a leading
 * zero, and the text between the parts, with plain spaces where Intl writes
 * no-break ones, as moment's formats do.
 * @param locale The locale, e.g. "en-ZA"
 * @param withSeconds Whether the time has seconds (`LTS`) or not (`LT`)
 * @returns The moment format, e.g. "HH:mm", "h:mm A", "HH.mm.ss",
 * "HH[ h ]mm"; null where moment cannot write it or MUI would read the clock
 * from it wrongly (a locale Intl rejects, an hour cycle moment has no token
 * for, other parts than hour, minute, seconds and AM/PM, an `A` or `a`
 * between them, which MUI reads as AM/PM, or a 12-hour clock without AM/PM)
 */
const getIntlTimeFormat = (locale, withSeconds) => {
    let formatter;
    try {
        formatter = new Intl.DateTimeFormat(locale, {
            hour: "numeric",
            minute: "numeric",
            second: withSeconds ? "numeric" : undefined,
            timeZone: "UTC",
        });
    }
    catch {
        return null;
    }
    const { hourCycle } = formatter.resolvedOptions();
    const hourToken = hourCycle ? HOUR_TOKENS[hourCycle] : undefined;
    if (!hourToken)
        return null;
    const seen = new Set();
    let format = "";
    for (const { type, value } of formatter.formatToParts(SAMPLE_TIME)) {
        if (type === "literal") {
            const text = value.replace(/\s/gu, " ");
            if (/[[\]Aa]/.test(text))
                return null;
            // moment reads letters as tokens, so they go in brackets
            format += /\p{L}/u.test(text) ? `[${text}]` : text;
            continue;
        }
        const token = type === "hour" ? hourToken : TIME_TOKENS[type];
        if (!token || seen.has(type))
            return null;
        seen.add(type);
        // "09" and "05" have a leading zero, "9" and "5" none
        format += token === "A" || value.length === 1 ? token : token + token;
    }
    // every part asked for, and an AM/PM exactly where the clock has 12 hours
    const complete = seen.has("hour") &&
        seen.has("minute") &&
        seen.has("second") === withSeconds &&
        seen.has("dayPeriod") === (hourToken === "h");
    return complete ? format : null;
};
/**
 * Makes a locale moment's global locale, with the short date format (`L`) the
 * date renderers display dates in for it and the time formats (`LT`, `LTS`)
 * the date-time renderers display times in, so the date pickers take dates as
 * they are shown and the date-time pickers' clock (MUI's default `ampm`, read
 * from `LT`) is the one the times are shown on:
 * - where moment's format for the locale is another one, it is changed: `L`
 *   of es-US, `LT` of es-MX (`H:mm`, where 1:30 p.m. is shown)
 * - a region moment has no locale for (en-ZA) gets one of that name, based on
 *   the language's (en), with the renderers' formats (`LT` `HH:mm`, where en's
 *   is `h:mm A`)
 *
 * The AM/PM text is moment's of the language ("PM" where Intl writes
 * "p.m."). Moment's other formats (`LL`, `LLL`, …) stay moment's. A language
 * moment has no locale for keeps moment's global locale.
 * @param locale The locale, e.g. "en-ZA", whose moment locale (or the
 * language's) is loaded
 * @returns The name of the moment locale now global, e.g. "en-za"
 */
const applyMomentLocale = (locale) => {
    const loaded = moment.locale(locale);
    const name = locale.toLowerCase();
    // moment fell back to its global locale, which is another language's
    if (name !== loaded && !name.startsWith(loaded + "-"))
        return loaded;
    const data = moment.localeData();
    // the renderers' formats, where moment can write them
    const longDateFormat = {
        LTS: getIntlTimeFormat(locale, true) ?? data.longDateFormat("LTS"),
        LT: getIntlTimeFormat(locale, false) ?? data.longDateFormat("LT"),
        L: getIntlDateFormat(locale) ?? data.longDateFormat("L"),
        LL: data.longDateFormat("LL"),
        LLL: data.longDateFormat("LLL"),
        LLLL: data.longDateFormat("LLLL"),
    };
    const changed = ["LTS", "LT", "L"].some((token) => longDateFormat[token] !== data.longDateFormat(token));
    if (!changed)
        return loaded;
    if (name === loaded)
        moment.updateLocale(name, { longDateFormat });
    else
        moment.defineLocale(name, { parentLocale: loaded, longDateFormat });
    return moment.locale(name);
};
export default applyMomentLocale;
