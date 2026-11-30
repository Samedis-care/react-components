import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import React, { useCallback, useEffect, useId, useMemo, useRef, useState, } from "react";
import { Box, Button, Divider, Grid, IconButton, Popover, styled, useThemeProps, } from "@mui/material";
import { Settings as SettingsIcon } from "@mui/icons-material";
import moment from "moment";
import ScrollableScheduleWeek from "./ScrollableScheduleWeek";
import InfiniteScroll from "../../InfiniteScroll";
import combineClassNames from "../../../utils/combineClassNames";
import useCCTranslations from "../../../utils/useCCTranslations";
import ScrollableFilterRenderer from "../Common/ScheduleFilterRenderers";
import throwError from "../../../utils/throwError";
const TodayButtonWrapper = styled(Grid, {
    name: "CcScrollableSchedule",
    slot: "today",
})(({ theme }) => ({
    backgroundColor: theme.palette.primary.main,
    color: theme.palette.primary.contrastText,
    borderRadius: `${theme.shape.borderRadius}px ${theme.shape.borderRadius}px 0 0`,
}));
const TodayButton = styled(Button, {
    name: "CcScrollableSchedule",
    slot: "todayBtn",
})({
    textTransform: "none",
    textAlign: "left",
    color: "inherit",
    display: "block",
});
const StyledInfiniteScroll = styled(InfiniteScroll, {
    name: "CcScrollableSchedule",
    slot: "scroller",
})(({ theme }) => ({
    overflow: "auto",
    borderRadius: `0 0 ${theme.shape.borderRadius}px ${theme.shape.borderRadius}px`,
    position: "relative",
}));
const FilterSettingsIcon = styled(SettingsIcon, {
    name: "CcScrollableSchedule",
    slot: "filterSettingsBtn",
})(({ theme }) => ({
    color: theme.palette.primary.contrastText,
}));
const FilterWrapper = styled(Box, {
    name: "CcScrollableSchedule",
    slot: "filterWrapper",
})({
    top: "50%",
    position: "relative",
    transform: "translateY(-50%)",
});
const preventAction = (evt) => {
    evt.stopPropagation();
};
// the settings popup opens below the gear, where MUI's Menu opened it
const settingsAnchorOrigin = {
    vertical: "bottom",
    horizontal: "left",
};
const settingsTransformOrigin = {
    vertical: "top",
    horizontal: "left",
};
/**
 * Moves the focus to the first control of the settings popup as it opens:
 * MUI's focus trap would focus the popup itself, which shows no focus.
 * @param popup The popup's paper
 */
