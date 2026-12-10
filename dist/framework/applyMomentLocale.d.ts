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
declare const applyMomentLocale: (locale: string) => string;
export default applyMomentLocale;
