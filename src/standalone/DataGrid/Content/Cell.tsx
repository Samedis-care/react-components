import {
	DataGridCell,
	DataGridRowData,
	IDataGridColumnDef,
	useDataGridProps,
	useDataGridState,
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

export interface CellContextType {
	/**
	 * The grid columns
	 */
	columns: IDataGridColumnDef[];
	/**
	 * The hover state and set state action
	 */
	hoverState: [number | null, Dispatch<SetStateAction<number | null>>];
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
	const { columns, hoverState } = useCellContext();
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
	const [state, setState] = useDataGridState();
	const [hover, setHover] = hoverState;
	const record: DataGridRowData | undefined = state.rows[props.rowIndex - 1];
	const id = record?.id || "undefined";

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
			<SelectRow record={record} columns={columns} />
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

	const startHover = useCallback(() => {
		if (rowIndex === 0) return;
		setHover(rowIndex);
	}, [setHover, rowIndex]);

	const endHover = useCallback(() => {
		setHover(null);
	}, [setHover]);

	return (
		<DataGridCell
			style={props.style}
			// the column of a data cell, as it is: a field may contain any character,
			// so the class below is no reliable way to find a column's cells
			data-field={props.rowIndex !== 0 && column ? column.field : undefined}
			onMouseEnter={startHover}
			onMouseLeave={endHover}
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
				(hover == rowIndex ||
					isSelected(
						state.selectAll,
						state.selectedRows,
						record,
						isSelectedHook,
					)) &&
					"CcDataGrid-dataCellSelected",
			])}
		>
			{content}
		</DataGridCell>
	);
};

export default Cell;
