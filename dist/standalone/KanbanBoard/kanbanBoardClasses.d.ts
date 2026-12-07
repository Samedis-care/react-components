import type { CSSObject, Theme } from "@mui/material";
import type { KanbanBoardColor } from "./types";
/**
 * The custom property a column sets for its cards' edge: the column's color.
 * Its name must not end in "label" (emotion would drop it).
 */
export declare const CARD_COLOR_VAR = "--cc-kanban-board-card-color";
/**
 * The data attribute (`data-kanban-card-id`) of a card's button or link,
 * holding the card's id: the board finds a card by it after a render
 * re-created the card's element (see useFocusFollowsCard)
 */
export declare const CARD_ID_ATTRIBUTE = "data-kanban-card-id";
/**
 * The class of a column for its color, `CcKanbanBoard-color<Color>`
 * @param color The column's color
 * @returns The class, or undefined for the default color, which needs none
 */
export declare const columnColorClass: (color: KanbanBoardColor | undefined) => string | undefined;
/**
 * The rules of the column slot that set its cards' edge color: the neutral
 * default, and for each palette color the class `CcKanbanBoard-color<Color>`.
 * Read through `theme.vars` where the theme has CSS variables, so the colors
 * follow its color schemes.
 * @param theme The theme
 * @returns The rules
 */
export declare const columnColorRules: (theme: Theme) => CSSObject;
