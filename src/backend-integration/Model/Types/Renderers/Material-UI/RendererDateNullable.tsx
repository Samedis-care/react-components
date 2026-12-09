import React from "react";
import { Typography } from "@mui/material";
import ModelRenderParams from "../../../RenderParams";
import TypeDateNullable from "../../TypeDateNullable";
import ccI18n from "../../../../../i18n";
import getCurrentLocale from "../../../../../utils/getCurrentLocale";
import {
	denormalizeDate,
	formatDateOnly,
	normalizeDate,
} from "../../../../../utils/dateOnlyUtils";
import { LocalizedKeyboardDatePicker } from "../../../../../standalone/LocalizedDateTimePickers";
import { ToDateLocaleStringOptions } from "../../../../../constants";
import { IDataGridColumnDef } from "../../../../../standalone/DataGrid/DataGrid";
import moment from "moment";

/**
 * Renders Date with Date Selector
 */
class RendererDateNullable extends TypeDateNullable {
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
				<LocalizedKeyboardDatePicker
					name={field}
					value={value ? moment(denormalizeDate(value)) : null}
					label={label}
					disabled={visibility.readOnly}
					required={visibility.required}
					onChange={(date) =>
						handleChange(field, date ? normalizeDate(date.toDate()) : null)
					}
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
