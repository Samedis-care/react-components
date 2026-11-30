import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import React, { useId, useMemo } from "react";
import { Box, Button, Divider, Grid, Table, TableBody, TableCell, TableHead, TableRow, styled, } from "@mui/material";
import { DataGridContentOverlayClosed, DataGridContentOverlayPaper, isDataGridColumnPinned, useDataGridProps, } from "../DataGrid";
import useCCTranslations from "../../../utils/useCCTranslations";
import focusRing from "../../../utils/internal/focusRing";
import SettingsCheckbox from "./SettingsCheckbox";
import SettingsColumnQuery from "./SettingsColumnQuery";
import visuallyHidden from "../../../utils/internal/visuallyHidden";
const StyledTable = styled(Table, {
    name: "CcDataGrid",
    slot: "settingsTable",
})({});
const StyledTableRow = styled(TableRow, {
    name: "CcDataGrid",
    slot: "settingsTableRow",
})({});
const StyledTableHead = styled(TableHead, {
    name: "CcDataGrid",
    slot: "settingsTableHead",
})({});
const StyledTableBody = styled(TableBody, {
    name: "CcDataGrid",
    slot: "settingsTableBody",
})({});
const StyledTableCell = styled(TableCell, {
    name: "CcDataGrid",
    slot: "settingsTableCell",
})({
    padding: 4,
});
// announces that no column matches the column search (a live region must
// exist before its text changes, so it is always rendered)
const StyledStatus = styled("span", {
    name: "CcDataGrid",
    slot: "settingsStatus",
})(visuallyHidden);
// "Close": MUI shows keyboard focus on a contained button only as a ripple and
// a deeper shadow (unless the theme sets its focusVisible ring), which forced
// colors drop; the ring keeps 2px clear of the filled background, so it stands
// out against the panel
const CloseButton = styled(Button)(({ theme }) => ({
    "&.Mui-focusVisible": focusRing(theme, 2),
}));
const SettingsDialog = (props) => {
    const { classes } = useDataGridProps();
    const { t } = useCCTranslations();
    const id = useId();
    const visibleHeaderId = `${id}-visible`;
    const pinHeaderId = `${id}-pin`;
    const pinHiddenReasonId = `${id}-pin-hidden`;
    const pinForcedReasonId = `${id}-pin-forced`;
    const columns = useMemo(() => [...props.columns].sort((a, b) => a.headerName.localeCompare(b.headerName)), [props.columns]);
    // the column search matches no column
    const noMatch = columns.length === 0;
    return (_jsxs(DataGridContentOverlayPaper, { elevation: 0, className: classes?.contentOverlayPaper, children: [_jsxs(StyledTable, { stickyHeader: true, "aria-label": t("standalone.data-grid.header.settings"), className: classes?.settingsTable, children: [_jsx(StyledTableHead, { className: classes?.settingsTableHead, children: _jsxs(StyledTableRow, { className: classes?.settingsTableRow, children: [_jsx(StyledTableCell, { className: classes?.settingsTableCell, children: t("standalone.data-grid.settings.column") }), _jsx(StyledTableCell, { id: visibleHeaderId, className: classes?.settingsTableCell, children: t("standalone.data-grid.settings.show") }), _jsx(StyledTableCell, { id: pinHeaderId, className: classes?.settingsTableCell, children: t("standalone.data-grid.settings.pin") })] }) }), _jsxs(StyledTableBody, { className: classes?.settingsTableBody, children: [columns.map((column, index) => {
                                const rowHeaderId = `${id}-row-${index}`;
                                const query = props.columnQuery[column.field];
                                const queryId = `${id}-query-${index}`;
                                const hidden = !!props.columnHidden[column.field];
                                // why the column's pin cannot be changed
                                const pinReasonId = column.forcePin
                                    ? pinForcedReasonId
                                    : hidden
                                        ? pinHiddenReasonId
                                        : undefined;
                                return (_jsxs(StyledTableRow, { className: classes?.settingsTableRow, children: [_jsxs(StyledTableCell, { component: "th", scope: "row", className: classes?.settingsTableCell, children: [_jsx("span", { id: rowHeaderId, children: column.headerName }), query && (_jsxs(_Fragment, { children: [" ", _jsx(SettingsColumnQuery, { id: queryId, sort: query.sort, sortRank: query.sortRank, filtered: query.filtered })] }))] }), _jsx(StyledTableCell, { className: classes?.settingsTableCell, children: _jsx(SettingsCheckbox, { field: column.field, checked: !hidden, onChange: props.toggleColumnVisibility, labelledBy: `${visibleHeaderId} ${rowHeaderId}`, 
                                                // what the column does to the list, which hiding it keeps
                                                describedBy: query ? queryId : undefined }) }), _jsx(StyledTableCell, { className: classes?.settingsTableCell, children: _jsx(SettingsCheckbox, { field: column.field, checked: isDataGridColumnPinned(column, props.columnPinned), disabled: !!pinReasonId, onChange: props.toggleColumnLock, labelledBy: `${pinHeaderId} ${rowHeaderId}`, describedBy: pinReasonId }) })] }, column.field));
                            }), noMatch && (_jsx(StyledTableRow, { className: classes?.settingsTableRow, children: _jsx(StyledTableCell, { colSpan: 3, className: classes?.settingsTableCell, children: t("standalone.data-grid.settings.no-match") }) }))] })] }), _jsx(StyledStatus, { role: "status", className: classes?.settingsStatus, children: noMatch && t("standalone.data-grid.settings.no-match") }), _jsx("span", { hidden: true, id: pinHiddenReasonId, children: t("standalone.data-grid.settings.pin-hidden") }), _jsx("span", { hidden: true, id: pinForcedReasonId, children: t("standalone.data-grid.settings.pin-forced") }), _jsxs(DataGridContentOverlayClosed, { className: classes?.contentOverlayClosed, children: [_jsx(Divider, {}), _jsx(Grid, { container: true, sx: { justifyContent: "flex-end" }, children: _jsx(Grid, { children: _jsx(Box, { sx: { m: 2 }, children: _jsx(CloseButton, { onClick: props.closeGridSettings, variant: "contained", children: t("standalone.data-grid.settings.close") || "" }) }) }) })] })] }));
};
export default React.memo(SettingsDialog);
