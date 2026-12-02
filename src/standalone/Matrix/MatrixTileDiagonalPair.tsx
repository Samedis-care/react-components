import React, { useCallback, useMemo } from "react";
import { styled, Tooltip, useTheme } from "@mui/material";
import combineClassNames from "../../utils/combineClassNames";
import { cssVar, matrixClasses, matrixVars } from "./matrixClasses";
import { tileColors } from "./matrixTileDim";
import { useMatrixCellTileProps } from "./MatrixCellTileContext";
import { entryFocusRing } from "./matrixTints";
import MatrixTileCorners from "./MatrixTileCorners";
import MatrixTileStateText from "./MatrixTileStateText";
import useMatrixActivation from "./useMatrixActivation";
import sameTileItem from "./sameTileItem";
import { MatrixTileCorner, MatrixTileItem } from "./types";

export const MatrixTileDiagonalRoot = styled("div", {
	name: "CcMatrixCellTile",
	slot: "diagonal",
})(({ theme }) => ({
	position: "relative",
	width: "100%",
	height: "100%",
	borderRadius: theme.shape.borderRadius,
	overflow: "hidden",
	background: `linear-gradient(to bottom right, ${cssVar(
		matrixVars.tileBackgroundA,
	)} 0 49.5%, ${cssVar(matrixVars.tileBackgroundB)} 50.5% 100%)`,
	[`&.${matrixClasses.itemClickable}`]: {
		cursor: "pointer",
		"&:focus-visible": entryFocusRing(theme),
	},
	// Forced colors paint the fill in the canvas color and drop the gradient
	// that cuts it: a border keeps the pair apart from its neighbors, and a
	// line in the text color draws the cut. Only that line keeps its colors
	// (forced-color-adjust), so the labels still take the forced ones.
	"@media (forced-colors: active)": {
		boxSizing: "border-box",
		border: "1px solid CanvasText",
		"&::after": {
			content: '""',
			position: "absolute",
			inset: 0,
			pointerEvents: "none",
			forcedColorAdjust: "none",
			background:
				"linear-gradient(to bottom right, transparent calc(50% - 1px), CanvasText calc(50% - 1px) calc(50% + 1px), transparent calc(50% + 1px))",
		},
	},
}));

export const MatrixTileDiagonalLabel = styled("div", {
	name: "CcMatrixCellTile",
	slot: "diagonalLabel",
})({
	position: "absolute",
	fontWeight: 700,
	fontSize: 11,
	lineHeight: 1.2,
	[`&.${matrixClasses.diagonalLabelStart}`]: {
		top: 0,
		left: 3,
		color: cssVar(matrixVars.tileForegroundA),
	},
	[`&.${matrixClasses.diagonalLabelEnd}`]: {
		bottom: 0,
		right: 3,
		color: cssVar(matrixVars.tileForegroundB),
	},
});

/**
 * Gives the corner the first entry's text color, as a split entry's root gives
 * its corners theirs. The pair's root must not set it: a label whose entry has
 * no text color (a var() fill without textColor, see tileColors) inherits the
 * surrounding color, so the second label would take the first entry's. If the
 * first entry has none, its corner inherits the surrounding color, as its
 * label does. It draws no box, so the corner is still placed by the pair.
 */
const MatrixTileDiagonalCorners = styled("div")({
	display: "contents",
	color: cssVar(matrixVars.tileForegroundA),
});

/** The only corner a diagonal pair draws — the others would land on a label. */
const DIAGONAL_CORNERS: MatrixTileCorner[] = ["bottomLeft"];

export interface MatrixTileDiagonalPairProps {
	/**
	 * The entry drawn in the upper left half
	 */
	a: MatrixTileItem;
	/**
	 * The entry drawn in the lower right half
	 */
	b: MatrixTileItem;
}

/**
 * Two entries as one diagonally cut box: space-saving, but one click target and
 * one drag handle (MatrixCellTile passes it to renderItem as the first entry),
 * and of each entry only the label, the colors, the state (said after its
 * label) and the tooltip survive, plus the first entry's bottomLeft corner, in
 * that entry's text color (see MatrixCellTileProps.pairLayout).
 */
const MatrixTileDiagonalPair = (props: MatrixTileDiagonalPairProps) => {
	const { a, b } = props;
	const { onItemClick, classes } = useMatrixCellTileProps();
	const theme = useTheme();
	// the pair reports the first entry, items[0]
	const activate = useCallback(() => {
		onItemClick?.(0);
	}, [onItemClick]);
	// its role keeps a press from starting a range, see MatrixTileItem
	const activation = useMatrixActivation(onItemClick ? activate : undefined);
	// a dimmed half fades its fill, not its label, as a dimmed entry does
	const style = useMemo(() => {
		const colorsA = tileColors(theme, a.backgroundColor, a.textColor, a.dimmed);
		const colorsB = tileColors(theme, b.backgroundColor, b.textColor, b.dimmed);
		return {
			[matrixVars.tileBackgroundA]: colorsA.fill,
			[matrixVars.tileBackgroundB]: colorsB.fill,
			[matrixVars.tileForegroundA]: colorsA.label,
			[matrixVars.tileForegroundB]: colorsB.label,
		} as React.CSSProperties;
	}, [
		theme,
		a.dimmed,
		a.backgroundColor,
		a.textColor,
		b.dimmed,
		b.backgroundColor,
		b.textColor,
	]);
	const tooltip = [a.tooltip, b.tooltip].filter((e) => !!e).join(" / ");

	const pair = (
		<MatrixTileDiagonalRoot
			className={combineClassNames([
				classes?.diagonal,
				onItemClick && matrixClasses.itemClickable,
			])}
			style={style}
			{...activation}
		>
			<MatrixTileDiagonalLabel
				className={combineClassNames([
					classes?.diagonalLabel,
					matrixClasses.diagonalLabelStart,
					a.dimmed && matrixClasses.diagonalLabelDimmed,
				])}
			>
				{a.label}
				{(a.highlighted || a.dimmed) && (
					<MatrixTileStateText highlighted={a.highlighted} dimmed={a.dimmed} />
				)}
			</MatrixTileDiagonalLabel>
			<MatrixTileDiagonalLabel
				className={combineClassNames([
					classes?.diagonalLabel,
					matrixClasses.diagonalLabelEnd,
					b.dimmed && matrixClasses.diagonalLabelDimmed,
				])}
			>
				{b.label}
				{(b.highlighted || b.dimmed) && (
					<MatrixTileStateText highlighted={b.highlighted} dimmed={b.dimmed} />
				)}
			</MatrixTileDiagonalLabel>
			{/* only this corner: the other three would land on top of a label */}
			<MatrixTileDiagonalCorners>
				<MatrixTileCorners
					item={a}
					only={DIAGONAL_CORNERS}
					className={classes?.corner}
				/>
			</MatrixTileDiagonalCorners>
		</MatrixTileDiagonalRoot>
	);

	// describeChild: both tooltips describe the pair, named by both labels
	// (see MatrixTileItem)
	return tooltip ? (
		<Tooltip title={tooltip} enterDelay={400} describeChild>
			{pair}
		</Tooltip>
	) : (
		pair
	);
};

// Rendered again only when either entry draws something else, see MatrixTileItem
export default React.memo(
	MatrixTileDiagonalPair,
	(prev, next) => sameTileItem(prev.a, next.a) && sameTileItem(prev.b, next.b),
);
