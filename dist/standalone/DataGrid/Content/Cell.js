import { jsx as _jsx } from "react/jsx-runtime";
import { DataGridCell, useDataGridProps, useDataGridState, } from "../DataGrid";
import React, { useCallback, useContext, } from "react";
import ColumnHeader from "./ColumnHeader";
import SelectRow, { isSelected } from "./SelectRow";
import SelectAllHeader from "./SelectAllHeader";
import { Skeleton } from "@mui/material";
import combineClassNames from "../../../utils/combineClassNames";
import { RowLabelContext, getRowLabelDefault } from "./RowLabel";
export const CellContext = React.createContext(undefined);
export const useCellContext = () => {
    const ctx = useContext(CellContext);
    if (!ctx)
        throw new Error("CellContext not set");
    return ctx;
};
const Cell = (props) => {
    const { columnIndex, rowIndex } = props;
    const { columns, hoverState } = useCellContext();
    const { onEdit, prohibitMultiSelect, onRowDoubleClick, disableSelection, isSelected: isSelectedHook, canSelectRow, enableSelectAll, classes, getRowLabel, } = useDataGridProps();
    const [state, setState] = useDataGridState();
    const [hover, setHover] = hoverState;
    const record = state.rows[props.rowIndex - 1];
    const id = record?.id || "undefined";
    const toggleSelection = useCallback(() => {
        if (id === "undefined")
            return;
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
        if (id === "undefined" || !record)
            return;
        // Pass record on double click of row to supprt/choose any other field as ID
        if (onRowDoubleClick)
            onRowDoubleClick(record);
        if (onEdit)
            onEdit(id);
    }, [id, onRowDoubleClick, onEdit, record]);
    const column = columns[columnIndex - (disableSelection ? 0 : 1)];
    // the empty column after the last one, which takes the width the columns
    // leave (see Content)
    const isFiller = columnIndex === columns.length + (disableSelection ? 0 : 1);
    // the label of the row's checkbox, for a control in one of the row's cells; only
    // computed once a cell asks for it (useRowLabel)
    const getRowLabelOfRow = useCallback(() => record
        ? getRowLabel
            ? getRowLabel(record)
            : getRowLabelDefault(record, columns)
        : "", [getRowLabel, record, columns]);
    let content = null;
    if (rowIndex === 0 && columnIndex === 0 && !disableSelection) {
        if (enableSelectAll)
            content = _jsx(SelectAllHeader, {});
    }
    else if (isFiller) {
        content = _jsx(React.Fragment, {});
    }
    else if (rowIndex === 0) {
        // header
        content = _jsx(ColumnHeader, { column: column });
    }
    else if (columnIndex === 0 && !disableSelection) {
        content = record ? (_jsx(SelectRow, { record: record, columns: columns })) : (_jsx(Skeleton, { variant: "rectangular" }));
    }
    else {
        const content2 = record ? (record[column.field]) : (_jsx(Skeleton, { variant: "text" }));
        // special handling for objects (Date, etc). use toString on them
        if (content2 &&
            typeof content2 === "object" &&
            !React.isValidElement(content2) &&
            "toString" in content2) {
            content = content2.toString();
        }
        else {
            content = content2;
        }
        // a control in the cell names itself after the row (see RowLabel)
        if (record) {
            content = (_jsx(RowLabelContext.Provider, { value: getRowLabelOfRow, children: content }));
        }
    }
    const startHover = useCallback(() => {
        if (rowIndex === 0)
            return;
        setHover(rowIndex);
    }, [setHover, rowIndex]);
    const endHover = useCallback(() => {
        setHover(null);
    }, [setHover]);
    return (_jsx(DataGridCell, { style: props.style, "data-field": props.rowIndex !== 0 && column ? column.field : undefined, onMouseEnter: startHover, onMouseLeave: endHover, onClick: disableSelection || !record || (canSelectRow && !canSelectRow(record))
            ? undefined
            : toggleSelection, onDoubleClick: editRecord, className: combineClassNames([
            classes?.cell,
            props.rowIndex !== 0 ? "CcDataGrid-dataCell" : "CcDataGrid-headerCell",
            props.rowIndex !== 0 &&
                (props.rowIndex % 2 === 0
                    ? "CcDataGrid-rowEven"
                    : "CcDataGrid-rowOdd"),
            props.rowIndex !== 0 && column && `column-${column.field}`,
            isFiller && "CcDataGrid-fillerCell",
            (hover == rowIndex ||
                isSelected(state.selectAll, state.selectedRows, record, isSelectedHook)) &&
                "CcDataGrid-dataCellSelected",
        ]), children: content }));
};
export default Cell;
