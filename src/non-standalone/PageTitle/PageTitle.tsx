import React, { useEffect, useRef, useState } from "react";
import { styled, Typography, TypographyProps } from "@mui/material";
import useCCThemeProps from "../../utils/internal/useCCThemeProps";
import { useForkRef } from "@mui/material/utils";
import useSetFormDialogTitle from "../../backend-components/Form/useSetFormDialogTitle";
import usePageTitle from "../../standalone/Routes/usePageTitle";
import usePageHeading from "../../standalone/Routes/usePageHeading";
import wrapperRootShouldForwardProp from "../../utils/internal/wrapperRootShouldForwardProp";

export interface PageTitleProps extends TypographyProps {
	/**
	 * The title, already translated: text, or content whose text names the
	 * page (e.g. a record name in a `<b>`)
	 */
	children?: React.ReactNode;
	/**
	 * The Typography variant, which also picks the element (`h1` renders an
	 * `<h1>`, change the element with `component`).
	 * @default "h1"
	 */
	variant?: TypographyProps["variant"];
	/**
	 * Only render the heading: it neither moves into an enclosing
	 * FullFormDialog's title bar nor names the document, and a navigation
	 * doesn't move the focus to it. For a heading that is not the page's title,
	 * or a page that names itself with `usePageTitle`.
	 * @default false
	 */
	disableAutoTitle?: boolean;
}

const PageTitleRoot = styled(Typography, {
	name: "CcPageTitle",
	slot: "root",
	// Typography applies `classes`, which a root slot would keep back
	shouldForwardProp: wrapperRootShouldForwardProp,
})({
	// takes the focus after a navigation (tabindex -1, not a tab stop): no focus
	// ring, which would read as a stray outline around the title
	outline: "none",
});

/**
 * Slot of `CcPageTitle`, for theme `styleOverrides`: `root`, the heading (no
 * outline when it has the focus)
 */
export type PageTitleClassKey = "root";

/**
 * The text of an element, kept up to date while its content changes
 * @param element The element, null for none
 * @returns The text with its white space collapsed, null for none or empty
 */
const useTextContent = (element: HTMLElement | null): string | null => {
	const [text, setText] = useState<string | null>(null);
	useEffect(() => {
		if (!element) return;
		const update = () =>
			setText((element.textContent ?? "").replace(/\s+/g, " ").trim() || null);
		update();
		const observer = new MutationObserver(update);
		observer.observe(element, {
			subtree: true,
			childList: true,
			characterData: true,
		});
		return () => observer.disconnect();
	}, [element]);
	return element ? text : null;
};

/**
 * The visible title of a page: a heading (`<h1>` by default) that also names
 * the document (browser tab, history, what a screen reader announces for the
 * window) after its text, through `usePageTitle`. HistoryRouter builds the
 * document title from it, by default "<text> – <app title>", e.g.
 * "Device 4711 – Samedis.care".
 *
 * Inside a FullFormDialog it renders nothing and its content becomes the
 * dialog's title instead (see `useSetFormDialogTitle`), so a page opened in a
 * dialog does not repeat its title below the title bar; the document title
 * stays the one of the page below the dialog.
 *
 * After a navigation that leaves the keyboard focus on no element or out of
 * view, HistoryRouter moves the focus to the page's PageTitle (the one in the
 * deepest route), see `HistoryRouter`. The heading then has `tabindex="-1"`.
 * It shows no focus ring while it has the focus (`outline: none`): it is not a
 * control, and the focus is there so that screen readers read the title. Tab
 * goes on from it to the next control, which shows its ring.
 *
 * Pages without a visible heading name themselves with `usePageTitle`.
 * Theme: `CcPageTitle` (default props, style overrides of the root slot).
 * @param props The props, those of MUI's Typography plus disableAutoTitle
 */
const PageTitle = React.forwardRef(function PageTitle(
	inProps: PageTitleProps,
	ref: React.ForwardedRef<HTMLElement>,
) {
	const props = useCCThemeProps({ props: inProps, name: "CcPageTitle" });
	const { disableAutoTitle, variant, ...typographyProps } = props;
	const inDialog = useSetFormDialogTitle(!disableAutoTitle, props.children);
	const [element, setElement] = useState<HTMLElement | null>(null);
	// the heading element as the router reads it after a navigation, already in
	// the commit that mounts it (element is set one render later)
	const headingRef = useRef<HTMLElement | null>(null);
	const handleRef = useForkRef(ref, setElement, headingRef);
	const text = useTextContent(disableAutoTitle ? null : element);
	usePageTitle(inDialog ? null : text);
	usePageHeading(inDialog || disableAutoTitle ? null : headingRef);

	if (inDialog) return null;
	return (
		<PageTitleRoot
			ref={handleRef}
			variant={variant ?? "h1"}
			{...typographyProps}
		/>
	);
});

export default React.memo(PageTitle);
