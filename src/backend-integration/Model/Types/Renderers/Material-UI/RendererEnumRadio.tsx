import React from "react";
import {
	FormControlLabel,
	FormHelperText,
	FormLabel,
	Radio,
	RadioGroup,
	Typography,
} from "@mui/material";
import ModelRenderParams from "../../../RenderParams";
import TypeEnum, { EnumValue } from "../../TypeEnum";
import ccI18n from "../../../../../i18n";
import {
	FormControlFieldsetCC,
	labelWithDirtyText,
} from "../../../../../standalone";

/**
 * The wrapButton of ModelDataTypeEnumRadioRendererMUI: returns what the radio
 * group shows for one value, the radio button with its label (btn) or an
 * element around it, e.g. to space or annotate it. Called on every render for
 * each value that is not invisible. The renderer keys the element returned by
 * the value, so it needs no key of its own.
 * @param btn The radio button with its label (a FormControlLabel)
 * @param value The enum value the button is for
 * @typeParam T The enum's values
 */
export type ModelDataTypeEnumRadioRendererMUIWrapButtonFunc<
	T extends string = string,
> = (btn: React.ReactElement, value: EnumValue<T>) => React.ReactElement;

/**
 * Renders TypeEnum as radio buttons
 */
class RendererEnumRadio<T extends string = string> extends TypeEnum<T> {
	protected horizontal: boolean;
	protected wrapButton: ModelDataTypeEnumRadioRendererMUIWrapButtonFunc<T>;

	constructor(
		values: EnumValue<T>[],
		defaultValue: NoInfer<T>,
		horizontal = false,
		wrapButton: ModelDataTypeEnumRadioRendererMUIWrapButtonFunc<T> = (
			btn: React.ReactElement,
		) => btn,
		numericMode = false,
	) {
		super(values, defaultValue, numericMode);

		this.horizontal = horizontal;
		this.wrapButton = wrapButton;
	}

	render(params: ModelRenderParams<T>): React.ReactElement {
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
					value={value}
					readOnly
					aria-hidden={"true"}
				/>
			);
		}
		if (visibility.editable) {
			if (visibility.grid) throw new Error("Not supported");

			// where tabbing into the group lands: the checked option, else the first one
			const focusable = this.values.filter(
				(entry) => !entry.invisible && !entry.disabled,
			);
			const focusValue = autoFocus
				? (focusable.find((entry) => entry.value === value) ?? focusable[0])
						?.value
				: undefined;

			return (
				<FormControlFieldsetCC
					component={"fieldset"}
					required={visibility.required}
					fullWidth
					error={!!errorMsg}
					warning={!!warningMsg}
					dirty={dirty}
				>
					<FormLabel component={"legend"}>
						{labelWithDirtyText(label, dirty)}
					</FormLabel>
					<RadioGroup
						id={id}
						name={field}
						value={value}
						// the radios are the enum's values
						onChange={(evt) =>
							handleChange(evt.target.name, evt.target.value as T)
						}
						onBlur={handleBlur}
						data-name={field}
						row={this.horizontal}
						aria-invalid={!!errorMsg}
						aria-required={!!visibility.required}
						aria-describedby={describedBy}
					>
						{this.values
							.filter((value) => !value.invisible)
							.map((entry) => (
								<React.Fragment key={entry.value}>
									{this.wrapButton(
										<FormControlLabel
											value={entry.value}
											control={<Radio autoFocus={entry.value === focusValue} />}
											label={entry.getLabel()}
											disabled={visibility.readOnly || entry.disabled}
										/>,
										entry,
									)}
								</React.Fragment>
							))}
					</RadioGroup>
					<FormHelperText id={messageId}>
						{errorMsg || warningMsg}
					</FormHelperText>
				</FormControlFieldsetCC>
			);
		}
		const valueInfo = this.values.find((entry) => entry.value === value);
		return (
			<Typography>
				{!visibility.grid && `${label}: `}
				{valueInfo
					? valueInfo.getLabel()
					: ccI18n.t("backend-integration.model.types.renderers.enum.unknown")}
			</Typography>
		);
	}
}

export default RendererEnumRadio;
