import type { RouteContextType } from "../../standalone/Routes/Route";
import type { UnroutedScopeValue } from "../../standalone/Routes/UnroutedScope";

/**
 * Where a tab bar and its panels start: the url their tabs' paths follow and
 * the base of their ids
 */
export interface TabsRoute {
	/**
	 * The url the tabs' paths start at, without a trailing "/": the url of the
	 * enclosing Route, or the scope's url when they have no Route of their own
	 */
	url: string;
	/**
	 * The base of the ids of the tabs and panels (see `getTabId`): the url, in
	 * a scope with the scope's id in front, so that no two scopes share an id
	 */
	idBase: string;
}

/**
 * Where RoutedTabs and RoutedTabPanelWrapper start: at the scope, which holds
 * the open tab in state, when they have no Route of their own, else at the
 * enclosing Route.
 * Internal to RoutedTabs, not exported from the package root.
 * @param scope `useUnroutedScope()`
 * @param route The enclosing Route, `useContext(RouteContext)`
 * @param component The component's name, for the error
 * @returns The url and the id base
 * @throws Error with neither, which only happens outside of a HistoryRouter
 */
export const getTabsRoute = (
	scope: UnroutedScopeValue | null,
	route: RouteContextType | null,
	component: string,
): TabsRoute => {
	const url = scope?.url ?? route?.url;
	if (url === undefined)
		throw new Error(
			`${component}: no Route and no HistoryRouter around it, did you forget to add Components-Care Framework or HistoryRouter?`,
		);
	const trimmed = url.endsWith("/") ? url.substring(0, url.length - 1) : url;
	return { url: trimmed, idBase: scope ? scope.id + trimmed : trimmed };
};
