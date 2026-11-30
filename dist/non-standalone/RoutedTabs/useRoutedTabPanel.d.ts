import React from "react";
import { RouteProps } from "../../standalone/Routes/Route";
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
declare const useRoutedTabPanel: () => ((name: string, element: React.ReactElement) => React.ReactElement<RouteProps>);
export default useRoutedTabPanel;
