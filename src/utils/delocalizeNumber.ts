import getNumberSeparator from "./getNumberSeparator";
import getCurrentLocale from "./getCurrentLocale";
import isNegativeNumberText from "./internal/isNegativeNumberText";
import ccI18n from "../i18n";

/**
 * Gets the number of digits in the locale's groups: the last group before the decimal separator,
 * and the ones before it (3 and 3 for most locales, 3 and 2 for en-IN: "12,34,567").
 * @param options The number formatting options used to format the number
 * @returns The sizes, or null if the locale doesn't group digits
 */
const getGroupSizes = (
	options?: Intl.NumberFormatOptions,
): { last: number; others: number } | null => {
	const integers = Intl.NumberFormat(getCurrentLocale(ccI18n), {
		...options,
		minimumFractionDigits: 0,
		maximumFractionDigits: 0,
		minimumSignificantDigits: undefined,
		maximumSignificantDigits: undefined,
		// engines before Intl.NumberFormat v3 read "always" as the locale's own grouping, which
		// also groups a number this long
		useGrouping: "always",
	})
		.formatToParts(123456789012)
		.filter((part) => part.type === "integer")
		.map((part) => part.value.length);
	if (integers.length < 3) return null;
	return { last: integers[integers.length - 1], others: integers[1] };
};

/**
 * Whether the . and , in a value fit the locale's format. A single one always does (see
 * getDecimalSeparator). Several fit if the ones before the last are the locale's group
 * separator, the last one is the group or the decimal separator, and the digits between them form
 * the locale's groups: "1.234.567" and "1.234,5" in de, "12,34,567" in en-IN. They don't in
 * "1.234.5" or "7.5." (de), "1,234.5" (de, the group separator after the decimal separator),
 * "1,234,5" (de, the decimal separator twice) or "1.234,5" (fr, which groups with a space).
 * Every . and , counts, also one without a digit next to it: "1.234 . 5" doesn't fit in de.
 * @param value The value, without the format's own symbols (see removeFormatSymbols)
 * @param options The number formatting options used to format the number
 */
const fitsLocaleFormat = (
	value: string,
	options?: Intl.NumberFormatOptions,
): boolean => {
	const marks = Array.from(value.matchAll(/[.,]/g), (match) => match.index);
	if (marks.length < 2) return true;
	const decimal = getNumberSeparator("decimal", options);
	const group = getNumberSeparator("group", options);
	const groupMarks =
		value[marks[marks.length - 1]] === decimal ? marks.slice(0, -1) : marks;
	if (groupMarks.some((index) => value[index] !== group)) return false;
	const sizes = getGroupSizes(options);
	if (!sizes) return false;
	const digitsBetween = (start: number, end: number) =>
		value.slice(start, end).replace(/\D/g, "");
	const first = digitsBetween(0, groupMarks[0]);
	if (!/^[1-9]\d*$/.test(first) || first.length > sizes.others) return false;
	return groupMarks.every((index, i) => {
		const end = i + 1 < marks.length ? marks[i + 1] : value.length;
		const size = i + 1 < groupMarks.length ? sizes.others : sizes.last;
		return digitsBetween(index + 1, end).length === size;
	});
};

/**
 * Gets the separator the user meant as decimal separator in the given value.
 *
 * Touch keypads offer the decimal separator of the device's region, which isn't necessarily the
 * one of the current locale. So without the locale's decimal separator, a single . or , is read as
 * the decimal separator, unless it is the locale's group separator with 1–3 digits that don't
 * start with 0 before it and exactly 3 digits after it: "1.234" is 1234 in de, es and it, "7.5"
 * and "0.500" are 7.5 and 0.5.
 * @param value The value
 * @param options The number formatting options used to format the number
 */
const getDecimalSeparator = (
	value: string,
	options?: Intl.NumberFormatOptions,
): string => {
	const decimal = getNumberSeparator("decimal", options);
	if (value.includes(decimal)) return decimal;
	const marks = value.match(/[.,]/g);
	if (marks?.length !== 1) return decimal;
	const [, before, mark, after] = /(\d*)([.,])(\d*)/.exec(value)!;
	const isGroup =
		mark === getNumberSeparator("group", options) &&
		/^[1-9]\d{0,2}$/.test(before) &&
		after.length === 3;
	return isGroup ? decimal : mark;
};

/** The parts of a formatted number that are no part of the number itself */
const FORMAT_SYMBOL_PARTS: Intl.NumberFormatPartTypes[] = [
	"currency",
	"percentSign",
	"unit",
	"literal",
];

/**
 * Numbers whose formatted texts show every form of the format's symbols. The name of a unit or
 * currency takes the form of the number's plural category, which can depend on the last digits
 * and on the fraction digits shown: "1 kilogram" and "5 kilograms" in en; "1 час", "2 часа",
 * "5 часов" and "1,5 часа" in ru; "1,01 američki dolar", "0,02 američka dolara" and
 * "1,00 američkih dolara" in hr. These cover the categories of every locale in the locale data
 * of components-care (supported-locales.json), also with up to 3 fraction digits shown.
 */
const SYMBOL_FORM_SAMPLES = [
	0, 1, 2, 3, 5, 6, 7, 11, 21, 22, 25, 101, 102, 1000000, 0.1, 0.2, 0.4, 0.01,
	0.02, 0.04, 0.001, 0.002, 0.004,
];

