import React from "react";
import { Typography } from "@mui/material";
import ModelRenderParams from "../../../RenderParams";
import TypeDateNullable from "../../TypeDateNullable";
import ccI18n from "../../../../../i18n";
import getCurrentLocale from "../../../../../utils/getCurrentLocale";
import { formatDateOnly } from "../../../../../utils/dateOnlyUtils";
import { DateInput } from "../../../../../standalone";
import { ToDateLocaleStringOptions } from "../../../../../constants";
import { IDataGridColumnDef } from "../../../../../standalone/DataGrid/DataGrid";

/**
 * The params of ModelDataTypeDateNullableRendererCC: the props of the DateInput
 * it renders while the field is editable, except those it takes from the field
 * or sets itself (name, value, label, disabled, onChange, onBlur, error,
 * autoFocus, onError, fullWidth, clearable, helperText). It also sets required,
 * warning and dirty from the field, over the ones given here.
 */
export type RendererDateNullableProps = Omit<
	Parameters<typeof DateInput>[0],
	| "name"
	| "value"
	| "label"
	| "disabled"
	| "onChange"
	| "onBlur"
	| "error"
	| "autoFocus"
	| "onError"
	| "fullWidth"
	| "clearable"
	| "helperText"
>;

/**
 * Renders Date with Date Selector
 */
class RendererDateNullable extends TypeDateNullable {
	props?: RendererDateNullableProps;

	constructor(props?: RendererDateNullableProps) {
		super();

		this.props = props;
	}

	render(params: ModelRenderParams<Date | null>): React.ReactElement {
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
			setEntryError,
		} = params;

		if (visibility.disabled) return <></>;
		if (visibility.hidden) {
			return (
				<input
					type="hidden"
					name={field}
					value={value ? value.toISOString() : ""}
					readOnly
					aria-hidden={"true"}
				/>
			);
		}
		if (visibility.editable) {
			if (visibility.grid) throw new Error("Not supported");

			return (
				<DateInput
					{...this.props}
					name={field}
					value={value}
					label={label}
					disabled={visibility.readOnly}
					required={visibility.required}
					onChange={(date) => handleChange(field, date)}
					onBlur={handleBlur}
					// only while the field has a message: otherwise the picker shows its own
					// invalid state and message, e.g. for a date after its maxDate
					error={errorMsg ? true : undefined}
					warning={!!warningMsg}
					dirty={dirty}
					autoFocus={autoFocus}
					// a date the picker rejects stays in the field, but is not reported to
					// handleChange: it is an error of this form's field until it changes
					onError={(error) =>
						setEntryError?.(
							error
								? ccI18n.t(
										"backend-integration.model.types.renderers.date.validation-error",
									)
								: null,
						)
					}
					helperText={errorMsg || warningMsg || undefined}
					fullWidth
				/>
			);
		}
		return (
			<Typography>
				{!visibility.grid && `${label}: `}
				{value
					? formatDateOnly(
							value,
							getCurrentLocale(ccI18n),
							ToDateLocaleStringOptions,
						)
					: ccI18n.t("backend-integration.model.types.renderers.date.not-set")}
			</Typography>
		);
	}

	dataGridColumnSizingHint = (): IDataGridColumnDef["width"] => {
		const def =
			Math.max(
				ccI18n.t("backend-integration.model.types.renderers.date.not-set")
					.length,
				10, // date length
			) * 10;
		return [0, Number.MAX_SAFE_INTEGER, def];
	};
}

export default RendererDateNullable;
