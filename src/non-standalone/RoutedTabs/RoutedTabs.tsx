import React, { useCallback, useContext, useEffect, useRef } from "react";
import {
	buttonBaseClasses,
	styled,
	tabClasses,
	Tabs,
	tabsClasses,
	TabsClasses,
	TabsProps,
} from "@mui/material";
import useCCThemeProps from "../../utils/internal/useCCThemeProps";
import useLocation from "../../standalone/Routes/useLocation";
import { RouteContext } from "../../standalone/Routes/Route";
import { useUnroutedScope } from "../../standalone/Routes/UnroutedScope";
import useNavigate from "../../standalone/Routes/useNavigate";
import { decodeSegment } from "../../standalone/Routes/matchPath";
import focusRing from "../../utils/internal/focusRing";
import wrapperRootShouldForwardProp from "../../utils/internal/wrapperRootShouldForwardProp";
import combineClassNames from "../../utils/combineClassNames";
import { getTabId, getTabPanelId } from "./tabPanelIds";
import { getTabsRoute } from "./tabsRoute";

/**
 * The name of the tablist (`role="tablist"`), which every `RoutedTabs` needs:
 * screen readers announce it when they enter the bar and list it among the
 * page's widgets, so it says what the tabs switch between. Pass
 * `aria-label`, `aria-labelledby`, or both; a bar without either does not
 * compile.
 */
export type RoutedTabsNameProps =
	| {
			/**
			 * The tablist's name: a translated text that says what the tabs switch
			 * between, e.g. "User details" for a user's Main, Roles and Permissions
			 * tabs. Set on the `role="tablist"` element. Required unless
			 * `aria-labelledby` is set, which takes precedence when both are.
			 */
			"aria-label": string;
			/**
			 * The id of the element that names the tablist, such as a visible
			 * heading above the bar, or several ids separated by spaces. Set on the
			 * `role="tablist"` element. Takes precedence over `aria-label`.
			 * Default: none, the tablist is named by `aria-label`.
			 */
			"aria-labelledby"?: string;
	  }
	| {
			/**
			 * The tablist's name: a translated text that says what the tabs switch
			 * between. Optional next to `aria-labelledby`, which takes precedence:
			 * screen readers then ignore it. Default: none.
			 */
			"aria-label"?: string;
			/**
			 * The id of the element that names the tablist, such as a visible
			 * heading above the bar (the record's title above a record form's tabs),
			 * or several ids separated by spaces. Set on the `role="tablist"`
			 * element. Required unless `aria-label` is set.
			 */
			"aria-labelledby": string;
	  };

/**
 * The props of {@link RoutedTabs} besides its name ({@link RoutedTabsNameProps}):
 * MUI's `TabsProps` without `value` and `onChange`, which come from the URL.
 * To derive a wrapper's props, extend this interface and intersect the result
 * with `RoutedTabsNameProps`, or use `DistributiveOmit<RoutedTabsProps, …>`.
 */
export interface RoutedTabsBaseProps extends Omit<
	TabsProps,
	"value" | "onChange" | "aria-label" | "aria-labelledby"
