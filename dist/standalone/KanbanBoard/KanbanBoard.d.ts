import React from "react";
import type { KanbanBoardCardData, KanbanBoardProps } from "./types";
/**
 * A Kanban board: columns side by side, each with a title, a count and its
 * records as cards. The app supplies the columns and renders what each card
 * shows; the board draws the columns and the cards' frames, with an edge on
 * each card in its column's color (a palette color of the theme), and opens a
 * card's record on a click (`onCardClick`, or a link with `getCardHref`).
 * Cards can't be dragged between columns: a change of column is the app's
 * (e.g. a button on the record), which passes the card in its new column.
 *
 * **Layout.** From the theme's `sm` breakpoint up, the columns share the
 * board's width equally in one row, down to 200px each; where more columns
 * don't fit, the board scrolls sideways and the page does not. Below `sm` (a
 * phone, or a window zoomed in) they are stacked, each as wide as the board,
 * so the page scrolls only down and nothing scrolls sideways at 320px. Long
 * titles wrap, and a word wider than its column or card breaks where it has
 * to.
 *
 * **Many cards.** A column is as tall as its cards and the page scrolls, as
 * with MUI's Card or Paper. Bound the board's height (`sx={{ height: … }}`,
 * or a flex parent that sizes it) to keep the board on the screen instead:
 * from `sm` up each column is then at most as tall as the board, and its list
 * scrolls below the column's heading. Stacked on a phone, the board scrolls
 * as a whole.
 *
 * **Keyboard and screen readers.** Each column's title is a heading
 * (`columnHeadingComponent`, `<h2>` by default), so screen reader users jump
 * from column to column, and its cards are a list named by the title, as in
 * MUI's List with a subheader: entering a column, a screen reader says which
 * one it is and how many cards it has ("In progress, list, 2 items"). A card
 * that can be opened is one button or link (MUI's `CardActionArea`), named by
 * its text, and Tab moves from card to card, column after column; Enter opens
 * it. The count is read as "In progress, 2 items" (translated). When a render
 * moves the focused card to another column, or takes it from the board, the
 * focus follows the card to its new place, or goes to the card that took its
 * place, instead of falling to the page. A column whose cards can't be opened
 * is focusable itself, so its list can be scrolled with the keyboard.
 *
 * **Performance.** A card renders again only when its card object, its
 * position, or `renderCard`, `getCardHref` or `classes` change: keep the card
 * objects while their data is the same, and pass stable functions
 * (`useCallback`). `onCardClick` need not be stable.
 *
 * Theme: `components.CcKanbanBoard.defaultProps` ({@link KanbanBoardProps}) and
 * `styleOverrides` per {@link KanbanBoardClassKey} slot. No `variants`: the
 * root gets none of the board's own props to match them against.
 *
 * @example
 * const columns = useMemo(() => phases.map((phase) => ({
 *   id: phase.id,
 *   title: t(phase.title),
 *   color: phase.color, // e.g. "primary"
 *   cards: projects.filter((project) => project.phase === phase.id),
 * })), [phases, projects, t]);
 * const renderCard = useCallback((project: Project) => (
 *   <>
 *     <Typography variant={"subtitle2"}>{project.name}</Typography>
 *     <Typography variant={"body2"}>{project.summary}</Typography>
 *   </>
 * ), []);
 * <KanbanBoard
 *   columns={columns}
 *   renderCard={renderCard}
 *   onCardClick={(project) => navigate(`/projects/${project.id}`)}
 * />
 */
declare const _default: <Card extends KanbanBoardCardData>(props: KanbanBoardProps<Card> & React.RefAttributes<HTMLDivElement>) => React.JSX.Element;
export default _default;