/**
 * Removes the symbols the format writes around a number from a value: "€", "%", "kr", "CHF",
 * "Cg.", a unit or currency name in each of its forms ("kilogram", "kilograms"), and the blanks
 * between them and the number. A . or , in a symbol is no separator: "Cg. 1,234.50" (XCG in en)
 * becomes "1,234.50", whose only . is the decimal separator.
 * @param value The value
 * @param options The number formatting options used to format the number
 */
const removeFormatSymbols = (
	value: string,
	options?: Intl.NumberFormatOptions,
): string => {
	const format = Intl.NumberFormat(getCurrentLocale(ccI18n), options);
	const symbols = new Set(
		SYMBOL_FORM_SAMPLES.flatMap((sample) =>
			format
				.formatToParts(sample)
				.filter((part) => FORMAT_SYMBOL_PARTS.includes(part.type))
				.map((part) => part.value),
		),
	);
	return (
		Array.from(symbols)
			// a symbol that contains another one goes first: "kilograms" contains "kilogram", and
			// "US dollars" (currencyDisplay "name") the blank the format writes before it
			.sort((a, b) => b.length - a.length)
			.reduce((rest, symbol) => rest.split(symbol).join(""), value)
	);
};

/** The signs a number may have: the minus signs of isNegativeNumberText, and the plus sign */
const SIGNS = ["-", "\u2212", "+"];

/**
 * The forms of an apostrophe: a locale that groups digits with one (de-CH writes "1'234.5") takes
 * both, as engines differ in the one they write, and as text pasted from a word processor has "’"
 */
const APOSTROPHES = ["'", "\u2019"];

/**
 * Whether a value has a character that is no part of a number in the locale's format: a letter,
 * the symbol of another currency ("$5" where the format writes "€5.00"), a percent sign where it
 * writes none, a dash that is no minus sign ("–5"), or another mark ("#5"). Digits, blanks,
 * invisible formatting characters (such as U+200E), the signs - − and +, the separators . and ,
 * and the locale's own (an apostrophe in either form, see APOSTROPHES) are part of a number.
 * @param value The value, without the format's own symbols (see removeFormatSymbols)
 * @param options The number formatting options used to format the number
 */
const hasForeignCharacter = (
	value: string,
	options?: Intl.NumberFormatOptions,
): boolean => {
	const allowed = new Set([
		...SIGNS,
		".",
		",",
		...getNumberSeparator("decimal", options),
		...getNumberSeparator("group", options),
	]);
	if (APOSTROPHES.some((apostrophe) => allowed.has(apostrophe))) {
		APOSTROPHES.forEach((apostrophe) => allowed.add(apostrophe));
	}
	return Array.from(value).some(
		(char) => !allowed.has(char) && !/[0-9\s\p{Cf}]/u.test(char),
	);
};

/**
 * Whether a sign (see SIGNS) comes between two digits, with or without blanks and separators next
 * to it: "5-3", "5 + 3", "12.5−3", "5-.3". No format writes one there. A sign before the first
 * digit is the number's sign, and one after the last digit ("5-") is left out.
 * @param value The value, without the format's own symbols (see removeFormatSymbols)
 */
const hasSignBetweenDigits = (value: string): boolean =>
	/[0-9].*[-\u2212+].*[0-9]/s.test(value);

/**
 * Removes group separators from the given value and replaces the decimal separator with a dot for
 * usage with parseFloat(...). The symbols the format writes around a number ("€" of a currency
 * format, "Cg." of XCG) are no part of it (see removeFormatSymbols). Returns an empty string if
 * value is empty, and "NaN" if it is no number:
 * - text without a digit that is not empty ("abc", ".", "-"); blanks and the format's own symbols,
 *   which is what is left when the user deletes the digits of a formatted number, count as empty
 * - text with a letter or mark that is no part of the format's own symbols (see
 *   hasForeignCharacter): a symbol the format doesn't write ("kr. 5", or "$5" and "EUR 5" where
 *   the format writes "€5.00", "75%" where it writes no percent sign), or a typo ("5a3", "#5")
 * - text with a sign between digits ("5-3", "5 + 3", "12.5-3"; see hasSignBetweenDigits)
 * - a value whose . and , don't fit the locale's format (see fitsLocaleFormat), so that a typo
 *   such as "1.234.5" in de is not read as another number.
 *
 * The decimal separator is the locale's one, or a single . or , that can't be a group separator
 * (see getDecimalSeparator). A minus sign before the first digit ("-" or "−", also after a
 * currency symbol: "€ -5,00") becomes a leading "-"; a plus sign ("+5") is left out, and so is a
 * sign after the last digit ("5-" is 5).
 * @param value The value to "delocalize"
 * @param options The number formatting options used to format the number
 */
const delocalizeNumber = (
	value: string,
	options?: Intl.NumberFormatOptions,
): string => {
	if (value.trim() === "") return "";
	const number = removeFormatSymbols(value, options);
	if (!/[0-9]/.test(number)) return number.trim() === "" ? "" : "NaN";
	if (hasForeignCharacter(number, options)) return "NaN";
	if (hasSignBetweenDigits(number)) return "NaN";
	if (!fitsLocaleFormat(number, options)) return "NaN";
	const decimal = getDecimalSeparator(number, options);
	const unsigned = number
		.replace(new RegExp("[^0-9\\" + decimal + "]", "g"), "")
		.replace(new RegExp("\\" + decimal, "g"), ".");
	return isNegativeNumberText(number) ? "-" + unsigned : unsigned;
};

export default delocalizeNumber;
