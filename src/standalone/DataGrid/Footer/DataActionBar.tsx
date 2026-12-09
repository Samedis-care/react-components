import React, { useCallback, useLayoutEffect, useRef } from "react";
import {
	DataGridCustomDataActionButton,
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
import useDataGridSelectionCount from "./useDataGridSelectionCount";

const DataActionBar = () => {
	const [state, setState] = useDataGridState();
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

	// as the footer's count shows it
	const numSelected = useDataGridSelectionCount(state);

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

	// what a click on Delete or a custom action reads, as of the latest render:
	// the selection, the query, the loaded rows and the shown columns their
	// labels come from. getSelectionDetails and the custom actions' click
	// handler stay the same while these change, so a page load or a column
	// change doesn't re-create them, and the custom actions re-render only when
	// the count they are asked about (none, one, several) or select all changes
	const latest = useRef({
		state,
		columnState,
		getAdditionalFilters,
		numSelected,
		columns,
		getRowLabel,
	});
	useLayoutEffect(() => {
		latest.current = {
			state,
			columnState,
			getAdditionalFilters,
			numSelected,
			columns,
			getRowLabel,
		};
	});

	// what the selection applies to, for Delete and the custom buttons, when clicked
	const getSelectionDetails = useCallback((): DataGridSelectionDetails => {
		const current = latest.current;
		const {
			selectAll,
			selectedRows,
			search,
			customData,
			rows,
			columnHidden,
			columnPinned,
		} = current.state;
		const selected = Object.values(rows).filter((row) =>
			isSelected(selectAll, selectedRows, row),
		);
		// the label each row's checkbox is named after (SelectRow)
		const shownColumns = getActiveDataGridColumns(
			current.columns,
			columnHidden,
			columnPinned,
		);
		return {
			filter: dataGridGetFilterParameters(
				{ search, customData },
				current.columnState,
				current.getAdditionalFilters,
			),
			count: current.numSelected,
			rows: selected,
			rowLabels: selected.map((row) =>
				current.getRowLabel
					? current.getRowLabel(row)
					: getRowLabelDefault(row, shownColumns),
			),
		};
	}, []);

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

	const handleCustomButtonClick = useCallback(
		(button: DataGridCustomDataActionButton) => {
			const { selectAll, selectedRows } = latest.current.state;
			button.onClick(selectAll, selectedRows, getSelectionDetails());
		},
		[getSelectionDetails],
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
			handleCustomButtonClick={handleCustomButtonClick}
			disableSelection={disableSelection || !enableSelectAll}
			selectAllLabel={selectAllLabel}
			selectAllDisabled={selectAllDisabled}
		/>
	);
};

export default React.memo(DataActionBar);
