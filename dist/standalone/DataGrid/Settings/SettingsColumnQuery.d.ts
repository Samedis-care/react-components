import React from "react";
/**
 * What a column puts on the grid's query: its sort and whether it filters
 */
export interface DataGridSettingsColumnQuery {
    /**
     * The column's sort: 1 ascending, -1 descending, 0 none
     */
    sort: -1 | 0 | 1;
    /**
     * The place of the column's sort among the grid's sorts, from 1 (the
     * highest priority), as loadData gets them. Ignored while sort is 0.
     */
    sortRank: number;
    /**
     * Does the column filter the list? (it has a filter with a value)
     */
    filtered: boolean;
}
export interface IDataGridSettingsColumnQueryProps extends DataGridSettingsColumnQuery {
    /**
     * The id of the marks: the column's "Visible" checkbox is described by
     * them
     */
    id: string;
}
declare const _default: React.MemoExoticComponent<(props: IDataGridSettingsColumnQueryProps) => React.JSX.Element | null>;
export default _default;
