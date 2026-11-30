import React from "react";
import ModelRenderParams from "../../../RenderParams";
import TypeDateNullable from "../../TypeDateNullable";
import { DateInput } from "../../../../../standalone";
import { IDataGridColumnDef } from "../../../../../standalone/DataGrid/DataGrid";
/**
 * The params of ModelDataTypeDateNullableRendererCC: the props of the DateInput
 * it renders while the field is editable, except those it takes from the field
 * or sets itself (name, value, label, disabled, onChange, onBlur, error,
 * autoFocus, onError, fullWidth, clearable, helperText). It also sets required,
 * warning and dirty from the field, over the ones given here.
 */
export type RendererDateNullableProps = Omit<Parameters<typeof DateInput>[0], "name" | "value" | "label" | "disabled" | "onChange" | "onBlur" | "error" | "autoFocus" | "onError" | "fullWidth" | "clearable" | "helperText">;
/**
 * Renders Date with Date Selector
 */
declare class RendererDateNullable extends TypeDateNullable {
    props?: RendererDateNullableProps;
    constructor(props?: RendererDateNullableProps);
    render(params: ModelRenderParams<Date | null>): React.ReactElement;
    dataGridColumnSizingHint: () => IDataGridColumnDef["width"];
}
export default RendererDateNullable;
