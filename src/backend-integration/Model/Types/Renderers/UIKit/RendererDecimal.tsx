import React from "react";
import { TextFieldProps, Typography } from "@mui/material";
import ModelRenderParams from "../../../RenderParams";
import {
	DecimalInputField,
	FormHelperTextCC,
	NumberFormatter,
} from "../../../../../standalone";
import TypeNumber from "../../TypeNumber";
import { DecimalInputFieldProps } from "../../../../../standalone/UIKit/InputControls/DecimalInputField";
import addSlotAttributes from "../../../../../utils/internal/addSlotAttributes";

/**
 * The params of ModelDataTypeDecimalRendererCC: props of the
 * DecimalInputField it renders while the field is editable, except those the
 * form sets. Its `format` also formats the number in the read-only view and
 * in grid cells.
 */
export type ModelDataTypeDecimalRendererCCParams = Omit<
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
	Omit<DecimalInputFieldProps, "warning" | "value" | "onChange" | "onError">;

/**
 * Renders a decimal number: a DecimalInputField while the field is editable,
 * otherwise the number as text ("<label>: <number>", in a grid cell the number
 * alone). Both show the number in the components-care language with the
 * params' `format`, so the read-only view shows the text the field shows,
 * e.g. 0.75 as "75%" with `{ style: "percent" }`.
 */
class RendererDecimal extends TypeNumber {
	props?: ModelDataTypeDecimalRendererCCParams;

	constructor(props?: ModelDataTypeDecimalRendererCCParams) {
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
					<DecimalInputField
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
				<NumberFormatter value={value} options={this.props?.format} />
			</Typography>
		);
	}
}

export default RendererDecimal;
