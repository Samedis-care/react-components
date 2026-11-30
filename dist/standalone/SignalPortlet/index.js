import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import React, { useCallback, useEffect, useRef, useState } from "react";
import SignalPortletItem from "./SignalPortletItem";
import { buttonBaseClasses, CircularProgress, Divider, Grid, IconButton, List, Paper, styled, svgIconClasses, Tooltip, Typography, useThemeProps, } from "@mui/material";
import { Sync as RefreshIcon } from "@mui/icons-material";
import timestampToAge from "../../utils/timestampToAge";
import useCCTranslations from "../../utils/useCCTranslations";
import useCurrentLocale from "../../utils/useCurrentLocale";
import useAgeTick from "../../utils/useAgeTick";
import combineClassNames from "../../utils/combineClassNames";
import focusRing from "../../utils/internal/focusRing";
import visuallyHidden from "../../utils/internal/visuallyHidden";
import { captureError } from "../../framework/ErrorReporting";
const SignalPortletRoot = styled("div", {
    name: "CcSignalPortlet",
    slot: "root",
})({
    display: "flex",
    flexDirection: "column",
    flexGrow: 1,
    height: "100%",
});
const SignalPortletPaper = styled(Paper, {
    name: "CcSignalPortlet",
    slot: "paper",
})({
    display: "flex",
    flexDirection: "column",
    flexGrow: 1,
});
const SignalPortletInnerContainer = styled(Grid, {
    name: "CcSignalPortlet",
    slot: "innerContainer",
})({ flexGrow: 1 });
const SignalPortletDivider = styled(Grid, {
    name: "CcSignalPortlet",
    slot: "divider",
})({});
const SignalPortletTitleWrapper = styled(Grid, {
    name: "CcSignalPortlet",
    slot: "titleWrapper",
})({});
const SignalPortletTitle = styled(Typography, {
    name: "CcSignalPortlet",
    slot: "title",
})({});
const SignalPortletList = styled(List, {
    name: "CcSignalPortlet",
    slot: "list",
})({});
const SignalPortletItemStyled = styled(SignalPortletItem, {
    name: "CcSignalPortlet",
    slot: "item",
})({});
/**
 * State class of the Refresh button while the promise its `onRefresh`
 * returned is pending
 */
const REFRESHING_CLASS = "CcSignalPortlet-refreshing";
const SignalPortletRefreshIconButton = styled(IconButton, {
    name: "CcSignalPortlet",
    slot: "refreshIconButton",
})(({ theme }) => ({
    // MUI shows keyboard focus on an IconButton only as a faint pulsating ripple
    // (unless the theme sets its focusVisible ring), which forced colors drop.
    // The ring is inside the button, which sits flush in the card's bottom right
    // corner; the button has no focus ripple, which would cover the ring
    [`&.${buttonBaseClasses.focusVisible}`]: focusRing(theme, -2),
    // while refreshing, the progress circle takes the icon's place; the icon
    // keeps its room, so the button keeps its size
    [`&.${REFRESHING_CLASS} > .${svgIconClasses.root}`]: {
        visibility: "hidden",
    },
}));
// the progress circle over the hidden icon, in the middle of the button (as
// MUI's loading IconButton places it)
const SignalPortletRefreshProgress = styled("span")({
    position: "absolute",
    inset: 0,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
});
// tells how the last refresh ended; a live region has to exist before its
// text changes, so it is rendered with the button
const SignalPortletRefreshStatus = styled("span")(visuallyHidden);
const SignalPortletRefreshIcon = styled(RefreshIcon, {
    name: "CcSignalPortlet",
    slot: "refreshIcon",
})({});
const SignalPortletLastUpdatedAt = styled("span", {
    name: "CcSignalPortlet",
    slot: "lastUpdatedAt",
})({});
const isPromiseLike = (value) => typeof value === "object" &&
    value !== null &&
    typeof value.then === "function";
/**
 * Whether a refresh resolved with the result of a failed fetch: react-query's
 * `refetch` resolves, rather than rejects, with a result whose `isError` is
 * true
 */
const isFailedResult = (value) => typeof value === "object" &&
    value !== null &&
    value.isError === true;
/**
 * Calls `onRefresh` and follows the promise it returns
 * @param onRefresh The card's `onRefresh`
 * @returns `refreshing`: whether the promise is pending; `outcome`: how the
 * last refresh ended, null before the first one settled and while one runs;
 * `refresh`: the click handler of the Refresh button
 */
