import React from "react";
import { IDayData, ScheduleAction, ScheduleFilterDefinition } from "../Common/DayContents";
export interface WeekViewProps {
    /**
     * Callback to load data of this week. Called on mount and again when the
     * week, the filter values, this function or the language of
     * `ComponentsCareI18n` change, so entries in the app's or the backend's
     * words follow the language. A spinner replaces the week until the result
     * or error arrives; only the one of the latest call is shown, one of an
     * earlier call that arrives later is ignored.
     * @param weekOffset The offset to the current week
     * @param filter The selected filter(s)
     * @returns The week's entries, directly or as a promise: 7 arrays indexed
     * by JS weekday (`Date.getDay()`, moment's `day()`), [0] = Sunday … [6] =
     * Saturday, whatever the first day of the locale's week is (the order
     * ScrollableSchedule's `loadWeekCallback` returns); each array holds that
     * day's entries. The columns show the locale's week, so in a locale whose
     * week starts on Monday [1] is the first column and [0] the last.
     */
    loadData: (weekOffset: number, filter: Record<string, string | boolean>) => IDayData[][] | Promise<IDayData[][]>;
    /**
     * Optional filters by name. The first renders left of the week navigation,
     * the second on the right, after the inline action. With more than two
     * filters or more than one action, all filters but the first are in the
     * settings popup behind the gear button ("Filter settings"): a dialog that
     * takes the focus on its first control, keeps Tab and Shift+Tab inside,
     * and closes on Escape or a click outside, which puts the focus back on
     * the gear.
     */
    filters?: Record<string, ScheduleFilterDefinition>;
    /**
     * Buttons in the header. With at most one action and at most two filters,
     * the action renders inline on the right; otherwise all actions are listed,
     * in order, in the settings popup (see `filters`), after the filters it
     * holds. Default: no actions.
     */
    actions?: ScheduleAction[];
    /**
     * Hides the labels of the select filters in the header from sight, for a
     * compact header: each label takes no room and stays its select's
     * accessible name, read by screen readers. Use it where the options tell
     * what a select filters by. Select filters in the settings popup keep
     * their labels, and checkbox filters keep theirs everywhere. Default:
     * false (the labels are shown above the selects).
     */
    hideSelectLabelsInHeader?: boolean;
    /**
     * CSS class to apply to root
     */
    className?: string;
    /**
     * Custom CSS classes
     */
    classes?: Partial<Record<WeekViewClassKey, string>>;
}
export type WeekViewClassKey = "root" | "todayBtn" | "loadWrapper" | "filterWrapper" | "week";
declare const _default: React.MemoExoticComponent<(inProps: WeekViewProps) => React.JSX.Element>;
export default _default;
