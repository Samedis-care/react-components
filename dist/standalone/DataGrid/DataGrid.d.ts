import React, { Dispatch, SetStateAction } from "react";
import { Box, ButtonBase, Collapse, Divider, Grid, IconButton, ListItem, Paper, SvgIconProps, Theme, Typography } from "@mui/material";
import { Apps as AppsIcon, FilterAlt as FilterAltIcon, FilterAltOutlined as FilterAltOutlinedIcon, Search as SearchIcon } from "@mui/icons-material";
import { IDataGridHeaderProps } from "./Header";
import { FilterType, IFilterDef } from "./Content/FilterEntry";
import { ModelFilterType, ModelUnknown } from "../../backend-integration/Model";
import { IDataGridContentSelectRowViewProps } from "./Content/SelectRowView";
import Checkbox from "../UIKit/Checkbox";
import ComponentWithLabel from "../UIKit/ComponentWithLabel";
import { BackendMultiSelectProps } from "../../backend-components/Selector/BackendMultiSelect";
import { MultiSelectorData } from "../Selector";
import { DistributiveOmit } from "../../utils/distributiveOmit";
export interface DataGridProps extends IDataGridHeaderProps, IDataGridColumnProps, IDataGridCallbacks {
    /**
     * Custom CSS class to apply to root
     */
    className?: string;
    /**
     * Custom styles
     */
    classes?: Partial<Record<DataGridClassKey, string>>;
    /**
     * Custom data action buttons, in the footer after Delete. On phones (xs)
     * they are the entries of the footer's "More" menu instead when there are
     * two or more of them, or when select all, Edit and Delete are in the
     * footer too.
     */
    customDataActionButtons?: DataGridCustomDataActionButton[];
    /**
     * Hides the footer
     */
    disableFooter?: boolean;
    /**
     * Custom selection control (instead of default checkbox). It gets the row's
     * label (see getRowLabel) to name itself after its row.
     */
    customSelectionControl?: React.ComponentType<IDataGridContentSelectRowViewProps>;
    /**
     * Enable the global scroll listener (listens for page up/down keydown events)
     */
    globalScrollListener?: boolean;
    /**
     * What to persist?
     * - columns: column sizing, visibility, pinned state and which columns the
     *   user has already seen (columns added later start out with the hidden and
     *   pinned state from their definition)
     * - sort: sorting state
     * - filters: customData (as JSON, see DataGridCustomDataType), search,
     *   column filter. What an override (overrideCustomData, overrideFilter,
     *   overrideSearch) replaced stays persisted as it was stored until the
     *   filters are reset.
     *
     * A part left out is neither restored nor written: what is stored for it
     * stays as it is. So grids with different settings under one provider (or
     * storage key) keep each other's parts, and `[]` leaves what is stored as
     * it is.
     * @default ["columns", "sort", "filters"]
     */
    persist?: ("columns" | "sort" | "filters")[];
}
export interface DataGridCustomDataActionButton {
    /**
     * The icon of the button
     */
    icon: React.ReactNode;
    /**
     * The label of the button
     * @remarks must be unique
     */
    label: string;
    /**
     * Is the button disabled?
     * @param numSelected The amount of selected rows
     * 										0 => none
     * 									  1 => one
     * 									  2 => multiple
     *                    With select all it is the number of rows matching
     *                    the filter minus the ids, capped at 2, and 0 while
     *                    the grid has no row count (a load runs or failed).
     */
    isDisabled: (numSelected: 0 | 1 | 2) => boolean;
    /**
     * Does onClick handle an inverted selection (select all, see
     * DataGridProps.enableSelectAll)? Otherwise the button is disabled while
     * everything is selected.
     */
    supportsSelectAll?: boolean;
    /**
     * The click handler
     * @param invert Is the selection inverted? (if true => everything matching
     *               details.filter except ids)
     * @param ids The ids
     * @param details What the selection applies to
     */
    onClick: (invert: boolean, ids: string[], details: DataGridSelectionDetails) => void;
}
/**
 * What a selection applies to, besides its ids
 */
export interface DataGridSelectionDetails {
    /**
     * The filter the grid shows, as loadData gets it
     */
    filter: DataGridFilterParameters;
    /**
     * How many rows are selected. With select all: the rows matching the
     * filter minus the ids, 0 while the grid has no row count (a load runs or
     * failed).
     */
    count: number;
    /**
     * The selected rows the grid has loaded, as loadData returned them
     * @remarks An inverted selection also covers rows the grid hasn't loaded
     */
    rows: DataGridRowData[];
}
export interface IDataGridLoadDataParameters {
    /**
     * The page to load
     */
    page: number;
    /**
     * The amount of rows per page
     */
    rows: number;
    /**
     * The search box content
     */
    quickFilter: string;
    /**
     * Additional filters specified by you
     */
    additionalFilters: DataGridAdditionalFilters;
    /**
     * The active column filters (field -> filter). A field is present when its
     * filter's first condition has a value1, and its chain (nextFilter) ends
     * before the first condition without a value1.
     */
    fieldFilter: IDataGridFieldFilter;
    /**
     * The sort settings
     */
    sort: DataGridSortSetting[];
    /**
     * Aborts once the grid no longer needs the page: a reload replaced the
     * query (search, filters, sort, custom data or forceRefreshToken changed)
     * or the grid unmounted, and for a page the limited select all
     * (DataGridProps.limitSelectAll) loads, also when the select all checkbox
     * is clicked again, select all is turned off (enableSelectAll false,
     * prohibitMultiSelect or disableSelection) or limitSelectAll changes. Pass
     * it on to the request (fetch's `signal`) to cancel it. The grid ignores
     * what a call resolves or rejects with after its signal aborted, so an
     * abort is never shown as a load error.
     * @remarks Set on every call of the grid. BackendDataGrid hands it on to
     *          the connector's index as params.signal.
     */
    signal?: AbortSignal;
}
/**
 * The filter parts of the load data parameters: which rows the grid shows
 */
