import React from "react";
import {
	FormControlLabel,
	FormHelperText,
	Switch,
	SwitchProps,
	Typography,
} from "@mui/material";
import ModelRenderParams from "../../../RenderParams";
import TypeBoolean from "../../TypeBoolean";
import ccI18n from "../../../../../i18n";
import {
	FormControlFieldsetCC,
	labelWithDirtyText,
} from "../../../../../standalone/UIKit/MuiFieldState";
import addSlotAttributes from "../../../../../utils/internal/addSlotAttributes";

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
	switchProps: Omit<
		SwitchProps,
		"name" | "checked" | "disabled" | "onChange" | "onBlur" | "autoFocus"
	>;
}

/**
 * Renders a TypeBoolean field as Switch
 */
class RendererBooleanSwitch extends TypeBoolean {
	invert?: boolean;
	props?: ModelDataTypeBooleanSwitchRendererMUIProps;

	constructor(
		invert?: boolean,
		props?: ModelDataTypeBooleanSwitchRendererMUIProps,
	) {
		super();

		this.invert = invert;
		this.props = props;
	}

	render(params: ModelRenderParams<boolean>): React.ReactElement {
		const {
			visibility,
			field,
			value,
			label,
			handleChange,
			handleBlur,
			errorMsg,
			warningMsg,
			dirty,
			autoFocus,
			id,
			messageId,
			describedBy,
		} = params;

		if (visibility.disabled) return <></>;
		if (visibility.hidden) {
			return (
				<input
					type="hidden"
					name={field}
					checked={value}
					readOnly
					aria-hidden={"true"}
				/>
			);
		}
		if (visibility.editable) {
			if (visibility.grid) throw new Error("Not supported");

			return (
				<FormControlFieldsetCC
					required={visibility.required}
					error={!!errorMsg}
					warning={!!warningMsg}
					dirty={dirty}
					component={"fieldset"}
				>
					<FormControlLabel
						control={
							<Switch
								{...this.props?.switchProps}
								name={field}
								checked={this.invert ? !value : value}
								disabled={visibility.readOnly}
								onChange={(
									evt: React.ChangeEvent<HTMLInputElement>,
									checked: boolean,
								) => {
									handleChange(
										evt.target.name,
										this.invert ? !checked : checked,
									);
								}}
								onBlur={handleBlur}
								data-name={field}
								autoFocus={autoFocus}
								id={id}
								slotProps={addSlotAttributes(
									this.props?.switchProps.slotProps,
									"input",
									{
										"aria-invalid": !!errorMsg,
										"aria-describedby": describedBy,
									},
								)}
							/>
						}
						label={labelWithDirtyText(label, dirty)}
					/>
					<FormHelperText id={messageId}>
						{errorMsg || warningMsg}
					</FormHelperText>
				</FormControlFieldsetCC>
			);
		}
		return (
			<Typography>
				{!visibility.grid && `${label}: `}
				{value
					? ccI18n.t("backend-integration.model.types.renderers.boolean.true")
					: ccI18n.t("backend-integration.model.types.renderers.boolean.false")}
			</Typography>
		);
	}
}

export default RendererBooleanSwitch;
