import React from "react";
import { TextFieldProps } from "@mui/material";
import { TextFieldWithHelpProps } from "../TextFieldWithHelp";
/**
 * The props of CurrencyInput, which also takes MUI's `TextFieldProps` except
 * `type`, `multiline` and `select`: its input is a single-line text box with
 * `type="text"`, whatever a spread of props or `slotProps.htmlInput` passes,
 * as a number input shows no formatted text such as "€1,234.50" and would
 * leave the field empty.
 */
export interface CurrencyInputProps extends TextFieldWithHelpProps {
    /**
     * The currency of the amount, an ISO 4217 code (`"EUR"`, `"JPY"`). It sets
     * how the amount is shown and the decimals it is rounded to on commit: 2 for
     * EUR, 0 for JPY. A well-formed code `Intl` doesn't know (`"XYZ"`) is shown
     * as the code, with two decimals.
     *
     * A currency that `Intl` rejects does not throw, and is reported (see
     * `disableErrorReporting`):
     * - a text that is not three letters (`"EURO"`, `"€"`) is shown as if it
     *   were a code, where the language puts one ("EURO 1,234.50" in en,
     *   "1.234,50 EURO" in de);
     * - a missing one (`""`, or `undefined` or `null` from untyped data) leaves
     *   the currency out: the plain amount ("1,234.50").
     *
     * Both round to two decimals, and the field reads back the text it shows.
     *
     * While the field holds no amount (`value` is `null`), it shows the
     * currency beside the input, on the side where the language puts it
     * (before the number in en, after it in de): the symbol ("€"), the code of
     * a currency `Intl` doesn't know, or the text of a malformed currency;
     * nothing while the currency is missing. The currency is also part of the input's
     * description, after the helper text and before the ids given in
     * `slotProps.htmlInput["aria-describedby"]` (in a form, its message). An
     * amount names the currency in its own text ("€1,234.50"), so the field
     * shows it there only.
     */
    currency: string;
    /**
     * The amount, or `null` for an empty field, which shows the currency beside
     * the input (see `currency`)
     */
    value: number | null;
    /**
     * Called once on the blur after the user edited the text, with the amount
     * rounded to the currency's minor units, or `null` for an emptied field
     * (nothing but the currency symbol left counts as empty).
     * Enter after an edit calls it too, before a form around the field submits:
     * the field then shows the amount the parent keeps, as after a blur, and
     * the next blur calls it only after a further edit.
     * Typing does not call it, emptying the field and the touch Clear button
     * included, and neither does a blur or Enter without an edit. `onBlur`, if
     * given, runs first on a blur. Not called when the text is no number
     * (`"abc"`, `"-"`, `"."`), or has a "." or "," after the decimal separator
     * (`"1,234.5"` in de): the field keeps the previous amount and shows a
     * message in place of `helperText` until a valid edit or a new `value`,
     * `currency` or language.
     *
     * The language's group separator is ignored wherever it stands before the
     * decimal separator, so digits can be added to a grouped amount and deleted
     * from it: in de, `"1.2345,00 €"` is 12345, `"1.23 €"` is 123 and `"1.5"` is 15.
     * The decimals start at the language's decimal separator, or at a "." or ","
     * it writes nowhere in a number (`"1.5"` in fr, which groups with a blank, is
     * 1.5).
     * @param evt The last change event of the edit, not the blur or keydown event
     * @param value The amount, or `null` for an empty field
     */
    onChange?: (evt: React.ChangeEvent<HTMLTextAreaElement | HTMLInputElement>, value: number | null) => void;
    /**
     * Don't report a currency that `Intl` rejects (see `currency`), for an
     * amount whose currency may be missing on purpose.
     *
     * By default (`false`) each CurrencyInput reports it once while it shows an
     * amount, not again on a re-render with the same currency: to the error
     * reporter (source "CurrencyInput", extra `{ style: "currency", currency }`;
     * Sentry unless the app calls `configureErrorReporting`) and through
     * `console.error`. With `true` it does neither; the field is the same.
     */
    disableErrorReporting?: boolean;
}
/**
 * A text field for an amount of money in a currency, formatted in the
 * components-care language. A `ref` gets the field's root `<div>` (MUI's
 * `FormControl`), as on MUI's `TextField`; `inputRef` gets the `<input>`.
 *
 * Without an amount, the field shows the currency beside the input, as an
 * `InputAdornment`, and the input's description names it (see `currency`).
 */
declare const _default: React.NamedExoticComponent<Omit<CurrencyInputProps & Omit<TextFieldProps, "type" | "select" | "onChange" | "value" | "multiline">, "ref"> & React.RefAttributes<HTMLDivElement>>;
export default _default;
