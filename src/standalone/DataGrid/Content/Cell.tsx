import {
	DataGridCell,
	DataGridRowData,
	IDataGridColumnDef,
	IDataGridState,
	useDataGridProps,
	useDataGridRootRef,
} from "../DataGrid";
import React, {
	Dispatch,
	SetStateAction,
	useCallback,
	useContext,
} from "react";
import { CellComponentProps } from "react-window";
import ColumnHeader from "./ColumnHeader";
import SelectRow, { isSelected } from "./SelectRow";
import SelectAllHeader from "./SelectAllHeader";
import { Skeleton } from "@mui/material";
import combineClassNames from "../../../utils/combineClassNames";
import { RowLabelContext, getRowLabelDefault } from "./RowLabel";
import { RowHoverStore, isInCellOfGrid, useRowHovered } from "./RowHover";

/**
 * What Content hands its cells: the parts of the grid state a cell shows, so
 * that the cells re-render when these change, not on every change of the grid
 * state (a search keystroke, a scroll to another page)
 */
export interface CellContextType {
	/**
	 * The grid columns
	 */
	columns: IDataGridColumnDef[];
	/**
	 * The loaded rows (IDataGridState.rows)
	 */
	rows: IDataGridState["rows"];
	/**
	 * IDataGridState.selectAll
	 */
	selectAll: boolean;
	/**
	 * IDataGridState.selectedRows
	 */
	selectedRows: string[];
	/**
	 * Sets the grid state (a click toggles its row's selection)
	 */
	setState: Dispatch<SetStateAction<IDataGridState>>;
	/**
	 * The row the mouse is over. Each cell subscribes to its own row's hover,
	 * so a hover change re-renders only the cells of the rows it changes.
	 */
	hoverStore: RowHoverStore;
}
export const CellContext = React.createContext<CellContextType | undefined>(
	undefined,
);
export const useCellContext = () => {
	const ctx = useContext(CellContext);
	if (!ctx) throw new Error("CellContext not set");
	return ctx;
};

const Cell = (props: CellComponentProps): React.ReactElement => {
	const { columnIndex, rowIndex } = props;
	const { columns, rows, selectAll, selectedRows, setState, hoverStore } =
		useCellContext();
	const {
		onEdit,
		prohibitMultiSelect,
		onRowDoubleClick,
		disableSelection,
		isSelected: isSelectedHook,
		canSelectRow,
		enableSelectAll,
		classes,
		getRowLabel,
	} = useDataGridProps();
	const gridRoot = useDataGridRootRef();
	const hovered = useRowHovered(hoverStore, rowIndex);
	const record: DataGridRowData | undefined = rows[props.rowIndex - 1];
	const id = record?.id || "undefined";
	const selected = isSelected(selectAll, selectedRows, record, isSelectedHook);

	const toggleSelection = useCallback(() => {
		if (id === "undefined") return;
		setState((prevState) => ({
			...prevState,
			selectedRows: !prevState.selectedRows.includes(id)
				? prohibitMultiSelect
					? [id]
					: [...prevState.selectedRows, id]
				: prevState.selectedRows.filter((s) => s !== id),
			selectionUpdatedByProps: false,
		}));
	}, [setState, id, prohibitMultiSelect]);

	const editRecord = useCallback(() => {
		if (id === "undefined" || !record) return;
		// Pass record on double click of row to supprt/choose any other field as ID
		if (onRowDoubleClick) onRowDoubleClick(record);
		if (onEdit) onEdit(id);
	}, [id, onRowDoubleClick, onEdit, record]);

	const column: IDataGridColumnDef | undefined =
		columns[columnIndex - (disableSelection ? 0 : 1)];
	// the empty column after the last one, which takes the width the columns
	// leave (see Content)
	const isFiller = columnIndex === columns.length + (disableSelection ? 0 : 1);

	// the label of the row's checkbox, for a control in one of the row's cells; only
	// computed once a cell asks for it (useRowLabel)
	const getRowLabelOfRow = useCallback(
		() =>
			record
				? getRowLabel
					? getRowLabel(record)
					: getRowLabelDefault(record, columns)
				: "",
		[getRowLabel, record, columns],
	);

	let content: React.ReactNode = null;
	if (rowIndex === 0 && columnIndex === 0 && !disableSelection) {
		if (enableSelectAll) content = <SelectAllHeader />;
	} else if (isFiller) {
		content = <React.Fragment />;
	} else if (rowIndex === 0) {
		// header
		content = <ColumnHeader column={column} />;
	} else if (columnIndex === 0 && !disableSelection) {
		content = record ? (
			<SelectRow record={record} columns={columns} selected={selected} />
		) : (
			<Skeleton variant="rectangular" />
		);
	} else {
		const content2 = record ? (
			record[column.field]
		) : (
			<Skeleton variant={"text"} />
		);

		// special handling for objects (Date, etc). use toString on them
		if (
			content2 &&
			typeof content2 === "object" &&
			!React.isValidElement(content2) &&
			"toString" in content2
		) {
			content = content2.toString();
		} else {
			content = content2;
		}

		// a control in the cell names itself after the row (see RowLabel)
		if (record) {
			content = (
				<RowLabelContext.Provider value={getRowLabelOfRow}>
					{content}
				</RowLabelContext.Provider>
			);
		}
	}

	// The row is hovered while the mouse is over one of its cells' elements in
	// the page. React passes on the mouse events of a popup that a control in
	// the cell portals out of the grid (a menu, a tooltip) as if the popup were
	// in the cell, and its mouseenter and mouseleave go by that tree too: a menu
	// opened by keyboard under the resting mouse would mark the row and leave it
	// marked. So the cell goes by mouseover and mouseout, and only by those of
	// its own elements.
	const startHover = useCallback(
		(evt: React.MouseEvent<HTMLElement>) => {
			if (!evt.currentTarget.contains(evt.target as Node)) return;
			// the header row is never drawn as hovered
			hoverStore.set(rowIndex === 0 ? null : rowIndex);
		},
		[hoverStore, rowIndex],
	);

	const endHover = useCallback(
		(evt: React.MouseEvent<HTMLElement>) => {
			if (!evt.currentTarget.contains(evt.target as Node)) return;
			// the mouse moves on within the cell or to another cell, whose
			// mouseover follows and sets its row: a move along a row changes nothing
			if (isInCellOfGrid(gridRoot.current, evt.relatedTarget)) return;
			hoverStore.set(null);
		},
		[gridRoot, hoverStore],
	);

	return (
		<DataGridCell
			style={props.style}
			// the column of a data cell, as it is: a field may contain any character,
			// so the class below is no reliable way to find a column's cells
			data-field={props.rowIndex !== 0 && column ? column.field : undefined}
			onMouseOver={startHover}
			onMouseOut={endHover}
			onClick={
				disableSelection || !record || (canSelectRow && !canSelectRow(record))
					? undefined
					: toggleSelection
			}
			onDoubleClick={editRecord}
			className={combineClassNames([
				classes?.cell,
				props.rowIndex !== 0 ? "CcDataGrid-dataCell" : "CcDataGrid-headerCell",
				props.rowIndex !== 0 &&
					(props.rowIndex % 2 === 0
						? "CcDataGrid-rowEven"
						: "CcDataGrid-rowOdd"),
				props.rowIndex !== 0 && column && `column-${column.field}`,
				isFiller && "CcDataGrid-fillerCell",
				(hovered || selected) && "CcDataGrid-dataCellSelected",
			])}
		>
			{content}
		</DataGridCell>
	);
};

export default Cell;
