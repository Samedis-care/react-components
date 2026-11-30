import { jsx as _jsx } from "react/jsx-runtime";
import React, { useMemo } from "react";
import LocalizedDateTimePicker from "../../../standalone/LocalizedDateTimePickers/LocalizedDateTimePicker";
import accessSlotProps from "../../../utils/internal/accessSlotProps";
import PickersTextFieldWithHelp from "../PickersTextFieldWithHelp";
const DateTimeInput = (props) => {
    const { openInfo, required, error, fullWidth, onBlur, helperText, disableClearable, ...muiProps } = props;
    const consumerSlots = muiProps.slots;
    // the consumer's slots come last, so a text field it passes wins
    const slots = useMemo(() => ({ textField: PickersTextFieldWithHelp, ...consumerSlots }), [consumerSlots]);
    // The props only the components-care text field reads, which another one
    // would pass on to the DOM. Its Clear needs a controlled value: the picker
    // holds an uncontrolled one itself, which the button could not empty.
    const { value, onChange, onAccept } = muiProps;
    const clearProps = slots.textField === PickersTextFieldWithHelp
        ? {
            ...(value !== undefined && {
                customHandleClear: () => {
                    // what MUI's own clear button of the field reports, an empty
                    // value being valid
                    const context = { validationError: null, source: "unknown" };
                    onChange?.(null, context);
                    onAccept?.(null, context);
                },
            }),
            ...(disableClearable !== undefined && { disableClearable }),
        }
        : null;
    return (_jsx(LocalizedDateTimePicker, { ...muiProps, 
        // the picker owns these four: it builds the text field slot props itself, so
        // passing them down through slotProps.textField would be overwritten there
        required: required, error: error, fullWidth: fullWidth, onBlur: onBlur, slots: slots, slotProps: {
            ...muiProps.slotProps,
            textField: (ownerState) => {
                const orgSlotProps = accessSlotProps(ownerState, muiProps.slotProps?.textField);
                return {
                    openInfo,
                    ...clearProps,
                    ...orgSlotProps,
                    // only where the caller gave one, so a helper text passed through
                    // slotProps.textField is not overwritten with undefined
                    ...(helperText === undefined ? {} : { helperText }),
                };
            },
        } }));
};
export default React.memo(DateTimeInput);
