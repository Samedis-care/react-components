import React from "react";
import { TextFieldProps, Typography } from "@mui/material";
import ModelRenderParams from "../../../RenderParams";
import { FormHelperTextCC, NumberFormatter } from "../../../../../standalone";
import TypeNumber from "../../TypeNumber";
import CurrencyInput, {
	CurrencyInputProps,
} from "../../../../../standalone/UIKit/InputControls/CurrencyInput";
import { TypeSettings } from "../../../Type";
import addSlotAttributes from "../../../../../utils/internal/addSlotAttributes";

export interface ModelDataTypeDecimalCurrencyRendererCCParams
	extends
		Omit<
			CurrencyInputProps,
			"currency" | "value" | "onChange" | "onError" | "warning"
		>,
		Omit<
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
		> {
	/**
	 * The currency or callback to derive currency from other record values
	 */
	currency: string | ((values: Record<string, unknown>) => string);
	/**
	 * The currency update fields (use when using get currency callback)
	 * List the fields used in the callback (dependencies) in here using dot notation
	 */
	currencyUpdateFields?: string[];
	/**
	 * Don't report a currency that `Intl` rejects (missing or not three
	 * letters), for a field whose currency may be missing on purpose: neither
	 * the CurrencyInput while the field is editable nor the NumberFormatter
	 * otherwise reports it (see their `disableErrorReporting`). Default `false`.
	 */
	disableErrorReporting?: boolean;
}

/**
 * Renders a text field
 */
class RendererDecimalCurrency extends TypeNumber {
	props: ModelDataTypeDecimalCurrencyRendererCCParams;
	settings: TypeSettings = {};

	constructor(props: ModelDataTypeDecimalCurrencyRendererCCParams) {
		super();
		this.settings.updateHooks = props.currencyUpdateFields;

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
			// eslint-disable-next-line @typescript-eslint/no-unused-vars
			const { currencyUpdateFields, ...otherProps } = this.props;

			return (
				<>
					<CurrencyInput
						fullWidth
						{...otherProps}
						currency={this.getCurrency(params.values)}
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
						slotProps={addSlotAttributes(otherProps.slotProps, "htmlInput", {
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
					options={{
						style: "currency",
						currency: this.getCurrency(params.values),
					}}
					disableErrorReporting={this.props.disableErrorReporting}
				/>
			</Typography>
		);
	}

	getCurrency = (params: Record<string, unknown>): string => {
		if (typeof this.props.currency === "function") {
			return this.props.currency(params);
		}
		return this.props.currency;
	};
}

export default RendererDecimalCurrency;
