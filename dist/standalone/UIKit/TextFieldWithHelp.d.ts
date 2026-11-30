import React from "react";
import { UIInputProps, UiKitTextField } from "./CommonStyles";
export interface TextFieldWithHelpProps extends UIInputProps {
    /**
     * Renders an info button ("More information", in the library's language)
     * at the end of the field, and calls this without arguments when the
     * button is clicked or pressed with Enter or Space. Showing the information,
     * e.g. in a dialog, is up to the caller.
     *
     * The click stops at the button, as the touch Clear button's does: an
     * `onClick` of the field or of its ancestors does not run for it (ColorInput
     * does not open its picker). Focus stays on the button, so a dialog that
     * gives focus back when it closes, as MUI's Dialog does, returns it there.
     */
    openInfo?: () => void;
    /**
     * Replaces what the touch Clear button does: called without arguments
     * when it is pressed. Without it, the button empties the text input, so
     * `onChange` receives an event whose `target.value` is `""`.
     *
     * Either way, focus then moves to the input (in a `select`, to the
     * select), since the Clear button goes away with the value.
     *
     * A `select` has no such default: it shows the Clear button only when
     * this is set.
     */
    customHandleClear?: () => void;
    /**
     * Hides the Clear button. That button is only rendered on touch devices,
     * while the field shows a value (`0` included) and its input can be
     * edited: not while the field is `disabled`, nor while `slotProps.input`
     * or `slotProps.htmlInput` sets `readOnly` or `disabled`. In a `select`
     * only with `customHandleClear`.
     * @default false
     */
    disableClearable?: boolean;
}
export declare const UiKitTextFieldWithState: typeof UiKitTextField;
declare const _default: React.NamedExoticComponent<(Omit<TextFieldWithHelpProps & import("@mui/material").FilledTextFieldProps, "ref"> | Omit<TextFieldWithHelpProps & import("@mui/material").OutlinedTextFieldProps, "ref"> | Omit<TextFieldWithHelpProps & import("@mui/material").StandardTextFieldProps, "ref">) & React.RefAttributes<HTMLDivElement>>;
export default _default;
