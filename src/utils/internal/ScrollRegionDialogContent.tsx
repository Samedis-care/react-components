import React, { useCallback, useEffect, useState } from "react";
import { DialogContent, styled } from "@mui/material";
import focusRing from "./focusRing";

/**
 * MUI's DialogContent with CC's keyboard focus ring for when it is a tab stop,
 * 2px inside its edges, where the dialog's paper does not clip it. When the
 * theme sets `focusVisible`, MUI's DialogContent draws the theme's ring inside
 * its edges itself, and this adds nothing.
 */
const FocusableDialogContent = styled(DialogContent)(({ theme }) => ({
	"&:focus-visible": focusRing(theme, -2),
}));

/**
 * Props of ScrollRegionDialogContent
 */
export interface ScrollRegionDialogContentProps {
	/**
	 * The id of the dialog's title, which names the region while the content
	 * scrolls
	 */
	titleId: string;
	/**
	 * The dialog's content
	 */
	children: React.ReactNode;
	/**
	 * CSS class of the DialogContent, e.g. a dialog's theme slot
	 */
	className?: string;
}

/**
 * Does the content of `element` overflow it, so that it scrolls?
 * DialogContent scrolls vertically (`overflow-y: auto`), which makes it
 * scroll horizontally too (e.g. a wide table).
 */
const overflows = (element: HTMLElement): boolean =>
	element.scrollHeight > element.clientHeight ||
	element.scrollWidth > element.clientWidth;

/**
 * MUI's DialogContent that keyboard users can scroll: while its content
 * overflows it (a message longer than the dialog), it is a tab stop
 * (`tabIndex` 0), so the arrow, page, Home and End keys scroll it, and a
 * region named by the dialog's title, so a screen reader says what the tab
 * stop is. While the content fits, it is neither, as MUI's DialogContent.
 *
 * It watches its own size (the dialog's height changes with the window) and
 * its children's (the content changes), also of children added later. Once it
 * has the focus, it stays a tab stop until the focus leaves it, also when the
 * content shrinks to fit meanwhile, so the focus does not fall to the page.
 */
const ScrollRegionDialogContent = (props: ScrollRegionDialogContentProps) => {
	const { titleId, children, className } = props;
	const [content, setContent] = useState<HTMLDivElement | null>(null);
	const [scrolls, setScrolls] = useState(false);
	// does the region itself have the focus (not one of its controls)?
	const [focused, setFocused] = useState(false);

	useEffect(() => {
		if (!content) return;
		const measure = () => setScrolls(overflows(content));
		measure();
		// no ResizeObserver (jsdom): measured once
		if (typeof ResizeObserver === "undefined") return;
		// the region's size changes with the dialog's; once the dialog has its full
		// height, only the children's size tells that the content grew
		const resizeObserver = new ResizeObserver(measure);
		const observe = () => {
			resizeObserver.disconnect();
			resizeObserver.observe(content);
			for (const child of Array.from(content.children))
				resizeObserver.observe(child);
		};
		observe();
		// children rendered later (e.g. other inputs of a FormDialog); observing
		// them reports their size, which measures again
		const mutationObserver = new MutationObserver(observe);
		mutationObserver.observe(content, { childList: true });
		return () => {
			resizeObserver.disconnect();
			mutationObserver.disconnect();
		};
	}, [content]);

	const handleFocus = useCallback((evt: React.FocusEvent<HTMLDivElement>) => {
		if (evt.target === evt.currentTarget) setFocused(true);
	}, []);
	const handleBlur = useCallback((evt: React.FocusEvent<HTMLDivElement>) => {
		if (evt.target === evt.currentTarget) setFocused(false);
	}, []);

	const region = scrolls || focused;

	return (
		<FocusableDialogContent
			ref={setContent}
			className={className}
			tabIndex={region ? 0 : undefined}
			role={region ? "region" : undefined}
			aria-labelledby={region ? titleId : undefined}
			onFocus={handleFocus}
			onBlur={handleBlur}
		>
			{children}
		</FocusableDialogContent>
	);
};

export default React.memo(ScrollRegionDialogContent);
