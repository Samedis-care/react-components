import React, { useContext } from "react";
import {
	MatrixCellContext,
	MatrixColumn,
	MatrixExtraRow,
	MatrixRangeSelection,
	MatrixRow,
	MatrixRowHeaderContext,
} from "./types";

export type MatrixGridClassKey =
	| "root"
	| "grid"
	| "corner"
	| "columnHeader"
	| "columnHeaderLabel"
	| "columnHeaderSubLabel"
	| "rowHeader"
	| "cell"
	| "addHint"
	| "addHintLabel"
	| "addHintIcon"
	| "addChip"
	| "addChipLabel"
	| "touchAddHint"
	| "extraRowHeader"
	| "extraCell"
	| "badge"
	| "extraCellAddHint";

export interface MatrixGridProps<TCell> {
	/**
	 * The columns, left to right. Their keys address the cells of every row.
	 */
	columns: MatrixColumn[];
	/**
	 * The rows, top to bottom
	 */
	rows: MatrixRow<TCell>[];
	/**
	 * Contents of the sticky top-left cell. It is the column header of the row
	 * headers' column, so it should say what they show (e.g. "Staff"). Without
	 * contents (undefined, null, a boolean or "") it is a plain cell.
	 */
	corner?: React.ReactNode;
	/**
	 * Renders the sticky first cell of a row. Everything the row header shows
	 * is the consumer's: a name, an avatar, its own action buttons.
	 */
	renderRowHeader: (
		row: MatrixRow<TCell>,
		context: MatrixRowHeaderContext,
	) => React.ReactNode;
	/**
	 * Renders the contents of one cell. Called for every row/column pair, with
	 * cell undefined where the row has no entry.
	 * @remarks Not called again while the pointer sweeps a range: the grid
	 * paints the selection itself, as the cell's background (behind the
	 * contents) and a frame around the range over the contents, which lets
	 * the pointer through to them.
	 */
	renderCell: (
		cell: TCell | undefined,
		context: MatrixCellContext<TCell>,
	) => React.ReactNode;
	/**
	 * Renders a column header's contents instead of label/subLabel
	 */
	renderColumnHeader?: (column: MatrixColumn) => React.ReactNode;
	/**
	 * Wraps the contents of every cell. Use it to make a cell a drop target
	 * without this component depending on a drag & drop library — the wrapper
	 * should fill the cell (width and height 100%) so it covers the same area.
	 * @remarks Give the wrapper no tabindex and no widget role (such as a drag
	 * library's role="button"): a press on it would be its own and start no
	 * range anywhere in the cell (see selectable).
	 */
	renderCellWrapper?: (
		node: React.ReactNode,
		context: MatrixCellContext<TCell>,
	) => React.ReactNode;
	/**
	 * Width of one column in px
	 * @remarks Two entries side by side in a cell (a MatrixCellTile split pair
	 * with splitDirection "row") are half of the column less 3.5px wide each:
	 * 24.5px at 56px, and narrower than the 24px a clickable target needs
	 * (WCAG 2.5.8 Target Size) below 55px. The labels of a MatrixCellTile that
	 * do not fit its entries are drawn smaller, down to 8px (see
	 * MatrixTileItem.label).
	 * @default 56
	 */
	columnWidth?: number;
	/**
	 * Height of one row in px
	 * @remarks Two entries stacked in a cell (a MatrixCellTile split pair with
	 * splitDirection "column") are half of the row less 3.5px high each:
	 * 25.5px at 58px, and lower than the 24px a clickable target needs (WCAG
	 * 2.5.8 Target Size) below 55px. The labels of a MatrixCellTile that do
	 * not fit its entries are drawn smaller, down to 8px (see
	 * MatrixTileItem.label).
	 * @default 58
	 */
	rowHeight?: number;
	/**
	 * Width of the sticky row header column in px. A cell that gets the
	 * keyboard focus under it is scrolled clear of it.
	 * @default 116
	 */
	rowHeaderWidth?: number;
	/**
	 * Height of the sticky column header row in px. A cell that gets the
	 * keyboard focus under it is scrolled clear of it.
	 * @default 42
	 */
	headerHeight?: number;
	/**
	 * Height of an extra row in px
	 * @default 48
	 */
	extraRowHeight?: number;
	/**
	 * Maximum height of the scroll container
	 * @default "70vh"
	 */
	maxHeight?: number | string;
	/**
	 * Ref to the scroll container, so a consumer can preserve the scroll
	 * position across data updates
	 */
	scrollRef?: React.RefObject<HTMLDivElement | null>;
	/**
	 * Key of the column to scroll to, with one column before it in view right
	 * of the sticky row header. A key that is not among the columns falls back
	 * to the default.
	 *
	 * The grid scrolls on mount, to every new target (a changed key, or a
	 * target after a render without one), and when the target moves or the
	 * sizes change. Columns rebuilt with the same keys or added behind the
	 * target leave the user's scroll alone, and so does setting the key that
	 * is already the target.
	 * @default the first column with the "current" variant
	 */
	scrollToColumn?: string;
	/**
	 * Let the user sweep a range of cells in one row (press, drag, release) and
	 * report it via onSelectRange. A plain click reports a single cell.
	 * @remarks Left button only. Letting go of the button away from the grid
	 * aborts the press: while the pointer is off the grid the range is not
	 * painted, and coming back with the button still held paints it again.
	 * Escape and another mouse button abort a held press too. The grid hears
	 * the release even where the cell's content stops its propagation; a
	 * press whose release never reaches the page is dropped, unreported, once
	 * the pointer moves onto the grid or one of its cells with no button down.
	 *
	 * A press on something interactive in a cell's contents is left to it and
	 * starts no range: a link, a button, a form field or its label, a summary,
	 * an element with a tabindex, a native drag source (draggable), editable
	 * text, an element with a widget role (button, checkbox, combobox, link,
	 * menuitem, option, radio, slider, switch, tab, textbox and the like), and
	 * anything inside one of these. Only the contents count: the grid also
	 * selects inside a draggable card, a dialog or an editing host.
	 */
	selectable?: boolean;
	/**
	 * Which cells a range may start on or run through
	 * @default cells the row has no entry for
	 * @remarks A cell can be selectable AND non-empty: a cell holding only
	 * entries that are none of the consumer's business still accepts a new one.
	 * It then offers "add" as occupiedAddAffordance says.
	 *
	 * A sweep stops at the first cell this rejects, so a reported range is
	 * always contiguous and always exactly what was highlighted.
	 */
	isCellSelectable?: (
		cell: TCell | undefined,
		context: MatrixCellContext<TCell>,
	) => boolean;
	/**
	 * Whether a cell renders anything at all — decides whether a selectable
	 * cell offers "add" with the hover hint over the whole cell (on a touch
	 * device: a "+" in its middle, at rest), or as occupiedAddAffordance says
	 * @default cells the row has an entry for
	 */
	isCellOccupied?: (
		cell: TCell | undefined,
		context: MatrixCellContext<TCell>,
	) => boolean;
	/**
	 * Called with the finished range: when the left button is let go over the
	 * grid after a sweep or a plain click, and when the add chip of an
	 * occupied cell is activated (one cell). A press let go of away from the
	 * grid reports nothing.
	 */
	onSelectRange?: (selection: MatrixRangeSelection) => void;
	/**
	 * What a press on a selectable cell does ("Add"): the text of the hover
	 * hint, and the start of the add chip's accessible name. The chip shows
	 * only an icon, so it is named by this, the row's label and the column's
	 * name ("Add, Alice Weber, Thursday, March 5, 2026"), and a screen reader
	 * user hears which cell each chip adds to (see MatrixRow.label and
	 * MatrixColumn.name).
	 *
	 * The hint shows it on one line where it fits whole, in a box 19px
	 * narrower than the column (37px at the default columnWidth of 56). Where
	 * it does not fit, the hint shows a "+" in its place, which shows it as
	 * its tooltip when the pointer rests on it; the label stays in the hint as
	 * its text.
	 * @remarks Pass a string where you can: the chip then shows its name as its
	 * tooltip too. A node (a <Trans> element) names the chip as well, but
	 * renders once more, hidden, in every chip, and the chip has no tooltip.
	 */
	addLabel?: React.ReactNode;
	/**
	 * How a cell that is selectable but already has contents offers "add".
	 *
	 * A blank cell shows the full-cell hint while hovered and starts a range on
	 * a press anywhere. On a touch device, where nothing hovers, it shows a "+"
	 * in its middle at rest instead, the same "+" as the aggregate rows' cells
	 * that report a click, and a tap anywhere on it still adds. A cell whose
	 * contents cover it cannot do that — an entry swallows the press — so it
	 * needs an affordance of its own:
	 *
	 * - chip: a 24x24px button in the bottom right corner, shown while the cell
	 *   is hovered or the chip has the keyboard focus, and reachable by
	 *   keyboard. While it shows, it lies over the bottom right of the last
	 *   entry, that entry's bottomRight corner included, and takes the clicks
	 *   there; the rest of every entry stays clickable.
	 * - overlay: the same dashed hint as on a blank cell, over the lower half of
	 *   the cell, catching the pointer there. One big target that reads exactly
	 *   like the blank-cell hint — at the price of the lower half of the entries
	 *   underneath, which it hides (it is opaque) and whose clicks it takes
	 *   (both of them, in a split pair) while the pointer is on the cell.
	 *   Escape hides it, as it does the blank-cell hint, until the pointer
	 *   moves to another cell, or leaves the cell and comes back.
	 *
	 * On a touch device the chip is used either way, and shown at rest: the
	 * overlay needs a hover to appear, so there it would leave such a cell with
	 * no way to add at all.
	 * @default "chip"
	 */
	occupiedAddAffordance?: "chip" | "overlay";
	/**
	 * Touch devices have no hover and no room for small buttons: when this is
	 * set, the whole row header becomes one tap target calling it (the consumer
	 * opens a menu listing what the header's buttons do on a desktop), and the
	 * hover hint on cells is turned off. Desktop is unaffected.
	 * @remarks The button is named by the row's label (MatrixRow.label) and
	 * described by "Opens the actions for this row." (in the current language)
	 * followed by everything the header renders. Without a label, what the
	 * header renders is the name, an avatar's initial and the like included,
	 * and that sentence alone is the description: give the rows a label. The
	 * button has no aria-haspopup, since what a tap opens (a menu, a dialog,
	 * the one action there is) is up to you.
	 */
	onRowHeaderActions?: (rowKey: string) => void;
	/**
	 * Aggregate rows: one badge per column, no cells
	 */
	extraRows?: MatrixExtraRow[];
	/**
	 * Where the extra rows go
	 * @default "bottom"
	 */
	extraRowsPosition?: "top" | "bottom";
	/**
	 * Accessible name of the grid. The scroll container is reachable by keyboard
	 * (it has to be — it scrolls further than one screen), and with a name it is
	 * announced as a region rather than as an unlabelled scrollable box.
	 */
	label?: string;
	/**
	 * CSS class to apply to root
	 */
	className?: string;
	/**
	 * Custom CSS classes
	 */
	classes?: Partial<Record<MatrixGridClassKey, string>>;
}

