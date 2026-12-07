import React from "react";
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
declare const useFocusFollowsCard: (rootRef: React.RefObject<HTMLDivElement | null>) => {
    handleFocus: (evt: React.FocusEvent<HTMLDivElement>) => void;
    handleBlur: (evt: React.FocusEvent<HTMLDivElement>) => void;
};
export default useFocusFollowsCard;
