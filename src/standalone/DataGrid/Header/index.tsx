import React, { useMemo } from "react";
import { Box, Grid, SvgIconProps } from "@mui/material";
import Search from "./Search";
import ActionBar from "./ActionBar";
import FilterBar, { IDataGridFilterBarProps } from "./FilterBar";
import {
	DataGridAdditionalFilters,
	DataGridSortSetting,
	IDataGridColumnDef,
	IDataGridFieldFilter,
	useDataGridState,
} from "../DataGrid";
import { SvgIconComponent } from "@mui/icons-material";
import { DialogContextType } from "../../../framework";

export interface IDataGridHeaderProps {
	/**
	 * The filter bar component for rendering custom filters (also used in custom filter dialog)
	 */
	filterBar?: React.ComponentType<IDataGridFilterBarProps>;
	/**
	 * The filter bar's minimum width in px: while the space for the filterBar in
	 * the header is narrower, the header shows a button instead that opens the
	 * filterBar in a panel over the rows (inDialog true). 0 shows the bar at any
	 * width. The space is measured while the header is shown: while it is
	 * hidden (the column settings or the panel are open, or the grid is
	 * display: none, e.g. in an inactive tab), the header keeps the bar or the
	 * button, so the filterBar stays mounted and an open panel stays open.
	 * @default 600 (the helpers take a third of the bar each, so each one is
	 * about 190px wide)
	 */
	enableFilterDialogWidth?: number;
	/**
	 * List of available export providers
	 */
	exporters?: IDataGridExporter<unknown>[];
	/**
	 * Keep export menu open after downloading the export?
	 * @default false
	 */
	keepExportMenuOpenAfterDownload?: boolean;
	/**
	 * Hide user column settings
	 */
	hideSettings?: boolean;
	/**
	 * Hide user reset button: the header's "Reset" menu, and the filter
	 * panel's "Reset"
	 */
	hideReset?: boolean;
}

/**
 * An exporter provider
 * The data grid calls onRequest once the user clicks the export menu entry
 * Once the promise returns the user will be shown that the export is done
 * When the user clicks on the ready export onDownload will be called with
 * the data from the return value of onRequest. The methods are separated
 * due to popup blocker issues.
 *
 * What an entry holds is for the query the grid shows: once the search, a
 * column filter, the sort, the custom data or the shown columns (their order,
 * pinned or not) change, a running request is dropped (its result is ignored;
 * a failure still goes to DataGridProps.onError) and a ready or failed entry
 * shows getLabel again, so a click requests the export of the new query.
 * Closing the export menu and a reload keep it.
 */
export interface IDataGridExporter<T> {
	/**
	 * Unique identifier for the export menu entry
	 */
	id: string;
	/**
	 * An optional icon for the export menu entry
	 */
	icon?: SvgIconComponent | React.ComponentType<SvgIconProps>;
	/**
	 * The label of the export menu entry while waiting for the user to click it
	 */
	getLabel: () => string;
	/**
	 * The label of the export menu entry while waiting for onRequest to complete.
	 * Meanwhile the entry is unavailable (aria-disabled) and keeps keyboard
	 * focus; its progress indicator is hidden from assistive technology, so this
	 * label says that the export runs.
	 */
	getWorkingLabel: () => string;
	/**
	 * The label of the export menu entry after onRequest completed, but before
	 * onDownload got called. A polite status region announces it once the
	 * entry turns ready, also while the export menu is closed. With
	 * autoDownload the entry doesn't turn ready (onDownload is called right
	 * away), so it isn't announced.
	 */
	getReadyLabel: () => string;
	/**
	 * The label of the export menu entry if an error occurs in onRequest. Below
	 * it the entry shows the error's message, if it has one, which also
	 * describes the entry (aria-describedby). A polite status region announces
	 * the label and the message once the export failed, also while the export
	 * menu is closed. A click on the failed entry requests the export again.
	 */
	getErrorLabel: () => string;
	/**
	 * Requests the backend to prepare an export with the given parameters
	 * @param quickFilter The quick filter (search field)
	 * @param additionalFilters Additional user-defined fields
	 * @param fieldFilter Field specific filters
	 * @param sort The sort settings
	 * @param columns The currently visible columns in correct order
	 * @param allColumns Every column of the grid (DataGridProps.columns),
	 *                   hidden ones included, in the order they are defined.
	 *                   Each field of fieldFilter and sort is among them, also
	 *                   one whose column is hidden and so missing in columns:
	 *                   read a filter's or a sort's column definition here (its
	 *                   type, its serializeFilterValue), as a connector's index
	 *                   reads it from the model.
	 * @returns The data onDownload gets. Reject with an error whose message is
	 *          meant for the user: the failed entry shows it (see getErrorLabel)
	 */
	onRequest: (
		quickFilter: string,
		additionalFilters: DataGridAdditionalFilters,
		fieldFilter: IDataGridFieldFilter,
		sort: DataGridSortSetting[],
		columns: IDataGridColumnDef[],
		allColumns: IDataGridColumnDef[],
	) => Promise<T>;
	/**
	 * Frontend handler to download data based off metadata supplied by backend
	 * @param data The data returned by backend
	 * @param pushDialog function to push react dialogs (only available if DataGrid has CC dialog context)
	 */
	onDownload: (data: T, pushDialog?: DialogContextType[0] | null) => void;
	/**
	 * Automatically call onDownload when ready (this is considered non-interactive and may come with limitations for e.g. opening popups)
	 */
	autoDownload?: boolean;
}

const Header = () => {
	const [state] = useDataGridState();
	const { showSettings } = state;

	return useMemo(
		() => (
			<Box sx={{ mx: 1 }}>
				<Grid
					container
					sx={{ justifyContent: "space-between", alignItems: "center" }}
					wrap={"nowrap"}
				>
					<Grid>
						<Search />
					</Grid>
					<Grid
						size={"grow"}
						sx={showSettings ? { display: "none" } : undefined}
					>
						<FilterBar />
					</Grid>
					<Grid sx={showSettings ? { display: "none" } : undefined}>
						<ActionBar />
					</Grid>
				</Grid>
			</Box>
		),
		[showSettings],
	);
};

export default React.memo(Header);