const focusFirstSettingsControl = (popup) => {
    popup
        .querySelector("select:not(:disabled), input:not(:disabled), button:not(:disabled)")
        ?.focus();
};
const EMPTY_FILTERS = {};
const NO_ACTIONS = [];
const ScrollableSchedule = (inProps) => {
    const props = useThemeProps({ props: inProps, name: "CcScrollableSchedule" });
    const { loadWeekCallback, wrapperClass, className, classes } = props;
    const filters = props.filters ?? EMPTY_FILTERS;
    const actions = props.actions ?? NO_ACTIONS;
    const { t, i18n } = useCCTranslations();
    const todayElem = useRef(null);
    /**
     * A jump to today that waits for today's row while its week loads:
     * `focused` is the element that had the focus when it was asked for (the
     * date button, or the page after a click on the header bar). null while
     * no jump waits.
     */
    const pendingJump = useRef(null);
    const scrollElem = useRef(null);
    /**
     * Set when the list is started over while focus is inside it, so that the
     * new scroll container takes the focus instead of the page
     */
    const refocusList = useRef(false);
    const getDefaultState = useCallback(() => ({
        dataOffsetTop: -1,
        dataOffsetBottom: 0,
        today: moment(),
        filterValues: filters
            ? Object.fromEntries(Object.entries(filters).map(([key, filter]) => [
                key,
                filter.defaultValue,
            ]))
            : {},
        listKey: 0,
    }), [filters]);
    const [state, setState] = useState(getDefaultState);
    /**
     * Starts the list over as on mount: from the current week, in a new scroll
     * container (see `listKey`)
     * @param changedFilters The filter values to change; the others are kept
     */
    const startOver = useCallback((changedFilters) => {
        const list = scrollElem.current;
        refocusList.current =
            !!list && list.contains(list.ownerDocument.activeElement);
        setState((prev) => ({
            ...getDefaultState(),
            filterValues: { ...prev.filterValues, ...changedFilters },
            listKey: prev.listKey + 1,
        }));
    }, [getDefaultState]);
    useEffect(() => {
        if (!refocusList.current)
            return;
        refocusList.current = false;
        scrollElem.current?.focus();
    }, [state.listKey]);
    useEffect(() => {
        // not startOver itself: i18next passes the language, not filter values
        const onLanguageChanged = () => {
            startOver();
        };
        i18n.on("languageChanged", onLanguageChanged);
        return () => {
            i18n.off("languageChanged", onLanguageChanged);
        };
    }, [startOver, i18n]);
    /**
     * Loads more data in the infinite scroll
     * @param top load more data on top? (if false loads more data at bottom)
     */
    const loadMore = useCallback((top) => {
        if (top) {
            setState((prevState) => ({
                ...prevState,
                dataOffsetTop: prevState.dataOffsetTop - 1,
            }));
        }
        else {
            setState((prevState) => ({
                ...prevState,
                dataOffsetBottom: prevState.dataOffsetBottom + 1,
            }));
        }
    }, []);
    /**
     * Loads more data on top of the scroller
     */
    const loadMoreTop = useCallback(() => loadMore(true), [loadMore]);
    /**
     * Loads more data at the bottom of the scroller
     */
    const loadMoreBottom = useCallback(() => loadMore(false), [loadMore]);
    /**
     * Scrolls today's row to the top of the list (as far as the weeks below it
     * allow) and moves the focus to it, so the next Tab goes on to today's
     * entries instead of the first entry of the week at the top of the list.
     * Focusing it does not scroll the list again, so a row taller than the
     * list stays at its top.
     * @param row Today's row
     */
    const showToday = useCallback((row) => {
        if (scrollElem.current)
            scrollElem.current.scrollTop = row.offsetTop;
        row.focus({ preventScroll: true });
    }, []);
    const setTodayElement = useCallback((elem) => {
        todayElem.current = elem;
        const jump = pendingJump.current;
        if (!elem || !jump)
            return;
        pendingJump.current = null;
        // the user has moved on meanwhile
        if (elem.ownerDocument.activeElement !== jump.focused)
            return;
        showToday(elem);
    }, [showToday]);
    /**
     * The date button and the header bar show today's row (see showToday).
     * While today's week loads, the jump waits for the row and is made when it
     * appears, unless the focus has moved meanwhile.
     */
    const jumpToToday = useCallback((evt) => {
        const row = todayElem.current;
        if (row) {
            pendingJump.current = null;
            showToday(row);
        }
        else {
            pendingJump.current = {
                focused: evt.currentTarget.ownerDocument.activeElement,
            };
        }
    }, [showToday]);
    const handleFilterChange = useCallback((evt) => {
        const value = evt.target.type === "checkbox" ? evt.target.checked : evt.target.value;
        startOver({ [evt.target.name]: value });
        if (!props.filters)
            return;
        const changeHandler = props.filters[evt.target.name].onChange;
        if (changeHandler)
            changeHandler(value);
    }, [startOver, props.filters]);
    const [filterSettingsAnchorEl, setFilterSettingsAnchorEl] = useState(null);
    const openFilterSettings = useCallback((evt) => {
        setFilterSettingsAnchorEl(evt.currentTarget);
    }, []);
    const closeFiltersMenu = useCallback(() => {
        setFilterSettingsAnchorEl(null);
    }, []);
    const filterSettingsOpen = filterSettingsAnchorEl != null;
    const filterSettingsBtnId = useId();
    const filterSettingsPopupId = useId();
    // the settings popup is a modal dialog (focus trap, the page behind is
    // hidden from assistive technology) named by the gear that opens it, and
    // not a menu: it holds form controls and buttons, no menu items
    const filterSettingsSlotProps = useMemo(() => ({
        paper: {
            id: filterSettingsPopupId,
            role: "dialog",
            "aria-modal": true,
            "aria-labelledby": filterSettingsBtnId,
        },
        transition: { onEntering: focusFirstSettingsControl },
    }), [filterSettingsBtnId, filterSettingsPopupId]);
    const filterCount = filters ? Object.keys(filters).length : 0;
    // the weeks are rendered from their offsets, so they always get the current
    // loadWeekCallback and reload when it changes
    const weeks = [];
    for (let page = state.dataOffsetTop + 1; page < state.dataOffsetBottom; ++page) {
        weeks.push(_jsx(ScrollableScheduleWeek, { weekOffset: page, today: state.today, loadWeekCallback: loadWeekCallback, filterValues: state.filterValues, setTodayElement: setTodayElement }, page));
    }
    return (_jsxs(Grid, { container: true, className: className, children: [_jsx(TodayButtonWrapper, { size: 12, className: classes?.today, onClick: jumpToToday, children: _jsxs(Grid, { container: true, sx: { justifyContent: "space-between" }, children: [_jsx(Grid, { children: _jsx(TodayButton, { className: classes?.todayBtn, onClick: jumpToToday, fullWidth: true, children: _jsx(Box, { sx: { m: 2 }, children: state.today.format("ddd DD MMMM") }) }) }), _jsx(Grid, { children: filterCount + actions.length > 0 && (_jsx(FilterWrapper, { sx: { px: 2 }, className: classes?.filterWrapper, onClick: preventAction, children: filterCount + actions.length > 1 ? (_jsxs(_Fragment, { children: [_jsx(IconButton, { id: filterSettingsBtnId, onClick: openFilterSettings, "aria-label": t("standalone.schedule.filter-settings"), "aria-haspopup": "dialog", "aria-expanded": filterSettingsOpen, "aria-controls": filterSettingsOpen ? filterSettingsPopupId : undefined, children: _jsx(FilterSettingsIcon, { className: classes?.filterSettingsBtn }) }), _jsx(Popover, { open: filterSettingsOpen, anchorEl: filterSettingsAnchorEl, onClose: closeFiltersMenu, anchorOrigin: settingsAnchorOrigin, transformOrigin: settingsTransformOrigin, slotProps: filterSettingsSlotProps, children: _jsx(Box, { sx: { px: 1, py: 2 }, children: _jsxs(Grid, { container: true, spacing: 1, children: [Object.entries(filters).map(([name, filter]) => (_jsx(Grid, { size: 12, children: _jsx(ScrollableFilterRenderer, { ...filter, name: name, value: filter.type === "select"
                                                                    ? state.filterValues[name]
                                                                    : state.filterValues[name], onChange: handleFilterChange }) }, "filter-" + name))), filterCount > 0 && (_jsx(Grid, { size: 12, children: _jsx(Divider, {}) }, "divider")), actions.map((action) => (_jsx(Grid, { size: 12, children: _jsx(Button, { onClick: action.onClick, disabled: action.disabled, fullWidth: true, children: action.label }) }, "action-" + action.id)))] }) }) })] })) : filterCount > 0 ? ((() => {
                                    const [name, filter] = Object.entries(filters)[0];
                                    return (_jsx(ScrollableFilterRenderer, { ...filter, name: name, value: state.filterValues[name], onChange: handleFilterChange, inline: "scrollable" }, "filter-" + name));
                                })()) : actions.length > 0 ? ((() => {
                                    const action = actions[0];
                                    // the header bar's text color, as the date has it and as
                                    // MUI's buttons on an AppBar take it: in primary, the
                                    // button's text would be the bar's own background color
                                    return (_jsx(Button, { onClick: action.onClick, disabled: action.disabled, color: "inherit", children: action.label }, "action-" + action.id));
                                })()) : (throwError("code should be unreachable")) })) })] }) }), _jsx(Grid, { size: 12, children: _jsx(StyledInfiniteScroll, { className: combineClassNames([wrapperClass, classes?.scroller]), loadMoreTop: loadMoreTop, loadMoreBottom: loadMoreBottom, ref: scrollElem, children: _jsx(Box, { sx: { m: 2 }, children: _jsx(Grid, { container: true, spacing: 2, children: weeks }) }) }, state.listKey) })] }));
};
export default React.memo(ScrollableSchedule);
