import { SetStateAction } from "react";
import { DataGridCustomDataActionButton, DataGridCustomDataType, DataGridFilterParameters, DataGridQuery, DataGridRowData, DataGridRowUpdate, DataGridSortSetting, IDataGridCallbacks, IDataGridColumnsState, IDataGridFieldFilter, IDataGridState } from "./DataGrid";
/**
 * Splits the column state into the sorts and the column filters loadData gets
 * @param columnsState The column state
 * @returns The sorts, by priority (sortOrder), and the column filters (field
 *          -> filter) whose first condition has a value1
 * @remarks The filters are normalized like for the reload trigger
 *          (normalizeFilterDef): a filter chain ends before its first
 *          condition without a value1, so every page of a list is loaded with
 *          the same query
 */
export declare const dataGridPrepareFiltersAndSorts: (columnsState: IDataGridColumnsState) => [DataGridSortSetting[], IDataGridFieldFilter];
/**
 * The filter the grid shows, as loadData gets it
 * @param state The grid state (its search and custom data)
 * @param columnsState The column state (its filters)
 * @param getAdditionalFilters The grid's getAdditionalFilters
 * @remarks Without getAdditionalFilters, the custom data are the additional filters
 */
export declare const dataGridGetFilterParameters: (state: Pick<IDataGridState, "search" | "customData">, columnsState: IDataGridColumnsState, getAdditionalFilters: IDataGridCallbacks["getAdditionalFilters"]) => DataGridFilterParameters;
/**
 * The query the grid shows, as loadData gets it (without the paging)
 * @param state The grid state (its search and custom data)
 * @param columnsState The column state (its filters and sorts)
 * @param getAdditionalFilters The grid's getAdditionalFilters
 * @see dataGridGetFilterParameters
 */
export declare const dataGridGetQuery: (state: Pick<IDataGridState, "search" | "customData">, columnsState: IDataGridColumnsState, getAdditionalFilters: IDataGridCallbacks["getAdditionalFilters"]) => DataGridQuery;
export interface DataGridFirstRows {
    /**
     * The first selectable rows, in the grid's order, at most the limit, each
     * id once
     */
    rows: DataGridRowData[];
    /**
     * The rows of the pages which were loaded for them (row index -> row), in
     * the grid's rows format
     */
    loadedRows: Record<number, DataGridRowData>;
}
/**
 * The first rows the query matches which can be selected, as the limited
 * select all selects them (DataGridProps.limitSelectAll)
 * @param loadData The grid's loadData, loads the pages the grid hasn't loaded
 * @param query The query the grid shows
 * @param rowsPerPage The grid's page size
 * @param rows The rows the grid has loaded (row index -> row)
 * @param limit How many rows to return at most
 * @param canSelectRow The grid's canSelectRow: the rows it refuses are skipped
 * @param signal Ends the load, passed on to loadData: once it aborted, no
 *               further page is requested
 * @returns The rows and the pages loaded for them, rejects if loadData
 *          rejects, or with the signal's reason (an AbortError) where the
 *          load would request a page after the abort
 * @remarks Loads one page after the other, until the limit is reached or a
 *          page with less than rowsPerPage rows (the last one) was read.
 *          A row whose id it has read already is skipped: a record added in
 *          front between two page loads shifts the rows back, so the next
 *          page repeats the last row of the page before. A page with nothing
 *          but such rows ends the load too (a backend which ignores the page)
 */
export declare const dataGridLoadFirstRows: (loadData: IDataGridCallbacks["loadData"], query: DataGridQuery, rowsPerPage: number, rows: Record<number, DataGridRowData>, limit: number, canSelectRow: IDataGridCallbacks["canSelectRow"], signal?: AbortSignal) => Promise<DataGridFirstRows>;
/**
 * Is a custom data action button disabled?
 * @param button The button
 * @param numSelected The amount of selected rows (0 none, 1 one, 2 multiple)
 * @param selectAll Is everything selected (the selection inverted)?
 */
export declare const dataGridIsCustomDataActionDisabled: (button: DataGridCustomDataActionButton, numSelected: 0 | 1 | 2, selectAll: boolean) => boolean;
/**
 * Applies a manual row update to the grid state
 * @param state The current grid state
 * @param id The ID of the row to update
 * @param update The changed fields, or a function which gets the current row
 *               data and returns the changed fields
 * @returns The new grid state, or the passed state if the row isn't loaded
 * @remarks The row ID can't be changed
 */
export declare const dataGridApplyRowUpdate: (state: IDataGridState, id: string, update: DataGridRowUpdate) => IDataGridState;
/**
 * Sets the custom data in the grid's state: what the filter bar's
 * setCustomData, the filter panel's and DataGridDispatch.setCustomData do
 * @param state The grid state
 * @param update The new custom data, or a function which gets the current
 *        custom data and returns the new
 * @returns The grid state with the new custom data
 */
export declare const dataGridApplyCustomData: (state: IDataGridState, update: SetStateAction<DataGridCustomDataType>) => IDataGridState;
