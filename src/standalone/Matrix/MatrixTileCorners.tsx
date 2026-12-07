import React from "react";
import { styled } from "@mui/material";
import combineClassNames from "../../utils/combineClassNames";
import { matrixClasses } from "./matrixClasses";
import { sameTileCorners } from "./sameTileItem";
import { MatrixTileCorner, MatrixTileItem } from "./types";

/**
 * How far in from the entry's edges its corners are drawn, in px. The "+N"
 * marker lies as far in from the entry beneath it (MatrixTileOverflow).
 */
export const MATRIX_TILE_CORNER_INSET = 1;

const inset = MATRIX_TILE_CORNER_INSET;

export const MatrixTileCornerRoot = styled("div", {
	name: "CcMatrixCellTile",
	slot: "corner",
})({
	position: "absolute",
	display: "flex",
	alignItems: "center",
	[`&.${matrixClasses.cornerTopLeft}`]: { top: inset, left: inset },
	[`&.${matrixClasses.cornerTopRight}`]: { top: inset, right: inset },
	[`&.${matrixClasses.cornerBottomLeft}`]: { bottom: inset, left: inset },
	[`&.${matrixClasses.cornerBottomRight}`]: { bottom: inset, right: inset },
});

/** The state class of each corner, by which an entry finds it (useMatrixTileFit) */
export const MATRIX_TILE_CORNER_CLASS: Record<MatrixTileCorner, string> = {
	topLeft: matrixClasses.cornerTopLeft,
	topRight: matrixClasses.cornerTopRight,
	bottomLeft: matrixClasses.cornerBottomLeft,
	bottomRight: matrixClasses.cornerBottomRight,
};

/** The four corners, in the order they are drawn */
export const ALL_CORNERS: MatrixTileCorner[] = [
	"topLeft",
	"topRight",
	"bottomLeft",
	"bottomRight",
];

/**
 * Whether a corner value draws anything. 0 does, as it does as a label,
 * secondary label or placeholder. null, undefined, a boolean (`flag && <Icon />`)
 * and an empty string draw nothing, so they get no corner element either.
 * @param value The corner's adornment
 * @returns true if the corner is to be drawn
 */
export const drawsCorner = (value: React.ReactNode): boolean =>
	value != null && typeof value !== "boolean" && value !== "";

export interface MatrixTileCornersProps {
	/**
	 * The entry whose corners are drawn
	 */
	item: MatrixTileItem;
	/**
	 * Which corners to draw
	 * @default all four
	 */
	only?: MatrixTileCorner[];
	/**
	 * Custom class for every corner
	 */
	className?: string;
}

const MatrixTileCorners = (props: MatrixTileCornersProps) => {
	const { corners } = props.item;
	if (!corners) return null;
	return (
		<>
			{(props.only ?? ALL_CORNERS).map((corner) =>
				drawsCorner(corners[corner]) ? (
					<MatrixTileCornerRoot
						key={corner}
						className={combineClassNames([
							props.className,
							MATRIX_TILE_CORNER_CLASS[corner],
						])}
					>
						{corners[corner]}
					</MatrixTileCornerRoot>
				) : null,
			)}
		</>
	);
};

// Rendered again only when a corner changes: the entry around it is also
// rendered for its other fields, with a new item
export default React.memo(
	MatrixTileCorners,
	(prev, next) =>
		prev.only === next.only &&
		prev.className === next.className &&
		sameTileCorners(prev.item.corners, next.item.corners),
);
