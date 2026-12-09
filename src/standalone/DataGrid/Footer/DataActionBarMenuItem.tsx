import React, { useCallback } from "react";
import { ListItemIcon, MenuItem } from "@mui/material";
import type { DataGridCustomDataActionButton } from "../DataGrid";
import { dataGridIsCustomDataActionDisabled } from "../CallbackUtil";

export interface DataActionBarMenuItemProps {
	/**
	 * The custom action: its icon, its label and when it is disabled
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
	 * Called with the action (`button`) when the user clicks the entry, before
	 * onClose
	 */
	onClick: (button: DataGridCustomDataActionButton) => void;
	/**
	 * Closes the menu; called after onClick
	 */
	onClose: () => void;
}

/**
 * A custom action as an entry of the footer's "More" menu (on phones): the
 * action's icon and label, disabled while the action is unavailable for the
 * selection. A click runs the action and closes the menu. It re-renders only
 * when one of its props changes, not with every render of the menu.
 */
const DataActionBarMenuItem = (props: DataActionBarMenuItemProps) => {
	const { button, numSelected, selectAll, onClick, onClose } = props;
	const handleClick = useCallback(() => {
		onClick(button);
		onClose();
	}, [onClick, onClose, button]);
	return (
		<MenuItem
			disabled={dataGridIsCustomDataActionDisabled(
				button,
				numSelected,
				selectAll,
			)}
			onClick={handleClick}
		>
			<ListItemIcon>{button.icon}</ListItemIcon>
			{button.label}
		</MenuItem>
	);
};

export default React.memo(DataActionBarMenuItem);
