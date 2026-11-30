import { jsx as _jsx } from "react/jsx-runtime";
import React, { useCallback, useMemo } from "react";
import { DataGridContentOverlayCollapse, useDataGridColumnState, useDataGridProps, useDataGridState, } from "../DataGrid";
import Dialog from "./SettingsDialog";
import { dataGridPrepareFiltersAndSorts } from "../CallbackUtil";
const DataGridSettings = (props) => {
    const { columns } = props;
    const { classes } = useDataGridProps();
    const [{ showSettings, settingsSearch, columnPinned, columnHidden }, setState,] = useDataGridState();
    const [columnsState] = useDataGridColumnState();
    const closeGridSettings = useCallback(() => {
        setState((prevState) => ({
            ...prevState,
            showSettings: false,
        }));
    }, [setState]);
    const toggleColumnLock = useCallback((evt) => {
        const value = evt.target.value;
        setState((prevState) => ({
            ...prevState,
            columnPinned: {
                ...prevState.columnPinned,
                [value]: !prevState.columnPinned[value],
            },
        }));
    }, [setState]);
    // as in MUI's data grid, showing or hiding a column leaves the query as
    // it is: a hidden column keeps its sort and filter (the table marks them)
    const toggleColumnVisibility = useCallback((evt) => {
        const value = evt.target.value;
        setState((prevState) => ({
            ...prevState,
            columnHidden: {
                ...prevState.columnHidden,
                [value]: !prevState.columnHidden[value],
            },
        }));
    }, [setState]);
    // what each column puts on the query, as loadData gets it; a new object
    // only when a sort or filter changes, so the table skips every other grid
    // state change
    const queryByColumn = useMemo(() => {
        const [sorts, fieldFilter] = dataGridPrepareFiltersAndSorts(columnsState);
        const query = {};
        sorts.forEach(({ field, direction }, index) => {
            query[field] = {
                sort: direction,
                sortRank: index + 1,
                filtered: field in fieldFilter,
            };
        });
        for (const field in fieldFilter) {
            query[field] ??= { sort: 0, sortRank: 0, filtered: true };
        }
        return query;
    }, [columnsState]);
    // the column search ignores case and the spaces around the query
    const columnQuery = settingsSearch.trim().toLowerCase();
    // a new list only when the columns or the column search change, so the
    // table (memoized, it sorts the list) skips every other grid state change
    const matchingColumns = useMemo(() => columnQuery
        ? columns.filter((col) => col.headerName.toLowerCase().includes(columnQuery))
        : columns, [columns, columnQuery]);
    return (_jsx(DataGridContentOverlayCollapse, { className: classes?.contentOverlayCollapse, in: showSettings, children: _jsx(Dialog, { columns: matchingColumns, closeGridSettings: closeGridSettings, toggleColumnLock: toggleColumnLock, toggleColumnVisibility: toggleColumnVisibility, columnPinned: columnPinned, columnHidden: columnHidden, columnQuery: queryByColumn }) }));
};
export default React.memo(DataGridSettings);
