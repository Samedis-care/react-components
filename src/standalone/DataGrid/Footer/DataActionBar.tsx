import React, { useCallback, useRef } from "react";
import {
	DataGridSelectionDetails,
	getActiveDataGridColumns,
	useDataGridColumnState,
	useDataGridProps,
	useDataGridSelectAll,
	useDataGridState,
} from "../DataGrid";
import DataActionBarView from "./DataActionBarView";
import { dataGridGetFilterParameters } from "../CallbackUtil";
import { isSelected } from "../Content/SelectRow";
import { getRowLabelDefault } from "../Content/RowLabel";

const DataActionBar = () => {
	const [state, setState] = useDataGridState();
	const { search, customData, rows, columnHidden, columnPinned } = state;
	// the loaded rows and the shown columns their labels come from, read by the
	// click handlers when clicked, so a page load or a column change doesn't
	// re-create them and re-render the action bar
	const shownRef = useRef({ rows, columnHidden, columnPinned });
	shownRef.current = { rows, columnHidden, columnPinned };
	const [columnState] = useDataGridColumnState();
	const {
		getAdditionalFilters,
		customDataActionButtons,
		disableSelection,
		enableSelectAll,
		enableDeleteAll,
		disableDeleteHint,
		deleting,
		columns,
		getRowLabel,
	} = useDataGridProps();
	const { selectAll, selectedRows } = state;
	const { onEdit, onDelete } = useDataGridProps();
	const { label: selectAllLabel, disabled: selectAllDisabled } =
		useDataGridSelectAll();

	// with select all the rows matching the filter minus the ids: 0, not
	// negative, while the grid has no row count (a load runs or failed)
	const numSelected = selectAll
		? Math.max((state.rowsFiltered ?? state.rowsTotal) - selectedRows.length, 0)
		: selectedRows.length;

	// the one selected row's id, for Edit. With select all it is the loaded
	// row that is not an exception: while that row is not loaded, the grid
	// doesn't know it, and Edit is disabled
	const editId =
		numSelected !== 1
			? undefined
			: selectAll
				? Object.values(state.rows).find(
						(row) => !selectedRows.includes(row.id),
					)?.id
				: selectedRows[0];
	const handleEdit = useCallback(() => {
		if (editId === undefined) return;
		if (onEdit) onEdit(editId);
	}, [onEdit, editId]);

	// what the selection applies to, for Delete and the custom buttons, when clicked
	const getSelectionDetails = useCallback((): DataGridSelectionDetails => {
		const shown = shownRef.current;
		const selected = Object.values(shown.rows).filter((row) =>
			isSelected(selectAll, selectedRows, row),
		);
		// the label each row's checkbox is named after (SelectRow)
		const shownColumns = getActiveDataGridColumns(
			columns,
			shown.columnHidden,
			shown.columnPinned,
		);
		return {
			filter: dataGridGetFilterParameters(
				{ search, customData },
				columnState,
				getAdditionalFilters,
			),
			count: numSelected,
			rows: selected,
			rowLabels: selected.map((row) =>
				getRowLabel ? getRowLabel(row) : getRowLabelDefault(row, shownColumns),
			),
		};
	}, [
		selectAll,
		selectedRows,
		columns,
		search,
		customData,
		columnState,
		getAdditionalFilters,
		numSelected,
		getRowLabel,
	]);

	const handleDelete = useCallback(async () => {
		if (numSelected === 0) return;
		// without enableDeleteAll, onDelete may ignore invert and delete the ids
		if (selectAll && !enableDeleteAll) return;
		if (onDelete) {
			try {
				const details = getSelectionDetails();
				const deleted = await onDelete(
					selectAll,
					selectedRows,
					details.filter,
					details,
				);
				// nothing was deleted, e.g. the user cancelled a confirmation
				if (deleted === false) return;
				setState((prevState) => ({
					...prevState,
					selectAll: false,
					selectedRows: [],
					// reported also to a parent whose selection prop set it
					selectionUpdatedByProps: false,
				}));
			} catch {
				// the selection stays
			}
		}
	}, [
		numSelected,
		onDelete,
		selectAll,
		enableDeleteAll,
		selectedRows,
		setState,
		getSelectionDetails,
	]);

	const handleCustomButtonCLick = useCallback(
		(label: string) => {
			if (!customDataActionButtons) return;
			const clickedButton = customDataActionButtons.find(
				(entry) => entry.label === label,
			);
			if (!clickedButton) return;
			clickedButton.onClick(selectAll, selectedRows, getSelectionDetails());
		},
		[customDataActionButtons, selectAll, selectedRows, getSelectionDetails],
	);

	return (
		<DataActionBarView
			numSelected={Math.min(numSelected, 2) as 0 | 1 | 2}
			selectAll={selectAll}
			handleEdit={onEdit ? handleEdit : undefined}
			editDisabled={editId === undefined}
			handleDelete={onDelete ? handleDelete : undefined}
			deleting={!!deleting}
			enableDeleteAll={!!enableDeleteAll}
			disableDeleteHint={disableDeleteHint}
			customButtons={customDataActionButtons}
			handleCustomButtonClick={handleCustomButtonCLick}
			disableSelection={disableSelection || !enableSelectAll}
			selectAllLabel={selectAllLabel}
			selectAllDisabled={selectAllDisabled}
		/>
	);
};

export default React.memo(DataActionBar);
