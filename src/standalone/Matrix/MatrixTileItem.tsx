import React, { useCallback, useMemo, useRef } from "react";
import { styled, Tooltip, useTheme } from "@mui/material";
import combineClassNames from "../../utils/combineClassNames";
import drawsNode from "./drawsNode";
import { cssVar, matrixClasses, matrixVars } from "./matrixClasses";
import { tileColors } from "./matrixTileDim";
import { useMatrixCellTileProps } from "./MatrixCellTileContext";
import { entryFocusRing } from "./matrixTints";
import MatrixTileCorners from "./MatrixTileCorners";
import MatrixTileFlowArrow from "./MatrixTileFlowArrow";
import MatrixTileStateText from "./MatrixTileStateText";
import useMatrixActivation from "./useMatrixActivation";
import useMatrixTileFit from "./useMatrixTileFit";
import sameTileItem from "./sameTileItem";
import { MatrixTileItem as MatrixTileItemData } from "./types";

export const MatrixTileItemRoot = styled("div", {
	name: "CcMatrixCellTile",
	slot: "item",
})(({ theme }) => ({
	position: "relative",
	width: "100%",
	height: "100%",
	minWidth: 0,
	minHeight: 0,
	display: "flex",
	alignItems: "center",
	justifyContent: "center",
	overflow: "hidden",
	borderRadius: theme.shape.borderRadius,
	backgroundColor: cssVar(matrixVars.tileBackground),
	color: cssVar(matrixVars.tileForeground),
	// a dimmed entry fades its fill only (tileColors): opacity on the entry
	// would fade its label, its corners and its focus ring with it
	[`&.${matrixClasses.itemClickable}`]: {
		cursor: "pointer",
		"&:focus-visible": entryFocusRing(theme),
	},
	// Forced colors paint every fill in the canvas color: a border keeps the
	// entries apart, dashed where the fade would have set one apart
	"@media (forced-colors: active)": {
		boxSizing: "border-box",
		border: "1px solid CanvasText",
		[`&.${matrixClasses.itemDimmed}`]: { borderStyle: "dashed" },
	},
}));

export const MatrixTileItemContent = styled("div", {
	name: "CcMatrixCellTile",
	slot: "itemContent",
})({
	display: "flex",
	flexDirection: "column",
	alignItems: "center",
	justifyContent: "center",
	fontWeight: 700,
	lineHeight: 1,
	// Its natural size, never shrunk to the entry's: the entry measures it,
	// and content that does not fit, or lies on a corner, is scaled down and
	// moved off the middle (useMatrixTileFit). A scale and a translate, not a
	// smaller font or a margin, so the layout and the measurement stay put.
	flexShrink: 0,
	scale: `var(${matrixVars.tileFit}, none)`,
	translate: `var(${matrixVars.tileShift}, none)`,
	fontSize: cssVar(matrixVars.tileFontSize),
	[`&.${matrixClasses.flowHorizontal}`]: {
		flexDirection: "row",
		gap: 2,
	},
	"& > .CcMatrixCellTile-secondaryLabel": {
		fontSize: cssVar(matrixVars.tileSecondaryFontSize),
	},
});

/**
 * Font size for a short code: the shorter it is, the bigger it can be. Only a
 * plain string or a number can be measured this way — a number counts as the
 * digits React writes for it, so 1234 is sized like "1234". Any other
 * ReactNode keeps the default. Where the entry has less room than that size
 * needs, it draws its content smaller still (useMatrixTileFit).
 * @param label The label to size
 * @returns The font size in px: 14 up to two characters, 12 for three, 10
 * for more
 */
export const labelFontSize = (label: React.ReactNode): number => {
	const text =
		typeof label === "number" || typeof label === "bigint"
			? String(label)
			: label;
	if (typeof text !== "string") return 14;
	return text.length <= 2 ? 14 : text.length === 3 ? 12 : 10;
};

/**
 * The smallest font size, in px, an entry's content is scaled down to so it
 * fits its entry (useMatrixTileFit). Content that does not fit at it is cut.
 */
const MATRIX_TILE_MIN_FONT_SIZE = 8;

