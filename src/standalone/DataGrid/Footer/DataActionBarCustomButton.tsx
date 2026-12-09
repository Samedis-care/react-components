import React, { useCallback } from "react";
import { SmallestIconButton } from "../../Small";
import type { DataGridCustomDataActionButton } from "../DataGrid";
import { dataGridIsCustomDataActionDisabled } from "../CallbackUtil";
import DataActionBarAction from "./DataActionBarAction";

export interface DataActionBarCustomButtonProps {
	/**
	 * The custom action: its icon, its label (the button's name and caption)
	 * and when it is disabled
	 * @see DataGridProps.customDataActionButtons
	 */
	button: DataGridCustomDataActionButton;
	/**
	 * The amount of selected rows: 0 (none), 1 (one) or 2 (multiple)
	 */
	numSelected: 0 | 1 | 2;
	/**
	 * Is everything selected (the selection inverted)?
	 */
	selectAll: boolean;
	/**
	 * Called with the action (`button`) when the user clicks it
	 */
	onClick: (button: DataGridCustomDataActionButton) => void;
}

/**
 * A custom action of the footer's action bar: an icon button with the
 * action's label as its name and as the caption below, disabled while the
 * action is unavailable for the selection. It re-renders only when one of its
 * props changes, not with every render of the bar.
 */
const DataActionBarCustomButton = (props: DataActionBarCustomButtonProps) => {
	const { button, numSelected, selectAll, onClick } = props;
	const disabled = dataGridIsCustomDataActionDisabled(
		button,
		numSelected,
		selectAll,
	);
	const handleClick = useCallback(() => onClick(button), [onClick, button]);
	return (
		<DataActionBarAction
			control={
				<SmallestIconButton
					color={"primary"}
					disabled={disabled}
					onClick={handleClick}
					aria-label={button.label}
				>
					{button.icon}
				</SmallestIconButton>
			}
			labelText={button.label}
			labelPlacement={"bottom"}
			disabled={disabled}
		/>
	);
};

export default React.memo(DataActionBarCustomButton);
