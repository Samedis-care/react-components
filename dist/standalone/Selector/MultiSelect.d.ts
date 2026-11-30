import React from "react";
import { BaseSelectorData, BaseSelectorProps } from "./BaseSelector";
import { MultiSelectEntryProps } from "./MultiSelectEntry";
import { DistributiveOmit } from "../../utils/distributiveOmit";
export interface MultiSelectorData extends BaseSelectorData {
    /**
     * Item click handler
     */
    onClick?: () => void;
    /**
     * Can the entry be unselected? Asked when the user removes it; while it is pending
     * the entry stays selected. Once it allows the removal, the entry is removed from the
     * selection as it is by then and reported to the `onSelect` passed last, so removals
     * whose checks overlap all apply. Nothing is reported if the entry has left the
     * selection meanwhile.
     * @param data The data entry to be unselected
     * @param evt The click or key event that asks to remove it: the remove button's click,
     *            or whatever a selectedEntryRenderer calls handleDelete from, e.g. a Chip's
     *            Delete key
     */
    canUnselect?: (data: MultiSelectorData, evt: React.MouseEvent | React.KeyboardEvent) => boolean | Promise<boolean>;
    /**
     * Disable delete button
     */
    noDelete?: boolean;
}
export type MultiSelectProps<DataT extends MultiSelectorData> = DistributiveOmit<BaseSelectorProps<DataT, false>, "multiple" | "onSelect" | "selected" | "classes"> & {
    /**
     * Extended selection change handler. A pick reports `selected` with the picked
     * entry appended. An entry whose id (`getIdOfData`) is already selected is not
     * added again and reports nothing, e.g. one picked again from a list that has not
     * reloaded since its first pick. With `freeSolo`, text that is the `value` of a
     * selected entry is not added again either.
     * @param data The selected data entry/entries
     */
    onSelect?: (value: DataT[]) => void;
    /**
     * The currently selected values
     */
    selected: DataT[];
    /**
     * The values of the entries in `selected` that were added but are not saved yet: each is
     * marked "Added" (MultiSelectEntryProps.changeState)
     * @default none
     */
    added?: string[];
    /**
     * Entries that were removed from the selection but are not saved yet. They are listed
     * after `selected` (sorted together with them by `selectedSort`), struck through and
     * marked "Removed", with a restore button where an entry's remove button is: restoring
     * one calls `onSelect` with the selection and the entry appended. Not part of the
     * selection otherwise: `onSelect` does not report them, and they are not offered as
     * options.
     * @remarks No restore button while disabled or read-only, as no remove button
     * @default none
     */
    removed?: DataT[];
    /**
     * Shows the selection without a way to change it, as the read-only file upload does:
     * the label, then the selected entries without remove buttons, or "No entries" when
     * none is selected. There is no search field, so nothing that looks editable: no
     * placeholder, popup button, end adornments or info button. The entries keep their
     * onClick, and the list is named by the label. Takes precedence over disabled, which
     * instead keeps the search field, greyed out and out of the tab order.
     * @default false
     */
    readOnly?: boolean;
    /**
     * Specify a custom component for displaying multi select items. The entries
     * are the items of one list (`<ul>`), so its root must be an `<li>`, e.g.
     * MUI's ListItem, as MultiSelectEntry renders. Its `handleDelete` and
     * `handleRestore` are bound to its entry: call them from any element's click
     * or key event, e.g. a Chip's `onDelete`.
     * @remarks With `added` or `removed` it has to show `changeState` and render
     *          `handleRestore`, as MultiSelectEntry does: a removed entry otherwise looks
     *          selected and cannot be restored.
     */
    selectedEntryRenderer?: React.ComponentType<MultiSelectEntryProps<DataT>>;
    /**
     * CSS class for root
     */
    className?: string;
    /**
     * CSS classes to apply
     */
    classes?: Partial<Record<MultiSelectClassKey, string>>;
    /**
     * Comparison function (as for Array.sort) for the order in which the
     * selected entries are listed. It sorts a copy for display only: `selected`
     * is not changed (it may be frozen), and `onSelect` reports the entries in
     * `selected`'s order. Without it the entries are listed in `selected`'s
     * order.
     * @remarks This is a comparison function
     * @see Array.sort
     */
    selectedSort?: (a: DataT, b: DataT) => number;
    /**
     * Provide generic confirm remove/delete dialog when set to true.
     * @default false
     */
    confirmDelete?: boolean;
};
export interface MultiSelectSelectorOwnerState {
    selected: boolean;
}
export type MultiSelectClassKey = "root" | "selectedEntry" | "selector" | "label" | "empty";
declare const MultiSelect: <DataT extends MultiSelectorData>(inProps: MultiSelectProps<DataT>) => React.JSX.Element;
declare const _default: typeof MultiSelect;
export default _default;
