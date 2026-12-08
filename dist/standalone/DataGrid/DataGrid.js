import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import React, { useCallback, useContext, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, } from "react";
import { Box, ButtonBase, buttonBaseClasses, Collapse, Divider, Grid, IconButton, ListItem, Paper, styled, Typography, useTheme, useThemeProps, } from "@mui/material";
import { Apps as AppsIcon, FilterAlt as FilterAltIcon, FilterAltOutlined as FilterAltOutlinedIcon, Search as SearchIcon, } from "@mui/icons-material";
import Header from "./Header";
import Footer from "./Footer";
import dataActionMargins from "./Footer/dataActionMargins";
import Settings from "./Settings";
import Content from "./Content";
import debounce from "../../utils/debounce";
import isObjectEmpty from "../../utils/isObjectEmpty";
import measureText from "../../utils/measureText";
import shallowCompareArray from "../../utils/shallowCompareArray";
import { dataGridApplyCustomData, dataGridApplyRowUpdate, dataGridGetQuery, } from "./CallbackUtil";
import { applyColumnWidthLimits, HEADER_PADDING } from "./Content/ColumnHeader";
import CustomFilterDialog from "./CustomFilterDialog";
import SelectAllProvider from "./SelectAllProvider";
import StatePersistence, { DataGridPersistentStateContext, } from "./StatePersistence";
import { decodePersistedState, normalizeFilterDef } from "./PersistFormat";
import { useDataGridFocusHandoff } from "./FocusHandoff";
import { withDataGridPersistGate } from "./PersistGate";
import combineClassNames from "../../utils/combineClassNames";
import Checkbox from "../UIKit/Checkbox";
import focusRing from "../../utils/internal/focusRing";
import ComponentWithLabel from "../UIKit/ComponentWithLabel";
import deepClone from "../../utils/deepClone";
export const DataGridStateContext = React.createContext(undefined);
export const useDataGridState = () => {
    const ctx = useContext(DataGridStateContext);
    if (!ctx)
        throw new Error("State context not set");
    return ctx;
};
export const DataGridPropsContext = React.createContext(undefined);
export const useDataGridProps = () => {
    const ctx = useContext(DataGridPropsContext);
    if (!ctx)
        throw new Error("Props context not set");
    return ctx;
};
export const DataGridColumnsStateContext = React.createContext(undefined);
export const useDataGridColumnState = () => {
    const ctx = useContext(DataGridColumnsStateContext);
    if (!ctx)
        throw new Error("Columns state context not set");
    return ctx;
};
export const DataGridColumnsWidthStateContext = React.createContext(undefined);
export const useDataGridColumnsWidthState = () => {
    const ctx = useContext(DataGridColumnsWidthStateContext);
    if (!ctx)
        throw new Error("Columns state width context not set");
    return ctx;
};
/**
 * Updates a loaded row in place (DataGridDispatch.updateRow), for the content of the
 * grid's cells: e.g. a control that saved its row's record shows the saved record
 * without a reload, which would clear the selection and replace the focused control.
 * Stable for the grid's life.
 * @remarks undefined outside a DataGrid's cells
 */
export const DataGridUpdateRowContext = React.createContext(undefined);
export const DataGridRootRefContext = React.createContext(undefined);
export const useDataGridRootRef = () => {
    const ctx = useContext(DataGridRootRefContext);
    if (!ctx)
        throw new Error("RootRef context not set");
    return ctx;
};
/**
 * The select all checkbox state, shared by the checkbox in the footer and the
 * one in the selection column header
 */
export const DataGridSelectAllContext = React.createContext(undefined);
export const useDataGridSelectAll = () => {
    const ctx = useContext(DataGridSelectAllContext);
    if (!ctx)
        throw new Error("Select all context not set");
    return ctx;
};
/**
 * The page size when DataGridProps.rowsPerPage isn't set
 */
