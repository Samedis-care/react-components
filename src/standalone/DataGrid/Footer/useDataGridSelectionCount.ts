import { useMemo } from "react";
import type { IDataGridState } from "../DataGrid";

/**
 * How many rows the grid's selection holds, as the footer shows it and its
 * actions get it: the selected ids, or with select all the rows matching the
 * filter minus the unticked ones among them.
 *
 * Once every matching row is loaded, select all counts the loaded rows that
 * are not unticked, so an unticked id the query no longer returns (a
 * selection the app controls keeps its ids across reloads) doesn't lower the
 * count. While rows are still to load, each unticked id counts as matching.
 * 0, never negative, while the grid has no row count (a load runs or failed).
 * @param state The grid's state
 * @returns The number of selected rows
 */
const useDataGridSelectionCount = (
	state: Pick<
		IDataGridState,
		"selectAll" | "selectedRows" | "rows" | "rowsFiltered" | "rowsTotal"
	>,
): number => {
	const { selectAll, selectedRows, rows, rowsFiltered, rowsTotal } = state;
	const matching = rowsFiltered ?? rowsTotal;
	return useMemo(() => {
		if (!selectAll) return selectedRows.length;
		if (matching <= 0) return 0;
		const loaded = Object.values(rows);
		if (loaded.length < matching)
			return Math.max(matching - selectedRows.length, 0);
		const unticked = new Set(selectedRows);
		return loaded.filter((row) => !unticked.has(row.id)).length;
	}, [selectAll, selectedRows, rows, matching]);
};

export default useDataGridSelectionCount;
