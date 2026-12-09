import React from "react";
import { MenuProps, PopoverOrigin } from "@mui/material";
import PopupMenu from "../../PopupMenu";
import type {
	DataGridCustomDataActionButton,
	DataGridProps,
} from "../DataGrid";
import DataActionBarMenuItem from "./DataActionBarMenuItem";

export interface DataActionBarMenuProps {
	/**
	 * The element the menu is anchored to, the "More" button; the menu is
	 * open while it is set
	 */
	anchorEl: MenuProps["anchorEl"];
	/**
	 * The custom actions: an entry each
	 * @see DataGridProps.customDataActionButtons
	 */
	customButtons: NonNullable<DataGridProps["customDataActionButtons"]>;
	/**
	 * Closes the menu: on Escape, a click outside, and after a click on an
	 * entry
	 */
	onClose: () => void;
	/**
	 * The amount of selected rows: 0 (none), 1 (one) or 2 (multiple)
	 */
	numSelected: 0 | 1 | 2;
	/**
	 * Is everything selected (the selection inverted)?
	 */
	selectAll: boolean;
	/**
	 * Called with the custom action whose entry the user clicked, before the
	 * menu closes
	 */
	handleCustomButtonClick: (button: DataGridCustomDataActionButton) => void;
	/**
	 * The props of the menu's slots, MUI Menu's `slotProps`; `list` gives the
	 * menu an id and names it by the element that opened it (see useMenuButton)
	 */
	slotProps?: MenuProps["slotProps"];
}

const anchorOrigin: PopoverOrigin = {
	vertical: "top",
	horizontal: "center",
};

const transformOrigin: PopoverOrigin = {
	vertical: "top",
	horizontal: "center",
};

const DataActionBarMenu = (props: DataActionBarMenuProps) => {
	const {
		anchorEl,
		onClose,
		customButtons,
		numSelected,
		selectAll,
		handleCustomButtonClick,
		slotProps,
	} = props;
	return (
		<PopupMenu
			anchorEl={anchorEl}
			anchorOrigin={anchorOrigin}
			transformOrigin={transformOrigin}
			keepMounted
			open={!!anchorEl}
			onClose={onClose}
			slotProps={slotProps}
		>
			{customButtons.map((entry) => (
				<DataActionBarMenuItem
					key={entry.label}
					button={entry}
					numSelected={numSelected}
					selectAll={selectAll}
					onClick={handleCustomButtonClick}
					onClose={onClose}
				/>
			))}
		</PopupMenu>
	);
};

export default React.memo(DataActionBarMenu);