export interface MatrixTileItemProps {
	/**
	 * The entry to draw
	 */
	item: MatrixTileItemData;
	/**
	 * The entry's index in MatrixCellTileProps.items, which a click reports
	 * (see MatrixCellTileContextValue.onItemClick)
	 */
	index: number;
	/**
	 * The entry is one of a split pair stacked one above the other
	 * (MatrixCellTileProps.splitDirection "column"): half the row high, too
	 * low for the vertical flow, so the secondary label goes beside the label
	 */
	stacked?: boolean;
	/**
	 * The tile's "+N" marker, when it lies in this entry's top right corner
	 * (the entry at the tile's top right), else null or undefined: the
	 * entry's content keeps clear of it as of a corner
	 */
	marker?: HTMLElement | null;
}

const MatrixTileItem = (props: MatrixTileItemProps) => {
	const { item, index, stacked, marker = null } = props;
	const { onItemClick, classes } = useMatrixCellTileProps();
	const theme = useTheme();
	const activate = useCallback(() => {
		onItemClick?.(index);
	}, [onItemClick, index]);
	// An entry one can click has to be one a keyboard can reach too. The name
	// comes from the label it renders, with the arrow and the state in words
	// (visually hidden); the tooltip is its description. Its
	// role is also what keeps a press on it from starting a range in the grid
	// below (the cell skips presses inside [role=button]), so the press still
	// reaches the consumer's renderItem and renderCellWrapper wrappers.
	const activation = useMatrixActivation(onItemClick ? activate : undefined);
	const horizontal = stacked || (item.flow ?? "vertical") === "horizontal";
	// no arrow pointing at nothing: `isAssigned && target` gives false
	const hasSecondaryLabel = drawsNode(item.secondaryLabel);
	const fontSize = labelFontSize(item.label);
	// never above the primary label: the arrow points AT this, it is not the
	// headline (see MatrixTileItem.secondaryLabel)
	const secondaryFontSize = Math.min(
		fontSize,
		labelFontSize(item.secondaryLabel),
	);
	const rootRef = useRef<HTMLDivElement>(null);
	const contentRef = useRef<HTMLDivElement>(null);
	useMatrixTileFit(
		rootRef,
		contentRef,
		MATRIX_TILE_MIN_FONT_SIZE /
			(hasSecondaryLabel ? secondaryFontSize : fontSize),
		item.corners,
		marker,
	);
	const style = useMemo(() => {
		const colors = tileColors(
			theme,
			item.backgroundColor,
			item.textColor,
			item.dimmed,
		);
		return {
			[matrixVars.tileBackground]: colors.fill,
			[matrixVars.tileForeground]: colors.label,
			[matrixVars.tileFontSize]: `${fontSize}px`,
			[matrixVars.tileSecondaryFontSize]: `${secondaryFontSize}px`,
		} as React.CSSProperties;
	}, [
		theme,
		item.backgroundColor,
		item.textColor,
		item.dimmed,
		fontSize,
		secondaryFontSize,
	]);

	const entry = (
		<MatrixTileItemRoot
			ref={rootRef}
			className={combineClassNames([
				classes?.item,
				item.dimmed && matrixClasses.itemDimmed,
				onItemClick && matrixClasses.itemClickable,
			])}
			style={style}
			{...activation}
		>
			<MatrixTileItemContent
				ref={contentRef}
				className={combineClassNames([
					classes?.itemContent,
					horizontal && matrixClasses.flowHorizontal,
				])}
			>
				<span>{item.label}</span>
				{hasSecondaryLabel && (
					<>
						<MatrixTileFlowArrow horizontal={horizontal} />
						<span className={"CcMatrixCellTile-secondaryLabel"}>
							{item.secondaryLabel}
						</span>
					</>
				)}
				{(item.highlighted || item.dimmed) && (
					<MatrixTileStateText
						highlighted={item.highlighted}
						dimmed={item.dimmed}
					/>
				)}
			</MatrixTileItemContent>
			<MatrixTileCorners item={item} className={classes?.corner} />
		</MatrixTileItemRoot>
	);

	// No tooltip, no Tooltip: one per cell entry adds up over a whole grid.
	// describeChild: the tooltip describes the entry instead of naming it, so
	// the label stays the name, and a read-only entry (a div without a role)
	// gets no aria-label, which a role-less element cannot carry.
	return item.tooltip ? (
		<Tooltip title={item.tooltip} enterDelay={400} describeChild>
			{entry}
		</Tooltip>
	) : (
		entry
	);
};

// Rendered again only when the entry draws something else: an app that maps
// its items anew on every render passes equal entries in new objects
export default React.memo(
	MatrixTileItem,
	(prev, next) =>
		prev.index === next.index &&
		prev.stacked === next.stacked &&
		(prev.marker ?? null) === (next.marker ?? null) &&
		sameTileItem(prev.item, next.item),
);
