import React from "react";

/**
 * The marker of a slider in ColorInput's picker, at the slider's value: a
 * ring around the picked color on the saturation area, a knob on the hue and
 * opacity tracks. react-color renders it with its slider's props, which it
 * ignores. ColorInputPicker's styles draw it (as react-color's
 * ChromePointerCircle and ChromePointer look) through its class, also in
 * forced colors.
 */
const ColorInputPickerPointer = () => (
	<div className="CcColorInputPicker-pointer" />
);

export default React.memo(ColorInputPickerPointer);
