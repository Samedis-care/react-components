import React from "react";
import { Typography } from "@mui/material";
import ModelRenderParams from "../../../RenderParams";
import ccI18n from "../../../../../i18n";
import getCurrentLocale from "../../../../../utils/getCurrentLocale";
import {
	denormalizeDate,
	formatDateOnly,
	normalizeDate,
} from "../../../../../utils/dateOnlyUtils";
import TypeDate from "../../TypeDate";
import { LocalizedKeyboardDatePicker } from "../../../../../standalone/LocalizedDateTimePickers";
import { ToDateLocaleStringOptions } from "../../../../../constants";
import { IDataGridColumnDef } from "../../../../../standalone/DataGrid/DataGrid";
import moment from "moment";

/**
 * Renders Date with Date Selector
 */
class RendererDate extends TypeDate {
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
					value={value ? value.toISOString() : ""}
					readOnly
					aria-hidden={"true"}
				/>
			);
		}
		if (visibility.editable) {
			if (visibility.grid) throw new Error("Not supported");

			return (
				<LocalizedKeyboardDatePicker
					name={field}
					value={value ? moment(denormalizeDate(value)) : null}
					label={label}
					disabled={visibility.readOnly}
					required={visibility.required}
					onChange={(date) => {
						// The field can be emptied — by the clear button, or by deleting
						// a single section — even though this type cannot hold null. That
						// is the user entering an invalid date, not a broken caller, so
						// it has to surface as a validation error rather than throw
						// inside a React event handler.
						if (!date) {
							setEntryError?.(
								ccI18n.t(
									"backend-integration.model.types.renderers.date.validation-error",
								),
							);
							return;
						}
						setEntryError?.(null);
						handleChange(field, normalizeDate(date.toDate()));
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
					slotProps={{
						textField: { helperText: errorMsg || warningMsg || undefined },
					}}
					fullWidth
					disableClearable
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

export default RendererDate;
