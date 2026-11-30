import React from "react";
import ModelRenderParams from "../../../RenderParams";
import TypeEnum, { EnumValue } from "../../TypeEnum";
/**
 * The wrapButton of ModelDataTypeEnumRadioRendererMUI: returns what the radio
 * group shows for one value, the radio button with its label (btn) or an
 * element around it, e.g. to space or annotate it. Called on every render for
 * each value that is not invisible. The elements form a list: give the one
 * returned a key, e.g. `value.value`.
 * @param btn The radio button with its label (a FormControlLabel)
 * @param value The enum value the button is for
 * @typeParam T The enum's values
 */
export type ModelDataTypeEnumRadioRendererMUIWrapButtonFunc<T extends string = string> = (btn: React.ReactElement, value: EnumValue<T>) => React.ReactElement;
/**
 * Renders TypeEnum as radio buttons
 */
declare class RendererEnumRadio<T extends string = string> extends TypeEnum<T> {
    protected horizontal: boolean;
    protected wrapButton: ModelDataTypeEnumRadioRendererMUIWrapButtonFunc<T>;
    constructor(values: EnumValue<T>[], defaultValue: NoInfer<T>, horizontal?: boolean, wrapButton?: ModelDataTypeEnumRadioRendererMUIWrapButtonFunc<T>, numericMode?: boolean);
    render(params: ModelRenderParams<T>): React.ReactElement;
}
export default RendererEnumRadio;