export const DATA_GRID_DEFAULT_ROWS_PER_PAGE = 25;
export const getDataGridDefaultState = (columns, defaultCustomData) => ({
    search: "",
    rowsTotal: 0,
    rowsFiltered: null,
    showSettings: false,
    settingsSearch: "",
    showFilterDialog: false,
    pages: [0, 0],
    columnHidden: Object.fromEntries(columns.map((col) => [col.field, !!col.hidden])),
    columnPinned: Object.fromEntries(columns.map((col) => [col.field, !!(col.pinned || col.forcePin)])),
    selectAll: false,
    selectedRows: [],
    limitedSelectAll: null,
    selectionUpdatedByProps: false,
    rows: {},
    dataLoadError: null,
    refreshDataInstance: Date.now(),
    refreshData: 1,
    refreshShouldWipeRows: false,
    customData: defaultCustomData ?? {},
    initialResize: false,
    filtersOverridden: false,
});
export const getDataGridDefaultColumnsState = (columns, defaultSort, defaultFilter) => {
    const data = {};
    columns.forEach((column) => {
        const defaultSortIndex = defaultSort?.findIndex((entry) => entry.field === column.field);
        const defaultFilterSetting = defaultFilter?.find((entry) => entry.field === column.field);
        data[column.field] = {
            sort: defaultSort && defaultSortIndex !== -1 && defaultSortIndex != null
                ? defaultSort[defaultSortIndex].direction
                : 0,
            sortOrder: defaultSortIndex != null && defaultSortIndex >= 0
                ? defaultSortIndex + 1
                : undefined,
            filter: defaultFilterSetting?.filter,
        };
    });
    return data;
};
const Wrapper = styled(Grid, { name: "CcDataGrid", slot: "root" })(({ theme }) => ({
    width: "100%",
    height: "100%",
    flexGrow: 1,
    borderRadius: theme.shape.borderRadius,
    border: `1px solid ${theme.palette.divider}`,
    backgroundColor: theme.palette.background.paper,
}));
const HeaderWrapper = styled(Grid, { name: "CcDataGrid", slot: "header" })(({ theme }) => ({
    border: `1px solid ${theme.palette.divider}`,
    borderWidth: "0 0 1px 0",
}));
const ContentWrapper = styled(Grid, { name: "CcDataGrid", slot: "content" })({
    position: "relative",
});
const FooterWrapper = styled(Grid, { name: "CcDataGrid", slot: "footer" })(({ theme }) => ({
    border: `1px solid ${theme.palette.divider}`,
    borderWidth: "1px 0 0 0",
}));
export const DataGridContentOverlayCollapse = styled(Collapse, {
    name: "CcDataGrid",
    slot: "contentOverlayCollapse",
})(({ theme }) => ({
    position: "absolute",
    zIndex: 1000,
    width: "100%",
    maxHeight: "100%",
    "&.MuiCollapse-entered": {
        height: "100% !important",
        "& .MuiCollapse-wrapper, & .MuiCollapse-wrapperInner": {
            height: "100%",
        },
    },
    overflow: "auto",
    backgroundColor: theme.palette.background.paper,
}));
export const DataGridContentOverlayPaper = styled(Paper, {
    name: "CcDataGrid",
    slot: "contentOverlayPaper",
})(({ theme }) => ({
    padding: theme.spacing(1),
    height: "100%",
}));
export const DataGridContentOverlayClosed = styled("div", {
    name: "CcDataGrid",
    slot: "contentOverlayClosed",
})(({ theme }) => ({
    position: "sticky",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: theme.palette.background.paper,
}));
export const DataGridCustomFilterDialogTitle = styled(Typography, {
    name: "CcDataGrid",
    slot: "customFilterContainerHeader",
})({});
export const DataGridCustomFilterContainer = styled(Grid, {
    name: "CcDataGrid",
    slot: "customFilterContainer",
})(({ theme }) => ({
    paddingTop: theme.spacing(2),
    paddingBottom: theme.spacing(2),
}));
export const DataGridSelectCheckbox = styled(Checkbox, {
    name: "CcDataGrid",
    slot: "selectCheckbox",
})(({ theme }) => ({
    padding: 0,
    // without padding the root is the box, and the data cell hides its
    // children's overflow: the root clips the box, so it takes the box's
    // corners (a round root would clip the box to a circle)
    borderRadius: theme.shape.borderRadius,
}));
export const DataGridSelectAllCheckbox = styled(Checkbox, {
    name: "CcDataGrid",
    slot: "selectAllCheckbox",
})({
    padding: 0,
});
export const DataGridSelectAllHeader = styled("div", {
    name: "CcDataGrid",
    slot: "selectAllHeader",
})({
    // at the top, like the column header labels
    display: "flex",
});
export const DataGridSelectAllWrapper = styled(ComponentWithLabel, {
    name: "CcDataGrid",
    slot: "selectAllWrapper",
})(({ theme }) => dataActionMargins(theme));
export const DataGridPaginationText = styled(Typography, {
    name: "CcDataGrid",
    slot: "paginationText",
})({
    padding: "12px 0",
});
export const DataGridSetFilterListDivider = styled(Divider, {
    name: "CcDataGrid",
    slot: "setFilterListDivider",
})({
    width: "100%",
});
export const DataGridSetFilterListItemDivider = styled(ListItem, {
    name: "CcDataGrid",
    slot: "setFilterListItemDivider",
})({
    padding: 0,
});
export const DataGridSetFilterListItem = styled(ListItem, {
    name: "CcDataGrid",
    slot: "setFilterListItem",
})({
    paddingLeft: 0,
    paddingRight: 0,
    // the label spans the row, so the whole row ticks the box
    "& > .MuiFormControlLabel-root": {
        flex: "1 1 auto",
        minWidth: 0,
        marginLeft: 0,
        marginRight: 0,
    },
});
export const DataGridSetFilterContainer = styled(Grid, {
    name: "CcDataGrid",
    slot: "setFilterContainer",
})({
    maxHeight: "40vh",
    overflow: "auto",
});
export const DataGridIdFilterContainer = styled(Grid, {
    name: "CcDataGrid",
    slot: "idFilterContainer",
})({
    maxHeight: "40vh",
    overflow: "auto",
});
export const DataGridFilterBarGrid = styled(Grid, {
    name: "CcDataGrid",
    slot: "filterBarGrid",
})(({ theme }) => ({
    height: `calc(100% + ${theme.spacing(2)})`,
    width: "100%",
}));
export const DataGridFilterBarBox = styled(Box, {
    name: "CcDataGrid",
    slot: "filterBarBox",
})({
    height: "100%",
});
export const DataGridFilterClearButton = styled(IconButton, {
    name: "CcDataGrid",
    slot: "filterClearBtn",
})({
    padding: 0,
});
/**
 * Theme slot `columnHeaderLabel`: the label's place in a column's header. It
 * holds the sort button (`columnHeaderSortButton`) of a sortable column, else
 * the label's text (`columnHeaderLabelText`); either cuts a long label off
 * with an ellipsis.
 */
