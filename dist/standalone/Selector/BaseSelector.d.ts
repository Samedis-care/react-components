import React from "react";
import { InputProps, TextFieldProps } from "@mui/material";
import { TextFieldWithHelpProps } from "../UIKit/TextFieldWithHelp";
import { OutlinedInputProps } from "@mui/material/OutlinedInput";
import { InputProps as StandardInputProps } from "@mui/material/Input";
import { DistributiveOmit } from "../../utils/distributiveOmit";
export interface BaseSelectorData {
    /**
     * A unique value
     */
    value: string;
    /**
     * The label to show the user
     * If [string, React.ReactNode] => string is used for search and won't be shown to use. ReactNode will be shown to user
     */
    label: string | [string, React.ReactNode];
    /**
     * HTML title attribute override
     */
    titleTooltip?: string;
    /**
     * The group of this item
     */
    group?: string;
    /**
     * An optional icon or img src
     */
    icon?: React.ReactNode | string;
    /**
     * Should the entry be ignored?
     */
    ignore?: boolean;
    /**
     * Should this entry be hidden from selection?
     */
    hidden?: boolean;
    /**
     * Should the entry be disabled?
     */
    isDisabled?: boolean;
    /**
     * Should the entry be marked selected
     */
    selected?: boolean;
    /**
     * Is this an add new button? (used for special handling in the renderer)
     */
    isAddNewButton?: boolean;
    /**
     * Is this entry a divider?
     * Label and value won't be used. isDisabled will be forced to true
     */
    isDivider?: boolean;
    /**
     * Is this entry a small label?
     * Label will be displayed, value won't be used. isDisabled will be forced to true
     */
    isSmallLabel?: boolean;
    /**
     * CSS styles for options
     */
    className?: string;
    /**
     * Free solo flag (user entered data)
     */
    freeSolo?: boolean;
}
export declare const getStringLabel: (data: BaseSelectorData | string) => string;
export declare const getReactLabel: (data: BaseSelectorData) => React.ReactNode;
export declare const modifyReactLabel: <DataT extends BaseSelectorData>(data: DataT, cb: (prev: React.ReactNode) => React.ReactNode) => DataT;
/**
 * Result of a selector data load
 */
export interface BaseSelectorLoadResult<DataT extends BaseSelectorData> {
    /**
     * The loaded options
     */
    options: DataT[];
    /**
     * The total amount of records matching the search query.
     * Set this if the data source applied a result limit: a notice informing the user
     * about the truncated result set is shown while total exceeds options.length.
     * @remarks Must count the same population as options - if you filter options, adjust this too
     */
    total?: number;
}
/**
 * Data load handler
 * @param search The user search input
 * @param switchValue The value of the selector's switch (`displaySwitch`). BaseSelector
 * passes `false` while its switch is hidden.
 */
export type BaseSelectorLoadHandler<DataT extends BaseSelectorData> = (search: string, switchValue: boolean) => BaseSelectorLoadResult<DataT> | Promise<BaseSelectorLoadResult<DataT>>;
/**
 * On load handler for selectors using a local dataset
 * Performs a case-insensitive label search
 * @param data The data set
 */
export declare const selectorLocalLoadHandler: <DataT extends BaseSelectorData>(data: DataT[]) => (query: string) => BaseSelectorLoadResult<DataT>;
export interface SelectorLruOptions<DataT extends BaseSelectorData> {
    /**
     * The max amount of LRU cache entries
     */
    count: number;
    /**
     * The function to load the data associated with a LRU cache entry
     * @param id The ID of the data (value in DataT)
     * @returns The data, or undefined to skip the entry, e.g. because it belongs to a
     * data set not loaded right now. A skipped entry stays in the LRU cache and keeps
     * its slot (count).
     * @remarks The return value is not cached
     */
    loadData: (id: string) => Promise<DataT | undefined> | DataT | undefined;
    /**
     * The LRU storage key
     * @remarks Selectors with the same key share the LRU cache, also across
     *          browser tabs. updateSelectorLru changes it from outside.
     */
    storageKey: string;
    /**
     * Do not load selector items if no search query is present
     */
    forceQuery: boolean;
    /**
     * How LRU entries are shown
     * - "exclusive": while the search query is empty only the LRU entries are shown,
     *   the data source (onLoad) is queried once the user types, or if none of the LRU
     *   entries resolve
     * - "prepend": the LRU entries are shown on top of the data source's options,
     *   followed by a divider and the remaining options (LRU entries are not repeated).
     *   A search query filters the LRU entries by label, like selectorLocalLoadHandler
     * @default "exclusive"
     */
    mode?: SelectorLruMode;
}
/**
 * @see SelectorLruOptions.mode
 */
