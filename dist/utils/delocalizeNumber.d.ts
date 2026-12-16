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
declare const delocalizeNumber: (value: string, options?: Intl.NumberFormatOptions) => string;
export default delocalizeNumber;
