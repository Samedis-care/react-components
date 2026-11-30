import React from "react";
import { SwitchProps } from "@mui/material";
import ModelRenderParams from "../../../RenderParams";
import TypeBoolean from "../../TypeBoolean";
/**
 * The params of ModelDataTypeBooleanSwitchRendererMUI
 */
export interface ModelDataTypeBooleanSwitchRendererMUIProps {
    /**
     * Props of the MUI Switch it renders while the field is editable (size,
     * color and the like), except those it takes from the field. It also sets
     * id from the field, and adds aria-invalid and aria-describedby to
     * `slotProps.input`
     */
    switchProps: Omit<SwitchProps, "name" | "checked" | "disabled" | "onChange" | "onBlur" | "autoFocus">;
}
/**
 * Renders a TypeBoolean field as Switch
 */
declare class RendererBooleanSwitch extends TypeBoolean {
    invert?: boolean;
    props?: ModelDataTypeBooleanSwitchRendererMUIProps;
    constructor(invert?: boolean, props?: ModelDataTypeBooleanSwitchRendererMUIProps);
    render(params: ModelRenderParams<boolean>): React.ReactElement;
}
export default RendererBooleanSwitch;
