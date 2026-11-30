import React from "react";
import ModelRenderParams from "../../../RenderParams";
import TypeEnumMulti from "../../TypeEnumMulti";
import { EnumValue } from "../../TypeEnum";
/**
 * The wrapButton of ModelDataTypeEnumMultiCheckboxRendererMUI: returns what the
 * group shows for one value, the checkbox with its label (btn) or an element
 * around it, e.g. to space or annotate it. Called on every render for each
 * value that is not invisible. The elements form a list: give the one returned
 * a key, e.g. `value.value`.
 * @param btn The checkbox with its label (a FormControlLabel)
 * @param value The enum value the checkbox is for
 * @typeParam T The enum's values
 */
export type ModelDataTypeEnumMultiCheckboxRendererMUIWrapButtonFunc<T extends string = string> = (btn: React.ReactElement, value: EnumValue<T>) => React.ReactElement;
/**
 * Renders TypeEnumMulti as checkboxes
 */
declare class RendererEnumRadio<T extends string = string> extends TypeEnumMulti<T> {
    protected horizontal: boolean;
    protected wrapButton: ModelDataTypeEnumMultiCheckboxRendererMUIWrapButtonFunc<T>;
    constructor(values: EnumValue<T>[], horizontal?: boolean, wrapButton?: ModelDataTypeEnumMultiCheckboxRendererMUIWrapButtonFunc<T>);
    render(params: ModelRenderParams<T[]>): React.ReactElement;
}
export default RendererEnumRadio;