export type DataGridFilterParameters = Pick<IDataGridLoadDataParameters, "quickFilter" | "additionalFilters" | "fieldFilter">;
/**
 * Which rows the grid shows and in which order: the load data parameters
 * without the paging and the signal
 */
export type DataGridQuery = Omit<IDataGridLoadDataParameters, "page" | "rows" | "signal">;
export interface IDataGridCallbacks {
    /**
     * Loads data for the grid
     *
     * A reload (search, filters, sort, custom data or forceRefreshToken
     * changed) or the unmount ends the load of the old query: the grid
     * requests none of its remaining pages and aborts params.signal. The
     * limited select all (DataGridProps.limitSelectAll) ends its load the same
     * way, and also when its checkbox is clicked again, select all is turned
     * off (enableSelectAll false, prohibitMultiSelect or disableSelection) or
     * limitSelectAll changes. A load ended so selects nothing.
     * @param params The load data parameters
     * @returns The loaded data (resolve) or an error (reject)
     */
    loadData: (params: IDataGridLoadDataParameters) => DataGridData | Promise<DataGridData>;
    /**
     * Specifies the amount of data entries to load at once.
     * Defaults to 25
     */
    rowsPerPage?: number;
    /**
     * Token which is used to cause a forceful refresh of data
     */
    forceRefreshToken?: string;
    /**
     * Extracts additional filters from the provided custom data
     * @param customData The custom user-defined state-stored data. Restored
     *                   from storage, it holds JSON values only: see
     *                   DataGridCustomDataType
     * @remarks If not set, the custom data are the additional filters
     */
    getAdditionalFilters?: (customData: DataGridCustomDataType) => DataGridAdditionalFilters;
    /**
     * Default initial values for custom data (overwritten by persisted custom data)
     * @remarks The grid compares the custom data with these to tell whether the
     *          user filtered ("No data matched your filters"). Plain data
     *          (strings, numbers, booleans, Dates, arrays, plain objects) is
     *          compared by value; any other value (a class instance, a Map, a
     *          function) by identity, so pass the same instance on every render
     *          (e.g. with useMemo).
     */
    defaultCustomData?: Record<string, unknown>;
    /**
     * Forced initial values for custom data (overwrites persisted custom data).
     * The stored search still applies: pass overrideSearch too ("" for none)
     * to show the rows of these values alone, e.g. for a link from a chart.
     * @remarks They are not persisted: until the user resets the filters, the
     *          grid keeps persisting the custom data which was stored
     */
    overrideCustomData?: Record<string, unknown>;
    /**
     * Called with the custom data each time the grid's custom data changes:
     * through the filter bar or the filter panel, through
     * DataGridDispatch.setCustomData, and by a filter reset. Also called once when the grid opens, with the
     * custom data it starts with (overrideCustomData, the restored or the
     * default custom data), so a control outside the grid can show the current
     * value from the start.
     * @param customData The grid's custom data
     * @remarks Called after the render that shows the new custom data. A set to
     *          an equal but new object (e.g. a reset while the custom data is
     *          the default) calls it again with the equal value. A grid that
     *          is mounted again (e.g. when its persistence provider's storage
     *          keys change) reports what it opens with.
     */
    onCustomDataChange?: (customData: DataGridCustomDataType) => void;
    /**
     * Set the (initial) selection of the grid when provided/updated.
     * Content: [invert, ids].
     * Use together with onSelectionChange for controlled selection.
     * @remarks While this prop is set, the selection is the parent's value: a
     *          reload (a search, filter, sort, custom data or forceRefreshToken
     *          change) and Reset → "Reset all" keep it, also the ids the new
     *          result does not contain. Only the user (reported through
     *          onSelectionChange) and this prop change it. Without it, a reload
     *          clears the selected ids (an active select all stays on), and
     *          "Reset all" clears the whole selection.
     */
    selection?: [boolean, string[]];
    /**
     * Event for selection change: a row click, a row checkbox, select all, a
     * successful delete clearing the selection, or (without the selection prop)
     * a reload clearing the selected ids and Reset → "Reset all" clearing the
     * selection. Not called for a change made through the selection prop.
     * @param invert Are ids inverted? If true: Everything is selected except ids. If false: Only ids are selected
     * @param ids The ids that are selected/not selected based on invert
     */
    onSelectionChange?: (invert: boolean, ids: string[]) => void;
    /**
     * Callback for row double click
     * @param record The data of the row to choose field for double click
     * @remarks Called additionally before edit handler
     */
    onRowDoubleClick?: (record: Record<string, unknown>) => void;
    /**
     * Callback to check if filter is supported
     * @param dataType The data type
     * @param filterType The filter type
     * @param fieldName the column field name
     * @returns Supported?
     */
    isFilterSupported?: (dataType: ModelFilterType, filterType: FilterType, fieldName: string) => boolean;
    /**
     * Callback for unhandled JS errors
     * @param err The unhandled error
     */
    onError?: (err: Error) => void;
    /**
     * Callback for import button click
     * If not defined: Import button will not show
     */
    onImport?: () => void;
    /**
     * Callback to show a row as selected/unselected based on the data record it contains.
     * Defaults to return selected. Use in conjunction with canSelectRow.
     * @param selected The current selected state (as determined by data grid)
     * @param record The data record
     * @return Should the DataGrid display the record as selected?
     */
    isSelected?: (selected: boolean, record: Record<string, unknown>) => boolean;
    /**
     * Can toggle selection callback. Can be used to disable selection for select rows.
     * Defaults to return true. Use in conjunction with isSelected.
     * @param record The data record
     * @return Can the row be selected
     */
    canSelectRow?: (record: Record<string, unknown>) => boolean;
    /**
     * The text that identifies a row to assistive technology, e.g. a person's
     * name. The row's checkbox is named after it ("Select Carol Jones"), and a
     * customSelectionControl gets it as rowLabel.
     * Defaults to the text of the first visible column that has any, in the
     * order the columns are shown; columns of type "string", "localized-string"
     * and "combined-string" go first. The text of a rendered value (a React
     * element) is the text among its children, so a value rendered by a
     * component that takes its text as another prop has none. Pass getRowLabel
     * when that default does not identify the row.
     * @param record The loaded row
     * @return The label; an empty string names the checkbox "Select row"
     */
    getRowLabel?: (record: DataGridRowData) => string;
}
export type DataGridAdditionalFilters = Record<string, unknown>;
export type DataGridSortSetting = {
    field: string;
    direction: -1 | 1;
};
export type DataGridFilterSetting = {
    field: string;
    filter: IFilterDef;
};
export interface IDataGridAddButton {
    /**
     * The icon
     */
    icon?: React.ReactNode;
    /**
     * Label of the add button
     */
    label: NonNullable<React.ReactNode>;
    /**
     * onClick handler for the add button
     * Set undefined to disable button
     */
    onClick: (() => void) | undefined;
    /**
     * Disable button reason hint
     */
    disableHint?: string;
}
export interface IDataGridColumnProps {
    /**
     * Column definitions
     */
    columns: IDataGridColumnDef[];
    /**
     * Placeholder for search box
     */
    searchPlaceholder?: string;
    /**
     * Add new handler(s), do not specify to disable add new button(s). Set to string to show disabled add new button with hint.
     * On phones (xs) the header shows the first add button only: the others
     * are entries of its "More options" menu.
     */
    onAddNew?: (() => void) | string | IDataGridAddButton[];
    /**
     * Shows Edit in the footer, which calls this with the selected row's id.
     * Edit is enabled while exactly one row is selected; with select all,
     * only once that row is loaded, as the grid doesn't know its id before.
     * @param id The id to edit
     */
    onEdit?: (id: string) => void;
    /**
     * Custom edit icon
     */
    editIcon?: React.ComponentType<SvgIconProps>;
    /**
     * Custom edit label
     */
    editLabel?: string;
    /**
     * Delete handler, do not specify to disable deletion
     * @param invert if invert is true, delete everything except ids, otherwise only delete ids
     * @param ids The list of ids to (not) delete
     * @param filter The current data grid filter (if set)
     * @returns false, or a promise that resolves false, when nothing was deleted (e.g.
     *          the user cancelled a confirmation): the selection stays. Otherwise the
     *          selection is cleared, once the promise resolves. A promise that rejects
     *          keeps the selection as well.
     */
    onDelete?: (invert: boolean, ids: string[], filter?: DataGridFilterParameters) => Promise<boolean | void> | boolean | void;
    /**
     * Is a delete running? Delete is then unavailable (it keeps keyboard focus)
     * and shows a progress indicator in place of its icon, and the footer's
     * actions are marked busy (`aria-busy`). Set it while the request onDelete
     * started runs, not while onDelete waits for a confirmation; BackendDataGrid
     * sets it while its delete request runs.
     * @default false
     */
    deleting?: boolean;
    /**
     * Reason why delete is disabled
     */
    disableDeleteHint?: string;
    /**
     * Show the select all checkbox, in the footer and in the header of the
     * selection column. It selects every row matching the filter, including
     * the rows not loaded yet: the selection is inverted then (everything
     * except the ids), and the ids are the rows unselected again.
     * @remarks Delete handles this only with enableDeleteAll, a custom data
     *          action button only with its supportsSelectAll. They are disabled
     *          while everything is selected otherwise. limitSelectAll selects
     *          the first rows by their ids instead.
     */
    enableSelectAll?: boolean;
    /**
     * Make the select all checkbox (enableSelectAll) select only this many rows
     * (a positive integer, or Infinity for every row): the first ones matching
     * the filter, in the grid's sort order. They are selected by their ids, as
     * if the user had ticked them: the selection isn't inverted, so delete and
     * every custom data action button handle it. loadData loads the pages of them the grid hasn't loaded
     * yet, and rows canSelectRow refuses are skipped. A change of the limit
     * while select all still loads its rows ends that load: the grid requests
     * no further page, aborts loadData's signal and selects nothing. Rows it
     * selected before a change count as select all only while they are the
     * first rows by the new limit: otherwise the checkbox shows them as a
     * partial selection, and a click selects by the new limit.
     * @remarks While more rows match the filter than the limit, the checkbox is
     *          labelled "First" and the limit instead of "All"
     * @default undefined (select all selects every row)
     */
    limitSelectAll?: number;
    /**
     * Does onDelete handle an inverted selection (select all), deleting
     * everything matching its filter except the ids? Otherwise delete is
     * disabled while everything is selected.
     * @see enableSelectAll
     */
    enableDeleteAll?: boolean;
    /**
     * Limits the amount of chainable column filters
     * @remarks This is zero-indexed, so max 1 filter means pass 0, max 2 filter => 1, etc
     */
    filterLimit?: number;
    /**
     * Limits the amount of active sorts the user can set with the column
     * headers. A plain header click makes its column the only sort, which
     * every limit allows; a Shift+click that would add a sort over the limit
     * is refused and changes nothing. A defaultSort or stored sort is used as
     * it is.
     * @remarks This is zero-indexed, so max 1 sorts means pass 0, max 2 sorts => 1, etc
     * @default undefined (the number of sorts is not limited)
     */
    sortLimit?: number;
    /**
     * Disable selecting multiple entries (disables select all)
     */
    prohibitMultiSelect?: boolean;
    /**
     * Hides the selection column: the row checkboxes and the select all
     * checkbox in its header. The footer's select all checkbox is hidden too
     * (it keeps its place, except on phones) and disabled.
     */
    disableSelection?: boolean;
    /**
     * The sort a grid opens with when nothing is stored for it (see
     * DataGridPersistentStateContext), and what "Reset sort settings" goes back
     * to. A stored sort is used as it is: a default sort added or changed later
     * does not change it.
     */
    defaultSort?: DataGridSortSetting[];
    /**
     * The column filters a grid opens with when nothing is stored for it (see
     * DataGridPersistentStateContext), and what "Reset filter", "Clear
     * filters" and "Reset all" go back to. Stored column filters are used as
     * they are: a default filter added or changed later does not change them.
     * To force column filters whatever is stored, use overrideFilter.
     */
    defaultFilter?: DataGridFilterSetting[];
    /**
     * The column filter settings override (disables all filters if set).
     * The stored search still applies: pass overrideSearch too ("" for none)
     * to show the rows of these filters alone, e.g. for a link from a chart.
     * @remarks It is not persisted: until the user resets the filters, the
     *          grid keeps persisting the column filters which were stored
     */
    overrideFilter?: DataGridFilterSetting[];
    /**
     * Forced initial search (quick filter), overwrites the persisted search.
     * Pass "" to open the grid without the search the user left in it.
     * @remarks It is not persisted: until the user resets the filters, the
     *          grid keeps persisting the search which was stored
     */
    overrideSearch?: string;
    /**
     * Header height override (in px)
     * @default 32
     */
    headerHeight?: number;
}
export type IDataGridFieldFilter = {
    [field: string]: IFilterDef;
};
export interface DataGridSetFilterDataEntry {
    /**
     * The value to pass to the backend.
     * Must not contain comma as it is being used as separator.
     */
    value: string;
    /**
     * The label to display. It labels the entry's checkbox: a click on it ticks
     * the checkbox, and screen readers read it as the checkbox's name, so it must
     * not contain interactive elements.
     * Fallback if not set: getLabelText
     */
    getLabel?: () => React.ReactNode;
    /**
     * The label text
     */
    getLabelText: () => string;
    /**
     * Is the value disabled
     */
    disabled?: boolean;
    /**
     * Is the value a divider
     */
    isDivider?: boolean;
}
export type DataGridSetFilterData = DataGridSetFilterDataEntry[];
export type DataGridIdFilterData = DistributiveOmit<BackendMultiSelectProps<ModelUnknown, MultiSelectorData>, "selected" | "onSelect">;
export interface DataGridCustomFilterDataComponentProps<T = unknown> {
    /**
     * What setFilter stored, parsed from the column filter's value1 (JSON).
     * undefined while the column has no filter, and when value1 is not JSON
     * (a filter from a URL or a defaultFilter, or one stored while the column
     * had another filter type).
     */
    filter: T | undefined;
    /**
     * setter for custom filter data
     * @param value custom filter data
     */
    setFilter: (value: T | undefined) => void;
    /**
     * Callback to close filter dialog
     */
    close: () => void;
}
export type DataGridCustomFilterData = {
    filterComponent: React.ComponentType<DataGridCustomFilterDataComponentProps>;
};
export interface IDataGridColumnDef {
    /**
     * The field name
     */
    field: string;
    /**
     * The field label
     */
    headerName: string;
    /**
     * Optional label override for column header
     * @remarks You should supply a string unless you want to customize this.
     * In a sortable column the label is the content of the header's sort
     * button (a `<button>`), so it may hold phrasing content only: text,
     * `<br>`, spans, icons; no links, buttons or other controls. In a column
     * that does not sort, a string label is a tab stop, so keyboard focus
     * shows its tooltip; an element is rendered as it is, and a link or button
     * in it shows the tooltip when it has keyboard focus.
     */
    headerLabel?: NonNullable<React.ReactNode>;
    /**
     * The data type used for filtering
     */
    type: ModelFilterType;
    /**
     * Filter data, required for the following types:
     * - enum (DataGridSetFilterData)
     * - id (DataGridIdFilterData), if omitted the filter falls back to manual ID text entry
     * - custom (DataGridCustomFilterData)
     */
    filterData?: DataGridSetFilterData | DataGridIdFilterData | DataGridCustomFilterData;
    /**
     * Turns one value of this column's filter into the value the backend
     * compares with, for a column that shows its values in another unit or
     * format than the backend stores them. Shown in euros and stored in
     * cents, it turns "499.99" into "49999". A value it can't convert it
     * returns as it is. Model.toDataGridColumnDefinition sets it from the
     * field's type (Type.serializeFilterValue).
     *
     * The grid doesn't call it: loadData and the exporters
     * (IDataGridExporter.onRequest) get the filter as the user set it, and
     * filterSortPaginate compares the values as they are, as its rows hold
     * what the grid shows. What builds the backend's filter from fieldFilter
     * (a connector's index and index2, an exporter's onRequest) applies it in
     * every condition of the column's filter, the first one and each
     * nextFilter:
     * - to value1, or for inSet and notInSet to each of its comma-separated
     *   values
     * - to value2 for inRange
     * - not to an empty value, and not to the value1 of empty and notEmpty,
     *   which only marks the condition
     *
     * What a value holds, by the column's type:
     * - "number": a number as text, such as "499.99". It can also be the text
     *   as the user typed it, "499,99" in a language with a decimal comma.
     * - "date": the day as an ISO string at 12:00 UTC,
     *   "2026-12-18T12:00:00.000Z"
     * - "datetime": the moment as an ISO string in UTC,
     *   "2026-12-18T08:30:00.000Z"
     * - "string", "localized-string", "combined-string", "currency": the text
     *   as typed
     * - "boolean": "true" or "false"
     * - "enum": the value of a ticked entry (DataGridSetFilterDataEntry.value)
     * - "id": an id; without filterData (manual ID entry) the text as typed
     * - "custom": the JSON the filterComponent stored with setFilter
     *
     * A filter an app sets (defaultFilter, overrideFilter) or one restored
     * from storage holds its values as they were set or stored.
     * @param value One value of a filter condition, not ""
     * @returns The value the backend compares with
     */
    serializeFilterValue?: (value: string) => string;
    /**
     * Hidden by default? The user shows and hides columns in the column
     * settings. Showing or hiding a column leaves the sort and filter as they
     * are: a hidden column keeps sorting and filtering the list (a
     * defaultSort, defaultFilter or overrideFilter on it included), and the
     * column settings mark its sort and filter after its name.
     * @default false
     */
    hidden?: boolean;
    /**
     * Can the column be filtered?
     */
    filterable?: boolean;
    /**
     * Can the column be sorted? Its header label is then a sort button. A
     * click on the header, or Enter or Space on the button, steps the column
     * from unsorted to ascending (and makes it the only sort), to descending,
     * to unsorted. Shift+click and Shift+Enter add the column as a further
     * sort, or remove it from the sort.
     */
    sortable?: boolean;
    /**
     * Pinned by default?
     */
    pinned?: boolean;
    /**
     * Force the column to be pinned?
     */
    forcePin?: boolean;
    /**
     * Is the column locked to the start
     */
    isLocked?: boolean;
    /**
     * Column width configuration, in px. The user resizes a column by dragging
     * the handle at the right edge of its header, within minWidth and maxWidth
     * (and to at least 64px, 96px when filterable, unless maxWidth is less).
     * A double click on the handle fits the column to its header and to its
     * values in the rendered rows (rows scrolled out of view are not rendered,
     * so they don't count); with no values to fit (an empty grid, rows still
     * loading) the width stays.
     */
    width?: [minWidth: number, maxWidth: number, initialWidth?: number];
}
export interface IDataGridColumnState {
    /**
     * The current sort setting
     */
    sort: -1 | 0 | 1;
    /**
     * The sort priority (lower = higher priority)
     */
    sortOrder?: number;
    /**
     * The enabled filter
     */
    filter: IFilterDef | undefined;
}
export interface DataGridData {
    /**
     * Total amount of rows
     */
    rowsTotal: number;
    /**
     * Amount of rows shown
     */
    rowsFiltered?: number;
    /**
     * Row data
     */
    rows: DataGridRowData[];
}
export type DataGridRowData = {
    id: string;
} & Record<string, string | number | {
    toString: () => string;
} | React.ReactElement | null>;
/**
 * The custom data: the filter state the app's filter bar keeps in the grid
 * (IDataGridFilterBarProps.setCustomData, DataGridProps.defaultCustomData),
 * keyed by the app. getAdditionalFilters turns it into filters.
 *
 * When the grid persists its filters (DataGridProps.persist "filters", the
 * default), it hands the custom data to its persistence provider as JSON
 * (see DataGridPersistentStateContextType). So set JSON values only:
 * strings, finite numbers, booleans, null, and arrays and plain objects of
 * these. A grid that restores them (on the next visit, or mounted again
 * under the same provider) gets them back as they were set. Any other value
 * comes back in its JSON form:
 * - a Date as its ISO string, an object with a toJSON method (a Moment, a
 *   Dayjs) as what that returns
 * - a Map or a Set as an empty object
 * - another class instance as a plain object of its own enumerable
 *   properties, without its class and methods
 * - NaN and Infinity as null
 * - undefined and a function are left out (null in an array)
 *
 * Keep such a value in a JSON form (a date as an ISO string, a set as an
 * array) and convert it where it is used: in getAdditionalFilters and in the
 * filter bar's controls.
 *
 * A BigInt, and an object that refers back to itself (a model record with
 * back references, a DOM node), have no JSON form. While the custom data
 * holds one, the grid persists nothing, no other change either: it logs that
 * to the console and reports it (captureError), once, and writes its state
 * again once the custom data holds JSON values only.
 * @remarks The open grid keeps the values as they were set; only what it
 *          restores is in the JSON form.
 */
