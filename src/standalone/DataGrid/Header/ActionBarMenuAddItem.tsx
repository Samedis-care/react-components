import React, { useCallback } from "react";
import { ListItemIcon, ListItemText, MenuItem } from "@mui/material";
import { Add as AddIcon } from "@mui/icons-material";
import type { IDataGridAddButton } from "../DataGrid";

export interface ActionBarMenuAddItemProps {
	/**
	 * The add button: its icon (MUI's Add by default), its label, and its
	 * onClick, or the reason it is disabled
	 */
	button: IDataGridAddButton;
	/**
	 * Closes the menu; called after the button's onClick
	 */
	onClose: () => void;
}

// the icon of an add button that sets none
const DEFAULT_ICON = <AddIcon fontSize={"small"} />;

/**
 * An add button as an entry of the header's "More options" menu (on phones):
 * its icon and label. An entry without onClick is disabled and shows its
 * disableHint below the label. A click calls onClick and closes the menu. It
 * re-renders only when one of its props changes, not with every render of the
 * menu.
 */
const ActionBarMenuAddItem = (props: ActionBarMenuAddItemProps) => {
	const { button, onClose } = props;
	const handleClick = useCallback(() => {
		if (button.onClick) button.onClick();
		onClose();
	}, [button, onClose]);
	return (
		<MenuItem disabled={!button.onClick} onClick={handleClick}>
			<ListItemIcon>{button.icon ?? DEFAULT_ICON}</ListItemIcon>
			{!button.onClick && button.disableHint ? (
				<ListItemText primary={button.label} secondary={button.disableHint} />
			) : (
				button.label
			)}
		</MenuItem>
	);
};

export default React.memo(ActionBarMenuAddItem);
