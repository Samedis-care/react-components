import React, { useId, useMemo } from "react";
import { styled } from "@mui/material";
import combineClassNames from "../../utils/combineClassNames";
import visuallyHidden from "../../utils/internal/visuallyHidden";
import useCCTranslations from "../../utils/useCCTranslations";
import useCurrentLocale from "../../utils/useCurrentLocale";
import { useKanbanBoardConfig } from "./KanbanBoardContext";
import { columnColorClass, columnColorRules } from "./kanbanBoardClasses";
import KanbanBoardCard from "./KanbanBoardCard";
import type { KanbanBoardCardData, KanbanBoardColumnData } from "./types";

/** The narrowest a column gets in a row, before the board scrolls sideways */
const COLUMN_MIN_WIDTH = 200;

const ColumnRoot = styled("div", { name: "CcKanbanBoard", slot: "column" })(({
	theme,
}) => {
	const palette = (theme.vars ?? theme).palette;
	return {
		display: "flex",
		flexDirection: "column",
		// the columns share the row equally, down to their minimum width
		flex: "1 1 0",
		minWidth: COLUMN_MIN_WIDTH,
		// a board of bounded height bounds its columns, and their lists
		// scroll; a board of auto height leaves them their content's height
		// (a percentage of an auto height is none)
		maxHeight: "100%",
		boxSizing: "border-box",
		padding: theme.spacing(1.5),
		backgroundColor: palette.background.paper,
		color: palette.text.primary,
		border: `1px solid ${palette.divider}`,
		borderRadius: theme.shape.borderRadius,
		...columnColorRules(theme),
		// stacked on a phone: as wide as the board, as tall as the cards
		[theme.breakpoints.down("sm")]: {
			flex: "none",
			minWidth: 0,
			maxHeight: "none",
		},
	};
});

const ColumnHeader = styled("h2", {
	name: "CcKanbanBoard",
	slot: "columnHeader",
})(({ theme }) => ({
	display: "flex",
	alignItems: "baseline",
	gap: theme.spacing(1),
	margin: 0,
	marginBottom: theme.spacing(1.5),
	...theme.typography.subtitle2,
	fontWeight: theme.typography.fontWeightBold,
	textTransform: "uppercase",
	letterSpacing: "0.03em",
}));

const ColumnTitle = styled("span", {
	name: "CcKanbanBoard",
	slot: "columnTitle",
})({
	flex: "1 1 auto",
	minWidth: 0,
	// a word wider than the column breaks where it has to, so the column
	// keeps its width (and the page does not scroll sideways on a phone)
	overflowWrap: "anywhere",
});

const ColumnCount = styled("span", {
	name: "CcKanbanBoard",
	slot: "columnCount",
})(({ theme }) => ({
	flex: "none",
	// holds the count's visually hidden text, which is positioned in it
	position: "relative",
	fontWeight: theme.typography.fontWeightRegular,
	color: (theme.vars ?? theme).palette.text.secondary,
	fontVariantNumeric: "tabular-nums",
}));

// the count as screen readers read it: ", 2 items" after the title, where
// sighted users see only the number
const ColumnCountText = styled("span")(visuallyHidden);

// the cards as a list, named by the column's title: screen readers say which
// column a card is in, and how many cards it has. Without markers, as MUI's
// List: role="list" keeps the list role, which WebKit drops from a list styled
// list-style: none
const CardList = styled("ul", { name: "CcKanbanBoard", slot: "list" })(
	({ theme }) => ({
		listStyle: "none",
		margin: 0,
		padding: 0,
		display: "flex",
		flexDirection: "column",
		gap: theme.spacing(1),
		// in a column of bounded height the list takes what the heading leaves
		// and scrolls
		minHeight: 0,
		overflowY: "auto",
		// a list of cards that can't be opened takes the focus itself (see
		// KanbanBoardColumn): the ring of a CC control, inside the list, where
		// the board's sideways scrolling does not clip it
		"&:focus-visible": {
			outline: `2px solid ${(theme.vars ?? theme).palette.primary.main}`,
			outlineOffset: -2,
		},
	}),
);

const Empty = styled("div", { name: "CcKanbanBoard", slot: "empty" })(
	({ theme }) => ({
		...theme.typography.body2,
		color: (theme.vars ?? theme).palette.text.secondary,
	}),
);

/**
 * Whether React renders a node as nothing
 * @param node The node
 * @returns true for null, undefined, booleans and ""
 */
const rendersNothing = (node: React.ReactNode) =>
	node == null || typeof node === "boolean" || node === "";

export interface KanbanBoardColumnProps<Card extends KanbanBoardCardData> {
	/** The column */
	column: KanbanBoardColumnData<Card>;
}

/**
 * One column of a board: a heading with the title and the count, and the
 * cards as a list named by the title, or the empty text.
 *
 * A list whose cards can't be opened is focusable itself, so a keyboard user
 * can scroll it where the column's height is bounded: its cards take no focus
 * that would scroll it.
 */
const KanbanBoardColumn = <Card extends KanbanBoardCardData>(
	props: KanbanBoardColumnProps<Card>,
) => {
	const { column } = props;
	const { getCardHref, cardClickable, columnHeadingComponent, classes } =
		useKanbanBoardConfig<Card>();
	const { t } = useCCTranslations();
	const locale = useCurrentLocale();
	const titleId = `${useId()}-title`;

	const count = column.count === undefined ? column.cards.length : column.count;
	const showCount = count != null && Number.isFinite(count);
	const formattedCount = useMemo(
		() => (showCount ? new Intl.NumberFormat(locale).format(count) : undefined),
		[showCount, count, locale],
	);

	const { cards, id: columnId } = column;
	const cardsOpen = useMemo(
		() =>
			cardClickable ||
			(!!getCardHref &&
				cards.some((card, index) => !!getCardHref(card, { columnId, index }))),
		[cardClickable, getCardHref, cards, columnId],
	);

	const emptyText =
		column.emptyText === undefined
			? t("standalone.kanban-board.empty")
			: column.emptyText;

	return (
		<ColumnRoot
			className={combineClassNames([
				classes?.column,
				columnColorClass(column.color),
			])}
		>
			<ColumnHeader
				as={columnHeadingComponent}
				className={classes?.columnHeader}
			>
				<ColumnTitle id={titleId} className={classes?.columnTitle}>
					{column.title}
				</ColumnTitle>
				{showCount && (
					<ColumnCount className={classes?.columnCount}>
						<span aria-hidden={"true"}>{formattedCount}</span>
						<ColumnCountText>
							{", "}
							{t("standalone.kanban-board.count", {
								count,
								COUNT: formattedCount,
							})}
						</ColumnCountText>
					</ColumnCount>
				)}
			</ColumnHeader>
			{cards.length > 0 ? (
				<CardList
					role={"list"}
					aria-labelledby={titleId}
					tabIndex={cardsOpen ? undefined : 0}
					className={classes?.list}
				>
					{cards.map((card, index) => (
						<KanbanBoardCard
							key={card.id}
							card={card}
							columnId={columnId}
							index={index}
						/>
					))}
				</CardList>
			) : (
				!rendersNothing(emptyText) && (
					<Empty className={classes?.empty}>{emptyText}</Empty>
				)
			)}
		</ColumnRoot>
	);
};

// React.memo drops the generic parameter, so the memoized component is cast
// back to the generic signature; only the type changes
export default React.memo(KanbanBoardColumn) as typeof KanbanBoardColumn;
