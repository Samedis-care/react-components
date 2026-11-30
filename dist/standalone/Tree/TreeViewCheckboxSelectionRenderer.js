import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import React, { useCallback, useId, useMemo } from "react";
import { Checkbox, Grid, Typography } from "@mui/material";
import { KeyboardArrowUp as ClosedIcon, KeyboardArrowDown as ExpandedIcon, } from "@mui/icons-material";
import TreeViewLoadingIndicator from "./TreeViewLoadingIndicator";
import TreeViewRendererRow from "./TreeViewRendererRow";
const TreeViewCheckboxSelectionRenderer = (props) => {
    const { expanded, icon, label, hasChildren, onToggleExpanded, expandLocked, id, hasNext, ancestorLanes, hasConnector, onClick, onAuxClick, childrenLoading, selected, } = props;
    const handleExpand = useCallback(() => onToggleExpanded(id), [onToggleExpanded, id]);
    // the checkbox is named by the entry's label next to it
    const labelId = useId();
    const checkboxSlotProps = useMemo(() => ({ input: { "aria-labelledby": labelId } }), [labelId]);
    const offsetLeft = hasConnector ? 12 : 0;
    return (_jsxs(TreeViewRendererRow, { container: true, className: selected ? "Mui-selected" : undefined, style: {
            height: 24,
            marginLeft: offsetLeft,
            width: `calc(100% - ${offsetLeft}px)`,
        }, wrap: "nowrap", children: [hasConnector && (_jsxs(_Fragment, { children: [ancestorLanes.map((laneHasSpine, idx) => (_jsx(Grid, { children: _jsx("div", { style: {
                                height: 24,
                                width: 24,
                                borderLeft: laneHasSpine ? "1px solid black" : undefined,
                            } }) }, idx))), _jsxs(Grid, { children: [_jsx("div", { style: {
                                    height: 12,
                                    width: 12,
                                    borderLeft: "1px solid black",
                                    borderBottom: "1px solid black",
                                } }), _jsx("div", { style: {
                                    height: 12,
                                    width: 12,
                                    borderLeft: hasNext ? "1px solid black" : undefined,
                                } })] })] })), _jsx(Grid, { style: { height: 24 }, onClick: expandLocked ? undefined : handleExpand, children: hasChildren ? (childrenLoading ? (_jsx(TreeViewLoadingIndicator, {})) : expanded ? (_jsx(ExpandedIcon, {})) : (_jsx(ClosedIcon, {}))) : (_jsx(Checkbox, { style: { padding: 0 }, checked: expanded, 
                    // a locked leaf cannot be toggled, so its checkbox says so
                    disabled: expandLocked, 
                    // the row is the tab stop, and Space on it toggles the leaf
                    tabIndex: -1, slotProps: checkboxSlotProps })) }, "expandable"), icon && (_jsx(Grid, { onClick: onClick, onAuxClick: onAuxClick, children: icon }, "icon")), _jsx(Grid, { onClick: onClick, onAuxClick: onAuxClick, size: "grow", children: _jsx(Typography, { noWrap: true, id: labelId, children: label }) }, "label")] }));
};
export default Object.assign(React.memo(TreeViewCheckboxSelectionRenderer), {
    // a leaf's checkbox shows its `expanded` flag: TreeView exposes it as aria-checked
    checkableLeaves: true,
});
