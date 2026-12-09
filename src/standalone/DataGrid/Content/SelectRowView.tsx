import React, { useId, useMemo } from "react";
import { CheckboxProps } from "@mui/material";
import { DataGridSelectCheckbox, useDataGridProps } from "../DataGrid";
import useCCTranslations from "../../../utils/useCCTranslations";

export interface IDataGridContentSelectRowViewProps {
	/**
	 * Is currently checked?
	 */
	checked: boolean;
	/**
	 * The row record ID
	 */
	id: string;
	/**
	 * Is the control disabled?
	 */
	disabled: boolean;
	/**
	 * The text that identifies the row (DataGridProps.getRowLabel), e.g. a
	 * person's name, to name the control after its row: "Select Carol Jones".
	 * An empty string if the row has none.
	 */
	rowLabel: string;
}

/**
 * The default control of a row's selection: a checkbox named after its row.
 * With DataGridProps.prohibitMultiSelect, ticking it replaces the selection,
 * so its description says that only one row can be selected.
 */
const SelectRowView = (props: IDataGridContentSelectRowViewProps) => {
	const { classes, prohibitMultiSelect } = useDataGridProps();
	const { t } = useCCTranslations();
	const { rowLabel } = props;
	const descriptionId = useId();
	const slotProps = useMemo(
		(): CheckboxProps["slotProps"] => ({
			input: {
				"aria-label": rowLabel
					? t("standalone.data-grid.content.select-row", { ROW: rowLabel })
					: t("standalone.data-grid.content.select-row-fallback"),
				"aria-describedby": prohibitMultiSelect ? descriptionId : undefined,
			},
		}),
		[rowLabel, t, prohibitMultiSelect, descriptionId],
	);

	return (
		<>
			<DataGridSelectCheckbox
				disabled={props.disabled}
				checked={props.checked}
				className={classes?.selectCheckbox}
				slotProps={slotProps}
			/>
			{prohibitMultiSelect && (
				// hidden: heard as the checkbox's description only
				<span id={descriptionId} hidden>
					{t("standalone.data-grid.content.select-row-only-one")}
				</span>
			)}
		</>
	);
};

export default React.memo(SelectRowView);