/**
 * Everything a part of the grid needs to know that is NOT one row.
 *
 * Deliberately not the props object itself: that one is rebuilt by
 * useCCThemeProps on every render, so putting it in a context would re-render
 * every cell whenever a single row changes. This is memoized on its members, so
 * a data update only re-renders the rows that actually changed.
 */
export interface MatrixGridConfig<TCell> {
	/** see MatrixGridProps.columns */
	columns: MatrixColumn[];
	/** see MatrixGridProps.renderRowHeader */
	renderRowHeader: MatrixGridProps<TCell>["renderRowHeader"];
	/** see MatrixGridProps.renderCell */
	renderCell: MatrixGridProps<TCell>["renderCell"];
	/** see MatrixGridProps.renderColumnHeader */
	renderColumnHeader?: MatrixGridProps<TCell>["renderColumnHeader"];
	/** see MatrixGridProps.renderCellWrapper */
	renderCellWrapper?: MatrixGridProps<TCell>["renderCellWrapper"];
	/** see MatrixGridProps.selectable */
	selectable: boolean;
	/** see MatrixGridProps.isCellSelectable — always resolved, never undefined */
	isCellSelectable: NonNullable<MatrixGridProps<TCell>["isCellSelectable"]>;
	/** see MatrixGridProps.isCellOccupied — always resolved, never undefined */
	isCellOccupied: NonNullable<MatrixGridProps<TCell>["isCellOccupied"]>;
	/** see MatrixGridProps.addLabel */
	addLabel?: React.ReactNode;
	/** see MatrixGridProps.occupiedAddAffordance */
	occupiedAddAffordance: "chip" | "overlay";
	/** see MatrixGridProps.onRowHeaderActions */
	onRowHeaderActions?: (rowKey: string) => void;
	/** see MatrixGridProps.classes */
	classes?: MatrixGridProps<TCell>["classes"];
	/**
	 * Touch device: no hover, so the row header becomes one tap target and a
	 * hint that would only ever appear on hover is shown outright instead.
	 */
	touch: boolean;
}

