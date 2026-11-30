import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import React, { useCallback, useRef, useState } from "react";
import { IconButton, InputAdornment } from "@mui/material";
import { Clear as ClearIcon, Info as InfoIcon } from "@mui/icons-material";
import { InputLabelConfig, UiKitPickersTextField, } from "./CommonStyles";
import isTouchDevice from "../../utils/isTouchDevice";
import accessSlotProps from "../../utils/internal/accessSlotProps";
import { withMuiFieldState } from "./MuiFieldState";
import useCCTranslations from "../../utils/useCCTranslations";
import { useRefComposer } from "react-ref-composer";
export const UiKitPickersTextFieldWithState = withMuiFieldState(UiKitPickersTextField);
const TextFieldWithHelp = React.forwardRef(function PickersTextFieldWithHelpInner(props, ref) {
    const { openInfo, customHandleClear, disableClearable, warning, dirty, onChange, ...muiProps } = props;
    const { t } = useCCTranslations();
    // handle clear
    const [hasInputValue, setHasInputValue] = useState(!!muiProps.defaultValue);
    const hasValue = muiProps.value == null ? hasInputValue : !!muiProps.value;
    const composeSectionListRef = useRefComposer();
    const sectionListRef = useRef(null);
    const handleClear = useCallback((evt) => {
        evt.stopPropagation();
        if (!customHandleClear)
            return;
        customHandleClear();
        // the Clear button unmounts with the value: keep focus in the field
        sectionListRef.current?.getSectionContent(0)?.focus();
    }, [customHandleClear]);
    // keep "hasValue" up to date
    const handleChange = useCallback((evt) => {
        if (onChange)
            onChange(evt);
        setHasInputValue(!!evt.target.value);
    }, [onChange]);
    // render
    const inputSlotProps = muiProps.slotProps?.input;
    const existingEndAdornment = inputSlotProps?.endAdornment;
    // a read-only picker passes its readOnly as slotProps.input.readOnly
    const showClear = isTouchDevice() &&
        !!customHandleClear &&
        hasValue &&
        !muiProps.disabled &&
        !inputSlotProps?.readOnly &&
        !disableClearable;
    const hasEndAdornment = !!(showClear || openInfo || existingEndAdornment);
    return (_jsx(UiKitPickersTextFieldWithState, { ref: ref, ...muiProps, warning: warning, dirty: dirty, onChange: handleChange, sectionListRef: composeSectionListRef(sectionListRef, muiProps.sectionListRef), slotProps: {
            ...muiProps.slotProps,
            input: {
                ...inputSlotProps,
                endAdornment: hasEndAdornment ? (_jsx(_Fragment, { children: _jsxs(InputAdornment, { position: "end", children: [showClear && (_jsx(IconButton, { onClick: handleClear, size: "small", "aria-label": t("standalone.uikit.clear"), children: _jsx(ClearIcon, {}) })), typeof existingEndAdornment === "string"
                                ? existingEndAdornment
                                : existingEndAdornment?.props?.children, openInfo && (_jsx(IconButton, { onClick: openInfo, size: "small", "aria-label": t("standalone.uikit.info"), children: _jsx(InfoIcon, { color: "disabled" }) }))] }) })) : undefined,
            },
            // an object, resolved from a function form (as MUI's TextField takes it):
            // PickersTextField spreads it and reads its shrink for the outline's notch
            inputLabel: {
                ...InputLabelConfig,
                ...accessSlotProps(props, muiProps.slotProps?.inputLabel),
            },
        } }));
});
export default React.memo(TextFieldWithHelp);