export type DataGridCustomDataType = Record<string, unknown>;
/**
 * The fields of a row to change, or a function which gets the current row data
 * and returns the fields to change
 * @remarks The fields are merged into the row, so anything left out stays as it is
 */
export type DataGridRowUpdate = Partial<Omit<DataGridRowData, "id">> | ((row: DataGridRowData) => Partial<Omit<DataGridRowData, "id">>);
/**
 * What the grid's ref holds. Inside a persistence provider that is still
 * loading the stored state, the ref is null until the grid opens. When the
 * provider's storage keys change, the ref is set anew, for the grid mounted
 * for them.
 */
export interface DataGridDispatch {
    /**
     * Update the data of a loaded row, without asking loadData for it again
     * @param id The ID of the row to update
     * @param update The fields to change, or a function returning them
     * @remarks Does nothing if the row isn't currently loaded. The change lives in
     *          the grid only: the next refresh (pagination, filters, sorting,
     *          forceRefreshToken) loads the row from loadData again and overwrites it.
     */
    updateRow: (id: string, update: DataGridRowUpdate) => void;
    /**
     * The query the grid currently shows, as loadData gets it (without the
     * paging), including what an override set
     * @remarks Use this to work with the rows the user sees: the persisted
     *          state (DataGridPersistentStateContext) is what the grid restores
     *          next time, which doesn't include an override
     */
    getQuery: () => DataGridQuery;
    /**
     * Set the custom data from outside the grid, e.g. from a control next to
     * it: the same as the filter bar's setCustomData (IDataGridFilterBarProps).
     * The filter bar shows the new value, the grid loads from the first page
     * and persists the custom data like a change in the filter bar (see
     * overrideCustomData).
     * @param update The new custom data, or a function which gets the current
     *        custom data and returns the new. Set JSON values only: see
     *        DataGridCustomDataType
     * @remarks DataGridProps.onCustomDataChange reports the change, like any
     *          other
     */
    setCustomData: (update: SetStateAction<DataGridCustomDataType>) => void;
}
export interface IDataGridState {
    /**
     * The current search (quick filter) string
     */
    search: string;
    /**
     * The page start and end indexes
     */
    pages: [start: number, end: number];
    /**
     * The total amount of rows
     */
    rowsTotal: number;
    /**
     * The amount of rows shown if view is filtered
     */
    rowsFiltered: number | null;
    /**
     * Show the settings popover
     */
    showSettings: boolean;
    /**
     * Search for columns in settings popover
     */
    settingsSearch: string;
    /**
     * Show the custom filter dialog
     */
    showFilterDialog: boolean;
    /**
     * Is the column hidden? (field -> hidden)
     * @remarks Contains an entry for every column this user has already seen,
     *          including columns which are not currently defined. A column
     *          missing here is new to the user and follows its definition.
     */
    columnHidden: Record<string, boolean>;
    /**
     * Is the column pinned to the start? (field -> pinned)
     * @see columnHidden
     */
    columnPinned: Record<string, boolean>;
    /**
     * Is everything selected? (inverts selection)
     */
    selectAll: boolean;
    /**
     * The selected rows
     */
    selectedRows: string[];
    /**
     * What the last limited select all (DataGridProps.limitSelectAll)
     * selected. While selectedRows holds exactly its ids (in any order) and
     * they are the first rows by the current limitSelectAll, the select all
     * checkbox is checked. A reload clears it: they are the first rows of the
     * query they were loaded for.
     */
    limitedSelectAll: {
        /**
         * The ids it selected: the first rows by its limit
         */
        ids: string[];
        /**
         * The limitSelectAll it selected them by. Fewer ids than this are all
         * the rows: the first rows by any limit at least as high as their count
         */
        limit: number;
    } | null;
    /**
     * Was the selection updated by DataGrid props
     */
    selectionUpdatedByProps: boolean;
    /**
     * The rows to be shown
     */
    rows: Record<number, DataGridRowData>;
    /**
     * Error returned by loadData
     */
    dataLoadError: Error | null;
    /**
     * refresh data instance ID, used for "aborting" (ignoring completed) requests
     */
    refreshDataInstance: number;
    /**
     * Should loadData be called?
     */
    refreshData: number;
    /**
     * Should refresh data wipe the rows (when its on 2). This is needed because
     * filters can change between refreshes without being reset
     */
    refreshShouldWipeRows: boolean;
    /**
     * Custom user-defined data
     */
    customData: DataGridCustomDataType;
    /**
     * Initially resized?
     */
    initialResize: boolean;
    /**
     * Was the grid opened with an override (DataGridProps.overrideFilter,
     * overrideCustomData, overrideSearch), and have its filters not been reset
     * since? The parts an override replaced then belong to this visit, so the
     * persisted state keeps what was stored for them.
     */
    filtersOverridden: boolean;
}
export declare const DataGridStateContext: React.Context<[IDataGridState, React.Dispatch<React.SetStateAction<IDataGridState>>] | undefined>;
export declare const useDataGridState: () => [IDataGridState, Dispatch<SetStateAction<IDataGridState>>];
export declare const DataGridPropsContext: React.Context<DataGridProps | undefined>;
export declare const useDataGridProps: () => DataGridProps;
export type IDataGridColumnsState = {
    [field: string]: IDataGridColumnState;
};
export type DataGridColumnState = [
    /**
     * Column state of all columns
     */
    IDataGridColumnsState,
    /**
     * Update column state callback
     */
    Dispatch<SetStateAction<IDataGridColumnsState>>
];
export declare const DataGridColumnsStateContext: React.Context<DataGridColumnState | undefined>;
export declare const useDataGridColumnState: () => DataGridColumnState;
export type DataGridColumnsWidthState = [
    /**
     * Field -> Width in px
     */
    Record<string, number>,
    /**
     * Set state function
     */
    Dispatch<SetStateAction<Record<string, number>>>
];
export declare const DataGridColumnsWidthStateContext: React.Context<DataGridColumnsWidthState | undefined>;
export declare const useDataGridColumnsWidthState: () => DataGridColumnsWidthState;
/**
 * Updates a loaded row in place (DataGridDispatch.updateRow), for the content of the
 * grid's cells: e.g. a control that saved its row's record shows the saved record
 * without a reload, which would clear the selection and replace the focused control.
 * Stable for the grid's life.
 * @remarks undefined outside a DataGrid's cells
 */
