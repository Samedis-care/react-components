import { MatrixColumnVariant } from "./types";

/**
 * State classes and CSS custom properties of the matrix components.
 *
 * The components toggle these classes instead of passing an ownerState into
 * styled(): the style functions then depend on the theme alone, so emotion
 * serializes them once per theme rather than once per cell per render, and the
 * props a memoized cell has to compare stay stable strings.
 *
 * The dynamic measurements travel the same way, as custom properties set once
 * on the grid root and read by the slot styles.
 */
export const matrixClasses = {
	/** column variant "muted" */
	columnMuted: "CcMatrixGrid-columnMuted",
	/** column variant "current" */
	columnCurrent: "CcMatrixGrid-columnCurrent",
	/** column variant "accent" */
	columnAccent: "CcMatrixGrid-columnAccent",
	/** the add hint covers the lower half of a cell that has contents, opaque */
	addHintHalf: "CcMatrixGrid-addHintHalf",
	/** cell is part of the range the pointer is sweeping */
	cellSelected: "CcMatrixGrid-cellSelected",
	/** the first cell of that range (its inline start): framed on that side */
	cellRangeStart: "CcMatrixGrid-cellRangeStart",
	/** the last cell of that range (its inline end): framed on that side */
	cellRangeEnd: "CcMatrixGrid-cellRangeEnd",
	/** a range may start on (or run through) this cell */
	cellSelectable: "CcMatrixGrid-cellSelectable",

	/** the row header is one tap target (touch mode) */
	rowHeaderButton: "CcMatrixGrid-rowHeaderButton",
	/** an extra row cell that reports clicks */
	extraCellClickable: "CcMatrixGrid-extraCellClickable",
	/** touch device: hints that rely on hover are shown outright */
	touch: "CcMatrixGrid-touch",
	/** tile entry rendered de-emphasized */
	itemDimmed: "CcMatrixCellTile-itemDimmed",
	/** tile entry reports clicks */
	itemClickable: "CcMatrixCellTile-itemClickable",
	/** two entries stack instead of standing side by side */
	directionColumn: "CcMatrixCellTile-directionColumn",
	/** label and secondary label sit next to each other, not above each other */
	flowHorizontal: "CcMatrixCellTile-flowHorizontal",
	/** first label of a diagonal pair (top left) */
	diagonalLabelStart: "CcMatrixCellTile-diagonalLabelStart",
	/** second label of a diagonal pair (bottom right) */
	diagonalLabelEnd: "CcMatrixCellTile-diagonalLabelEnd",
	/** a diagonal half whose entry is dimmed */
	diagonalLabelDimmed: "CcMatrixCellTile-diagonalLabelDimmed",
	/** one of the entries the "+N" marker stands for is highlighted */
	overflowHighlighted: "CcMatrixCellTile-overflowHighlighted",
	cornerTopLeft: "CcMatrixCellTile-cornerTopLeft",
	cornerTopRight: "CcMatrixCellTile-cornerTopRight",
	cornerBottomLeft: "CcMatrixCellTile-cornerBottomLeft",
	cornerBottomRight: "CcMatrixCellTile-cornerBottomRight",
} as const;

export const matrixVars = {
	rowHeight: "--cc-matrix-row-height",
	headerHeight: "--cc-matrix-header-height",
	extraRowHeight: "--cc-matrix-extra-row-height",
	maxHeight: "--cc-matrix-max-height",
	// The names must not end in "label": emotion reads "label:<value>;" in a
	// style as the class name label, and drops the declaration.
	/** label color of the "current" column header, readable on its tint */
	currentLabelColor: "--cc-matrix-current-label-color",
	/** label color of the "accent" column header, readable on its tint */
	accentLabelColor: "--cc-matrix-accent-label-color",
	/** color of the bar on the top edge of the "current" column header */
	currentMarkColor: "--cc-matrix-current-mark-color",
	/** color of the bar on the bottom edge of the "accent" column header */
	accentMarkColor: "--cc-matrix-accent-mark-color",
	/** color of the frame around the range the pointer is sweeping */
	selectionColor: "--cc-matrix-selection-color",
	tileBackground: "--cc-matrix-tile-bg",
	tileForeground: "--cc-matrix-tile-fg",
	tileBackgroundA: "--cc-matrix-tile-bg-a",
	tileBackgroundB: "--cc-matrix-tile-bg-b",
	tileForegroundA: "--cc-matrix-tile-fg-a",
	tileForegroundB: "--cc-matrix-tile-fg-b",
	tileFontSize: "--cc-matrix-tile-font-size",
	tileSecondaryFontSize: "--cc-matrix-tile-secondary-font-size",
	/** the scale an entry's content is drawn at to fit the entry; unset: 1 */
	tileFit: "--cc-matrix-tile-fit",
	/**
	 * how far an entry's content is moved off the middle to keep clear of its
	 * corners, as a translate ("-9px 0px"); unset: not moved
	 */
	tileShift: "--cc-matrix-tile-shift",
	/**
	 * fill of an aggregate row's badges: warning.main, darkened (behind dark
	 * text: lightened) until the badge's text has 4.5:1 on it; set on each
	 * aggregate row
	 */
	badgeBackground: "--cc-matrix-badge-bg",
} as const;

/** `var(--x)`, for use inside a styled() slot. */
export const cssVar = (name: string): string => `var(${name})`;

/** The state class of a column variant, or false for "normal". */
export const columnVariantClass = (
	variant: MatrixColumnVariant | undefined,
): string | false => {
	switch (variant) {
		case "muted":
			return matrixClasses.columnMuted;
		case "current":
			return matrixClasses.columnCurrent;
		case "accent":
			return matrixClasses.columnAccent;
		default:
			return false;
	}
};