> {
	/**
	 * The MUI `Tab` elements. Each Tab's `value` is one path segment, a string
	 * without "/", equal to the `name` of its panel in
	 * `useRoutedTabPanel()(name, element)`. The selected Tab is the one whose
	 * `value` is the first path segment after the enclosing Route's url, read
	 * as the panels' Routes read it, so the Tab whose panel is shown is the one
	 * selected: percent-decoded and case-insensitive (`/settings/Security` and
	 * `/settings/my%20tab` select the Tabs `"security"` and `"my tab"`), and a
	 * "//" counts as one "/". The Tab with
	 * `value=""` is the default tab: it is selected at the route's own url,
	 * and also when no Tab has the segment (a stale link, a Tab that is not
	 * rendered, a path inside the default panel). Without a default tab, no
	 * tab is selected then. Opening a Tab navigates to the route's url
	 * followed by its value (`/settings/security`); the default tab navigates
	 * to the route's own url (`/settings`, without a trailing "/"). Without a
	 * Route of its own the bar keeps the same path in state instead of the URL
	 * (see `RoutedTabs`).
	 *
	 * In development, a Tab whose value is not one path segment logs a warning
	 * (once per bar and Tab): a value with "/", which is never selected, and a
	 * value that is not a string, such as the index MUI gives a Tab without
	 * `value`.
	 *
	 * Each Tab gets `disableFocusRipple` unless it sets the prop itself: a
	 * keyboard-focused tab shows the focus ring, and MUI's pulsating focus
	 * ripple would cover its label. A click still shows the ripple.
	 *
	 * Each Tab also gets an `id` and an `aria-controls` naming the panel that
	 * `RoutedTabPanelWrapper` renders for its value, so a screen reader reads
	 * the panel as the tab's ("Security tab panel"). A Tab that sets those
	 * props itself has them replaced: the wrapper derives them from the route's
	 * url and the value. See `linkTabsToPanels` for a bar without a wrapper.
	 */
	children: React.ReactNode;
	/**
	 * Whether a `RoutedTabPanelWrapper` under the same Route renders this bar's
	 * panels. When `true` (the default) each Tab gets the `id` and
	 * `aria-controls` of its panel. Set `false` for a bar that only navigates
	 * (no panels, or panels not rendered by the wrapper): the Tabs then get
	 * neither, so no `aria-controls` points at an element that does not exist.
	 * The wrapper itself still gives its panel an `id` and `aria-labelledby`;
	 * for a panel of your own, keep the default and set
	 * `id={getTabPanelId(url, value)}` and
	 * `aria-labelledby={getTabId(url, value)}` on it. That takes a Route of the
	 * bar's own: without one (see `RoutedTabs`) the ids come from the state
	 * that holds the open tab, which only the wrapper reads.
	 */
	linkTabsToPanels?: boolean;
	/**
	 * How the tabs share the bar. Default: `"scrollable"`, unlike MUI's
	 * `Tabs`, so that every tab can be reached at any width (a phone, or 400%
	 * zoom).
	 * - `"scrollable"`: each tab as wide as its label, starting at the bar's
	 *   start edge. When the tabs do not fit, the bar scrolls (swipe, the
	 *   arrow keys, or the scroll buttons, see `scrollButtons` and
	 *   `allowScrollButtonsMobile`).
	 * - `"fullWidth"`: the tabs share the bar's width equally, as in MUI.
	 *   A tab never gets narrower than its longest word: when the tabs do not
	 *   fit, the bar scrolls like the `"scrollable"` one instead of cutting
	 *   them off. A vertical bar keeps MUI's `fullWidth`.
	 * - `"standard"`: MUI's fixed bar. It does not scroll, so tabs that do not
	 *   fit are cut off and cannot be swiped into view: only for a bar that
	 *   fits at 320px.
	 *
	 * A theme sets another default under `CcRoutedTabs.defaultProps`. This
	 * component always passes `variant`, `centered` and
	 * `allowScrollButtonsMobile` to MUI's `Tabs`, so the theme's
	 * `MuiTabs.defaultProps` for those three do not reach it.
	 */
	variant?: TabsProps["variant"];
	/**
	 * Centers the tabs while they fit; when they do not, they start at the
	 * bar's start edge, so the first one is not cut off. Works with every
	 * variant, also with the default `"scrollable"` (MUI's own `centered` takes
	 * effect only with `"standard"`). Default: `false`. The list has no
	 * `MuiTabs-centered` class.
	 */
	centered?: boolean;
	/**
	 * Shows the scroll buttons of a scrolling bar on phones (below `sm`) too,
	 * so that its tabs can be scrolled without swiping and it shows that more
	 * tabs exist. Default: `true`, unlike MUI's `Tabs`. With
	 * `scrollButtons="auto"` (MUI's default) they appear only while the tabs
	 * do not fit; `scrollButtons={false}` hides them at every width.
	 */
	allowScrollButtonsMobile?: boolean;
	/**
	 * Class names that MUI's `Tabs` adds to its elements, as on MUI's `Tabs`:
	 * `root` to the root, `scroller`, `list` (the tablist), `indicator` and
	 * `scrollButtons` to theirs, and the state keys (`vertical`, `fixed`,
	 * `scrollableX`, …) where MUI adds its own state classes. A `"fullWidth"`
	 * bar scrolls (see `variant`), so its scroller gets `scrollableX`, not
	 * `fixed`. There is no `centered` key: the bar centers its tabs with the
	 * `CcRoutedTabs-centered` class on its root (see `centered`).
	 * A theme sets default classes under `CcRoutedTabs.defaultProps`. As on
	 * MUI's `Tabs`, classes from either replace the theme's
	 * `MuiTabs.defaultProps.classes`. Default: none, so those apply.
	 */
	classes?: Partial<Omit<TabsClasses, "centered">>;
}