export declare const DataGridUpdateRowContext: React.Context<((id: string, update: DataGridRowUpdate) => void) | undefined>;
export declare const DataGridRootRefContext: React.Context<React.RefObject<HTMLDivElement | null> | undefined>;
export declare const useDataGridRootRef: () => React.RefObject<HTMLDivElement | null>;
export interface DataGridSelectAll {
    /**
     * Is the select all checkbox checked?
     */
    checked: boolean;
    /**
     * Is part of the rows selected? Shown as a dash, a click selects everything
     */
    indeterminate: boolean;
    /**
     * Is the selection still being loaded? (DataGridProps.limitSelectAll)
     */
    busy: boolean;
    /**
     * Is the select all checkbox disabled? It is without enableSelectAll, with
     * prohibitMultiSelect and with disableSelection
     */
    disabled: boolean;
    /**
     * The label: "All", or "First" and the limit while the limited select all
     * selects only part of the rows matching the filter
     */
    label: string;
    /**
     * Checks or unchecks select all
     * @param evt The change event, ignored
     * @param newChecked New checked state
     */
    onSelect: (evt: React.ChangeEvent, newChecked: boolean) => void;
}
/**
 * The select all checkbox state, shared by the checkbox in the footer and the
 * one in the selection column header
 */
export declare const DataGridSelectAllContext: React.Context<DataGridSelectAll | undefined>;
export declare const useDataGridSelectAll: () => DataGridSelectAll;
/**
 * The page size when DataGridProps.rowsPerPage isn't set
 */
