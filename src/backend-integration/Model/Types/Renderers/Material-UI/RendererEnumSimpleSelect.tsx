import React from "react";
import {
	FormHelperText,
	InputLabel,
	MenuItem,
	Select,
	Typography,
} from "@mui/material";
import ModelRenderParams from "../../../RenderParams";
import TypeEnum from "../../TypeEnum";
import ccI18n from "../../../../../i18n";
import {
	FormControlFieldsetCC,
	labelWithDirtyText,
} from "../../../../../standalone";

/**
 * Renders TypeEnum as drop-down selector (without search). A disabled value is
 * a menu item that cannot be picked. An invisible value is left out of the
 * menu unless it is the field's value, which then shows disabled.
 */
class RendererEnumSelect<T extends string = string> extends TypeEnum<T> {
	render(params: ModelRenderParams<T>): React.ReactElement {
		const {
			visibility,
			field,
			value,
			label,
			gridCellLabel,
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
			// the combobox is a div, which a label's htmlFor cannot reach: it and its list of
			// options point at the label by id, else (no form behind them, e.g. a data grid
			// cell) take its text, and in a grid cell the field and row label
			const labelId = id && `${id}-label`;
			const nameProps = labelId
				? undefined
				: { "aria-label": gridCellLabel ?? label };
			// MUI gives a combobox without an id one made from the select's name
			// (mui-component-select-<name>), the same in every row of a data grid: with no
			// form behind it the select has no name, so its combobox has no id
			const inputName = id ? field : undefined;
			return (
				<FormControlFieldsetCC
					component={"fieldset"}
					required={visibility.required}
					fullWidth
					error={!!errorMsg}
					warning={!!warningMsg}
					dirty={dirty}
				>
					<InputLabel id={labelId} shrink>
						{labelWithDirtyText(label, dirty)}
					</InputLabel>
					<Select
						name={inputName}
						value={value}
						disabled={visibility.readOnly}
						// the options are the enum's values
						onChange={(evt) => handleChange(field, evt.target.value as T)}
						onBlur={handleBlur}
						autoFocus={autoFocus}
						labelId={labelId}
						inputProps={nameProps}
						MenuProps={nameProps && { slotProps: { list: nameProps } }}
						SelectDisplayProps={{ id }}
						aria-describedby={describedBy}
					>
						{this.values
							.filter((entry) => !entry.invisible || value === entry.value)
							.map((entry) => (
								<MenuItem
									key={entry.value}
									value={entry.value}
									disabled={entry.invisible || entry.disabled}
								>
									{entry.getLabel()}
								</MenuItem>
							))}
					</Select>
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

export default RendererEnumSelect;
