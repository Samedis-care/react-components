import React from "react";
import {
	FormControlLabel,
	FormHelperText,
	FormLabel,
	Typography,
	FormGroup,
} from "@mui/material";
import ModelRenderParams from "../../../RenderParams";
import TypeEnumMulti from "../../TypeEnumMulti";
import ccI18n from "../../../../../i18n";
import FocusRingCheckbox from "../../../../../utils/internal/FocusRingCheckbox";
import { EnumValue } from "../../TypeEnum";
import {
	FormControlFieldsetCC,
	labelWithDirtyText,
} from "../../../../../standalone";

/**
 * The wrapButton of ModelDataTypeEnumMultiCheckboxRendererMUI: returns what the
 * group shows for one value, the checkbox with its label (btn) or an element
 * around it, e.g. to space or annotate it. Called on every render for each
 * value that is not invisible. The renderer keys the element returned by the
 * value, so it needs no key of its own.
 * @param btn The checkbox with its label (a FormControlLabel)
 * @param value The enum value the checkbox is for
 * @typeParam T The enum's values
 */
export type ModelDataTypeEnumMultiCheckboxRendererMUIWrapButtonFunc<
	T extends string = string,
> = (btn: React.ReactElement, value: EnumValue<T>) => React.ReactElement;

/**
 * Renders TypeEnumMulti as checkboxes
 */
class RendererEnumMultiCheckbox<
	T extends string = string,
> extends TypeEnumMulti<T> {
	protected horizontal: boolean;
	protected wrapButton: ModelDataTypeEnumMultiCheckboxRendererMUIWrapButtonFunc<T>;

	constructor(
		values: EnumValue<T>[],
		horizontal = false,
		wrapButton: ModelDataTypeEnumMultiCheckboxRendererMUIWrapButtonFunc<T> = (
			btn: React.ReactElement,
		) => btn,
	) {
		super(values);

		this.horizontal = horizontal;
		this.wrapButton = wrapButton;
	}

	render(params: ModelRenderParams<T[]>): React.ReactElement {
		const {
			visibility,
			field,
			label,
			handleChange,
			handleBlur,
			errorMsg,
			warningMsg,
			dirty,
			autoFocus,
			value,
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

			const focusValue = autoFocus
				? this.values.find((entry) => !entry.invisible && !entry.disabled)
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
					id={id}
					aria-describedby={describedBy}
				>
					<FormLabel component={"legend"}>
						{labelWithDirtyText(label, dirty)}
					</FormLabel>
					<FormGroup
						onBlur={handleBlur}
						row={this.horizontal}
						data-name={field}
					>
						{this.values
							.filter((entry) => !entry.invisible)
							.map((entry) => (
								<React.Fragment key={entry.value}>
									{this.wrapButton(
										<FormControlLabel
											value={entry.value}
											control={
												<FocusRingCheckbox
													checked={value.includes(entry.value)}
													autoFocus={entry.value === focusValue}
													name={entry.value}
													slotProps={{
														input: { "aria-invalid": !!errorMsg },
													}}
													onChange={(evt) =>
														handleChange(
															field,
															evt.target.checked
																? value.concat([entry.value]) // add value
																: value.filter((v) => v !== entry.value), // remove value
														)
													}
												/>
											}
											label={entry.getLabel()}
											disabled={visibility.readOnly || entry.disabled}
										/>,
										entry,
									)}
								</React.Fragment>
							))}
					</FormGroup>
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
					.map((enumValue) => {
						const valueInfo = this.values.find(
							(entry) => entry.value === enumValue,
						);
						return valueInfo
							? valueInfo.getLabel()
							: ccI18n.t(
									"backend-integration.model.types.renderers.enum.unknown",
								);
					})
					.join(", ")}
			</Typography>
		);
	}
}

export default RendererEnumMultiCheckbox;