/**
 * The props of {@link RoutedTabs}: {@link RoutedTabsBaseProps} and the
 * tablist's name, `aria-label` or `aria-labelledby` (required, see
 * {@link RoutedTabsNameProps}). A union, so an interface cannot extend it, and
 * a plain `Omit` of it loses the requirement: use `DistributiveOmit`.
 */
export type RoutedTabsProps = RoutedTabsBaseProps & RoutedTabsNameProps;

export type RoutedTabsClassKey = "root";

/**
 * MUI's Tabs with the library's focus ring on a keyboard-focused Tab
 * (`Mui-focusVisible`): an outline, which forced colors keep, 4px inside the
 * tab's edge, where MUI draws its own Tab ring when the theme sets
 * `focusVisible`, so neither the scroller nor the selection indicator covers
 * it. With `textColor="inherit"` (tabs on a colored bar such as an AppBar)
 * the ring takes the tab's text color, which contrasts with the bar where the
 * primary color may not, and the focused tab is fully opaque, as MUI's ring
 * makes it. When the theme sets `focusVisible`, MUI's ring is the one shown.
 *
 * `CcRoutedTabs-centered` centers the tabs only while they fit (`safe
 * center`), so overflow goes to the end edge, where the bar scrolls, and not
 * past the start edge, where nothing can scroll to it.
 * `CcRoutedTabs-fullWidth` is a scrollable bar whose tabs share its width
 * equally, as MUI's `fullWidth` tabs do, but no tab gets narrower than its
 * longest word.
 *
 * In forced-colors mode (Windows contrast themes) the selection indicator is
 * drawn in the system's selection color (`Highlight`). Forced colors would
 * paint its background in the canvas color and give every label the same
 * text color, so nothing would show which tab is open.
 */
const RoutedTabsRoot = styled(Tabs, {
	name: "CcRoutedTabs",
	slot: "root",
	shouldForwardProp: wrapperRootShouldForwardProp,
})(({ theme }) => ({
	[`& .${tabClasses.root}.${buttonBaseClasses.focusVisible}`]: focusRing(
		theme,
		-6,
	),
	...(!theme.focusVisible && {
		[`& .${tabClasses.textColorInherit}.${buttonBaseClasses.focusVisible}`]: {
			outlineColor: "currentColor",
			opacity: 1,
		},
	}),
	[`&.CcRoutedTabs-centered .${tabsClasses.list}`]: {
		justifyContent: "safe center",
	},
	[`&.CcRoutedTabs-fullWidth .${tabClasses.root}`]: {
		flexGrow: 1,
		flexBasis: 0,
		maxWidth: "none",
		minWidth: "min-content",
	},
	"@media (forced-colors: active)": {
		[`& .${tabsClasses.indicator}`]: {
			forcedColorAdjust: "none",
			backgroundColor: "Highlight",
		},
	},
}));

/**
 * The props of a Tab that this component reads, and the `id` and
 * `aria-controls` it sets
 */
interface TabChildProps extends React.AriaAttributes {
	/** The id that a panel's `aria-labelledby` points at */
	id?: string;
	/** MUI's value of the Tab; its index in the bar when it has none */
	value?: unknown;
	/** Set by the Tab itself to keep MUI's pulsating focus ripple */
	disableFocusRipple?: boolean;
}

/**
 * A child of the Tabs that MUI renders, with the value MUI gives it
 */
interface TabEntry {
	/** The element */
	child: React.ReactElement<TabChildProps>;
	/** Its `value`, or its index among the elements when it has none */
	value: unknown;
}

/**
 * The children MUI's `Tabs` renders, in its order, with the value it gives
 * each: the element's `value`, or its index among the elements when it has
 * none.
 * @param children The Tabs' children
 * @returns The elements with their values
 */
const getTabEntries = (children: React.ReactNode): TabEntry[] =>
	React.Children.toArray(children)
		.filter(React.isValidElement<TabChildProps>)
		.map((child, index) => ({
			child,
			value: child.props.value === undefined ? index : child.props.value,
		}));

/**
 * Adds to each Tab the `id` its panel's `aria-labelledby` points at and the
 * `aria-controls` of that panel, and turns MUI's focus ripple off on each Tab
 * that does not set `disableFocusRipple` itself.
 * @param entries The Tabs' children with their values
 * @param idBase The url of the enclosing Route, or of the state scope, for the
 * ids (see `getTabsRoute`)
 * @param linkTabsToPanels Whether the Tabs get the `id` and `aria-controls`
 * @returns The Tab elements with the props set
 */
