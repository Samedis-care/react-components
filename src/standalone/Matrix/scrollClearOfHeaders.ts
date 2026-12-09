/**
 * Scrolls an element of the grid that got the keyboard focus clear of the
 * sticky row header column and column header row.
 *
 * A browser scrolls a newly focused element into view only when it is outside
 * the scroller's visible area, and a cell under a sticky header is inside it:
 * an arrow key in an aggregate row, or Shift+Tab through the entries of a row,
 * would move the focus out of sight. A scroll-padding on the scroller would
 * keep the browser clear of the headers, but it counts the headers themselves
 * as covered too: focusing a button in a row header would scroll the grid
 * sideways, while the header, stuck to its edge, stays where it is.
 *
 * Call it on focusin. Chromium has scrolled the element into view by then; a
 * browser that does so afterwards finds it in view already.
 * @param scroller The grid's scroll container
 * @param target The element that got the focus
 * @param rowHeaderWidth The width of the row header column in px
 * @param headerHeight The height of the column header row in px
 * @remarks Only keyboard focus (:focus-visible) is scrolled: a click lands on
 * what the pointer sees, and a grid moving under a press would move the cell
 * away from the pointer that starts a sweep or a drag on it.
 */
const scrollClearOfHeaders = (
	scroller: HTMLElement,
	target: Element,
	rowHeaderWidth: number,
	headerHeight: number,
): void => {
	// The focus events of a portal, such as a menu opened from a row header,
	// reach the grid through React, but their target is not in the grid.
	if (target === scroller || !scroller.contains(target)) return;
	if (!target.matches(":focus-visible")) return;
	// A part that sticks to an edge stays there however far the grid scrolls
	// along that axis: scrolling it cannot reveal what the part holds.
	let stuckX = false;
	let stuckY = false;
	for (
		let node: Element | null = target;
		node && node !== scroller;
		node = node.parentElement
	) {
		const style = getComputedStyle(node);
		if (style.position !== "sticky") continue;
		if (style.left !== "auto" || style.right !== "auto") stuckX = true;
		if (style.top !== "auto" || style.bottom !== "auto") stuckY = true;
	}
	// The focus ring too, where it lies outside the element: an entry's lies
	// around it, an aggregate cell's inside.
	const own = getComputedStyle(target);
	const ring =
		own.outlineStyle === "none"
			? 0
			: Math.max(
					0,
					(parseFloat(own.outlineWidth) || 0) +
						(parseFloat(own.outlineOffset) || 0),
				);
	const rect = target.getBoundingClientRect();
	const box = scroller.getBoundingClientRect();
	// how far the element reaches under the row header and the column header
	const underRowHeader =
		box.left + scroller.clientLeft + rowHeaderWidth - (rect.left - ring);
	const underColumnHeader =
		box.top + scroller.clientTop + headerHeight - (rect.top - ring);
	if (!stuckX && underRowHeader > 0) scroller.scrollLeft -= underRowHeader;
	if (!stuckY && underColumnHeader > 0) scroller.scrollTop -= underColumnHeader;
};

export default scrollClearOfHeaders;
