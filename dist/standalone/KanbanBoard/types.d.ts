import type React from "react";
import type { SxProps, Theme } from "@mui/material";
/**
 * What every card needs: an id, unique on the board. The rest of the card is
 * the app's own data, which `renderCard` shows.
 */
export interface KanbanBoardCardData {
    /**
     * Identifies the card on the board: its React key, and how the board finds
     * the card again after it moved to another column (see KanbanBoard, focus).
     * Unique across all columns: React warns about a duplicate within a
     * column, and the board may then mix up the cards' state.
     */
    id: string;
}
/**
 * Add palette colors to KanbanBoardColor, as MUI's `ChipPropsColorOverrides`
 * adds them to a Chip's `color`: a theme with a custom palette color
 * (`palette.teal`, with a `main`) declares
 * `declare module "components-care" { interface KanbanBoardColorOverrides { teal: true } }`
 */
export interface KanbanBoardColorOverrides {
}
/**
 * The color of the edge of a column's cards: a palette color of the theme
 * (its `main`), or `"default"`, a neutral grey (`palette.grey[400]`). Custom
 * palette colors can be added through {@link KanbanBoardColorOverrides}.
 */
export type KanbanBoardColor = "default" | "primary" | "secondary" | "error" | "info" | "success" | "warning" | {
    [Key in keyof KanbanBoardColorOverrides]: KanbanBoardColorOverrides[Key] extends true ? Key : never;
}[keyof KanbanBoardColorOverrides];
/**
 * One column of the board: its title, its count and its cards
 */
export interface KanbanBoardColumnData<Card extends KanbanBoardCardData> {
    /**
     * Identifies the column: its React key, and the `columnId` the board passes
     * to `renderCard`, `onCardClick` and `getCardHref`. Unique on the board.
     */
    id: string;
    /**
     * The column's title, already translated. It is the text of the column's
     * heading and the name of its list of cards, so screen readers read it
     * with every card they enter the column with ("In progress, list, 2
     * items"). A long title wraps, and a word wider than the column breaks
     * where it has to, so the column keeps its width.
     */
    title: React.ReactNode;
    /**
     * The column's cards, top to bottom, each rendered by `renderCard`. Pass the
     * same card objects while they don't change (e.g. the records of a query):
     * a card renders again only when its object, its position or the board's
     * callbacks change (see KanbanBoard).
     */
    cards: Card[];
    /**
     * The number shown after the title, e.g. the column's total where it shows
     * only the first cards. Formatted in the user's locale ("1.234" in German);
     * screen readers read it as a count ("In progress, 2 items", translated).
     * `null`, and a number that is not finite (`NaN`), show no count.
     * @default the number of cards
     */
    count?: number | null;
    /**
     * The color of the edge on the left of the column's cards: a palette color
     * of the theme (`"primary"`, `"warning"`, …), so it follows the theme and
     * its dark mode. The column gets the class `CcKanbanBoard-color<Color>`
     * (`CcKanbanBoard-colorPrimary`), except for `"default"`. The color only
     * marks the cards of a column: what the column is, its title says.
     * @default "default", a neutral grey
     */
    color?: KanbanBoardColor;
    /**
     * Shown in the column while it has no cards, already translated. `null`
     * (and the other values React renders as nothing: `false`, `true`, `""`)
     * shows nothing, so the column is only its heading.
     * @default "No items" in the user's language
     */
    emptyText?: React.ReactNode;
}
/**
 * Where a card is, passed to `renderCard`, `onCardClick` and `getCardHref`
 */
export interface KanbanBoardCardContext {
    /**
     * The id of the card's column (KanbanBoardColumnData.id)
     */
    columnId: string;
    /**
     * The card's position in its column's `cards`, from 0
     */
    index: number;
}
/**
 * Theme style slots of KanbanBoard (`components.CcKanbanBoard.styleOverrides.<slot>`),
 * and the keys of its `classes` prop. No slot receives an `ownerState`: a
 * function override is called with the theme.
 * - `root`: the board, a `<div>` that also gets `className`, `sx`, `ref` and
 *   every other HTML attribute. From the theme's `sm` breakpoint up, it lays
 *   the columns out in a row and scrolls sideways where they don't fit;
 *   below `sm` it stacks them.
 * - `column`: a column, a `<div>` with the heading and the list. It has the
 *   class `CcKanbanBoard-color<Color>` for its `color` (not for `"default"`),
 *   which sets the custom property `--cc-kanban-board-card-color` that the
 *   cards' edge is drawn in: a `column` override can set it too.
 * - `columnHeader`: the column's heading (`columnHeadingComponent`, `<h2>`
 *   by default) with the title and the count
 * - `columnTitle`: the title, a `<span>` in the heading that names the list
 * - `columnCount`: the count, a `<span>` after the title
 * - `list`: the column's cards, a `<ul>` (`role="list"`). It scrolls when the
 *   board's height is bounded and the cards don't fit. Not rendered while the
 *   column has no cards.
 * - `card`: each card's `<li>`, the frame with the colored edge
 * - `cardContent`: the element in the frame that holds what `renderCard`
 *   renders: a MUI `CardActionArea` (a `<button>`, or an `<a>` with an
 *   href) when the card can be opened, a `<div>` otherwise
 * - `empty`: the text of a column without cards (`emptyText`), a `<div>`
 */