const withTabProps = (
	entries: TabEntry[],
	idBase: string,
	linkTabsToPanels: boolean,
): React.ReactNode =>
	entries.map(({ child, value }) =>
		child.type === React.Fragment
			? child
			: React.cloneElement(child, {
					...(linkTabsToPanels && {
						id: getTabId(idBase, value),
						"aria-controls": getTabPanelId(idBase, value),
					}),
					...(child.props.disableFocusRipple === undefined && {
						disableFocusRipple: true,
					}),
				}),
	);

/**
 * The value of the Tab whose panel `RoutedTabPanelWrapper` shows, for MUI's
 * `Tabs`. The location's first segment after the enclosing Route's url is read
 * as the panels' Routes read it: empty segments ("//") are skipped, it is
 * percent-decoded and compared case-insensitively. A value with "/" spans
 * several segments, so its Tab is never selected. When no Tab has the segment,
 * the default panel (the catch-all) is shown, so it is the default tab (`""`)
 * if the bar has one, else `false`: no tab, and no error from MUI for a value
 * no Tab has.
 * @param entries The Tabs with their values
 * @param pathname The location pathname
 * @param url The enclosing Route's url, made of the location's segments that
 * the Route matched
 * @returns The value of the selected Tab, `false` for none
 */
const getCurrentValue = (
	entries: TabEntry[],
	pathname: string,
	url: string,
): unknown => {
	const depth = url.split("/").filter((part) => part).length;
	const segment = pathname.split("/").filter((part) => part)[depth];
	const wanted =
		segment === undefined ? "" : decodeSegment(segment).toLowerCase();
	const match = entries.find(({ value }) => {
		const text = String(value);
		return !text.includes("/") && text.toLowerCase() === wanted;
	});
	if (match) return match.value;
	return entries.some(({ value }) => value === "") ? "" : false;
};

/**
 * The development warning for a Tab whose value is not one path segment, a
 * string without "/". A fragment gets none: MUI logs an error for it.
 * @param entry The Tab with its value
 * @param index Its index among the Tabs, as MUI counts them
 * @returns The warning, `null` for a value that is one segment
 */
const getTabValueWarning = (
	{ child, value }: TabEntry,
	index: number,
): string | null => {
	if (child.type === React.Fragment) return null;
	const advice =
		'Give each Tab a value that is one path segment, a string without "/", and its panel the same name: tab(value, …).';
	if (child.props.value === undefined)
		return `RoutedTabs: the Tab at index ${index} has no value, so MUI gives it its index. ${advice}`;
	if (typeof value !== "string")
		return `RoutedTabs: the value of the Tab at index ${index} is ${String(value)}, not a string. ${advice}`;
	if (value.includes("/"))
		return `RoutedTabs: the Tab value "${value}" has a "/", so the Tab is never selected. ${advice}`;
	return null;
};

/**
 * MUI `Tabs` whose selected tab is a segment of the URL (see `children`).
 * Every bar is named, by `aria-label` or `aria-labelledby` (see
 * `RoutedTabsNameProps`): `<RoutedTabs aria-label={t("tabs.label")}>`.
 *
 * Where the URL is not the tabs' own, the bar and its `RoutedTabPanelWrapper`
 * keep the open tab in component state instead, as MUI's `Tabs` with a
 * `value` state do: in a dialog pushed with `useDialogContext` (a navigation
 * to another path would close it), in a Form with `disableRouting` (the URL
 * is the page's around it, e.g. in a `disableRouting` CRUD's record page),
 * and outside of every Route. So one form page works routed and in a dialog.
 * The tabs behave as in the URL, nested bars included (opening an outer tab
 * opens the default tab of the bar in its panel), except that opening a tab
 * adds no history entry, so Back does not go to the tab before, and that a
 * new dialog or Form, e.g. a CRUD's next record, starts on the default tab.
 * Under a Route rendered inside such a dialog or Form, e.g. one of a
 * HistoryRouter on a memory history, the tabs route in the URL again.
 *
 * Opening a tab pushes its URL (the route's own url for the default tab, see
 * `children`) and keeps the scroll position of the page
 * (`preventScrollReset`, see `useNavigate`): the bar, the focused tab and the
 * panel stay where the user is.
 * The bar scrolls when its tabs do not fit, with scroll buttons also on
 * phones (see `variant`, `centered` and `allowScrollButtonsMobile`), so every
 * tab can be reached at 320px.
 * A keyboard-focused tab shows a 2px focus ring inside its edge, in the
 * primary color, or in the tab's text color with `textColor="inherit"` (tabs
 * on an AppBar); MUI's own ring when the theme sets `focusVisible`. In
 * forced-colors mode (Windows contrast themes) the selection indicator under
 * the open tab is drawn in the system's selection color (`Highlight`), so it
 * stays visible there. The theme sets default props under
 * `CcRoutedTabs.defaultProps` and styles it under `CcRoutedTabs` (`root` is
 * the Tabs root).
 * A `ref` gets the Tabs root, the `div` around the scroll buttons and the
 * tablist, as on MUI's `Tabs`.
 * @param inProps The props
 * @param ref The ref of the Tabs root
 */