export const defaultIsCellSelectable = (cell: unknown): boolean =>
	cell === undefined;
export const defaultIsCellOccupied = (cell: unknown): boolean =>
	cell !== undefined;

/**
 * The record's own entry for a column key (a row's cell, an aggregate row's
 * badge), undefined without one. Column keys are the consumer's ids, so a key
 * named like an Object.prototype member ("constructor", "toString") is a plain
 * key: it must not find the inherited member.
 */
export const ownEntryOf = <T>(
	record: Record<string, T> | undefined,
	key: string,
): T | undefined =>
	record != null && Object.hasOwn(record, key) ? record[key] : undefined;

/**
 * May a range start on, or run through, this cell? The one implementation: the
 * store clamps and paints with it, and the cell decides with it whether to
 * listen for a press at all.
 */
export const isCellSelectableIn = <TCell>(
	config: MatrixGridConfig<TCell>,
	row: MatrixRow<TCell>,
	column: MatrixColumn,
	columnIndex: number,
): boolean =>
	config.selectable &&
	row.selectable !== false &&
	config.isCellSelectable(ownEntryOf(row.cells, column.key), {
		row,
		column,
		columnIndex,
	});

export const MatrixConfigContext = React.createContext<
	MatrixGridConfig<unknown> | undefined
>(undefined);

export const useMatrixConfig = <TCell>(): MatrixGridConfig<TCell> => {
	const ctx = useContext(MatrixConfigContext);
	if (!ctx) throw new Error("Matrix config context not set");
	// The context cannot be generic; the grid puts its own config in and every
	// consumer reads it back with the same TCell it was rendered for — which
	// type-checks on its own, the callbacks being contravariant in the cell.
	return ctx;
};
