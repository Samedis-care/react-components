import getNumberSeparator from "./getNumberSeparator";
import getCurrentLocale from "./getCurrentLocale";
import isNegativeNumberText from "./internal/isNegativeNumberText";
import ccI18n from "../i18n";

/**
 * Gets the characters that are the decimal separator of a number in the current locale: the
 * locale's own, and a . or , the locale writes nowhere in a number, as touch keypads offer the
 * separator of the device's region. These are "," in de, "." in en, and both in fr, which groups
 * with a blank. The locale's group separator is never one: "1.5" in de is 15.
 * @param options The number formatting options used to format the number
 */
const getDecimalSeparators = (options?: Intl.NumberFormatOptions): string[] => {
	const group = getNumberSeparator("group", options);
	return [getNumberSeparator("decimal", options), ".", ","].filter(
		(separator) => separator !== group,
	);
};

/** The parts of a formatted number that are no part of the number itself */
const FORMAT_SYMBOL_PARTS: Intl.NumberFormatPartTypes[] = [
	"currency",
	"percentSign",
	"unit",
	"literal",
];

/**
 * Removes the symbols the format writes around a number from a value: "€", "%", "kr", "Cg." and
 * the blanks between them and the number. A . or , in a symbol is no separator: "Cg. 1,234.50"
 * (XCG in en) becomes "1,234.50", whose only . is the decimal separator.
 * @param value The value
 * @param options The number formatting options used to format the number
 */
const removeFormatSymbols = (
	value: string,
	options?: Intl.NumberFormatOptions,
): string =>
	Intl.NumberFormat(getCurrentLocale(ccI18n), options)
		.formatToParts(1)
		.filter((part) => FORMAT_SYMBOL_PARTS.includes(part.type))
		.map((part) => part.value)
		// a symbol that contains another one goes first: "US dollars" (currencyDisplay "name")
		// contains the blank the format writes before it
		.sort((a, b) => b.length - a.length)
		.reduce((rest, symbol) => rest.split(symbol).join(""), value);

/** Leaves the digits of a text: without separators, blanks and signs */
const removeNonDigits = (text: string): string => text.replace(/[^0-9]/g, "");

/**
 * Removes group separators from the given value and replaces the decimal separator with a dot for
 * usage with parseFloat(...). The symbols the format writes around a number ("€" of a currency
 * format, "Cg." of XCG) are no part of it (see removeFormatSymbols). Returns an empty string if
 * value is empty, and "NaN" if it is no number:
 * - text without a digit that is not empty ("abc", ".", "-"); blanks and the format's own symbols,
 *   which is what is left when the user deletes the digits of a formatted number, count as empty
 * - text with a . or , after the decimal separator: the group separator ("1,234.5" in de,
 *   "1.234,5" in en), or the decimal separator again ("1.234.5" in en)
 *
 * The locale's group separator is left out wherever it stands before the decimal separator,
 * whatever the number of digits around it: in de "1.234", "1.23" and "1.5" are 1234, 123 and 15.
 * The decimal separator is the locale's one, or a . or , that is neither of the locale's
 * separators ("1.5" in fr is 1.5; see getDecimalSeparators). A minus sign before the first digit
 * ("-" or "−", also after a currency symbol: "€ -5,00") becomes a leading "-".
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
	const separators = getDecimalSeparators(options);
	const end = number.split("").findIndex((char) => separators.includes(char));
	const whole = end === -1 ? number : number.slice(0, end);
	const fraction = end === -1 ? "" : number.slice(end + 1);
	if (/[.,]/.test(fraction)) return "NaN";
	const unsigned =
		removeNonDigits(whole) +
		(end === -1 ? "" : "." + removeNonDigits(fraction));
	return isNegativeNumberText(number) ? "-" + unsigned : unsigned;
};

export default delocalizeNumber;
