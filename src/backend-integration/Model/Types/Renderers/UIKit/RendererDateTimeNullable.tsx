import React from "react";
import { Typography } from "@mui/material";
import ModelRenderParams from "../../../RenderParams";
import ccI18n from "../../../../../i18n";
import getCurrentLocale from "../../../../../utils/getCurrentLocale";
import { ToLocaleStringCalendarOptions } from "../../../../../constants";
import { DateTimeInput } from "../../../../../standalone";
import TypeDateTimeNullable from "../../TypeDateTimeNullable";
import moment from "moment";

/**
 * Renders Date with Date Selector
 */
class RendererDateTimeNullable extends TypeDateTimeNullable {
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
				<DateTimeInput
					value={value ? moment(value) : null}
					name={field}
					label={label}
					disabled={visibility.readOnly}
					required={visibility.required}
					onChange={(date) => handleChange(field, date ? date.toDate() : null)}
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
					? value.toLocaleString(
							getCurrentLocale(ccI18n),
							ToLocaleStringCalendarOptions,
						)
					: ccI18n.t("backend-integration.model.types.renderers.date.not-set")}
			</Typography>
		);
	}
}

export default RendererDateTimeNullable;
