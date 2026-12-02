import React, { useContext } from "react";
import type {
	KanbanBoardCardContext,
	KanbanBoardCardData,
	KanbanBoardProps,
} from "./types";

/**
 * What the columns and cards of a board read from it, besides their own data.
 *
 * Not the props object itself: useThemeProps builds that anew on every
 * render, so a context holding it would render every card again whenever the
 * board renders. This is memoized on its members, so a data update renders
 * only the columns and cards whose data changed.
 */
export interface KanbanBoardConfig<Card extends KanbanBoardCardData> {
	/** see KanbanBoardProps.renderCard */
	renderCard: KanbanBoardProps<Card>["renderCard"];
	/** see KanbanBoardProps.getCardHref */
	getCardHref: KanbanBoardProps<Card>["getCardHref"];
	/** whether the board has an onCardClick: every card is then a button or a link */
	cardClickable: boolean;
	/**
	 * Calls the onCardClick of the board's latest render: the same function
	 * for the board's whole life, so a new onCardClick renders no card again
	 */
	handleCardClick: (
		card: Card,
		context: KanbanBoardCardContext,
		event: React.MouseEvent<HTMLElement>,
	) => void;
	/** see KanbanBoardProps.columnHeadingComponent */
	columnHeadingComponent: React.ElementType;
	/** see KanbanBoardProps.classes */
	classes: KanbanBoardProps<Card>["classes"];
}

export const KanbanBoardConfigContext = React.createContext<
	KanbanBoardConfig<KanbanBoardCardData> | undefined
>(undefined);

/**
 * The config of the board a column or card is rendered in
 * @returns The config
 */
export const useKanbanBoardConfig = <
	Card extends KanbanBoardCardData,
>(): KanbanBoardConfig<Card> => {
	const ctx = useContext(KanbanBoardConfigContext);
	if (!ctx) throw new Error("KanbanBoard config context not set");
	// The context cannot be generic: the board puts its own config in, and its
	// columns and cards read it back with the Card type it was rendered for,
	// which type-checks on its own, the callbacks taking the card as a parameter
	return ctx;
};