const RoutedTabs = React.forwardRef(function RoutedTabs(
	inProps: RoutedTabsProps,
	ref: React.ForwardedRef<HTMLDivElement>,
) {
	const props = useCCThemeProps({ props: inProps, name: "CcRoutedTabs" });
	const {
		linkTabsToPanels = true,
		variant = "scrollable",
		centered = false,
		allowScrollButtonsMobile = true,
		className,
		onFocus,
		...tabsProps
	} = props;
	// MUI's fullWidth bar never scrolls: a scrollable one whose tabs grow
	const fullWidth =
		variant === "fullWidth" && tabsProps.orientation !== "vertical";
	const location = useLocation();
	const { search, hash } = location;
	// without a Route of its own, the scope holds the open tab, as the URL would
	const scope = useUnroutedScope();
	const route = useContext(RouteContext);
	const { url, idBase } = getTabsRoute(scope, route, "RoutedTabs");
	const pathname = scope ? scope.pathname : location.pathname;
	const setScopePathname = scope?.setPathname;
	const navigate = useNavigate();
	const handleChange = useCallback(
		(_evt: React.ChangeEvent<unknown>, value: string) => {
			if (setScopePathname) {
				setScopePathname(
					value === "" ? url || "/" : url + "/" + encodeURIComponent(value),
				);
				return;
			}
			navigate(
				{
					// the default tab is the route's own url, without a trailing "/"
					pathname: value === "" ? url || "/" : url + "/" + value,
					search,
					hash,
				},
				// the user stays on the page, with the bar and the focused tab in view
				{ preventScrollReset: true },
			);
		},
		[setScopePathname, navigate, url, search, hash],
	);
	// The browser scrolls a focused tab only until part of it shows, so the
	// edge of the bar or a scroll button could cut it off. (jsdom has no
	// scrollIntoView.)
	const handleFocus = useCallback(
		(evt: React.FocusEvent<HTMLDivElement>) => {
			onFocus?.(evt);
			if (evt.target.getAttribute("role") === "tab") {
				evt.target.scrollIntoView?.({ block: "nearest", inline: "nearest" });
			}
		},
		[onFocus],
	);
	const { children } = tabsProps;
	const entries = getTabEntries(children);
	const current = getCurrentValue(entries, pathname, url);
	// development: name each Tab whose value is not one path segment, once per
	// bar and Tab
	const warnedTabs = useRef<Set<string> | null>(null);
	useEffect(() => {
		if (process.env.NODE_ENV !== "development") return;
		if (!warnedTabs.current) warnedTabs.current = new Set();
		const warned = warnedTabs.current;
		getTabEntries(children).forEach((entry, index) => {
			const warning = getTabValueWarning(entry, index);
			if (warning === null || warned.has(warning)) return;
			warned.add(warning);
			// eslint-disable-next-line no-console
			console.warn(warning);
		});
	}, [children]);
	return (
		<RoutedTabsRoot
			{...tabsProps}
			ref={ref}
			className={combineClassNames([
				className,
				centered && "CcRoutedTabs-centered",
				fullWidth && "CcRoutedTabs-fullWidth",
			])}
			variant={fullWidth ? "scrollable" : variant}
			// centered by the class above, which also works with "scrollable"
			centered={false}
			allowScrollButtonsMobile={allowScrollButtonsMobile}
			value={current}
			onChange={handleChange}
			onFocus={handleFocus}
		>
			{withTabProps(entries, idBase, linkTabsToPanels)}
		</RoutedTabsRoot>
	);
});

export default React.memo(RoutedTabs);
