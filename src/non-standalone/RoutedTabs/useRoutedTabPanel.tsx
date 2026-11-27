import React from "react";
import Route, { RouteProps } from "../../standalone/Routes/Route";

/**
 * The `tab(name, element)` function of {@link useRoutedTabPanel}
 * @param name The `value` of the tab's `Tab`: one path segment, a string
 * without "/" (see `RoutedTabsProps.children`); `""` for the default tab
 * @param element The panel content, any element, e.g. `<SecurityPanel />`.
 * Not a `Route`: the entry already is the route `<name>/*`, so a Route
 * passed here would match only below it (`<name>/<its path>`) and the tab
 * would show nothing.
 * @returns The entry for RoutedTabPanelWrapper: a Route at `<name>/*`,
 * keyed by `name`
 */
const createTab = (
	name: string,
	element: React.ReactElement,
): React.ReactElement<RouteProps> => (
	<Route key={name} path={`${name}/*`} element={element} />
);

/**
 * Makes the entries of a `RoutedTabPanelWrapper`.
 *
 * The function it returns is the same on every render and in every
 * component, so a page can memoize its tab bar and panels with `useMemo`,
 * `tab` among the dependencies: when the page renders again (e.g. on every
 * keystroke in a form), the memo keeps them, and neither the `RoutedTabs`,
 * the `RoutedTabPanelWrapper` nor the open panel renders again.
 * @returns `tab(name, element)`, which makes the entry that shows `element`
 * while the tab `name` is open
 */
const useRoutedTabPanel = (): ((
	name: string,
	element: React.ReactElement,
) => React.ReactElement<RouteProps>) => createTab;

export default useRoutedTabPanel;
