import React from "react";
import { Typography } from "@mui/material";
import ModelRenderParams from "../../../RenderParams";
import TypeDate from "../../TypeDate";
import ccI18n from "../../../../../i18n";
import getCurrentLocale from "../../../../../utils/getCurrentLocale";
import { formatDateOnly } from "../../../../../utils/dateOnlyUtils";
import { DateInput } from "../../../../../standalone";
import { ToDateLocaleStringOptions } from "../../../../../constants";
import { IDataGridColumnDef } from "../../../../../standalone/DataGrid/DataGrid";
import { RendererDateNullableProps } from "./RendererDateNullable";

/**
 * The params of ModelDataTypeDateRendererCC: the same as those of
 * ModelDataTypeDateNullableRendererCC (RendererDateNullableProps)
 */
export type RendererDateProps = RendererDateNullableProps;

/**
 * Renders a non-nullable Date with Date Selector
 */
class RendererDate extends TypeDate {
	props?: RendererDateProps;

	constructor(props?: RendererDateProps) {
		super();

		this.props = props;
	}

	render(params: ModelRenderParams<Date>): React.ReactElement {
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
					value={value.toISOString()}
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
					onChange={(date) => {
						// The field can be emptied even though this type cannot hold null:
						// that is an invalid entry, so it surfaces as a validation error
						// and the model value stays.
						if (!date) {
							setEntryError?.(
								ccI18n.t(
									"backend-integration.model.types.renderers.date.validation-error",
								),
							);
							return;
						}
						setEntryError?.(null);
						handleChange(field, date);
					}}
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
				{formatDateOnly(
					value,
					getCurrentLocale(ccI18n),
					ToDateLocaleStringOptions,
				)}
			</Typography>
		);
	}

	dataGridColumnSizingHint = (): IDataGridColumnDef["width"] => [
		0,
		Number.MAX_SAFE_INTEGER,
		10 * 10, // date length
	];
}

export default RendererDate;
