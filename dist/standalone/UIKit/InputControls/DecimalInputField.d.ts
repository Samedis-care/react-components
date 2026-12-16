import React from "react";
import { TextFieldProps } from "@mui/material";
import { TextFieldWithHelpProps } from "../TextFieldWithHelp";
/**
 * The props of DecimalInputField, which also takes MUI's `TextFieldProps` except
 * `type`, `multiline` and `select`: its input is a single-line text box with
 * `type="text"`, whatever a spread of props or `slotProps.htmlInput` passes,
 * as a number input shows no formatted text such as "1,234.5" and would
 * leave the field empty.
 */
export interface DecimalInputFieldProps extends TextFieldWithHelpProps {
    /**
     * The number, or `null` for an empty field (`undefined`, which untyped data
     * can hold, is taken as `null`). While the user is not editing the text,
     * the field shows this value formatted with `format` in the
     * components-care language, and follows every change of the three. After a
     * commit it shows the value the parent keeps, which can differ from the
     * typed text (a clamped or rounded number). A new value also replaces text
     * the user is typing.
     */
    value: number | null;
    /**
     * `Intl.NumberFormatOptions` for the shown text, e.g.
     * `{ maximumFractionDigits: 2 }`. Read on every render. The typed text is
     * read with the same options, so the field reads its own text back: with
     * `{ style: "percent" }` the value 0.75 shows as "75%", and a typed "80%"
     * or "80" is 0.8; the symbols of a currency, unit or percent format may be
     * typed or left out. Takes no `notation`, `compactDisplay` or
     * `currencySign`: their text ("1.2K", "($5.00)") does not read back as the
     * number.
     * @default undefined (at most 3 fraction digits, grouped)
     */
    format?: Omit<Intl.NumberFormatOptions, "notation" | "compactDisplay" | "currencySign">;
    /**
     * Called on the blur after the user edited the text, with the number the
     * text shows in `format`, and on Enter after an edit, before a form around
     * the field submits (the field then shows the value the parent keeps, as
     * after a blur, and the next blur calls it only after a further edit).
     * Typing alone, and a blur or Enter without an edit, never call it. Not
     * called when the text does not parse (a separator without a digit, such
     * as `"."`, or a "." or "," after the decimal separator, such as
     * `"1,234.5"` in de): the field keeps the text and the previous value, and
     * shows a message in place of `helperText` until a valid edit or a new
     * `value`.
     *
     * The language's group separator is ignored wherever it stands before the
     * decimal separator, so digits can be added to a grouped number and deleted
     * from it: in de, `"1.2345"` is 12345, `"1.23"` is 123 and `"1.5"` is 15. The
     * decimals start at the language's decimal separator, or at a "." or "," it
     * writes nowhere in a number (`"1.5"` in fr, which groups with a blank, is 1.5).
     * @param evt The blur event, or the keydown event of Enter, although typed
     * as a change event; `evt.target` is the input, so `evt.target.name` is its
     * `name`
     * @param value The number; `null` for an empty field, or one with nothing
     * but the symbols of `format` (such as `"%"`)
     */
    onChange?: (evt: React.ChangeEvent<HTMLTextAreaElement | HTMLInputElement>, value: number | null) => void;
}
/**
 * A text field for a decimal number, formatted in the components-care
 * language. A `ref` gets the field's root `<div>` (MUI's `FormControl`), as on
 * MUI's `TextField`; `inputRef` gets the `<input>`.
 *
 * A unit ("s", "kg") goes into `slotProps.input.endAdornment`, as on MUI's
 * `TextField`. To make it part of the input's description, so that a screen
 * reader names it with the number, give an element inside the adornment an
 * `id` that is unique on the page, and pass that id in
 * `slotProps.htmlInput["aria-describedby"]`: the description is then the
 * helper text followed by the unit. The `id` goes on an element inside the
 * `InputAdornment`, not on the `InputAdornment`, as the field shows the
 * adornment's content in an `InputAdornment` of its own:
 * ```tsx
 * <DecimalInputField
 *   label="Timeout"
 *   value={timeout}
 *   onChange={handleTimeout}
 *   slotProps={{
 *     input: {
 *       endAdornment: (
 *         <InputAdornment position="end">
 *           <span id="timeout-unit">s</span>
 *         </InputAdornment>
 *       ),
 *     },
 *     htmlInput: { "aria-describedby": "timeout-unit" },
 *   }}
 * />
 * ```
 */
declare const _default: React.NamedExoticComponent<Omit<DecimalInputFieldProps & Omit<TextFieldProps, "type" | "select" | "onChange" | "value" | "multiline">, "ref"> & React.RefAttributes<HTMLDivElement>>;
export default _default;