export type KanbanBoardClassKey = "root" | "column" | "columnHeader" | "columnTitle" | "columnCount" | "list" | "card" | "cardContent" | "empty";
/**
 * The HTML attributes of the board's root `<div>`, e.g. `aria-label` or `id`
 */
export type KanbanBoardHTMLProps = Omit<React.ComponentPropsWithoutRef<"div">, "children" | "color">;
/**
 * @remarks Every HTML attribute the board does not take itself is set on its
 *          root `<div>`, e.g. `id` or `aria-label`. A `ref` gets that `<div>`.
 */
export interface KanbanBoardProps<Card extends KanbanBoardCardData = KanbanBoardCardData> extends KanbanBoardHTMLProps {
    /**
     * The columns, left to right (stacked top to bottom on a phone), each with
     * its cards
     */
    columns: KanbanBoardColumnData<Card>[];
    /**
     * Renders what a card shows inside its frame: its title, a progress bar,
     * avatars, a counter. The board draws the frame, the colored edge and
     * the padding, and makes the card a button or a link (see `onCardClick`).
     *
     * A card that can be opened is one button or link, and its text is its
     * name, as with MUI's `CardActionArea`: render no buttons, links or form
     * fields in it, and give images and icons that carry meaning a text
     * alternative. Keep the title first, so screen readers start with it.
     *
     * Called while the card renders. Pass a stable function (`useCallback`):
     * a new one renders every card again.
     * @param card The card, an element of its column's `cards`
     * @param context Its column's id and its position in the column
     * @returns The card's content
     */
    renderCard: (card: Card, context: KanbanBoardCardContext) => React.ReactNode;
    /**
     * Called when a card is clicked, or activated with the keyboard (Enter or
     * Space on a button, Enter on a link): opens the card's record. With it,
     * every card is a button (`CardActionArea`), or a link where
     * `getCardHref` gives one. Without it and without hrefs, cards can't be
     * opened and take no focus. The latest function passed is called, so it
     * need not be stable.
     * @param card The card
     * @param context Its column's id and its position in the column
     * @param event The click; on a link, `event.preventDefault()` keeps the
     * browser from following the href (e.g. to navigate with the app's router
     * instead, on a plain left click)
     */
    onCardClick?: (card: Card, context: KanbanBoardCardContext, event: React.MouseEvent<HTMLElement>) => void;
    /**
     * Makes a card a link to its record: the href of each card, or `undefined`
     * (also `null` and `""`) for a card without one. A link opens in a new tab
     * with a middle click, and screen readers call it a link. It renders as
     * the `LinkComponent` of the theme's `MuiButtonBase` default props, a plain
     * `<a>` unless the theme sets one: a theme that routes MUI's links through
     * the app's router (MUI's routing guide sets a `LinkBehavior` there) does
     * so for the cards too. `onCardClick` is still called on a click.
     *
     * Called while the card renders: pass a stable function (`useCallback`),
     * as for `renderCard`.
     * @param card The card
     * @param context Its column's id and its position in the column
     * @returns The href, or undefined
     */
    getCardHref?: (card: Card, context: KanbanBoardCardContext) => string | null | undefined;
    /**
     * The element of each column's heading. `"h1"` to `"h6"` set the heading's
     * level: pick the one that fits the page's outline, e.g. `"h2"` for a board
     * right below the page's `<h1>`, `"h3"` for one in a section with an
     * `<h2>`. Screen reader users jump from column to column by the headings.
     * Any other element, e.g. `"div"`, makes the titles no headings. The look
     * does not depend on it (`columnHeader` slot).
     * @default "h2"
     */
    columnHeadingComponent?: React.ElementType;
    /**
     * CSS class to apply to the root
     */
    className?: string;
    /**
     * Additional class names per {@link KanbanBoardClassKey}, each added to
     * its slot's elements. As on MUI components, a `classes` prop replaces the
     * `classes` of the theme's `defaultProps` rather than adding to them. Pass
     * a stable object: a new one renders every card again.
     */
    classes?: Partial<Record<KanbanBoardClassKey, string>>;
    /**
     * System styles for the root, as on MUI components. They apply after the
     * board's own styles and the theme's `styleOverrides.root`. E.g.
     * `{ height: 600 }` bounds the board's height, so each column scrolls its
     * cards on its own (see KanbanBoard).
     */
    sx?: SxProps<Theme>;
}