export declare const DATA_GRID_DEFAULT_ROWS_PER_PAGE = 25;
export declare const getDataGridDefaultState: (columns: IDataGridColumnDef[], defaultCustomData: Record<string, unknown> | undefined) => IDataGridState;
export declare const getDataGridDefaultColumnsState: (columns: IDataGridColumnDef[], defaultSort: DataGridSortSetting[] | undefined, defaultFilter: DataGridFilterSetting[] | undefined) => IDataGridColumnsState;
export declare const DataGridContentOverlayCollapse: typeof Collapse;
export declare const DataGridContentOverlayPaper: typeof Paper;
export declare const DataGridContentOverlayClosed: React.ComponentType<React.HTMLAttributes<HTMLDivElement>>;
export declare const DataGridCustomFilterDialogTitle: typeof Typography;
export declare const DataGridCustomFilterContainer: typeof Grid;
export declare const DataGridSelectCheckbox: typeof Checkbox;
export declare const DataGridSelectAllCheckbox: typeof Checkbox;
export declare const DataGridSelectAllHeader: React.ComponentType<React.HTMLAttributes<HTMLDivElement>>;
export declare const DataGridSelectAllWrapper: typeof ComponentWithLabel;
export declare const DataGridPaginationText: typeof Typography;
export declare const DataGridSetFilterListDivider: typeof Divider;
export declare const DataGridSetFilterListItemDivider: typeof ListItem;
export declare const DataGridSetFilterListItem: typeof ListItem;
export declare const DataGridSetFilterContainer: typeof Grid;
export declare const DataGridIdFilterContainer: typeof Grid;
export declare const DataGridFilterBarGrid: typeof Grid;
export declare const DataGridFilterBarBox: typeof Box;
export declare const DataGridFilterClearButton: typeof IconButton;
/**
 * Theme slot `columnHeaderLabel`: the label's place in a column's header. It
 * holds the sort button (`columnHeaderSortButton`) of a sortable column, else
 * the label's text (`columnHeaderLabelText`); either cuts a long label off
 * with an ellipsis.
 */
