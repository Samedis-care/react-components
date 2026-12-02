import React, {
	Suspense,
	useCallback,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { styled, useThemeProps } from "@mui/material";
import Loader from "../../standalone/Loader";
import Routes from "../../standalone/Routes/Routes";
import { useRouteInfo, useRoutePrefix } from "../../standalone/Routes/Route";
import useLocation from "../../standalone/Routes/useLocation";
import findMatchingRoute from "../../standalone/Routes/findMatchingRoute";
import routeEntries from "../../standalone/Routes/routeEntries";
import { getTabId, getTabPanelId } from "./tabPanelIds";
import RoutedTabPanelFallback from "./RoutedTabPanelFallback";

/**
 * Props of {@link RoutedTabPanelWrapper}
 */
export interface RoutedTabPanelWrapperProps {
	/**
	 * The panels: the entries made with `tab(name, element)` from
	 * `useRoutedTabPanel`, any number of them, as JSX children or as an
	 * array. `false`, `null` and `undefined` are skipped, so a conditional
	 * panel is `{isAdmin && tab("sync", <Sync />)}`, and the entries of a
	 * fragment take its place, as in `Routes`.
	 *
	 * `tab` is the same function on every render, so a `useMemo` with `tab`
	 * among its dependencies keeps the entries: the wrapper and the open panel
	 * then do not render again when the page around them does.
	 */
	children: React.ReactNode;
	/**
	 * CSS class of the panel element, after the theme's.
	 */
	className?: string;
	/**
	 * What the panel shows while its content suspends (a `React.lazy`
	 * component, a `useTranslation` namespace that has not loaded yet, a
	 * suspending query): the fallback of the Suspense boundary that the
	 * wrapper renders inside the tabpanel. The tab bar, the tab that opened
	 * the panel and its focus stay meanwhile, and the tabpanel is
	 * `aria-busy="true"`. A panel that suspends again after it has shown
	 * (a later suspending render) is hidden and shows the fallback too; a
	 * control in it that had the focus hands it to the tabpanel meanwhile,
	 * which takes it back when the content shows again.
	 *
	 * Default: a `Loader`, a polite status (`role="status"`) whose spinner is
	 * named "Loading…" in the library's language. It is `aria-busy="false"`,
	 * so that a screen reader that holds back the changes of the busy panel
	 * still announces it. `null` shows nothing (the panel is still
	 * `aria-busy`). A theme sets another default under
	 * `CcRoutedTabPanelWrapper.defaultProps`. A Suspense boundary inside the
	 * panel element catches its content first.
	 */
	fallback?: React.ReactNode;
}

export type RoutedTabPanelWrapperClassKey = "root";

/**
 * The default `fallback`: a Loader that a screen reader announces inside the
 * busy panel
 */
const DEFAULT_FALLBACK = <Loader aria-busy={false} />;

const Root = styled("div", {
	name: "CcRoutedTabPanelWrapper",
	slot: "root",
})({});

/**
 * What Tab reaches inside a panel: the elements the HTML spec makes focusable,
 * except the disabled ones, an `input` of type `hidden`, and any element taken
 * out of the tab order by a negative `tabindex`; and the elements with a
 * `tabindex` of 0 or more. A panel with one of these is no tab stop itself, so
 * Tab goes from the tab straight to that control. Elements inside `[hidden]`,
 * `[inert]` or a disabled `fieldset` are no tab stops either; `hasTabbable`
 * skips them.
 */
const FOCUSABLE_CONTENT = [
	"a[href]:not([tabindex^='-'])",
	"area[href]:not([tabindex^='-'])",
	"button:not([disabled]):not([tabindex^='-'])",
	"input:not([disabled]):not([type='hidden']):not([tabindex^='-'])",
	"select:not([disabled]):not([tabindex^='-'])",
	"textarea:not([disabled]):not([tabindex^='-'])",
	"iframe:not([tabindex^='-'])",
	"object:not([tabindex^='-'])",
	"embed:not([tabindex^='-'])",
	"summary:not([tabindex^='-'])",
	"audio[controls]:not([tabindex^='-'])",
	"video[controls]:not([tabindex^='-'])",
	"[contenteditable]:not([contenteditable='false']):not([tabindex^='-'])",
	"[tabindex]:not([tabindex^='-'])",
].join(", ");

/**
 * Whether an ancestor makes the element unreachable with Tab: a `[hidden]` or
 * `[inert]` subtree, or a disabled `fieldset` (except its first `legend`, the
 * rest of which is still reachable).
 * @param element The element to check
 * @returns Whether Tab does not reach it
 */
const isOutOfTabOrder = (element: Element): boolean => {
	if (element.closest("[hidden], [inert]") !== null) return true;
	// display: none and content-visibility: hidden (not in jsdom, where the
	// method is missing, and a stylesheet's display is not computed either)
	if (
		typeof element.checkVisibility === "function" &&
		!element.checkVisibility()
	)
		return true;
	for (let node = element.parentElement; node; node = node.parentElement) {
		if (node.tagName !== "FIELDSET") continue;
		if (!(node as HTMLFieldSetElement).disabled) continue;
		const legend = Array.from(node.children).find(
			(child) => child.tagName === "LEGEND",
		);
		if (!legend || !legend.contains(element)) return true;
	}
	return false;
};

/**
 * Whether Tab reaches a control inside the panel.
 * @param panel The panel element
 * @returns Whether it contains a control in the tab order
 */
const hasTabbable = (panel: HTMLElement): boolean =>
	Array.from(panel.querySelectorAll(FOCUSABLE_CONTENT)).some(
		(element) => !isOutOfTabOrder(element),
	);

/**
 * The value of the Tab that opens a panel entry: the entry's Route path
 * without the trailing "/*" (`tab(name, …)` makes `<name>/*`), and without a
 * leading "/" when the entry spells it out.
 * @param path The entry's path
 * @returns The Tab's value
 */
const tabValue = (path: string): string =>
	path.replace(/\/\*$/, "").replace(/^\//, "");

/**
 * Renders the panel of the current tab: the entry Routes renders, the most
 * specific of those whose path matches the URL (another tab's entry before the
 * default tab's, whatever their order), nothing when none does. A `div` with
 * `role="tabpanel"` wraps it, named by its tab (`aria-labelledby`), with
 * matching `id` and the `aria-controls` of that tab (see `RoutedTabs`). Place
 * it under the same Route as its `RoutedTabs`.
 * - The panel is a tab stop (`tabindex="0"`) while it contains nothing
 *   focusable, as the APG asks: Tab from the selected tab then reaches the
 *   panel. With a focusable control in it, it is no tab stop, so Tab goes from
 *   the tab straight to that control. The content is watched, so a control
 *   that appears or goes away after mount, e.g. from a state change or an
 *   async load inside the panel, updates the tab stop.
 * - While the panel itself has focus it stays a tab stop, so focus is not
 *   dropped to the body when a control appears under it; the flag is
 *   recomputed when it loses focus.
 * - The panel content renders inside a Suspense boundary of the wrapper's
 *   own, within the tabpanel: while it suspends (`React.lazy`, a translation
 *   namespace that is still loading, a suspending query), the panel shows
 *   `fallback` (a Loader by default) and is `aria-busy="true"`. The tab bar
 *   above stays, and so does the focus on the tab that opened the panel;
 *   without this boundary, the nearest one above (a page's, a CRUD form's)
 *   would hide the bar behind its own fallback.
 * - The panel is a tab stop while the fallback shows. When a panel that has
 *   shown suspends again (a suspending query whose key changes), React hides
 *   its content with `display: none`; a control in it that has the focus
 *   would lose it to the page. The tabpanel takes the focus instead, and
 *   gives it back to that control when the content shows again, if the
 *   focus is still on the panel and the control can take it. Otherwise it
 *   stays on the panel, which stays a tab stop until it loses the focus.
 * - The panel is a `CcRoutedTabPanelWrapper` root: style it with
 *   `theme.components.CcRoutedTabPanelWrapper.styleOverrides.root` or the
 *   `className` prop. It has no padding or paper of its own: add it to the
 *   panel content or to the root. The theme sets default props under
 *   `CcRoutedTabPanelWrapper.defaultProps` (one `fallback` or `className`
 *   for every panel); a prop replaces the theme's value.
 * - The id comes from the enclosing Route's url and the entry's value. Two tab
 *   bars under one Route (not nested ones, whose Route url differs) would
 *   therefore give their panels the same ids, and a panel whose value has no Tab
 *   is labelled by an id no element carries.
 * @param inProps The props
 */
const RoutedTabPanelWrapper = (inProps: RoutedTabPanelWrapperProps) => {
	const props = useThemeProps({
		props: inProps,
		name: "CcRoutedTabPanelWrapper",
	});
	const { children, className, fallback = DEFAULT_FALLBACK } = props;
	// the same array while children stay: the inner Routes, a memo, then does
	// not render again when the wrapper does from its own state (tab stop, busy)
	const entries = useMemo(() => routeEntries(children), [children]);
	const { pathname } = useLocation();
	const routePrefix = useRoutePrefix();
	const matched = findMatchingRoute(entries, routePrefix, pathname);
	const { url } = useRouteInfo();
	const panelRef = useRef<HTMLDivElement>(null);
	const [hasFocusableContent, setHasFocusableContent] = useState(false);
	// the Suspense fallback shows: the panel's content is loading
	const [busy, setBusy] = useState(false);
	// the control that had the focus when the content hid, while the fallback
	// shows
	const focusToRestoreRef = useRef<HTMLElement | SVGElement | null>(null);
	const suspenseFallback = useMemo(
		() => (
			<RoutedTabPanelFallback onShownChange={setBusy}>
				{fallback}
			</RoutedTabPanelFallback>
		),
		[fallback],
	);
	const updateTabStop = useCallback(() => {
		const panel = panelRef.current;
		if (panel === null) return;
		const next = hasTabbable(panel);
		// Keep the tab stop while the panel has focus; otherwise removing it
		// would drop focus to the body when a control appears under the panel.
		// The blur listener recomputes.
		if (next && document.activeElement === panel) return;
		setHasFocusableContent(next);
	}, []);
	useLayoutEffect(() => {
		const panel = panelRef.current;
		if (panel === null) return;
		updateTabStop();
		const observer = new MutationObserver(updateTabStop);
		observer.observe(panel, {
			childList: true,
			subtree: true,
			attributes: true,
			attributeFilter: [
				"disabled",
				"tabindex",
				"href",
				"contenteditable",
				"type",
				"controls",
				"hidden",
				"inert",
			],
		});
		panel.addEventListener("blur", updateTabStop);
		return () => {
			observer.disconnect();
			panel.removeEventListener("blur", updateTabStop);
		};
	}, [children, pathname, updateTabStop]);
	// The content that had shown hides while the fallback shows. The focused
	// element keeps the focus until the browser notices that it is hidden (a
	// task later in Chromium), so it is still there in this layout effect.
	useLayoutEffect(() => {
		const panel = panelRef.current;
		if (panel === null) return;
		const focused = document.activeElement;
		if (busy) {
			if (
				!(focused instanceof HTMLElement || focused instanceof SVGElement) ||
				focused === panel ||
				!panel.contains(focused)
			)
				return;
			// The panel is a tab stop while busy. It keeps the tab stop while it
			// has the focus, also after the content shows again, until it loses
			// the focus and the blur listener recomputes.
			setHasFocusableContent(false);
			focusToRestoreRef.current = focused;
			panel.focus();
			return;
		}
		const target = focusToRestoreRef.current;
		focusToRestoreRef.current = null;
		// a no-op if it cannot take the focus: removed with the content that
		// showed, or a button that is disabled now
		if (focused === panel) target?.focus();
	}, [busy]);
	if (!matched) return null;
	const value = tabValue(matched.props.path);
	return (
		<Root
			ref={panelRef}
			role="tabpanel"
			id={getTabPanelId(url, value)}
			aria-labelledby={getTabId(url, value)}
			tabIndex={hasFocusableContent && !busy ? undefined : 0}
			aria-busy={busy || undefined}
			className={className}
		>
			<Suspense fallback={suspenseFallback}>
				<Routes>{entries}</Routes>
			</Suspense>
		</Root>
	);
};

export default React.memo(RoutedTabPanelWrapper);
