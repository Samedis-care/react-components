import { jsx as _jsx } from "react/jsx-runtime";
import React, { useCallback, useState } from "react";
import TextFieldWithHelp from "../TextFieldWithHelp";
import parseLocalizedNumber from "../../../utils/parseLocalizedNumber";
import useCurrentLocale from "../../../utils/useCurrentLocale";
import useCCTranslations from "../../../utils/useCCTranslations";
import useCommitOnEnter from "../../../utils/internal/useCommitOnEnter";
import addSlotAttributes from "../../../utils/internal/addSlotAttributes";
const DecimalInputField = (props, ref) => {
    const { value: valueProp, onChange, onBlur, onKeyDown, format, ...muiProps } = props;
    // undefined is an empty field, as null: a switch between the two is no new value
    const value = valueProp ?? null;
    const { t } = useCCTranslations();
    const locale = useCurrentLocale();
    // the text typed since the last commit, or null while the field is not edited. Only
    // an edit is committed, so tabbing through the field never stores the shown (rounded)
    // text in place of the value. Without an edit the text is derived from value, locale
    // and format on every render.
    const [draft, setDraft] = useState(null);
    // set by a blur whose text does not parse, and shown as the helper text while that
    // text stays
    const [parseError, setParseError] = useState(false);
    // a new value replaces the typed text, and with it its error (Object.is, so a NaN
    // value is no change)
    const [draftValue, setDraftValue] = useState(value);
    if (!Object.is(draftValue, value)) {
        setDraftValue(value);
        setDraft(null);
        setParseError(false);
    }
    const text = draft ?? (value !== null ? value.toLocaleString(locale, format) : "");
    // commits an edit: on the blur after it, and on Enter, as Enter in a form's input submits
    // the form without a blur
    const commit = useCallback((event) => {
        if (draft === null || !onChange)
            return;
        const parsed = parseLocalizedNumber(event.target.value, format);
        if (parsed !== null && Number.isNaN(parsed)) {
            // keeps the text, and with it the previous value, until a valid edit
            setParseError(true);
            return;
        }
        setParseError(false);
        // shows the value the parent keeps from here on, even when it does not change
        setDraft(null);
        onChange(event, parsed);
    }, [draft, format, onChange]);
    const handleBlur = useCallback((event) => {
        if (onBlur)
            onBlur(event);
        commit(event);
    }, [commit, onBlur]);
    const handleKeyDown = useCommitOnEnter(commit, onKeyDown);
    // on change handling
    const handleChange = useCallback((event) => {
        setDraft(event.target.value);
    }, []);
    return (_jsx(TextFieldWithHelp, { ...muiProps, ref: ref, value: text, onChange: handleChange, onBlur: handleBlur, onKeyDown: handleKeyDown, error: parseError || muiProps.error, helperText: parseError
            ? t("standalone.uikit.number-input.invalid", {
                EXAMPLE: (1234.56).toLocaleString(locale, format),
            })
            : muiProps.helperText, slotProps: addSlotAttributes(muiProps.slotProps, "htmlInput", {
            inputMode: "decimal",
            // on the input, where it wins over a type passed as a prop or in
            // slotProps.htmlInput: the formatted text is no value of a number input
            type: "text",
        }), inputMode: "decimal", 
        // a single-line text box, also for props spread from a wider type
        multiline: false, select: false }));
};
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
export default React.memo(React.forwardRef(DecimalInputField));
