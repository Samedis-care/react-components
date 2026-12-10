import React, { useContext } from "react";
import { MatrixTileItem } from "./types";

export type MatrixCellTileClassKey =
	| "root"
	| "item"
	| "itemContent"
	| "highlight"
	| "diagonal"
	| "diagonalLabel"
	| "placeholder"
	| "corner"
	| "overflow";

/**
 * Props of MatrixCellTile
 * @typeParam TItem The type of the entries: MatrixTileItem, or an app's own
 * type that extends it, e.g. with the record an entry stands for. items,
 * onItemClick and renderItem share it, so the callbacks get the app's
 * entries back with their own fields, typed. MatrixCellTile infers it from
 * items; an empty array literal (`items={[]}`) infers `never`, so a handler
 * next to one names its parameter's type.
 */
export interface MatrixCellTileProps<
	TItem extends MatrixTileItem = MatrixTileItem,
> {
	/**
	 * The entries in this cell. At most the first two are drawn — a cell is too
	 * small for more, and a third entry would be unreadable.
	 *
	 * The entries after them are not lost: a "+N" marker in the tile's top
	 * right corner counts them. It lies over the topRight corner of the entry
	 * beneath it, whose label keeps clear of it as of a corner (see
	 * MatrixTileItem.corners). Pointing at it shows them in a tooltip (each
	 * by its label, in its colors, and its tooltip), screen readers read them
	 * with the cell, each with its state ("2 more: N, highlighted (Night
	 * shift), RD"), and it is ringed when one of them is highlighted. They
	 * cannot be clicked or dragged in the tile: to offer that, or to show them
	 * differently, collapse them yourself and pass at most two.
	 *
	 * An entry may carry fields of its own beyond MatrixTileItem's (see
	 * TItem): the tile ignores them, and hands onItemClick and renderItem the
	 * very objects passed here.
	 *
	 * Mapping the entries anew on every render is fine: an entry whose
	 * MatrixTileItem fields all stay the same is not drawn again. Each field
	 * is compared by value (Object.is), the corners corner by corner. A React
	 * element as a label, secondaryLabel or corner is a new value each time
	 * it is created, so an entry with one is drawn again with every new item;
	 * create such an element once per record (memoized with it) to spare
	 * that. onItemClick and renderItem get the objects passed in the latest
	 * render, also for an entry that was not drawn again.
	 */
	items: TItem[];
	/**
	 * How two entries share the cell: side by side (split) or as a diagonally
	 * cut single box (diagonal).
	 *
	 * The diagonal layout trades detail for space: the pair is ONE click target
	 * and one drag handle (onItemClick reports it, and renderItem wraps it, as
	 * the first entry). Of each entry it keeps the label, the colors (fill,
	 * textColor, dimmed), its state in words after its label (see highlighted
	 * and dimmed) and the tooltip (the pair's tooltip joins both with
	 * " / "); a highlighted entry rings the whole pair. In forced-colors mode
	 * the pair has a border and its cut is a line; a dimmed half is set apart
	 * only by what screen readers say. secondaryLabel, flow and every corner
	 * but the first entry's bottomLeft are dropped. Switching this in the
	 * theme therefore hides props a consumer supplied.
	 * @default "split"
	 */
	pairLayout?: "split" | "diagonal";
	/**
	 * Which way a split pair is stacked: "row" side by side, "column" one
	 * above the other. An entry of a "column" pair puts its secondaryLabel
	 * beside its label, whatever its flow says (see MatrixTileItem.flow).
	 * @remarks Each entry of a split pair is half of the tile less 3px in this
	 * direction (2px of padding on either side and 2px between the two), so
	 * clickable entries of at least 24x24px (WCAG 2.5.8 Target Size) need a
	 * tile of 54px or more in this direction. In a MatrixGrid the tile is 1px
	 * less than columnWidth and rowHeight (the cell's border).
	 *
	 * A label that does not fit its entry, or lies on one of its corners, is
	 * drawn smaller, down to 8px (see MatrixTileItem.label and
	 * MatrixTileItem.corners).
	 * @default "row"
	 */
	splitDirection?: "row" | "column";
	/**
	 * Rendered when there are no entries at all. Use it to say something about
	 * the cell itself (an absence, a closed day) — it sits on a muted panel.
	 * It and its panel are drawn for any value but null, undefined, a boolean
	 * and an empty string, so 0 shows, and `absent && <Icon />` leaves the
	 * tile of a day without an absence blank.
	 */
	placeholder?: React.ReactNode;
	/**
	 * Called with the clicked entry: the object passed in items in the latest
	 * render, with any fields of its own. In the diagonal layout the pair
	 * reports the first entry, since the halves are not separate targets.
	 */
	onItemClick?: (item: TItem) => void;
	/**
	 * Wraps every rendered entry, so each one can become a drag handle without
	 * this component knowing anything about drag & drop. A diagonal pair is one
	 * box, so it is wrapped once, with its first entry (see pairLayout). Called
	 * with the entry as passed in items, and the node to wrap.
	 * @remarks The wrapper must not clip the node (no overflow: hidden): a
	 * clickable entry draws its focus ring just outside itself.
	 */
	renderItem?: (item: TItem, node: React.ReactNode) => React.ReactNode;
	/**
	 * CSS class to apply to root
	 */
	className?: string;
	/**
	 * Custom CSS classes
	 */
	classes?: Partial<Record<MatrixCellTileClassKey, string>>;
}

/**
 * What an entry needs from its tile: the click handler and the classes, and
 * nothing else.
 *
 * Deliberately not the whole props object — it carries `items`, which a
 * consumer typically maps fresh on every render, so a context holding it would
 * change identity every time and re-render every entry, which is the opposite
 * of the point. The entries get their items as props, and skip a render while
 * their fields stay the same (sameTileItem).
 */
export interface MatrixCellTileContextValue {
	/**
	 * Reports a click on the entry at this index of MatrixCellTileProps.items
	 * to its onItemClick, with the object passed there in the tile's latest
	 * render. Undefined without onItemClick: the entries are then not
	 * clickable.
	 *
	 * An index, not the entry's item: an entry whose fields stayed the same
	 * was not rendered again and still holds the object it was drawn with,
	 * whose own fields (the app's record) may be outdated.
	 */
	onItemClick?: (index: number) => void;
	/** see MatrixCellTileProps.classes */
	classes?: MatrixCellTileProps["classes"];
}

export const MatrixCellTilePropsContext = React.createContext<
	MatrixCellTileContextValue | undefined
>(undefined);

export const useMatrixCellTileProps = (): MatrixCellTileContextValue => {
	const ctx = useContext(MatrixCellTilePropsContext);
	if (!ctx) throw new Error("Matrix cell tile props context not set");
	return ctx;
};
