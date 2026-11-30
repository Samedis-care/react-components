import React, { ChangeEvent } from "react";
import { IDataGridColumnProps } from "../DataGrid";
import { DataGridSettingsColumnQuery } from "./SettingsColumnQuery";
export interface IDataGridSettingsDialogProps extends IDataGridColumnProps {
    /**
     * Callback to close settings pop-over
     */
    closeGridSettings: () => void;
    /**
     * Event to toggle column locked state
     * @param evt The change event
     */
    toggleColumnLock: (evt: ChangeEvent<HTMLInputElement>) => void;
    /**
     * Event to toggle column hidden state
     * @param evt The change event
     */
    toggleColumnVisibility: (evt: ChangeEvent<HTMLInputElement>) => void;
    /**
     * Is the column pinned? (field -> pinned)
     */
    columnPinned: Record<string, boolean>;
    /**
     * Is the column hidden? (field -> hidden)
     */
    columnHidden: Record<string, boolean>;
    /**
     * What each column that sorts or filters the list puts on the query,
     * hidden or not (field -> query). A column missing here neither sorts nor
     * filters.
     */
    columnQuery: Record<string, DataGridSettingsColumnQuery>;
}
declare const _default: React.MemoExoticComponent<(props: IDataGridSettingsDialogProps) => React.JSX.Element>;
export default _default;
