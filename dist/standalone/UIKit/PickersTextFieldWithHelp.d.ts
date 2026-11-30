import React from "react";
import { UIInputProps, UiKitPickersTextField } from "./CommonStyles";
import { PickersTextFieldProps } from "@mui/x-date-pickers";
export interface PickersTextFieldWithHelpProps extends UIInputProps {
    /**
     * Optional callback which opens a dialog with information about the field
     */
    openInfo?: () => void;
    /**
     * Clears the picker's value, e.g. `() => onChange(null)`: called without
     * arguments when the touch Clear button is pressed. Focus then moves to the
     * date's first section, as after the clear button of MUI X's own fields,
     * since the Clear button goes away with the value. The field holds no value
     * of its own to clear, so without this there is no Clear button. DateInput
     * and DateTimeInput pass it. Default: none.
     */
    customHandleClear?: () => void;
    /**
     * Hides the Clear button. That button is only rendered on touch devices,
     * with `customHandleClear`, while the field has a value and is neither
     * disabled nor read-only (the picker's `readOnly`, which reaches the field
     * as `slotProps.input.readOnly`).
     * @default false
     */
    disableClearable?: boolean;
}
export declare const UiKitPickersTextFieldWithState: typeof UiKitPickersTextField;
declare const TextFieldWithHelp: React.ForwardRefExoticComponent<PickersTextFieldWithHelpProps & PickersTextFieldProps & React.RefAttributes<HTMLDivElement>>;
declare const _default: typeof TextFieldWithHelp;
export default _default;
