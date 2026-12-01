import { jsxs as _jsxs, jsx as _jsx, Fragment as _Fragment } from "react/jsx-runtime";
import React, { useCallback, useEffect, useId, useMemo, useState } from "react";
import WeekViewDay from "./WeekViewDay";
import moment from "moment";
import { Box, Button, buttonBaseClasses, CircularProgress, Divider, Grid, IconButton, Popover, styled, Typography, useThemeProps, } from "@mui/material";
import { ArrowBackIos, ArrowForwardIos, Settings as SettingsIcon, } from "@mui/icons-material";
import { DatePicker, LocalizationProvider, } from "@mui/x-date-pickers";
import { ToDateLocaleStringOptions } from "../../../constants";
import useCCTranslations from "../../../utils/useCCTranslations";
import useCurrentLocale from "../../../utils/useCurrentLocale";
import { AdapterMoment } from "@mui/x-date-pickers/AdapterMoment";
import ScheduleFilterRenderer from "../Common/ScheduleFilterRenderers";
import focusRing from "../../../utils/internal/focusRing";
import NoPickerField from "./NoPickerField";
const normalizeMoment = (instance) => instance.weekday(0).hour(0).minute(0).second(0).millisecond(0);
const nowNormalized = () => normalizeMoment(moment());
const Root = styled(Grid, { name: "CcWeekView", slot: "root" })({});
const TodayBtn = styled(Button, { name: "CcWeekView", slot: "todayBtn" })({
    height: "100%",
});
const FilterWrapper = styled(Box, {
    name: "CcWeekView",
    slot: "filterWrapper",
})({
    top: "50%",
    position: "relative",
    transform: "translateY(-50%)",
});
const LoadWrapper = styled(Grid, { name: "CcWeekView", slot: "loadWrapper" })({
    minHeight: 204,
});
/**
 * The week label between the arrows: a button that opens the week picker. It
 * keeps the font of the header around it (no capitals) and draws a focus ring
 * for the keyboard.
 */