export const DataGridColumnHeaderLabel = styled(Grid, {
    name: "CcDataGrid",
    slot: "columnHeaderLabel",
})({
    // shrinks below its text's width, which the button or text cuts off: the
    // label itself clips nothing, so the focus ring around them shows in full
    minWidth: 0,
    whiteSpace: "nowrap",
    userSelect: "none",
    "&:hover": {
        pointerEvents: "auto",
    },
});
// the label's text, as the sort button and as the text of a column that does
// not sort: cut off with an ellipsis, and 4px wider than the label on both
// sides, so the focus ring drawn inside its edges keeps clear of the text
// while the text stays where it is
const columnHeaderLabelTextStyles = {
    display: "block",
    overflow: "hidden",
    textOverflow: "ellipsis",
    padding: "0 4px",
    margin: "0 -4px",
};
/**
 * Theme slot `columnHeaderSortButton`: the label of a sortable column, as a
 * `<button>` named with the label's text. Enter and Space sort the column,
 * Shift+Enter adds it as a further sort (see IDataGridColumnDef.sortable);
 * keyboard focus shows the label's tooltip and a focus ring.
 */
export const DataGridColumnHeaderSortButton = styled(ButtonBase, {
    name: "CcDataGrid",
    slot: "columnHeaderSortButton",
})(({ theme }) => ({
    ...columnHeaderLabelTextStyles,
    // a button is only as wide as its content by itself
    width: "calc(100% + 8px)",
    // the header's text, as without the button
    font: "inherit",
    letterSpacing: "inherit",
    textAlign: "inherit",
    textTransform: "inherit",
    cursor: "inherit",
    [`&.${buttonBaseClasses.focusVisible}`]: focusRing(theme, -2),
}));
/**
 * Theme slot `columnHeaderLabelText`: the label of a column that does not
 * sort. A string label is a tab stop, so keyboard focus shows its tooltip
 * (and the full text of a label cut off) and a focus ring.
 */
