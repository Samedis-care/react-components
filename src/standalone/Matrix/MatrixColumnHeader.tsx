import React, { useMemo } from "react";
import { CSSObject, styled } from "@mui/material";
import combineClassNames from "../../utils/combineClassNames";
import {
	columnVariantClass,
	cssVar,
	matrixClasses,
	matrixVars,
} from "./matrixClasses";
import { cellBorders, stickyColumnTintStyles } from "./matrixTints";
import { useMatrixConfig } from "./MatrixGridContext";
import { MatrixColumn } from "./types";

/** thickness of the bars that mark the current and the accent column, in px */
const MARK_THICKNESS = 3;

/**
 * A bar along the top or the bottom edge of a column header, inside its
 * divider lines, as the styles of the header's ::after. A border rather than a
 * box shadow or a background: forced-colors mode keeps borders, in the system
 * color given, and drops the other two.
 * @param edge The edge the bar lies on
 * @param color The bar's color
 * @param forcedColor The bar's system color in forced-colors mode
 * @returns The styles of the pseudo element
 */
const markBar = (
	edge: "top" | "bottom",
	color: string,
	forcedColor: string,
): CSSObject => {
	const border = edge === "top" ? "borderTop" : "borderBottom";
	return {
		content: '""',
		position: "absolute",
		left: 0,
		right: 0,
		[edge]: 0,
		[border]: `${MARK_THICKNESS}px solid ${color}`,
		pointerEvents: "none",
		"@media (forced-colors: active)": {
			[`${border}Color`]: forcedColor,
		},
	};
};

export const MatrixColumnHeaderRoot = styled("div", {
	name: "CcMatrixGrid",
	slot: "columnHeader",
})(({ theme }) => {
	return {
		position: "sticky",
		top: 0,
		zIndex: 2,
		height: cssVar(matrixVars.headerHeight),
		display: "flex",
		flexDirection: "column",
		alignItems: "center",
		justifyContent: "center",
		lineHeight: 1.1,
		...cellBorders(theme),
		...stickyColumnTintStyles(theme),
		// Not marked by their tint alone, which forced-colors mode drops too:
		// the current column has a bar on the top edge of its header, the
		// accent column one on the bottom edge, so the two also differ in shape.
		[`&.${matrixClasses.columnCurrent}::after`]: markBar(
			"top",
			cssVar(matrixVars.currentMarkColor),
			"Highlight",
		),
		[`&.${matrixClasses.columnAccent}::after`]: markBar(
			"bottom",
			cssVar(matrixVars.accentMarkColor),
			"CanvasText",
		),
	};
});

export const MatrixColumnHeaderLabel = styled("div", {
	name: "CcMatrixGrid",
	slot: "columnHeaderLabel",
})({
	fontWeight: 700,
	fontSize: "0.8rem",
	// warning.dark (light mode) and info.main, made readable on the header's
	// tint: see columnLabelColorVars
	[`.${matrixClasses.columnCurrent} > &`]: {
		color: cssVar(matrixVars.currentLabelColor),
	},
	[`.${matrixClasses.columnAccent} > &`]: {
		color: cssVar(matrixVars.accentLabelColor),
	},
});

export const MatrixColumnHeaderSubLabel = styled("div", {
	name: "CcMatrixGrid",
	slot: "columnHeaderSubLabel",
})(({ theme }) => ({
	fontSize: "0.62rem",
	textTransform: "uppercase",
	color: theme.palette.text.secondary,
}));

export interface MatrixColumnHeaderProps {
	/**
	 * The column this header stands for
	 */
	column: MatrixColumn;
	/**
	 * Ref to the header cell, set on the column the grid scrolls to
	 */
	innerRef?: React.Ref<HTMLDivElement>;
}

const MatrixColumnHeader = (props: MatrixColumnHeaderProps) => {
	const { column } = props;
	const { renderColumnHeader, classes } = useMatrixConfig<unknown>();
	const content = useMemo(
		() =>
			renderColumnHeader ? (
				renderColumnHeader(column)
			) : (
				<>
					<MatrixColumnHeaderLabel className={classes?.columnHeaderLabel}>
						{column.label}
					</MatrixColumnHeaderLabel>
					{column.subLabel != null && (
						<MatrixColumnHeaderSubLabel
							className={classes?.columnHeaderSubLabel}
						>
							{column.subLabel}
						</MatrixColumnHeaderSubLabel>
					)}
				</>
			),
		[
			renderColumnHeader,
			column,
			classes?.columnHeaderLabel,
			classes?.columnHeaderSubLabel,
		],
	);
	return (
		<MatrixColumnHeaderRoot
			ref={props.innerRef}
			role={"columnheader"}
			className={combineClassNames([
				classes?.columnHeader,
				columnVariantClass(column.variant),
			])}
		>
			{content}
		</MatrixColumnHeaderRoot>
	);
};

export default React.memo(MatrixColumnHeader);
