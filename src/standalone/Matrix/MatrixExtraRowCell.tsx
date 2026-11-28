import React, { useCallback, useEffect, useId, useRef } from "react";
import { styled, Theme } from "@mui/material";
import { Add } from "@mui/icons-material";
import combineClassNames from "../../utils/combineClassNames";
import readableFill from "../../utils/internal/readableFill";
import {
	columnVariantClass,
	cssVar,
	matrixClasses,
	matrixVars,
} from "./matrixClasses";
import { cellBorders, columnTintStyles } from "./matrixTints";
import { ownEntryOf, useMatrixConfig } from "./MatrixGridContext";
import MatrixContents from "./MatrixContents";
import useMatrixActivation from "./useMatrixActivation";
import { columnNameOf, extraRowNameOf, isNamePart } from "./matrixNames";
import { MatrixColumn, MatrixExtraRow } from "./types";

export const MatrixExtraCellRoot = styled("div", {
	name: "CcMatrixGrid",
	slot: "extraCell",
})(({ theme }) => ({
	height: cssVar(matrixVars.extraRowHeight),
	display: "flex",
	alignItems: "center",
	justifyContent: "center",
	...cellBorders(theme),
	...columnTintStyles(theme),
	[`&.${matrixClasses.extraCellClickable}`]: {
		cursor: "pointer",
		"&:hover": { backgroundColor: theme.palette.action.hover },
		// The "+" says what a click does, and on keyboard focus what Enter
		// does: the focus ring alone does not.
		"&:hover .MuiSvgIcon-root, &:focus-visible .MuiSvgIcon-root": {
			opacity: 1,
		},
		// No hover on a touch device, so the hint has to be there from the
		// start: without it the cell is an empty button.
		[`&.${matrixClasses.touch} .MuiSvgIcon-root`]: { opacity: 1 },
		"&:focus-visible": {
			outline: `2px solid ${theme.palette.primary.main}`,
			outlineOffset: -2,
		},
	},
}));

/**
 * The fill of the badges, as the custom property the badge reads:
 * palette.warning.main, darkened (behind dark text: lightened) just enough
 * that the badge's text reaches 4.5:1 on it. The badge's text is 0.72rem,
 * normal-size text, and MUI picks warning.contrastText against 3:1 only.
 * @param theme The theme
 * @returns The custom property and its value
 * @remarks Set on the aggregate row rather than in the badge's style: the
 * search for the fill would otherwise run in the style of every badge, up to
 * one per column.
 */
export const badgeColorVars = (theme: Theme) => ({
	[matrixVars.badgeBackground]: readableFill(
		theme.palette.warning.main,
		theme.palette.warning.contrastText,
	),
});

export const MatrixBadge = styled("div", {
	name: "CcMatrixGrid",
	slot: "badge",
})(({ theme }) => ({
	minWidth: 22,
	height: 22,
	padding: theme.spacing(0, 0.5),
	borderRadius: 11,
	// see badgeColorVars
	backgroundColor: cssVar(matrixVars.badgeBackground),
	color: theme.palette.warning.contrastText,
	fontSize: "0.72rem",
	fontWeight: 700,
	display: "flex",
	alignItems: "center",
	justifyContent: "center",
}));

export const MatrixExtraCellAddHint = styled(Add, {
	name: "CcMatrixGrid",
	slot: "extraCellAddHint",
})(({ theme }) => ({
	fontSize: 15,
	opacity: 0,
	// The color of MUI's default IconButton: the "+" is all that shows the
	// action, so it needs 3:1 on the cell (WCAG 1.4.11), on its hover and on
	// the column tints.
	color: theme.palette.action.active,
}));

export interface MatrixExtraRowCellProps {
	/**
	 * The aggregate row this cell belongs to
	 */
	extraRow: MatrixExtraRow;
	/**
	 * The column this cell belongs to
	 */
	column: MatrixColumn;
	/**
	 * Is this the cell of its row that is in the tab order?
	 */
	tabStop: boolean;
	/**
	 * Take the focus now (an arrow key moved it here). Once it has, the cell
	 * calls onFocusColumn, which ends the request.
	 */
	pullFocus: boolean;
	/**
	 * An arrow key was pressed on this cell
	 */
	onNavigate: (
		fromColumnKey: string,
		to: "previous" | "next" | "first" | "last",
	) => void;
	/**
	 * This cell took the focus, by a focus event or by answering pullFocus, so
	 * its row remembers it as the tab stop and ends a pending pullFocus
	 */
	onFocusColumn: (columnKey: string) => void;
	/**
	 * The name of a clickable cell that has nothing else to be named by: no
	 * getCellLabel, no text for its row or its column, and no badge. It shows
	 * the "+" hint, so this says "Add" in the current language.
	 */
	addName: string;
}

