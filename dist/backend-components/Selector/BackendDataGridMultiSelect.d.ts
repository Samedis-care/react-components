import React from "react";
import { ModelRecord, ModelUnknown } from "../../backend-integration";
import { DataGridProps } from "../../standalone/DataGrid/DataGrid";
/** The slots of BackendDataGridMultiSelect, for the theme's styleOverrides */
export type BackendDataGridMultiSelectClassKey = "root" | "label" | "status" | "grid";
export interface BackendDataGridMultiSelectProps<M extends ModelUnknown> extends Omit<DataGridProps, "columns" | "loadData" | "disableSelection" | "prohibitMultiSelect" | "customSelectionControl" | "onSelectionChange" | "selection" | "getRowLabel"> {
    /**
     * The model: its fields give the columns and its index loads the rows. The grid's
     * row counts follow its connector's ResponseMeta: with `filteredRows`, `totalRows`
     * is the whole collection and `filteredRows` the records that match the search and
     * filters; without it, `totalRows` is the matching records.
     *
     * A new instance applies at once to the columns (headers, filters, sorting) and to
     * the loads from then on, but the rows already loaded stay and nothing is
     * requested: they load through the new instance at the next reload (a search,
     * filter or sort change, or forceRefreshToken). That suits a new instance for the
     * same data, e.g. a model rebuilt on useTranslation's t after a language change:
     * its headers show without a request.
     *
     * A model for other data (another tenant, parent record or fixed filter) needs the
     * field remounted with a key that names it (e.g. the tenant's id), or a
     * forceRefreshToken change in the same render. A key shows none of the old rows:
     * the search, filters, sort and scroll position start over. A forceRefreshToken
     * change keeps the search, filters and sort, and the old rows show until the
     * reload starts (after the grid's reload delay, as for a search). Without either,
     * the old rows stay under the new model: a tick on one of them reports its id
     * through onChange, and the pages loaded on scrolling and select all come from the
     * new model's data. selected stays in every case: it is the app's value, so clear
     * or change it when the data changes. As a form field
     * (ModelDataTypeBackendDataGridMultiSelectRenderer) the field changes
     * forceRefreshToken itself when the relation model's name or cache keys change.
     * @remarks Pass a stable instance, memoized on what it depends on (e.g. a tenant
     *          and useTranslation's t). A model whose labels change, e.g. with the
     *          language, has to be a new instance. The loaded rows' cells render
     *          through the model they were loaded with: they render again in
     *          components-care's current language when it changes, but a text that
     *          model takes from the app, e.g. an enum label translated with
     *          useTranslation's t, keeps the language of the load until the next
     *          reload.
     */
    model: M;
    /**
     * Changing it reloads the rows through the model's index, as a search change does
     * (DataGridProps.forceRefreshToken): the search, filters and sort stay, and the
     * records selected then are listed first (see selected). Change it after the
     * records changed outside the field, and in the same render as a model for other
     * data (see model).
     */
    forceRefreshToken?: string;
    /**
     * The text that identifies a row to assistive technology, e.g. a person's
     * name: the row's checkbox is named after it ("Select Carol Jones") and a
     * control edited in a cell is named after it and its field
     * ("Active, Carol Jones").
     * Defaults to DataGridProps.getRowLabel's default: the text the first
     * visible text column shows.
     * @param record The row's record, as the model's index returned it
     * @return The label; an empty string names the checkbox "Select row" and
     *         leaves a control edited in a cell named after its field alone
     */
    getRowLabel?: (record: ModelRecord<M>) => string;
    /**
     * The field's label, shown above the grid as the legend of the field's fieldset, so
     * it also names the field (a group) for assistive technology. Without it the field
     * has no name: label it some other way.
     */
    label?: React.ReactNode;
    /**
     * Is the selection read-only? Then the grid shows it, but no row can be ticked or
     * unticked: the row checkboxes are disabled, a click on a row ticks nothing (the
     * grid's canSelectRow is not used), there is no select all checkbox
     * (enableSelectAll) and onChange is never called. The search, the filters, the
     * sorting and the scrolling still work, to read the selection.
     * @default false
     */
    readOnly?: boolean;
    /**
     * The ids of the selected records. The grid lists the records selected when it loads
     * (when it mounts, and after a search, a filter, a sort or forceRefreshToken changed)
     * first, ticked, and the others after them. A tick or an untick does not move a row:
     * an unticked record stays at the top until the grid loads again.
     */
    selected: string[];
    /**
     * Called when the user ticks or unticks a row or the select all checkbox (ticked, once
     * the records it selects are loaded). Not called in read-only mode (readOnly).
     * @param selected The ids of the selected records
     */
    onChange: (selected: string[]) => void;
    /**
     * Show the select all checkbox, in the grid's footer and in the header of its
     * selection column. Ticked, it selects every record matching the search and the
     * filters by its id: the grid loads the pages it hasn't loaded yet, one after another,
     * and then calls onChange with the ids of all of them (limitSelectAll bounds this).
     * Selected records that don't match are unselected. Unticked, it clears the
     * selection. Not shown in read-only mode (readOnly).
     * @default false
     */
    enableSelectAll?: boolean;
    /**
     * Make the select all checkbox (enableSelectAll) select only this many records (a
     * positive integer): the first ones matching the search and the filters, in the
     * grid's order (the records selected when it loaded first). While more records match,
     * the checkbox is labelled "First" and the limit instead of "All".
     * @default undefined (select all selects every matching record)
     */
    limitSelectAll?: number;
}
/**
 * Multi selection as a DataGrid over a model, with a checkbox per row: a fieldset with the
 * label as its legend, the number of selected rows ("Selected: 2", a polite status that
 * also describes the field) and the grid, which fills the rest of the field's height. It
 * needs a parent with a height. Theme name for styleOverrides:
 * `CcBackendDataGridMultiSelect` (slots root, label, status, grid).
 */
declare const BackendDataGridMultiSelect: <M extends ModelUnknown>(props: BackendDataGridMultiSelectProps<M>) => React.JSX.Element;
declare const _default: typeof BackendDataGridMultiSelect;
export default _default;