const Week = styled(Button, { name: "CcWeekView", slot: "week" })(({ theme }) => ({
    font: "inherit",
    letterSpacing: "inherit",
    textTransform: "none",
    [`&.${buttonBaseClasses.focusVisible}`]: focusRing(theme, 2),
}));
// the week button opens the week picker: the picker has no field of its own
const weekPickerSlots = { field: NoPickerField };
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
const WeekView = (inProps) => {
    const props = useThemeProps({ props: inProps, name: "CcWeekView" });
    const { loadData, hideSelectLabelsInHeader, className, classes } = props;
    const filters = props.filters ?? EMPTY_FILTERS;
    const actions = props.actions ?? NO_ACTIONS;
    const filterCount = Object.keys(filters).length;
    const { t, i18n } = useCCTranslations();
    const language = i18n.language;
    const locale = useCurrentLocale();
    /**
     * The offset to the current week
     * Example: -1 for last week, 0 for this week, 1 for next week
     */
    const [weekOffset, setWeekOffset] = useState(0);
    /**
     * The day contents data for this week
     * Format: IDayData[JS weekday, 0 = Sunday][n], whatever the first day of
     * the locale's week is
     */
    const [data, setData] = useState(null);
    /**
     * The data load error that occurred (if any)
     */
    const [loadError, setLoadError] = useState(null);
    /**
     * The week button while the week picker is open (the anchor of its
     * popup), else null
     */
    const [datePickerAnchorEl, setDatePickerAnchorEl] = useState(null);
    /**
     * The current filter value
     */
    const [filterValues, setFilterValues] = useState(() => Object.fromEntries(Object.entries(filters).map(([name, filter]) => [
        name,
        filter.defaultValue,
    ])));
    const prevWeek = useCallback(() => {
        setWeekOffset((prev) => prev - 1);
    }, []);
    const nextWeek = useCallback(() => {
        setWeekOffset((prev) => prev + 1);
    }, []);
    const handleFilterChange = useCallback((evt) => {
        const value = evt.target.type === "checkbox" ? evt.target.checked : evt.target.value;
        setFilterValues((prev) => ({
            ...prev,
            [evt.target.name]: value,
        }));
        if (!props.filters)
            return;
        const changeHandler = props.filters[evt.target.name].onChange;
        if (changeHandler)
            changeHandler(value);
    }, [props.filters]);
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
    const today = useCallback(() => {
        setWeekOffset(0);
    }, []);
    const setWeek = useCallback((date) => {
        if (!date)
            return;
        const start = nowNormalized();
        const end = normalizeMoment(date);
        const week = end.diff(start, "week");
        setWeekOffset(week);
        setDatePickerAnchorEl(null);
    }, []);
    const openDatePicker = useCallback((evt) => {
        setDatePickerAnchorEl(evt.currentTarget);
    }, []);
    const closeDatePicker = useCallback(() => {
        setDatePickerAnchorEl(null);
    }, []);
    const weekBtnId = useId();
    const weekPickerId = useId();
    // the week picker's popup (a popper; on touch devices MUI's modal dialog)
    // is anchored to the week button, named by it, and has the id that the
    // button's aria-controls points to
    const weekPickerSlotProps = useMemo(() => ({
        popper: {
            id: weekPickerId,
            anchorEl: datePickerAnchorEl,
            "aria-labelledby": weekBtnId,
        },
        mobilePaper: { id: weekPickerId, "aria-labelledby": weekBtnId },
    }), [datePickerAnchorEl, weekBtnId, weekPickerId]);
    // `language` is not read here: it is listed so that a language change
    // loads the shown week again
    useEffect(() => {
        /**
         * Set by the cleanup when a newer load starts or the view unmounts, so
         * a result or error of this load that arrives later is dropped
         */
        let stale = false;
        setData(null);
        setLoadError(null);
        // fetch data
        void (async () => {
            try {
                const data = await loadData(weekOffset, filterValues);
                if (stale)
                    return;
                setData(data);
            }
            catch (loadError) {
                if (stale)
                    return;
                setLoadError(loadError);
            }
        })();
        return () => {
            stale = true;
        };
    }, [filterValues, language, loadData, weekOffset]);
    const datePickerOpen = datePickerAnchorEl != null;
    const shownWeek = nowNormalized().add(weekOffset, "week");
    const weekLabel = `${t("standalone.schedule.week")} ${shownWeek.week()} ${shownWeek.weekYear()}`;
    const now = moment();
    const weekday = now.weekday();
    const weekdays = [0, 1, 2, 3, 4, 5, 6].map((day) => day - weekday);
    let prevDate = null;
    return (_jsxs(Root, { container: true, sx: { alignItems: "stretch", alignContent: "space-between" }, className: className, children: [_jsxs(Grid, { container: true, wrap: "nowrap", size: 12, children: [_jsx(Grid, { size: "grow", children: _jsxs(Grid, { container: true, children: [_jsx(Grid, { children: _jsxs(TodayBtn, { onClick: today, className: classes?.todayBtn, children: [t("standalone.schedule.today"), " (", now
                                                .toDate()
                                                .toLocaleDateString(locale, ToDateLocaleStringOptions), ")"] }) }), _jsx(Grid, { children: filterCount > 0 && (_jsx(FilterWrapper, { sx: { px: 2 }, className: classes?.filterWrapper, children: (() => {
                                            const [name, filter] = Object.entries(filters)[0];
                                            return (_jsx(ScheduleFilterRenderer, { ...filter, name: name, value: filterValues[name], onChange: handleFilterChange, inline: "weekly", hideLabel: hideSelectLabelsInHeader }));
                                        })() })) })] }) }), _jsx(Grid, { children: _jsx(Grid, { container: true, sx: { justifyContent: "center" }, children: _jsxs(Grid, { children: [_jsx(IconButton, { onClick: prevWeek, size: "large", "aria-label": t("standalone.schedule.prev-week"), children: _jsx(ArrowBackIos, {}) }), _jsx(Week, { id: weekBtnId, color: "inherit", onClick: openDatePicker, className: classes?.week, "aria-label": t("standalone.schedule.choose-week", {
                                            WEEK: weekLabel,
                                        }), "aria-haspopup": "dialog", "aria-expanded": datePickerOpen, "aria-controls": datePickerOpen ? weekPickerId : undefined, children: weekLabel }), _jsx(LocalizationProvider, { dateAdapter: AdapterMoment, adapterLocale: locale, children: _jsx(DatePicker, { open: datePickerOpen, value: shownWeek, onChange: setWeek, onClose: closeDatePicker, slots: weekPickerSlots, slotProps: weekPickerSlotProps }) }), _jsx(IconButton, { onClick: nextWeek, size: "large", "aria-label": t("standalone.schedule.next-week"), children: _jsx(ArrowForwardIos, {}) })] }) }) }), _jsx(Grid, { container: true, sx: { justifyContent: "flex-end" }, size: "grow", children: (filterCount > 1 || actions.length > 0) && (_jsx(Grid, { children: _jsx(FilterWrapper, { sx: { px: 2 }, className: classes?.filterWrapper, children: filterCount > 2 || actions.length > 1 ? (_jsxs(_Fragment, { children: [_jsx(IconButton, { id: filterSettingsBtnId, onClick: openFilterSettings, "aria-label": t("standalone.schedule.filter-settings"), "aria-haspopup": "dialog", "aria-expanded": filterSettingsOpen, "aria-controls": filterSettingsOpen ? filterSettingsPopupId : undefined, children: _jsx(SettingsIcon, {}) }), _jsx(Popover, { open: filterSettingsOpen, anchorEl: filterSettingsAnchorEl, onClose: closeFiltersMenu, anchorOrigin: settingsAnchorOrigin, transformOrigin: settingsTransformOrigin, slotProps: filterSettingsSlotProps, children: _jsx(Box, { sx: { px: 1, py: 2 }, children: _jsxs(Grid, { container: true, spacing: 1, children: [Object.entries(filters).map(([name, filter], idx) => idx !== 0 && (_jsx(Grid, { size: 12, children: _jsx(ScheduleFilterRenderer, { ...filter, name: name, value: filter.type === "select"
                                                                    ? filterValues[name]
                                                                    : filterValues[name], onChange: handleFilterChange }) }, "filter-" + name))), filterCount > 1 && actions.length > 0 && (_jsx(Grid, { size: 12, children: _jsx(Divider, {}) }, "divider")), actions.map((action) => (_jsx(Grid, { size: 12, children: _jsx(Button, { onClick: action.onClick, disabled: action.disabled, fullWidth: true, children: action.label }) }, "action-" + action.id)))] }) }) })] })) : (_jsx(Grid, { container: true, spacing: 2, wrap: "nowrap", sx: { alignItems: "center" }, children: (() => {
                                        const ret = [];
                                        if (actions.length > 0) {
                                            const action = actions[0];
                                            ret.push(_jsx(Grid, { children: _jsx(Button, { onClick: action.onClick, disabled: action.disabled, children: action.label }) }, "action-" + action.id));
                                        }
                                        if (filterCount > 1) {
                                            const [name, filter] = Object.entries(filters)[1];
                                            ret.push(_jsx(Grid, { children: _jsx(ScheduleFilterRenderer, { ...filter, name: name, value: filterValues[name], onChange: handleFilterChange, inline: "weekly", hideLabel: hideSelectLabelsInHeader }) }, "filter-" + name));
                                        }
                                        return ret;
                                    })() })) }) })) })] }), loadError && (_jsx(Grid, { size: 12, children: _jsx(Typography, { align: "center", children: loadError.message }) })), !data && !loadError && (_jsx(LoadWrapper, { size: 12, children: _jsx(Grid, { container: true, sx: { justifyContent: "space-around" }, children: _jsx(CircularProgress, {}) }) })), data && (_jsx(Grid, { container: true, sx: { alignItems: "stretch", alignContent: "space-between" }, wrap: "nowrap", size: 12, children: weekdays.map((day, dayIdx) => {
                    const date = now.clone().add(weekOffset, "weeks").add(day, "days");
                    const diffDay = !prevDate || prevDate.day() !== date.day();
                    const diffMonth = !prevDate || prevDate.month() !== date.month();
                    const diffYear = prevDate && prevDate.year() !== date.year();
                    prevDate = date;
                    let formattedDate = "";
                    if (diffYear)
                        formattedDate += `${date.year()} `;
                    if (diffMonth)
                        formattedDate += `${date.format("MMMM")} `;
                    if (diffDay)
                        formattedDate += date.format("DD");
                    const dayData = data[(date.weekday() + date.localeData().firstDayOfWeek()) % 7];
                    return (_jsx(WeekViewDay, { dayIdx: dayIdx, day: date, date: formattedDate, data: dayData }, day));
                }) }))] }));
};
export default React.memo(WeekView);
