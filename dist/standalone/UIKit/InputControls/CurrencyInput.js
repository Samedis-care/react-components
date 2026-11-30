import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import React, { useCallback, useEffect, useId, useMemo, useState, } from "react";
import { InputAdornment, Typography, } from "@mui/material";
import TextFieldWithHelp from "../TextFieldWithHelp";
import parseLocalizedNumber from "../../../utils/parseLocalizedNumber";
import useCurrentLocale from "../../../utils/useCurrentLocale";
import useCCTranslations from "../../../utils/useCCTranslations";
import useCommitOnEnter from "../../../utils/internal/useCommitOnEnter";
import addSlotAttributes from "../../../utils/internal/addSlotAttributes";
import accessSlotProps from "../../../utils/internal/accessSlotProps";
import formatLocalizedNumber, { getCurrencyFallback, getCurrencyPlacement, isWellFormedCurrency, removeCurrencyText, } from "../../../utils/internal/formatLocalizedNumber";
import useCurrencyErrorReport from "../useCurrencyErrorReport";
/**
 * Shows the currency beside the input, next to its text: after the start
 * adornment of `slotProps.input` if the language puts the currency before the
 * number, else before the content of its end adornment. The currency describes
 * the input before the ids in `slotProps.htmlInput["aria-describedby"]` (in a
 * form, its message), as it is shown above them; TextFieldWithHelp puts the
 * helper text first.
 * @param slotProps The caller's `slotProps`
 * @param currency The currency and its side
 * @param id The id of the element that shows the currency, for the input's
 * description
 * @returns A copy of `slotProps` whose `input` and `htmlInput` slots, both
 * functions, add the currency to what the caller's give (objects or functions)
 */
const addCurrency = (slotProps, currency, id) => ({
    ...slotProps,
    htmlInput: (ownerState) => {
        const own = accessSlotProps(ownerState, slotProps?.htmlInput);
        return {
            ...own,
            "aria-describedby": [id, own?.["aria-describedby"]]
                .filter(Boolean)
                .join(" "),
        };
    },
    input: (ownerState) => {
        const own = accessSlotProps(ownerState, slotProps?.input);
        if (currency.before) {
            return {
                ...own,
                startAdornment: (_jsxs(_Fragment, { children: [own?.startAdornment, _jsx(InputAdornment, { position: "start", id: id, children: currency.text })] })),
            };
        }
        // TextFieldWithHelp shows the content of the end adornment (a text, or
        // the children of an element) in an InputAdornment of its own
        const end = own?.endAdornment;
        return {
            ...own,
            endAdornment: (_jsxs(_Fragment, { children: [_jsx(Typography, { id: id, color: "textSecondary", children: currency.text }), typeof end === "string"
                        ? end
                        : end?.props
                            ?.children] })),
        };
    },
});
const CurrencyInput = (props, ref) => {
    const { value, onChange, onBlur, onKeyDown, currency, disableErrorReporting, ...muiProps } = props;
    const { t } = useCCTranslations();
    const locale = useCurrentLocale();
    const numberFormatOptions = useMemo(() => ({
        style: "currency",
        currency,
    }), [currency]);
    // what the text is read back with: the options it is formatted with, or, for
    // a currency Intl rejects, the ones it is formatted with in their place
    const readFormat = useMemo(() => isWellFormedCurrency(currency)
        ? { options: numberFormatOptions, currencyText: null }
        : getCurrencyFallback(numberFormatOptions), [currency, numberFormatOptions]);
    // the currency beside a field without an amount, and its side; an amount
    // shows it in its text
    const currencyPlacement = useMemo(() => (value == null ? getCurrencyPlacement(locale, readFormat) : null), [locale, readFormat, value]);
    const currencyId = useId();
    const slotProps = useMemo(() => currencyPlacement
        ? addCurrency(muiProps.slotProps, currencyPlacement, currencyId)
        : muiProps.slotProps, [currencyId, currencyPlacement, muiProps.slotProps]);
    const formatNumber = useCallback((value) => value != null
        ? formatLocalizedNumber(value, locale, numberFormatOptions).text
        : "", [locale, numberFormatOptions]);
    const parseNumber = useCallback((text) => parseLocalizedNumber(removeCurrencyText(text, locale, readFormat), readFormat.options), [locale, readFormat]);
    const formatted = useMemo(() => value != null
        ? formatLocalizedNumber(value, locale, numberFormatOptions)
        : null, [locale, numberFormatOptions, value]);
    const valueFormatted = formatted ? formatted.text : "";
    useCurrencyErrorReport("CurrencyInput", formatted?.currencyError ?? null, disableErrorReporting, "currency", currency);
    const [valueInternal, setValueInternal] = useState(valueFormatted);
    // set by a blur whose text does not parse, and shown as the helper text
    const [parseError, setParseError] = useState(false);
    // a new value, currency or language replaces the text, and with it its error
    useEffect(() => {
        setValueInternal(formatNumber(value));
        setParseError(false);
    }, [formatNumber, value]);
    const [lastChangeEvent, setLastChangeEvent] = useState(null);
    // on change handling
    const handleChange = useCallback((event) => {
        if (!onChange)
            return;
        setValueInternal(event.target.value);
        event.persist();
        setLastChangeEvent(event);
    }, [onChange]);
    // commits an edit: on the blur after it, and on Enter, as Enter in a form's input submits
    // the form without a blur
    const commit = useCallback(() => {
        if (lastChangeEvent) {
            const value = parseNumber(valueInternal);
            if (value != null && isNaN(value)) {
                setParseError(true);
            }
            else if (onChange) {
                setParseError(false);
                // we parse here so decimal points are limited and view always matches data
                onChange(lastChangeEvent, parseNumber(formatNumber(value)));
                setLastChangeEvent(null);
            }
        }
    }, [formatNumber, lastChangeEvent, onChange, parseNumber, valueInternal]);
    const handleBlur = useCallback((evt) => {
        if (onBlur)
            onBlur(evt);
        commit();
    }, [commit, onBlur]);
    const handleKeyDown = useCommitOnEnter(commit, onKeyDown);
    // component rendering
    return (_jsx(TextFieldWithHelp, { ...muiProps, ref: ref, value: lastChangeEvent ? valueInternal : valueFormatted, onChange: handleChange, onBlur: handleBlur, onKeyDown: handleKeyDown, error: parseError || muiProps.error, helperText: parseError
            ? t("standalone.uikit.number-input.invalid", {
                EXAMPLE: formatNumber(1234.56),
            })
            : muiProps.helperText, slotProps: addSlotAttributes(slotProps, "htmlInput", {
            inputMode: "decimal",
            // on the input, where it wins over a type passed as a prop or in
            // slotProps.htmlInput: the formatted text is no value of a number input
            type: "text",
        }), inputMode: "decimal", 
        // a single-line text box, also for props spread from a wider type
        multiline: false, select: false }));
};
/**
 * A text field for an amount of money in a currency, formatted in the
 * components-care language. A `ref` gets the field's root `<div>` (MUI's
 * `FormControl`), as on MUI's `TextField`; `inputRef` gets the `<input>`.
 *
 * Without an amount, the field shows the currency beside the input, as an
 * `InputAdornment`, and the input's description names it (see `currency`).
 */
export default React.memo(React.forwardRef(CurrencyInput));