export type SelectorLruMode = "exclusive" | "prepend";
/**
 * Update the IDs in an LRU cache, e.g. to replace an ID that changed
 * @param storageKey The LRU storage key (SelectorLruOptions.storageKey)
 * @param update Returns the new IDs (most recent first) from the current ones
 * @remarks The mounted selectors using the key show the change at once
 */
export declare const updateSelectorLru: (storageKey: string, update: (ids: string[]) => string[]) => void;
export interface BaseSelectorSingle<DataT extends BaseSelectorData> {
    multiple?: false;
    /**
     * Callback for autocomplete change
     */
    onSelect: (selected: DataT | null) => void;
    /**
     * The currently selected values
     */
    selected: DataT | null;
}
export interface BaseSelectorMulti<DataT extends BaseSelectorData> {
    multiple: true;
    /**
     * Callback for autocomplete change
     */
    onSelect: (selected: DataT[]) => void;
    /**
     * The currently selected values
     */
    selected: DataT[];
}
export type BaseSelectorVariants<DataT extends BaseSelectorData, Multi extends boolean> = Multi extends true ? BaseSelectorMulti<DataT> : Multi extends false ? BaseSelectorSingle<DataT> : never;
/**
 * The switch above a selector's field. `switchLabel` is required while `displaySwitch`
 * shows the switch: the visible label is the switch's only accessible name, and a switch
 * without one is unnamed for everyone.
 *
 * The selector's `label` is the switch's accessible description (`aria-describedby`), so
 * it says which field it filters: two selectors with a "Show inactive" switch are
 * announced as "Show inactive, switch, off, Device type" and "…, Responsible person".
 * Without a `label` the switch has no description.
 *
 * The switch sits at the right end of the row of the selector's `label`. When the label
 * does not fit beside it (a long label, a narrow field, a phone), the switch keeps that
 * row to itself and the label starts on the next one, so the label is never cut shorter
 * than it is without a switch.
 *
 * MultiSelectWithoutGroup, and MultiSelectWithTags through it, show the switch on a row
 * of its own between the search field and the chips instead: at the right end, with its
 * label before it.
 *
 * BaseSelector's switch (and so that of SingleSelect, MultiSelect and the backend
 * selectors built on them) is uncontrolled. Hiding it (`displaySwitch` turned off) turns
 * it off, so `onLoad` gets `switchValue` `false` and the options are loaded again
 * without its filter; showing it again starts it at `defaultSwitchValue`.
 * MultiSelectWithTags does the same, while MultiSelectWithoutGroup's switch is set by
 * its parent (`switchValue`).
 */
