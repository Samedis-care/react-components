import React from "react";
import { styled } from "@mui/material";
import combineClassNames from "../../utils/combineClassNames";
import { matrixClasses } from "./matrixClasses";
import { sameTileCorners } from "./sameTileItem";
import { MatrixTileCorner, MatrixTileItem } from "./types";

export const MatrixTileCornerRoot = styled("div", {
	name: "CcMatrixCellTile",
	slot: "corner",
})({
	position: "absolute",
	display: "flex",
	alignItems: "center",
	[`&.${matrixClasses.cornerTopLeft}`]: { top: 1, left: 1 },
	[`&.${matrixClasses.cornerTopRight}`]: { top: 1, right: 1 },
	[`&.${matrixClasses.cornerBottomLeft}`]: { bottom: 1, left: 1 },
	[`&.${matrixClasses.cornerBottomRight}`]: { bottom: 1, right: 1 },
});

const CORNER_CLASS: Record<MatrixTileCorner, string> = {
	topLeft: matrixClasses.cornerTopLeft,
	topRight: matrixClasses.cornerTopRight,
	bottomLeft: matrixClasses.cornerBottomLeft,
	bottomRight: matrixClasses.cornerBottomRight,
};

const ALL_CORNERS: MatrixTileCorner[] = [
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
const drawsCorner = (value: React.ReactNode): boolean =>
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
							CORNER_CLASS[corner],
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
