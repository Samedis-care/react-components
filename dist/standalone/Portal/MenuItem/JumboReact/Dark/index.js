import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import React from "react";
import { ListItemButton, ListItemIcon, ListItemText, styled, useThemeProps, } from "@mui/material";
import { ExpandLess, ExpandMore } from "@mui/icons-material";
import combineClassNames from "../../../../../utils/combineClassNames";
import focusRing from "../../../focusRing";
const MyListItem = styled(ListItemButton, {
    name: "CcMenuItemJumboReactDark",
    slot: "root",
})(({ theme }) => ({
    borderBottomRightRadius: "30px",
    borderTopRightRadius: "30px",
    width: "calc(100% - 20px)",
    ...focusRing(theme.palette.primary.main),
    color: "#a1a1a1",
    "&.Mui-active": {
        backgroundColor: theme.palette.primary.main,
        color: theme.palette.getContrastText(theme.palette.primary.main),
        ...focusRing(theme.palette.getContrastText(theme.palette.primary.main)),
    },
    // only for a pointer that can hover, as MUI's own hover: after a tap on a
    // touch screen the entry would keep the hover look
    "@media (hover: hover)": {
        "&:hover": {
            color: "#fff",
            backgroundColor: "#1d1d1d",
            "&.Cc-expandable": {
                backgroundColor: "transparent",
            },
            // the active entry keeps its look, its text stays readable on the pill
            "&.Mui-active": {
                color: theme.palette.getContrastText(theme.palette.primary.main),
                backgroundColor: theme.palette.primary.main,
            },
        },
    },
}));
const StyledListItemIcon = styled(ListItemIcon, {
    name: "CcMenuItemJumboReactDark",
    slot: "icon",
})({
    color: "inherit",
});
const Dot = styled("div", { name: "CcMenuItemJumboReactDark", slot: "dot" })(({ theme }) => ({
    width: 6,
    height: 6,
    backgroundColor: theme.palette.getContrastText(theme.palette.primary.main),
    borderRadius: "50%",
    // forced colors paint the background in the canvas color, which hides the
    // dot, the active entry's only mark there: draw it in the text color
    "@media (forced-colors: active)": {
        backgroundColor: "CanvasText",
    },
}));
const typographyProps = { variant: "body2" };
const MenuItemJumboReactDark = (inProps) => {
    const props = useThemeProps({
        props: inProps,
        name: "CcMenuItemJumboReactDark",
    });
    const Icon = props.icon;
    return (_jsxs(MyListItem, { ref: props.focusRef, onClick: props.onClick, onAuxClick: props.onAuxClick, ...props.ariaAttributes, className: combineClassNames([
            props.active && "Mui-active",
            props.expandable && "Cc-expandable",
        ]), children: [_jsx(StyledListItemIcon, { children: Icon && _jsx(Icon, {}) }), _jsx(ListItemText, { primary: props.title, slotProps: { primary: props.typographyProps ?? typographyProps } }), props.expandable && (props.expanded ? _jsx(ExpandLess, {}) : _jsx(ExpandMore, {})), props.active && _jsx(Dot, {})] }));
};
export default React.memo(MenuItemJumboReactDark);
