import React, { useCallback } from "react";
import {
	getDataGridDefaultColumnsState,
	getDataGridDefaultState,
	getDefaultColumnWidths,
	useDataGridColumnState,
	useDataGridColumnsWidthState,
	useDataGridProps,
	useDataGridState,
} from "../DataGrid";
import ActionBarView from "./ActionBarView";
import { useTheme } from "@mui/material";
import { useDataGridResetFilters } from "../DataGridUtils";
const ActionBar = () => {
	const [{ columnHidden }, setState] = useDataGridState();
	const [, setColumnState] = useDataGridColumnState();
	const [, setColumnWidth] = useDataGridColumnsWidthState();
	const {
		columns,
		onAddNew,
		onImport,
		exporters,
		filterBar,
		defaultSort,
		defaultFilter,
		defaultCustomData,
		hideReset,
		hideSettings,
		selection,
	} = useDataGridProps();
	const theme = useTheme();
	const selectionControlled = !!selection;

	const toggleSettings = useCallback(() => {
		setState((prevState) => ({
			...prevState,
			showSettings: !prevState.showSettings,
			settingsSearch: "",
			showFilterDialog: prevState.showSettings
				? prevState.showFilterDialog
				: false,
		}));
	}, [setState]);

	const handleResetFilter = useDataGridResetFilters();

	const handleResetSort = useCallback(() => {
		const defaultColumnState = getDataGridDefaultColumnsState(
			columns,
			defaultSort,
			defaultFilter,
		);
		setColumnState((colState) =>
			Object.fromEntries(
				Object.entries(colState)
					.filter(([field]) => field in defaultColumnState)
					.map(([field, def]) => [
						field,
						{
							...def,
							sort: defaultColumnState[field].sort,
							sortOrder: defaultColumnState[field].sortOrder,
						},
					]),
			),
		);
	}, [columns, defaultFilter, defaultSort, setColumnState]);
	// Reset column settings: hidden and pinned go back to the column
	// definitions. A column this hides again drops its filter, as unticking
	// "Visible" in the settings does: no header would show that filter anymore.
	const handleResetColumn = useCallback(() => {
		const defaultState = getDataGridDefaultState(columns, defaultCustomData);
		setState((state) => ({
			...state,
			columnHidden: defaultState.columnHidden,
			columnPinned: defaultState.columnPinned,
		}));
		const hiddenAgain = columns
			.map((column) => column.field)
			.filter(
				(field) => defaultState.columnHidden[field] && !columnHidden[field],
			);
		if (hiddenAgain.length === 0) return;
		setColumnState((colState) => {
			const filtered = hiddenAgain.filter((field) => colState[field]?.filter);
			if (filtered.length === 0) return colState;
			const next = { ...colState };
			for (const field of filtered) {
				next[field] = { ...colState[field], filter: undefined };
			}
			return next;
		});
	}, [columnHidden, columns, defaultCustomData, setColumnState, setState]);
	const handleResetWidth = useCallback(() => {
		setColumnWidth(getDefaultColumnWidths(columns, theme));
		setState((state) => ({ ...state, initialResize: false }));
	}, [columns, setColumnWidth, setState, theme]);
	// Reset all: the grid as on a first visit, with one load of the default
	// query. A selection the app controls (the selection prop) is the app's
	// value, so it stays, as it does when the grid reloads.
	const handleResetAll = useCallback(() => {
		const defaultState = getDataGridDefaultState(columns, defaultCustomData);
		setState((prevState) =>
			selectionControlled
				? {
						...defaultState,
						selectAll: prevState.selectAll,
						selectedRows: prevState.selectedRows,
						selectionUpdatedByProps: prevState.selectionUpdatedByProps,
					}
				: defaultState,
		);
		setColumnState(
			getDataGridDefaultColumnsState(columns, defaultSort, defaultFilter),
		);
		setColumnWidth(getDefaultColumnWidths(columns, theme));
	}, [
		setState,
		columns,
		defaultCustomData,
		selectionControlled,
		setColumnState,
		defaultSort,
		defaultFilter,
		setColumnWidth,
		theme,
	]);
	// Refresh: the current query loaded again. As on every reload, the ids the
	// user ticked go (their rows may be gone or no longer match), an active
	// select all stays on, and a selection the app controls stays as it is.
	// The first rows a limited select all picked may have changed.
	const handleRefresh = useCallback(() => {
		setState((prevState) => ({
			...prevState,
			rows: {},
			refreshData: Math.min(prevState.refreshData + 1, 2),
			// an empty selection stays the same array: nothing to report
			selectedRows:
				selectionControlled || prevState.selectedRows.length === 0
					? prevState.selectedRows
					: [],
			limitedSelectAll: null,
		}));
	}, [selectionControlled, setState]);

	return (
		<ActionBarView
			toggleSettings={hideSettings ? undefined : toggleSettings}
			hideReset={!!hideReset}
			handleAddNew={onAddNew}
			handleImport={onImport}
			refresh={handleRefresh}
			resetFilter={handleResetFilter}
			resetSort={handleResetSort}
			resetColumn={handleResetColumn}
			resetWidth={handleResetWidth}
			resetAll={handleResetAll}
			exporters={exporters}
			hasCustomFilterBar={!!filterBar}
		/>
	);
};

export default React.memo(ActionBar);