export const DataGridColumnHeaderLabelText = styled("span", {
    name: "CcDataGrid",
    slot: "columnHeaderLabelText",
})(({ theme }) => ({
    ...columnHeaderLabelTextStyles,
    // the sort button's ring: the theme's, else CC's inside the edges
    "&:focus-visible": focusRing(theme, -2) ?? theme.focusVisible,
}));
export const DataGridColumnHeaderResizer = styled(Grid, {
    name: "CcDataGrid",
    slot: "columnHeaderResizer",
})(({ theme }) => ({
    cursor: "col-resize",
    width: 8,
    height: "100%",
    right: 0,
    top: 0,
    position: "absolute",
    border: `1px solid ${theme.palette.divider}`,
    borderWidth: "0 0 0 0",
}));
export const DataGridColumnHeaderSortIcon = styled(Grid, {
    name: "CcDataGrid",
    slot: "columnHeaderSortIcon",
})({
    height: 24,
});
export const DataGridColumnHeaderContentWrapper = styled("div", {
    name: "CcDataGrid",
    slot: "columnHeaderContentWrapper",
})(({ theme }) => ({
    width: "100%",
    minWidth: "100%",
    zIndex: 1000,
    border: `1px solid ${theme.palette.divider}`,
    borderWidth: "0 0 0 0",
    "&.CcDataGrid-columnHeaderFilterable": {
        color: theme.palette.primary.main,
    },
}));
/**
 * Theme slot `cell`: every cell of the grid's body, header cells included.
 * State classes: `CcDataGrid-headerCell` (the header row),
 * `CcDataGrid-dataCell` (the other rows), `CcDataGrid-rowEven` /
 * `CcDataGrid-rowOdd`, `CcDataGrid-dataCellSelected` (a hovered or selected
 * row) and `CcDataGrid-fillerCell` (the empty column after the last one, which
 * takes the width the columns leave).
 */
export const DataGridCell = styled("div", { name: "CcDataGrid", slot: "cell" })(({ theme }) => ({
    border: `1px solid ${theme.palette.divider}`,
    borderWidth: "0 1px 1px 0",
    padding: `0 ${HEADER_PADDING / 2}px`,
    "&.CcDataGrid-dataCell": {
        overflow: "hidden",
        whiteSpace: "nowrap",
        textOverflow: "ellipsis",
        "& > *": {
            overflow: "hidden",
            whiteSpace: "nowrap",
            textOverflow: "ellipsis",
        },
        padding: HEADER_PADDING / 2,
        color: theme.palette.getContrastText(theme.palette.background.paper),
    },
    "&.CcDataGrid-headerCell": {
        borderWidth: 0,
        padding: `0 ${HEADER_PADDING / 2}px`,
        backgroundColor: theme.palette.background.paper,
        color: theme.palette.getContrastText(theme.palette.background.paper),
    },
    "&.CcDataGrid-dataCellSelected": {
        backgroundColor: theme.palette.action.hover,
        color: theme.palette.getContrastText(theme.palette.background.paper),
    },
    // the filler is exactly as wide as the width it is given, 0px included, so
    // columns that fill the grid don't scroll it sideways: no padding and no
    // left or right border, also over a theme's data or header cell styles. It
    // keeps the row's background and bottom border
    "&.CcDataGrid-dataCell.CcDataGrid-fillerCell, &.CcDataGrid-headerCell.CcDataGrid-fillerCell": {
        padding: 0,
        borderLeftWidth: 0,
        borderRightWidth: 0,
    },
}));
export const DataGridColumnHeaderFilterPopup = styled(Grid, {
    name: "CcDataGrid",
    slot: "columnHeaderFilterPopup",
})({
    width: 160,
});
export const DataGridColumnHeaderFilterPopupEnum = styled(Grid, {
    name: "CcDataGrid",
    slot: "columnHeaderFilterPopupEnum",
})({
    minWidth: 160,
});
export const DataGridColumnHeaderFilterPopupId = styled(Grid, {
    name: "CcDataGrid",
    slot: "columnHeaderFilterPopupId",
})({
    width: 300,
});
export const DataGridColumnHeaderFilterPopupDateTime = styled(Grid, {
    name: "CcDataGrid",
    slot: "columnHeaderFilterPopupDateTime",
})({
    width: 200,
});
/**
 * Theme slot `columnHeaderFilterIcon`: the filter button's icon of a column
 * without an active filter. Draws MUI's outlined funnel (`FilterAltOutlined`)
 * at MUI's small icon size (20px).
 */
