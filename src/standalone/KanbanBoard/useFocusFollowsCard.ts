import React, { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { CARD_ID_ATTRIBUTE } from "./kanbanBoardClasses";

/** The card that has the keyboard focus, and where it was */
interface FocusedCard {
	/** the card's button or link */
	element: HTMLElement;
	/** the card's id */
	cardId: string;
	/** the list (`<ul>`) the card was in */
	list: Element | null;
	/** the card's position in that list */
	index: number;
}

/**
 * The button or link of a card in an element
 * @param parent The element, a card's `<li>`
 * @returns The card's button or link, if it has one
 */
const cardElementIn = (parent: Element | null | undefined) =>
	parent?.querySelector<HTMLElement>(`:scope > [${CARD_ID_ATTRIBUTE}]`) ?? null;

/**
 * Where the focus goes when the focused card's element has left the page:
 * the card's new element (it moved to another column, or was re-created),
 * else the card that took its place in its column, else the column's last
 * card, else the board's first card
 * @param root The board's root
 * @param lost The card that had the focus
 * @returns The element to focus, or null if the board has no card to focus
 */
const findFocusTarget = (
	root: HTMLElement,
	lost: FocusedCard,
): HTMLElement | null => {
	const cards = root.querySelectorAll<HTMLElement>(`[${CARD_ID_ATTRIBUTE}]`);
	for (const card of cards) {
		if (card.getAttribute(CARD_ID_ATTRIBUTE) === lost.cardId) return card;
	}
	if (lost.list?.isConnected) {
		const items = lost.list.children;
		const item = items[Math.min(lost.index, items.length - 1)];
		const card = cardElementIn(item);
		if (card) return card;
	}
	return cards[0] ?? null;
};

/**
 * Keeps the keyboard focus on a card whose element the board replaces: a card
 * that moves to another column is a new element there, and a card that leaves
 * the board takes its element with it. Without this, the focus would fall to
 * the page. The focus follows the card to its new element, or goes to the
 * card that took its place (see findFocusTarget). Focus the user moved out of
 * the board (or the window) stays where it went.
 * @param rootRef The board's root
 * @returns The focus and blur handlers for the board's root
 */
const useFocusFollowsCard = (
	rootRef: React.RefObject<HTMLDivElement | null>,
) => {
	const focusedRef = useRef<FocusedCard | null>(null);
	const blurTimerRef = useRef<number | undefined>(undefined);

	const handleFocus = useCallback((evt: React.FocusEvent<HTMLDivElement>) => {
		const target = evt.target;
		const cardId = target.getAttribute(CARD_ID_ATTRIBUTE);
		if (cardId === null) {
			focusedRef.current = null;
			return;
		}
		const item = target.parentElement;
		const list = item?.parentElement ?? null;
		focusedRef.current = {
			element: target,
			cardId,
			list,
			index:
				list && item ? Array.prototype.indexOf.call(list.children, item) : 0,
		};
	}, []);

	const handleBlur = useCallback(
		(evt: React.FocusEvent<HTMLDivElement>) => {
			const next = evt.relatedTarget;
			// another card or element of the board: its focus event tracks it
			if (next instanceof Node && rootRef.current?.contains(next)) return;
			if (next) {
				focusedRef.current = null;
				return;
			}
			// the focus went nowhere: the user clicked outside or left the
			// window, or the card's element is leaving the page (some browsers
			// blur it then). The render that removes it moves the focus on
			// before this timer runs; a card still in the page was left.
			const left = focusedRef.current;
			window.clearTimeout(blurTimerRef.current);
			blurTimerRef.current = window.setTimeout(() => {
				if (focusedRef.current === left && left?.element.isConnected) {
					focusedRef.current = null;
				}
			});
		},
		[rootRef],
	);

	useEffect(() => () => window.clearTimeout(blurTimerRef.current), []);

	// after every render of the board, once its columns and cards have
	// committed: the render that removed the focused card's element moves the
	// focus on, before the browser paints
	useLayoutEffect(() => {
		const lost = focusedRef.current;
		const root = rootRef.current;
		if (!lost || !root || lost.element.isConnected) return;
		focusedRef.current = null;
		const active = root.ownerDocument.activeElement;
		// the focus is somewhere already (e.g. the app moved it): leave it there
		if (active && active !== root.ownerDocument.body) return;
		findFocusTarget(root, lost)?.focus();
	});

	return { handleFocus, handleBlur };
};

export default useFocusFollowsCard;
