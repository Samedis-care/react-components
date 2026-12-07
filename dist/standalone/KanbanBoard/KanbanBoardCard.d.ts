import React from "react";
import type { KanbanBoardCardData } from "./types";
export interface KanbanBoardCardProps<Card extends KanbanBoardCardData> {
    /** The card, an element of its column's cards */
    card: Card;
    /** The id of the card's column */
    columnId: string;
    /** The card's position in its column */
    index: number;
}
/**
 * One card of a board: the frame with its column's colored edge, and in it
 * what the board's renderCard renders, as a button or link when the card can
 * be opened.
 *
 * Its props are the card and two primitives, so React.memo keeps it from
 * rendering again while the card object, its position and the board's config
 * stay the same, also when its column object is a new one.
 */
declare const KanbanBoardCard: <Card extends KanbanBoardCardData>(props: KanbanBoardCardProps<Card>) => React.JSX.Element;
declare const _default: typeof KanbanBoardCard;
export default _default;