const useRefresh = (onRefresh) => {
    const [refreshing, setRefreshing] = useState(false);
    const [outcome, setOutcome] = useState(null);
    // set by the click that starts a refresh, so a second click that lands
    // before the render that marks the button busy is ignored too
    const refreshingRef = useRef(false);
    // a refresh that settles after the card has unmounted sets no state
    const mountedRef = useRef(false);
    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
        };
    }, []);
    const refresh = useCallback(() => {
        if (!onRefresh || refreshingRef.current)
            return;
        // onRefresh takes no arguments: it doesn't get the click event
        const result = onRefresh();
        if (!isPromiseLike(result))
            return;
        refreshingRef.current = true;
        setRefreshing(true);
        // emptied while the refresh runs, so that the next outcome is told
        // again, also when it is the same one
        setOutcome(null);
        const settle = (next) => {
            refreshingRef.current = false;
            if (!mountedRef.current)
                return;
            setRefreshing(false);
            setOutcome(next);
        };
        Promise.resolve(result).then((value) => settle(isFailedResult(value) ? "failed" : "refreshed"), (error) => {
            captureError(error, { source: "SignalPortlet.onRefresh" });
            settle("failed");
        });
    }, [onRefresh]);
    return { refreshing, outcome, refresh };
};
/**
 * Dashboard card: a title, a list of counters and an optional footer with the
 * age of the shown data and a refresh button.
 *
 * The card fills its parent: it takes the parent's height and, in a flex
 * parent, grows into its free space. So in a row of Grid cells, MUI's default
 * cells or `display: flex` ones, every card is as tall and as wide as its
 * cell, with the footer at the bottom. In a parent of auto height the card is
 * as tall as its content. In a flex row whose height is not set, such as a
 * `Stack direction="row"`, the cards fill the row's width but keep their own
 * height: put them into Grid cells to make them equally tall.
 */
const SignalPortlet = (inProps) => {
    const props = useThemeProps({ props: inProps, name: "CcSignalPortlet" });
    const { t } = useCCTranslations();
    const locale = useCurrentLocale();
    const updatedTime = props.updatedAt == null ? NaN : new Date(props.updatedAt).getTime();
    // 0, the epoch, is no refresh time: it stands for "not yet" (react-query's
    // dataUpdatedAt) or for a missing value (new Date(null))
    const hasUpdatedAt = Number.isFinite(updatedTime) && updatedTime !== 0;
    // re-renders the card while the "Last refresh" age below can change
    useAgeTick(hasUpdatedAt ? updatedTime : null);
    const { refreshing, outcome, refresh } = useRefresh(props.onRefresh);
    return (_jsx(SignalPortletRoot, { className: combineClassNames([props.className, props.classes?.root]), children: _jsx(SignalPortletPaper, { className: props.classes?.paper, children: _jsxs(SignalPortletInnerContainer, { container: true, spacing: 1, sx: { flexDirection: "column", justifyContent: "space-between" }, wrap: "nowrap", className: props.classes?.innerContainer, children: [_jsxs(Grid, { container: true, spacing: 1, sx: { flexDirection: "column", justifyContent: "flex-start" }, wrap: "nowrap", size: "grow", children: [_jsx(SignalPortletTitleWrapper, { className: props.classes?.titleWrapper, children: _jsx(SignalPortletTitle, { variant: "h5", align: "center", className: props.classes?.title, children: props.title }) }), _jsx(SignalPortletDivider, { className: props.classes?.divider, children: _jsx(Divider, {}) }), _jsx(Grid, { children: _jsx(SignalPortletList, { className: props.classes?.list, children: props.items.map((item, index) => (_jsx(SignalPortletItemStyled, { ...item, className: combineClassNames([
                                            props.classes?.item,
                                            item.className,
                                        ]) }, index.toString()))) }) })] }), (hasUpdatedAt || props.onRefresh) && (_jsxs(Grid, { container: true, spacing: 1, sx: {
                            justifyContent: "flex-end",
                            alignItems: "center",
                            alignContent: "center",
                        }, children: [hasUpdatedAt && (_jsx(Grid, { children: _jsx(Tooltip, { title: new Date(updatedTime).toLocaleString(locale), children: _jsx(SignalPortletLastUpdatedAt, { className: props.classes?.lastUpdatedAt, children: t("standalone.signal-portlet.last-updated", {
                                            AGE: timestampToAge(new Date(updatedTime)),
                                        }) }) }) })), props.onRefresh && (_jsxs(Grid, { children: [_jsxs(SignalPortletRefreshIconButton, { onClick: refresh, className: combineClassNames([
                                            props.classes?.refreshIconButton,
                                            refreshing && REFRESHING_CLASS,
                                        ]), disableFocusRipple: true, size: "small", color: "primary", "aria-label": t("standalone.signal-portlet.refresh"), "aria-busy": refreshing || undefined, "aria-disabled": refreshing || undefined, children: [_jsx(SignalPortletRefreshIcon, { className: props.classes?.refreshIcon }), refreshing && (_jsx(SignalPortletRefreshProgress, { children: _jsx(CircularProgress, { size: 16, color: "inherit", "aria-hidden": true }) }))] }), _jsxs(SignalPortletRefreshStatus, { role: "status", children: [outcome === "refreshed" &&
                                                t("standalone.signal-portlet.refreshed"), outcome === "failed" &&
                                                t("standalone.signal-portlet.refresh-failed")] })] }))] }))] }) }) }));
};
export default React.memo(SignalPortlet);
