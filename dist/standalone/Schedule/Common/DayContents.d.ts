import React from "react";
export interface IDayData {
    /**
     * Unique identifier
     */
    id: string;
    /**
     * The text/title to display
     */
    title: React.ReactNode;
    /**
     * Optional left click handler
     */
    onClick?: React.MouseEventHandler;
    /**
     * Optional middle click handler: called with the `auxclick` event when the
     * entry is clicked with the middle button (`event.button === 1`), not for
     * the right, back or forward button, for which browsers fire `auxclick`
     * too. There is no keyboard equivalent.
     */
    onAuxClick?: React.MouseEventHandler;
}
/**
 * A filter shown as a native `<select>` under its label.
 */
export interface ScheduleFilterDefinitionSelect {
    type: "select";
    /**
     * Label of the filter, e.g. "Status": a `<label>` shown above the select,
     * so it is also the select's accessible name. Required, like the checkbox
     * filter's label. WeeklySchedule's `hideSelectLabelsInHeader` hides it
     * from sight in its header, where it stays the select's name.
     */
    label: string;
    /**
     * Filter options (value -> label)
     */
    options: Record<string, string>;
    /**
     * Default filter value
     */
    defaultValue: string;
    /**
     * Change handler
     * @param newFilter the new selected filter
     * @remarks Use to persist filter value
     */
    onChange?: (newFilter: string) => void;
}
export interface ScheduleFilterDefinitionSwitch {
    type: "checkbox";
    /**
     * Default filter value
     */
    defaultValue: boolean;
    /**
     * Change handler
     * @param newFilter the new filter value
     * @remarks Use to persist filter value
     */
    onChange?: (newFilter: boolean) => void;
    /**
     * Label of the filter
     */
    label: string;
}
export type ScheduleFilterDefinition = ScheduleFilterDefinitionSelect | ScheduleFilterDefinitionSwitch;
export interface ScheduleAction {
    /**
     * unique identifier for action
     */
    id: string;
    /**
     * The button label
     */
    label: string;
    /**
     * The click handler
     */
    onClick: () => void;
    /**
     * Is the button disabled?
     */
    disabled?: boolean;
}
export interface DayContentsProps {
    /**
     * the data to display
     */
    data: IDayData[];
    /**
     * alternative border color, to maintain contrast to background
     */
    altBorder?: boolean;
    /**
     * css class to apply to root
     */
    className?: string;
    /**
     * custom CSS classes
     */
    classes?: Partial<Record<DayContentsClassKey, string>>;
}
export type IProps = DayContentsProps;
export interface DayContentsButtonOwnerState {
    altBorder: boolean;
    unClickable: boolean;
}
export type DayContentsClassKey = "button";
declare const _default: React.MemoExoticComponent<(inProps: DayContentsProps) => React.JSX.Element>;
export default _default;
