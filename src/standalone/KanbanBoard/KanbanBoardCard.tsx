import React, { useCallback, useMemo } from "react";
import {
	CardActionArea,
	cardActionAreaClasses,
	CardActionAreaProps,
	styled,
} from "@mui/material";
import focusRing from "../../utils/internal/focusRing";
import { useKanbanBoardConfig } from "./KanbanBoardContext";
import { CARD_COLOR_VAR } from "./kanbanBoardClasses";
import type { KanbanBoardCardContext, KanbanBoardCardData } from "./types";

/** Width of the colored edge on the left of a card, in px */
const EDGE_WIDTH = 4;

// the frame: an outlined card, as MUI's Card variant="outlined" draws it,
// with the column's color as its left edge
const CardRoot = styled("li", { name: "CcKanbanBoard", slot: "card" })(({
	theme,
}) => {
	const palette = (theme.vars ?? theme).palette;
	return {
		// in a column whose height is bounded, the list scrolls rather than
		// squeezing its cards
		flexShrink: 0,
		position: "relative",
		// keeps the ripple and the action area's hover tint in the frame
		overflow: "hidden",
		backgroundColor: palette.background.paper,
		color: palette.text.primary,
		border: `1px solid ${palette.divider}`,
		borderLeft: `${EDGE_WIDTH}px solid var(${CARD_COLOR_VAR})`,
		borderRadius: theme.shape.borderRadius,
		// a word wider than the card (a long name, a URL) breaks where it
		// has to, so the card keeps its column's width
		overflowWrap: "anywhere",
	};
});

// what renderCard renders, in a card that can be opened: one button or link
const CardAction = styled(CardActionArea, {
	name: "CcKanbanBoard",
	slot: "cardContent",
})(({ theme }) => ({
	padding: theme.spacing(1.5),
	// MUI shows keyboard focus on the action area only as a faint tint (its
	// focusHighlight), which forced colors drop. The ring is inside the
	// card: a column that scrolls would clip it outside
	[`&.${cardActionAreaClasses.focusVisible}`]: focusRing(theme, -2),
	// styled() keeps only the button's props: the cast adds the href of
	// MUI's link overload, optional here, as ButtonBase renders a button
	// without one
})) as React.ComponentType<CardActionAreaProps & { href?: string }>;

// what renderCard renders, in a card that can't be opened
const CardStatic = styled("div", {
	name: "CcKanbanBoard",
	slot: "cardContent",
})(({ theme }) => ({
	padding: theme.spacing(1.5),
}));

export interface KanbanBoardCardProps<Card extends KanbanBoardCardData> {
	/** The card, an element of its column's cards */
	card: Card;
	/** The id of the card's column */
	columnId: string;
	/** The card's position in its column */
	index: number;
}

/**
 * One card of a board: the frame with its column's colored edge, and in it
 * what the board's renderCard renders, as a button or link when the card can
 * be opened.
 *
 * Its props are the card and two primitives, so React.memo keeps it from
 * rendering again while the card object, its position and the board's config
 * stay the same, also when its column object is a new one.
 */
const KanbanBoardCard = <Card extends KanbanBoardCardData>(
	props: KanbanBoardCardProps<Card>,
) => {
	const { card, columnId, index } = props;
	const { renderCard, getCardHref, cardClickable, handleCardClick, classes } =
		useKanbanBoardConfig<Card>();
	const context: KanbanBoardCardContext = useMemo(
		() => ({ columnId, index }),
		[columnId, index],
	);
	// "" would link to the current page: no link
	const href = getCardHref?.(card, context) || undefined;
	const handleClick = useCallback(
		(evt: React.MouseEvent<HTMLElement>) => {
			handleCardClick(card, context, evt);
		},
		[handleCardClick, card, context],
	);
	const content = renderCard(card, context);

	return (
		<CardRoot className={classes?.card}>
			{cardClickable || href ? (
				<CardAction
					href={href}
					onClick={cardClickable ? handleClick : undefined}
					className={classes?.cardContent}
					// how the board finds the card again (CARD_ID_ATTRIBUTE)
					data-kanban-card-id={card.id}
				>
					{content}
				</CardAction>
			) : (
				<CardStatic className={classes?.cardContent}>{content}</CardStatic>
			)}
		</CardRoot>
	);
};

// React.memo drops the generic parameter, so the memoized component is cast
// back to the generic signature; only the type changes
export default React.memo(KanbanBoardCard) as typeof KanbanBoardCard;