export const DataGridColumnHeaderFilterIcon = styled(FilterAltOutlinedIcon, {
    name: "CcDataGrid",
    slot: "columnHeaderFilterIcon",
})(({ theme }) => ({
    fontSize: theme.typography.pxToRem(20),
}));
/**
 * Theme slot `columnHeaderFilterActiveIcon`: the filter button's icon of a
 * column with an active filter. Draws MUI's filled funnel (`FilterAlt`) at
 * MUI's small icon size (20px), so a filtered column differs from the others
 * in shape, not only in the button's color.
 */
export const DataGridColumnHeaderFilterActiveIcon = styled(FilterAltIcon, {
    name: "CcDataGrid",
    slot: "columnHeaderFilterActiveIcon",
})(({ theme }) => ({
    fontSize: theme.typography.pxToRem(20),
}));
export const DataGridColumnHeaderFilterButton = styled(IconButton, {
    name: "CcDataGrid",
    slot: "columnHeaderFilterButton",
})(({ theme }) => ({
    padding: 0,
    color: "inherit",
    "&.CcDataGrid-columnHeaderFilterButtonActive": {
        color: theme.palette.secondary.main,
    },
}));
export const DataGridQuickFilterIcon = styled(SearchIcon, {
    name: "CcDataGrid",
    slot: "quickFilterIcon",
})(({ theme }) => ({
    "&.CcDataGrid-quickFilterActiveIcon": {
        color: theme.palette.secondary.main,
    },
}));
export const DataGridCustomFilterIcon = styled(AppsIcon, {
    name: "CcDataGrid",
    slot: "customFilterIcon",
})(({ theme }) => ({
    color: theme.palette.primary.main,
    verticalAlign: "text-bottom",
    "&.CcDataGrid-customFilterActiveIcon": {
        color: theme.palette.secondary.main,
    },
}));
export const isDataGridColumnPinned = (column, columnPinned) => !!column.forcePin || !!columnPinned[column.field];
export const getActiveDataGridColumns = (columns, columnHidden, columnPinned) => {
    const visible = columns.filter((column) => !columnHidden[column.field]);
    return visible
        .filter((column) => isDataGridColumnPinned(column, columnPinned))
        .concat(visible.filter((column) => !isDataGridColumnPinned(column, columnPinned)))
        .map((column) => ({
        ...column,
        isLocked: isDataGridColumnPinned(column, columnPinned),
    }));
};
export const getDefaultColumnWidths = (columns, theme) => {
    const widthData = {};
    columns.forEach((column) => {
        try {
            widthData[column.field] =
                measureText(theme.typography.body1.font || "16px Roboto, sans-serif", column.headerName).width + 100;
        }
        catch {
            // if canvas is not available to measure text
            widthData[column.field] = column.headerName.length * 16;
        }
        if (column.width) {
            // initial width
            if (column.width[2] !== undefined) {
                widthData[column.field] = column.width[2];
            }
            // min width
            widthData[column.field] = Math.max(column.width[0], widthData[column.field]);
            // max width
            widthData[column.field] = Math.min(column.width[1], widthData[column.field]);
        }
    });
    return widthData;
};
const DataGrid = (inProps, ref) => {
    const props = useThemeProps({ props: inProps, name: "CcDataGrid" });
    const { columns, loadData, getAdditionalFilters, forceRefreshToken, defaultCustomData, overrideCustomData, onCustomDataChange, onSelectionChange, defaultSort, defaultFilter, disableFooter, disableSelection, headerHeight, selection, overrideFilter, overrideSearch, globalScrollListener, className, classes, persist, } = props;
    const rowsPerPage = props.rowsPerPage || DATA_GRID_DEFAULT_ROWS_PER_PAGE;
    const theme = useTheme();
    const persistedContext = useContext(DataGridPersistentStateContext);
    const defaultColumnState = useMemo(() => getDataGridDefaultColumnsState(columns, defaultSort, defaultFilter), [columns, defaultSort, defaultFilter]);
    const persisted = useMemo(() => decodePersistedState(persistedContext?.[0], columns, defaultColumnState, persist), [persistedContext, columns, defaultColumnState, persist]);
    const statePack = useState(() => ({
        ...getDataGridDefaultState(columns, undefined),
        ...persisted.state,
        search: overrideSearch ?? persisted.state.search ?? "",
        customData: overrideCustomData ??
            persisted.state.customData ??
            defaultCustomData ??
            {},
        filtersOverridden: overrideFilter != null ||
            overrideCustomData != null ||
            overrideSearch != null,
    }));
    const [state, setState] = statePack;
    const { search, rows, pages, columnHidden, columnPinned, refreshDataInstance, refreshData, customData, selectAll, selectedRows, selectionUpdatedByProps, } = state;
    const lastRefreshData = useRef(0);
    const gridRoot = useRef(null);
    // a persistence provider mounts the grid again when its storage keys
    // change: keyboard focus in the grid moves on to the new one
    useDataGridFocusHandoff(gridRoot);
    const visibleColumns = useMemo(() => getActiveDataGridColumns(columns, columnHidden, columnPinned), [columns, columnHidden, columnPinned]);
    const columnsStatePack = useState(() => {
        const ret = { ...persisted.columnState };
        if (overrideFilter) {
            for (const field in ret) {
                ret[field].filter = undefined;
            }
            overrideFilter.forEach((override) => {
                if (override.field in ret) {
                    ret[override.field].filter = override.filter;
                }
            });
        }
        return ret;
    });
    const [columnsState] = columnsStatePack;
    const columnWidthStatePack = useState(() => {
        const widths = {
            ...getDefaultColumnWidths(columns, theme),
            ...persisted.columnWidth,
        };
        // a stored width may be outside what the column allows now (stored on a
        // narrow screen, edited, or from before its limits changed): clamp it
        // like a resize, so the header has room for its sort and filter buttons
        for (const column of columns) {
            const stored = persisted.columnWidth[column.field];
            if (typeof stored === "number")
                widths[column.field] = applyColumnWidthLimits(column, stored);
        }
        return widths;
    });
    // update selection (if controlled)
    useEffect(() => {
        if (!selection)
            return;
        setState((prev) => {
            const stateEqual = prev.selectAll === selection[0] &&
                shallowCompareArray(prev.selectedRows, selection[1]);
            return stateEqual
                ? prev
                : {
                    ...prev,
                    selectAll: selection[0],
                    selectedRows: selection[1],
                    selectionUpdatedByProps: true,
                };
        });
    }, [setState, selection]);
    // a controlled selection is the parent's value: a reload keeps it
    const selectionControlled = useRef(false);
    selectionControlled.current = !!selection;
    // the loads of one query (refreshDataInstance) share an AbortController:
    // it aborts once a reload replaces the query or the grid unmounts
    const loadAbort = useRef(null);
    useEffect(() => () => {
        loadAbort.current?.abort();
        loadAbort.current = null;
    }, [refreshDataInstance]);
    // refresh data if desired
    useEffect(() => {
        // we have an issue with a rare stuck loading bug. my assumption is that
        // React batches state updates and refreshData turns from 0 to 2 instantly
        // this causes a permanent loading screen because 1 is skipped
        const skippedFirstRefresh = lastRefreshData.current === 0 && refreshData === 2;
        lastRefreshData.current = refreshData;
        if (refreshData !== 1 && !skippedFirstRefresh) {
            return;
        }
        const query = dataGridGetQuery(state, columnsState, getAdditionalFilters);
        const { signal } = (loadAbort.current ??= new AbortController());
        void (async () => {
            for (let pageIndex = pages[0]; pageIndex <= pages[1]; pageIndex++) {
                // check if page was already loaded
                if (pageIndex * rowsPerPage in rows) {
                    continue;
                }
                try {
                    const data = await loadData({
                        page: pageIndex + 1,
                        rows: rowsPerPage,
                        ...query,
                        signal,
                    });
                    // aborted meanwhile: the grid shows another query or is gone, so
                    // the pass sets nothing and requests no further page (a StrictMode
                    // remount runs a pass of its own)
                    if (signal.aborted)
                        return;
                    const dataRowsTotal = data.rowsFiltered ?? data.rowsTotal;
                    // check if we are on an invalid page
                    if (pageIndex !== 0 &&
                        rowsPerPage !== 0 &&
                        dataRowsTotal !== 0 &&
                        data.rows.length === 0) {
                        const hasPartialPage = dataRowsTotal % rowsPerPage !== 0;
                        const newPage = ((dataRowsTotal / rowsPerPage) | 0) + (hasPartialPage ? 0 : -1);
                        // eslint-disable-next-line no-console
                        console.assert(newPage !== pageIndex, "[Components-Care] [DataGrid] Detected invalid page, but newly calculated page equals invalid page");
                        if (newPage !== pageIndex) {
                            setState((prevState) => prevState.refreshDataInstance === refreshDataInstance
                                ? {
                                    ...prevState,
                                    pages: [newPage, newPage],
                                }
                                : prevState);
                        }
                    }
                    const rowsAsObject = {};
                    for (let i = 0; i < data.rows.length; i++) {
                        rowsAsObject[pageIndex * rowsPerPage + i] = data.rows[i];
                    }
                    setState((prevState) => prevState.refreshDataInstance === refreshDataInstance
                        ? {
                            ...prevState,
                            rowsTotal: data.rowsTotal,
                            rowsFiltered: data.rowsFiltered ?? null,
                            dataLoadError: null,
                            rows: Object.assign({}, prevState.rows, rowsAsObject),
                        }
                        : prevState);
                }
                catch (err) {
                    // aborted meanwhile (this may be the abort itself): as above
                    if (signal.aborted)
                        return;
                    // eslint-disable-next-line no-console
                    console.error("[Components-Care] [DataGrid] LoadData: ", err);
                    setState((prevState) => prevState.refreshDataInstance === refreshDataInstance
                        ? {
                            ...prevState,
                            dataLoadError: err,
                            rowsFiltered: null,
                            rowsTotal: 0,
                        }
                        : prevState);
                }
            }
            setState((prevState) => prevState.refreshDataInstance === refreshDataInstance
                ? {
                    ...prevState,
                    refreshData: Math.max(prevState.refreshData - 1, 0),
                    // handle filter changes invalidating data
                    rows: prevState.refreshShouldWipeRows && prevState.refreshData === 2
                        ? {}
                        : prevState.rows,
                    selectedRows: prevState.refreshShouldWipeRows && prevState.refreshData === 2
                        ? []
                        : prevState.selectedRows,
                    refreshShouldWipeRows: false,
                }
                : prevState);
        })();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [refreshDataInstance, refreshData]);
    // instant refresh on pagination change
    const refresh = useCallback(() => setState((prevState) => ({
        ...prevState,
        refreshData: Math.min(prevState.refreshData + 1, 2),
    })), [setState]);
    // delay refresh call till useEffect has been processed, so we don't deadlock when auto page correction in the refresh
    // data function is performed.
    useLayoutEffect(refresh, [refresh, pages]);
    // debounced refresh on filter and sort changes
    const resetView = useMemo(() => debounce(() => {
        setState((prevState) => ({
            ...prevState,
            rows: {},
            selectedRows: selectionControlled.current
                ? prevState.selectedRows
                : [],
            // the first rows of the old query
            limitedSelectAll: null,
            rowsTotal: 0, // reset scrolling
            rowsFiltered: null,
            refreshDataInstance: Date.now(),
            refreshData: 1,
            refreshShouldWipeRows: false,
        }));
    }, 500), [setState]);
    // a reload still waiting for its debounce goes with the grid
    useEffect(() => () => resetView.cancel(), [resetView]);
    const initialRender = useRef(true);
    // reset initial render state after unmount (react 18 does remounts with persisted data)
    useEffect(() => {
        return () => {
            initialRender.current = true;
        };
    }, []);
    // column state hash without inactive filters (used for refresh trigger)
    // @remarks keep this to state the backend query depends on - anything added
    // here causes a full reload whenever it changes
    const columnStateHash = useMemo(() => {
        const cloned = deepClone(columnsState);
        // filter out inactive filter state
        for (const field in cloned) {
            cloned[field].filter = normalizeFilterDef(cloned[field].filter);
        }
        return JSON.stringify(cloned);
    }, [columnsState]);
    // the load the effect below saw last (refreshDataInstance)
    const reloadSeenInstance = useRef(refreshDataInstance);
    useEffect(() => {
        // a load started in this commit (Reset all starts one, as does the
        // debounced reload) reads the query of this commit: a query change that
        // comes with it needs no reload of its own, and a reload still waiting
        // for its debounce would load the same query again
        if (reloadSeenInstance.current !== refreshDataInstance) {
            reloadSeenInstance.current = refreshDataInstance;
            resetView.cancel();
            return;
        }
        // make sure we don't refresh data twice on initial render
        if (refreshData && isObjectEmpty(rows) && initialRender.current) {
            initialRender.current = false;
            return;
        }
        resetView();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [
        resetView,
        search,
        columnStateHash,
        customData,
        forceRefreshToken,
        refreshDataInstance,
    ]);
    // manual row updates: through the ref and, for the cells, DataGridUpdateRowContext
    const updateRow = useCallback((id, update) => setState((prevState) => dataGridApplyRowUpdate(prevState, id, update)), [setState]);
    // custom data set from outside the grid, like the filter bar sets it
    const setCustomData = useCallback((update) => setState((prevState) => dataGridApplyCustomData(prevState, update)), [setState]);
    // manual row updates, reading the query, setting the custom data
    useImperativeHandle(ref, () => ({
        updateRow,
        getQuery: () => dataGridGetQuery({ search, customData }, columnsState, getAdditionalFilters),
        setCustomData,
    }), [
        updateRow,
        search,
        customData,
        columnsState,
        getAdditionalFilters,
        setCustomData,
    ]);
    // custom data change event, also for the custom data the grid opens with.
    // The latest callback, without reporting again when only it changes; the
    // custom data last reported keeps StrictMode's second effect run quiet
    const onCustomDataChangeRef = useRef(onCustomDataChange);
    useEffect(() => {
        onCustomDataChangeRef.current = onCustomDataChange;
    });
    const reportedCustomData = useRef(null);
    useEffect(() => {
        if (reportedCustomData.current === customData)
            return;
        reportedCustomData.current = customData;
        onCustomDataChangeRef.current?.(customData);
    }, [customData]);
    // selection change event
    useEffect(() => {
        // don't trigger selection update event when triggered by prop update
        if (selectionUpdatedByProps)
            return;
        if (onSelectionChange) {
            onSelectionChange(selectAll, selectedRows);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectAll, selectedRows]);
    return (_jsx(Wrapper, { container: true, sx: {
            flexDirection: "column",
            justifyContent: "space-between",
            alignItems: "stretch",
        }, wrap: "nowrap", className: combineClassNames([className, classes?.root]), ref: gridRoot, children: _jsx(DataGridRootRefContext.Provider, { value: gridRoot, children: _jsx(DataGridPropsContext.Provider, { value: props, children: _jsx(DataGridStateContext.Provider, { value: statePack, children: _jsx(DataGridColumnsStateContext.Provider, { value: columnsStatePack, children: _jsx(DataGridColumnsWidthStateContext.Provider, { value: columnWidthStatePack, children: _jsxs(SelectAllProvider, { children: [_jsx(StatePersistence, {}), _jsx(HeaderWrapper, { className: classes?.header, sx: state.showFilterDialog ? { display: "none" } : undefined, children: _jsx(Header, {}) }), _jsxs(ContentWrapper, { size: "grow", className: classes?.content, children: [_jsx(Settings, { columns: columns }), _jsx(CustomFilterDialog, {}), _jsx(DataGridUpdateRowContext.Provider, { value: updateRow, children: _jsx(Content, { columns: visibleColumns, rowsPerPage: rowsPerPage, disableSelection: disableSelection, headerHeight: headerHeight, globalScrollListener: globalScrollListener }) })] }), !disableFooter && (_jsx(FooterWrapper, { className: classes?.footer, sx: state.showSettings || state.showFilterDialog
                                            ? { display: "none" }
                                            : undefined, children: _jsx(Footer, {}) }))] }) }) }) }) }) }) }));
};
// a persistence provider holds the grid back while it loads the stored
// state, and mounts it again for other storage keys
export default React.memo(withDataGridPersistGate(React.forwardRef(DataGrid)));
