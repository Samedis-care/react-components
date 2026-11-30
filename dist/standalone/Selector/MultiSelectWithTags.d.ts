import React from "react";
import { MultiSelectWithoutGroupProps } from "./MultiSelectWithoutGroup";
import { BaseSelectorData, BaseSelectorLoadHandler, SelectorLruOptions } from "./BaseSelector";
import { MultiSelectorData } from "./MultiSelect";
import { DistributiveOmit } from "../../utils/distributiveOmit";
export type MultiSelectWithTagsProps<DataT extends MultiSelectorData, GroupT extends BaseSelectorData> = DistributiveOmit<MultiSelectWithoutGroupProps<DataT>, "additionalOptions" | "classes" | "onChange" | "dataOptions" | "setDataOptions" | "label"> & {
    /**
     * Title of the control, shown above both fields; names the group they form
     * for assistive technology
     */
    title: string;
    /**
     * Does the selection differ from the server-side value?
     * @remarks Presentational only; set by the form engine from `RenderParams.dirty`.
     */
    dirty?: boolean;
    /**
     * Focus the group selector, the first input, when the control mounts
     */
    autoFocus?: boolean;
    /**
     * Label above search bar
     */
    searchInputLabel?: string;
    /**
     * Accessible name of the group field, the field whose pick adds all
     * entries of a group. Read by screen readers, not shown. An empty string
     * uses the default as well.
     * @default "Add all entries of a group", translated
     */
    groupInputLabel?: string;
    /**
     * Custom styles for multi select without groups
     */
    subClasses?: {
        dataSelector: MultiSelectWithoutGroupProps<DataT>["classes"];
    };
    /**
     * Change event callback: called after a pick or removal in the data field, and after a
     * group pick once `loadGroupEntries` has returned. A group's entries are appended to
     * the selection as it is then (the latest `selected`, so a removal or pick made while
     * they load is kept); an entry that is selected already (by `getIdOfData`) stays as it is.
     * @param data The currently selected entries. This should be feed back to selected prop
     */
    onChange?: (data: DataT[]) => void;
    /**
     * Callback which loads the data entries for the given group
     * @remarks While they load, the control is busy (`aria-busy`) and the group
     * field is read-only: it keeps focus, but nothing can be typed or picked.
     * An entry of `removed` among them (the same id, see `getIdOfData`; `removed` as it is
     * when they arrive) is selected again as the entry of `removed`, so that `onChange`
     * restores it rather than adding it anew.
     * @param group The group which was selected
     * @returns The data entries to add for this group
     */
    loadGroupEntries: (group: GroupT) => DataT[] | Promise<DataT[]>;
    /**
     * Search callback which is called to load available data entries
     */
    loadDataOptions: BaseSelectorLoadHandler<DataT>;
    /**
     * Search callback which is called to load available group entries
     * @remarks Called with the search text and the switch state (`displaySwitch`), like
     * `loadDataOptions`: toggling the switch loads the options of both fields again.
     */
    loadGroupOptions: BaseSelectorLoadHandler<GroupT>;
    /**
     * LRU options for group
     */
    lruGroup?: SelectorLruOptions<GroupT>;
    /**
     * LRU options for data
     */
    lruData?: SelectorLruOptions<DataT>;
    /**
     * custom CSS class to apply to root
     */
    className?: string;
    /**
     * Custom CSS classes
     */
    classes?: Partial<Record<MultiSelectWithTagsClassKey, string>>;
};
/**
 * Slots of MultiSelectWithTags (theme `CcMultiSelectWithTags`, `classes`):
 * - `root`: the outer element, a group named by the title
 * - `loadOverlay`: the overlay shown while a group's entries load
 * - `groupInputLabel`: the visually hidden label of the group field
 */
export type MultiSelectWithTagsClassKey = "root" | "loadOverlay" | "groupInputLabel";
declare const MultiSelectWithTags: <DataT extends MultiSelectorData, GroupT extends BaseSelectorData>(inProps: MultiSelectWithTagsProps<DataT, GroupT>) => React.JSX.Element;
declare const _default: typeof MultiSelectWithTags;
export default _default;