export declare const DataGridColumnHeaderLabel: typeof Grid;
/**
 * Theme slot `columnHeaderSortButton`: the label of a sortable column, as a
 * `<button>` named with the label's text. Enter and Space sort the column,
 * Shift+Enter adds it as a further sort (see IDataGridColumnDef.sortable);
 * keyboard focus shows the label's tooltip and a focus ring.
 */
export declare const DataGridColumnHeaderSortButton: typeof ButtonBase;
/**
 * Theme slot `columnHeaderLabelText`: the label of a column that does not
 * sort. A string label is a tab stop, so keyboard focus shows its tooltip
 * (and the full text of a label cut off) and a focus ring.
 */
export declare const DataGridColumnHeaderLabelText: React.ComponentType<React.HTMLAttributes<HTMLSpanElement>>;
export declare const DataGridColumnHeaderResizer: typeof Grid;
export declare const DataGridColumnHeaderSortIcon: typeof Grid;
export declare const DataGridColumnHeaderContentWrapper: React.ComponentType<React.HTMLAttributes<HTMLDivElement>>;
/**
 * Theme slot `cell`: every cell of the grid's body, header cells included.
 * State classes: `CcDataGrid-headerCell` (the header row),
 * `CcDataGrid-dataCell` (the other rows), `CcDataGrid-rowEven` /
 * `CcDataGrid-rowOdd`, `CcDataGrid-dataCellSelected` (a hovered or selected
 * row) and `CcDataGrid-fillerCell` (the empty column after the last one, which
 * takes the width the columns leave).
 */
