import React from "react";
import type { KanbanBoardCardData, KanbanBoardColumnData } from "./types";
export interface KanbanBoardColumnProps<Card extends KanbanBoardCardData> {
    /** The column */
    column: KanbanBoardColumnData<Card>;
}
/**
 * One column of a board: a heading with the title and the count, and the
 * cards as a list named by the title, or the empty text.
 *
 * A list whose cards can't be opened is focusable itself, so a keyboard user
 * can scroll it where the column's height is bounded: its cards take no focus
 * that would scroll it.
 */
declare const KanbanBoardColumn: <Card extends KanbanBoardCardData>(props: KanbanBoardColumnProps<Card>) => React.JSX.Element;
declare const _default: typeof KanbanBoardColumn;
export default _default;
