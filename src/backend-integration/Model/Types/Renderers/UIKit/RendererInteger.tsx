import React from "react";
import { TextFieldProps, Typography } from "@mui/material";
import ModelRenderParams from "../../../RenderParams";
import {
	FormHelperTextCC,
	IntegerInputField,
	NumberFormatter,
} from "../../../../../standalone";
import TypeNumber from "../../TypeNumber";
import { IntegerInputFieldProps } from "../../../../../standalone/UIKit/InputControls/IntegerInputField";
import addSlotAttributes from "../../../../../utils/internal/addSlotAttributes";

/**
 * The params of ModelDataTypeIntegerRendererCC: props of the
 * IntegerInputField it renders while the field is editable, except those the
 * form sets. Its `noFormat` also leaves the digit grouping out of the number
 * in the read-only view and in grid cells.
 */
export type ModelDataTypeIntegerRendererCCParams = Omit<
	TextFieldProps,
	| "name"
	| "value"
	| "label"
	| "disabled"
	| "required"
	| "onChange"
	| "onBlur"
	| "error"
	| "autoFocus"
	| "multiline"
	| "type"
	| "select"
	| "onError"
> &
	Omit<IntegerInputFieldProps, "warning" | "onChange" | "onError" | "value">;

/**
 * `noFormat`: the locale's digits, minus sign and decimal separator without
 * grouping, as IntegerInputField shows them
 */
const NO_GROUPING: Intl.NumberFormatOptions = { useGrouping: false };

/**
 * Renders a whole number: an IntegerInputField while the field is editable,
 * otherwise the number as text ("<label>: <number>", in a grid cell the number
 * alone). Both show the number in the components-care language, without digit
 * grouping with the params' `noFormat`, so the read-only view shows the text
 * the field shows, e.g. 0 as "0" and 2026 as "2026" with `noFormat`. `null`
 * shows no number.
 */
class RendererInteger extends TypeNumber {
	props?: ModelDataTypeIntegerRendererCCParams;

	constructor(props?: ModelDataTypeIntegerRendererCCParams) {
		super();

		this.props = props;
	}

	render(params: ModelRenderParams<number | null>): React.ReactElement {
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
			setEntryError,
		} = params;

		if (visibility.disabled) return <></>;
		if (visibility.hidden) {
			return (
				<input
					type="hidden"
					name={field}
					value={this.stringify(value)}
					readOnly
					aria-hidden={"true"}
				/>
			);
		}
		if (visibility.editable) {
			if (visibility.grid) throw new Error("Not supported");

			return (
				<>
					<IntegerInputField
						fullWidth
						{...this.props}
						name={field}
						value={value}
						label={label}
						disabled={visibility.readOnly}
						required={visibility.required}
						onChange={(
							evt: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
							value: number | null,
						) => {
							handleChange(evt.target.name, value);
						}}
						onBlur={handleBlur}
						// text the field flags is an error of this form's field: the form
						// refuses the save with it, and shows it as errorMsg once the field is
						// touched, in place of the field's own message (error is set then)
						onError={setEntryError}
						error={!!errorMsg}
						warning={!!warningMsg}
						dirty={dirty}
						autoFocus={autoFocus}
						id={id}
						slotProps={addSlotAttributes(this.props?.slotProps, "htmlInput", {
							"aria-describedby": describedBy,
						})}
					/>
					<FormHelperTextCC
						id={messageId}
						error={!!errorMsg}
						warning={!!warningMsg}
					>
						{errorMsg || warningMsg}
					</FormHelperTextCC>
				</>
			);
		}
		return (
			<Typography>
				{!visibility.grid && `${label}: `}
				<NumberFormatter
					value={value}
					options={this.props?.noFormat ? NO_GROUPING : undefined}
				/>
			</Typography>
		);
	}
}

export default RendererInteger;