const MatrixExtraRowCell = (props: MatrixExtraRowCellProps) => {
	const { extraRow, column, addName } = props;
	const { classes, touch } = useMatrixConfig<unknown>();
	const onCellClick = extraRow.onCellClick;
	const activate = useCallback(() => {
		onCellClick?.(column.key);
	}, [onCellClick, column.key]);
	// No badge for what React renders as nothing (null, a boolean, ""), so
	// `count > 0 && count` leaves a column blank. Zero is a value: it stays a badge.
	const badge = ownEntryOf(extraRow.badges, column.key);
	const hasBadge = badge != null && typeof badge !== "boolean" && badge !== "";
	// The cell in words: getCellLabel, else the row's and the column's names
	// ("Open demand, Thursday, March 5, 2026"), so that the cells of a row do
	// not all sound alike. Without any of them a cell with a badge is named by
	// its badge, and one without by addName, for its "+".
	const name =
		extraRow.getCellLabel?.(column.key) ||
		[extraRowNameOf(extraRow), columnNameOf(column)]
			.filter(isNamePart)
			.join(", ") ||
		(hasBadge ? undefined : addName);
	const activation = useMatrixActivation(
		onCellClick ? activate : undefined,
		name,
	);
	// The aria-label replaces the cell's content, badge included. A named cell
	// that shows a badge is labelled by the badge and then by itself (whose
	// part of that is its aria-label): "9 Open demand, Thursday, March 5, 2026".
	const id = useId();
	const badgeId = `${id}-badge`;
	const labelledByBadge = !!activation && !!name && hasBadge;
	const ref = useRef<HTMLDivElement>(null);
	const { tabStop, pullFocus, onNavigate, onFocusColumn } = props;
	useEffect(() => {
		if (!pullFocus) return;
		ref.current?.focus();
		// Report it even when no focus event fired (the cell had the focus
		// already, as after ArrowRight on the last cell): that ends the
		// request, which would otherwise stay open and pull the focus to this
		// cell whenever it mounts again, e.g. after paging away and back.
		onFocusColumn(column.key);
	}, [pullFocus, onFocusColumn, column.key]);
	const handleFocus = useCallback(() => {
		onFocusColumn(column.key);
	}, [onFocusColumn, column.key]);
	// The arrow keys walk the row; Enter and Space come from the activation.
	const handleKeyDown = useCallback(
		(event: React.KeyboardEvent) => {
			const to =
				event.key === "ArrowRight"
					? "next"
					: event.key === "ArrowLeft"
						? "previous"
						: event.key === "Home"
							? "first"
							: event.key === "End"
								? "last"
								: null;
			if (!to) {
				activation?.onKeyDown(event);
				return;
			}
			event.preventDefault();
			onNavigate(column.key, to);
		},
		[activation, onNavigate, column.key],
	);
	const clickable = !!onCellClick;
	// The grid cell is a wrapper of its own: a clickable cell is a button,
	// which cannot be the grid cell too. Always there, so the cell is not
	// re-created when onCellClick comes or goes.
	return (
		<MatrixContents role={"gridcell"}>
			<MatrixExtraCellRoot
				className={combineClassNames([
					classes?.extraCell,
					columnVariantClass(column.variant),
					clickable && matrixClasses.extraCellClickable,
					touch && matrixClasses.touch,
				])}
				{...activation}
				id={labelledByBadge ? id : undefined}
				aria-labelledby={labelledByBadge ? `${badgeId} ${id}` : undefined}
				ref={ref}
				tabIndex={clickable ? (tabStop ? 0 : -1) : undefined}
				onKeyDown={clickable ? handleKeyDown : undefined}
				onFocus={clickable ? handleFocus : undefined}
			>
				{hasBadge ? (
					<MatrixBadge
						id={labelledByBadge ? badgeId : undefined}
						className={classes?.badge}
					>
						{badge}
					</MatrixBadge>
				) : (
					clickable && (
						<MatrixExtraCellAddHint className={classes?.extraCellAddHint} />
					)
				)}
			</MatrixExtraCellRoot>
		</MatrixContents>
	);
};

export default React.memo(MatrixExtraRowCell);