export declare const DataGridCell: React.ComponentType<React.HTMLAttributes<HTMLDivElement>>;
export declare const DataGridColumnHeaderFilterPopup: typeof Grid;
export declare const DataGridColumnHeaderFilterPopupEnum: typeof Grid;
export declare const DataGridColumnHeaderFilterPopupId: typeof Grid;
export declare const DataGridColumnHeaderFilterPopupDateTime: typeof Grid;
/**
 * Theme slot `columnHeaderFilterIcon`: the filter button's icon of a column
 * without an active filter. Draws MUI's outlined funnel (`FilterAltOutlined`)
 * at MUI's small icon size (20px).
 */
export declare const DataGridColumnHeaderFilterIcon: typeof FilterAltOutlinedIcon;
/**
 * Theme slot `columnHeaderFilterActiveIcon`: the filter button's icon of a
 * column with an active filter. Draws MUI's filled funnel (`FilterAlt`) at
 * MUI's small icon size (20px), so a filtered column differs from the others
 * in shape, not only in the button's color.
 */
export declare const DataGridColumnHeaderFilterActiveIcon: typeof FilterAltIcon;
export declare const DataGridColumnHeaderFilterButton: typeof IconButton;
export declare const DataGridQuickFilterIcon: typeof SearchIcon;
export declare const DataGridCustomFilterIcon: typeof AppsIcon;
export type DataGridClassKey = "root" | "header" | "content" | "footer" | "contentOverlayCollapse" | "contentOverlayPaper" | "contentOverlayClosed" | "customFilterContainer" | "selectCheckbox" | "selectAllCheckbox" | "selectAllHeader" | "selectAllWrapper" | "paginationText" | "setFilterListDivider" | "setFilterListItemDivider" | "setFilterListItem" | "setFilterContainer" | "idFilterContainer" | "filterCombinator" | "filterBarGrid" | "filterBarBox" | "filterClearBtn" | "columnHeaderLabel" | "columnHeaderSortButton" | "columnHeaderLabelText" | "columnHeaderResizer" | "columnHeaderSortIcon" | "columnHeaderContentWrapper" | "cell" | "columnHeaderFilterPopup" | "columnHeaderFilterPopupEnum" | "columnHeaderFilterPopupId" | "columnHeaderFilterPopupDateTime" | "columnHeaderFilterIcon" | "columnHeaderFilterActiveIcon" | "columnHeaderFilterButton" | "quickFilterIcon" | "customFilterIcon" | "customFilterMulti" | "customFilterMultiBackend" | "customFilterSingle" | "customFilterSingleBackend" | "centeredStickyTypography" | "settingsTableCell" | "settingsTable" | "settingsTableRow" | "settingsTableHead" | "settingsTableBody" | "settingsStatus" | "settingsColumnQuery" | "customFilterContainerHeader" | "search";
export declare const isDataGridColumnPinned: (column: IDataGridColumnDef, columnPinned: Record<string, boolean>) => boolean;
export declare const getActiveDataGridColumns: (columns: IDataGridColumnDef[], columnHidden: Record<string, boolean>, columnPinned: Record<string, boolean>) => IDataGridColumnDef[];
export declare const getDefaultColumnWidths: (columns: IDataGridColumnDef[], theme: Theme) => Record<string, number>;
declare const _default: React.NamedExoticComponent<DataGridProps & React.RefAttributes<DataGridDispatch>>;
export default _default;