export type BaseSelectorSwitchProps = {
    /**
     * Whether the switch is on when it appears: at mount with `displaySwitch`, and each
     * time `displaySwitch` is turned on after that. Changes while the switch is shown are
     * ignored; from then on the user sets it.
     * @default false
     */
    defaultSwitchValue?: boolean;
} & ({
    /**
     * Display switch control? Hiding the switch turns it off (see
     * BaseSelectorSwitchProps).
     * @default false
     */
    displaySwitch?: false;
    /**
     * Label for switch control (only used if displaySwitch is truthy). It is the
     * switch's visible text and its accessible name; required with `displaySwitch`.
     */
    switchLabel?: React.ReactNode;
} | {
    /**
     * Display switch control? Its label (`switchLabel`) is required. The switch
     * shares the row of the selector's `label` while both fit there; otherwise it
     * takes that row alone and the label moves below it.
     */
    displaySwitch: true;
    /**
     * Label for switch control: the switch's visible text and its accessible name.
     * The selector's `label` describes the switch (see BaseSelectorSwitchProps).
     */
    switchLabel: React.ReactNode;
});
export type BaseSelectorProps<DataT extends BaseSelectorData, Multi extends boolean> = TextFieldWithHelpProps & BaseSelectorVariants<DataT, Multi> & BaseSelectorSwitchProps & {
    /**
     * Refresh token used to force refreshing data.
     */
    refreshToken?: string;
    /**
     * Data load function
     * @remarks When using this with an already loaded dataset consider using selectorLocalLoadHandler
     */
    onLoad: BaseSelectorLoadHandler<DataT>;
    /**
     * The textfield type of input
     */
    variant?: "outlined" | "standard";
    /**
     * The label of the selector, shown above the field. It names the combobox and
     * its list, and a click on it focuses the input.
     */
    label?: string;
    /**
     * Disable autocomplete control. With `displaySwitch` the switch is disabled
     * too, so the switch filter cannot change.
     * @default false
     */
    disabled?: boolean;
    /**
     * Required of input
     */
    required?: boolean;
    /**
     * Error state of input
     */
    error?: boolean;
    /**
     * Warning state of input
     */
    warning?: boolean;
    /**
     * Does the selection differ from the server-side value?
     * @remarks Presentational only; set by the form engine from `RenderParams.dirty`.
     */
    dirty?: boolean;
    /**
     * Is the field busy, e.g. loading the entries of its selection? Marks the field
     * `aria-busy`, which tells assistive technology that what it shows is about to
     * change. Nothing changes visually.
     * @remarks BaseSelector, SingleSelect and MultiSelectWithoutGroup mark the combobox,
     *          MultiSelect the combobox and the list of its entries, MultiSelectWithTags
     *          the group of its fields. The backend selectors are busy on their own
     *          while an entry of their selection loads (shown as "Loading…").
     * @default false
     */
    busy?: boolean;
    /**
     * Focus the search input when the selector mounts
     */
    autoFocus?: boolean;
    /**
     * The id of the input. The label gets `<id>-label` and the list `<id>-listbox`.
     * Generated when omitted or empty.
     */
    autocompleteId?: string;
    /**
     * String used to set placeholder of the Autocomplete component
     */
    placeholder?: string;
    /**
     * Handler for the "Add new" button
     * Add new button only shows if this is set.
     * @returns The newly created data entry which will be selected or null if user cancelled
     */
    onAddNew?: () => DataT | null | Promise<DataT | null>;
    /**
     * Additional options to choose from, not provided by the data source.
     * Shown at the top of the list, matched against the search query by label.
     * @remarks These are independent of onLoad, so they are also shown while lru or
     * forceQuery suppress the data source on an empty query
     */
    additionalOptions?: DataT[];
    /**
     * Label for the "Add new" button
     */
    addNewLabel?: string;
    /**
     * Enables icons in the list renderers
     */
    enableIcons?: boolean;
    /**
     * Size of the icons (if enableIcons) in px
     */
    iconSize?: number;
    /**
     * Label which is shown if there is no data
     */
    noOptionsText?: string;
    /**
     * Label which is shown while loading data
     */
    loadingText?: string;
    /**
     * Label which is shown if forceQuery == true and nothing has been typed
     */
    startTypingToSearchText?: string;
    /**
     * Do not show the entry which informs the user about a truncated result set
     * @remarks The entry is only shown if the data source reports a total
     */
    disableTruncationNotice?: boolean;
    /**
     * Label for the entry which informs the user about a truncated result set
     * @param loaded The amount of records which have been loaded
     * @param total The total amount of records matching the search query
     */
    truncatedLabel?: (loaded: number, total: number) => string | [string, React.ReactNode];
    /**
     * Label which is shown for close icon button while popup is opened
     */
    closeText?: string;
    /**
     * Label which is shown for open icon button while popup is closed
     */
    openText?: string;
    /**
     * Label which is shown for the clear selected icon
     */
    clearText?: string;
    /**
     * Is the selector clearable?
     */
    disableClearable?: boolean;
    /**
     * Disable search?
     */
    disableSearch?: boolean;
    /**
     * Enable grouping
     */
    grouped?: boolean;
    /**
     * Label used if no group is set
     */
    noGroupLabel?: string;
    /**
     * Disable group sorting
     */
    disableGroupSorting?: boolean;
    /**
     * Group sorting algorithm
     * @see Array.sort
     */
    groupSorter?: (a: DataT, b: DataT) => number;
    /**
     * CSS class name to apply
     */
    className?: string;
    /**
     * Custom styles to be used for selector
     */
    classes?: Partial<Record<BaseSelectorClassKey, string>>;
    /**
     * Custom styles used for selector input (text field)
     */
    textFieldClasses?: TextFieldProps["classes"];
    /**
     * Custom styles used for selector input (text field input)
     */
    textFieldInputClasses?: OutlinedInputProps["classes"] | StandardInputProps["classes"];
    /**
     * Last recently used (LRU) cache options
     * LRU shows the user the previous items he selected when no search term is entered
     */
    lru?: SelectorLruOptions<DataT>;
    /**
     * Do not show results unless search string is entered
     * @remarks Independent of lru. Use this to force a search without enabling the LRU cache.
     * Shows startTypingToSearchText while no search string is entered.
     */
    forceQuery?: boolean;
    /**
     * Search text the selector opens with while nothing is selected and nothing
     * has been typed, e.g. a name from imported data the user still has to find
     * the matching record for. It only searches, it never selects anything.
     * @remarks Ignored with disableSearch. The user edits or clears it like typed
     * text, and it comes back whenever the selector opens empty again.
     */
    defaultQuery?: string;
    /**
     * Enable freeSolo. Allows user to enter any content. Selected option will be { value: USER_INPUT, label: USER_INPUT }
     * @remarks Leaving the field commits what it holds: the option highlighted in the
     * open list (the selection, until the arrow keys move on; a mouse hover does not
     * count), else the typed text. Typed text equal to the label of a listed, enabled
     * option commits that option. A single select left with the selection's own text,
     * with the selection highlighted, or with "Create" highlighted keeps the selection
     * and calls no onSelect.
     */
    freeSolo?: boolean;
    /**
     * Icon when no item is selected
     */
    startAdornment?: InputProps["startAdornment"];
    /**
     * Icon to show on the right of the selector
     * @remarks Must be IconButton with padding: 2px; margin-right: -2px applied to it
     */
    endAdornment?: InputProps["endAdornment"];
    /**
     * Like endAdornment, but on the left side of the drop-down arrow
     * @see endAdornment
     */
    endAdornmentLeft?: InputProps["endAdornment"];
    /**
     * Optional callback for customizing the unique identifier of data
     * @param data The data struct
     * @returns A unique ID extracted from data
     * @default returns data.value
     */
    getIdOfData?: (data: DataT) => string;
    /**
     * Ids to filter from options
     */
    filterIds?: string[] | undefined;
};
/**
 * Themable subset of BaseSelectorProps (used for theme defaultProps)
 * @remarks Excludes the variant specific props (multiple/selected/onSelect), which depend on
 * whether the selector is a single or multi select and can't be set as a theme default.
 */
export type BaseSelectorThemeProps = DistributiveOmit<BaseSelectorProps<BaseSelectorData, false>, keyof BaseSelectorVariants<BaseSelectorData, false>>;
export interface BaseSelectorIconOwnerState {
    iconSize?: number;
}
export declare const BaseSelectorLruOptionCssClassName = "components-care-base-selector-lru-option";
export type BaseSelectorClassKey = "autocomplete" | "inlineSwitch" | "label" | "icon" | "divider" | "smallLabel" | "checkbox" | "selected" | "listItem" | "wrapper" | "infoBtn";
export interface BaseSelectorContextType {
    addToLru: (...ids: string[]) => void;
}
export declare const BaseSelectorContext: React.Context<BaseSelectorContextType | null>;
declare const BaseSelector: <DataT extends BaseSelectorData, Multi extends boolean = false>(inProps: BaseSelectorProps<DataT, Multi> & {
    multiple?: Multi;
}) => React.JSX.Element;
declare const _default: typeof BaseSelector;
export default _default;
