import React, { useContext, useId, useMemo, useState } from "react";
import { RouteContext, RouteContextType } from "./Route";

/**
 * The value of {@link UnroutedScopeContext}: a part of the app whose content
 * does not own the URL, and the tabs open in it
 */
export interface UnroutedScopeValue {
	/**
	 * The nearest Route around the scope, null outside of every Route. Below
	 * the scope, a component whose nearest Route is still this one has no Route
	 * of its own: the URL belongs to the page around the scope. A Route
	 * rendered inside the scope is its content's own, and so are the routes of
	 * a HistoryRouter inside it.
	 */
	route: RouteContextType | null;
	/**
	 * Unique in the document: the base of the ids of the tabs and panels in
	 * the scope
	 */
	id: string;
	/**
	 * Plays the part of a Route's url: "" at the scope itself, and inside the
	 * panel of an open tab the path of that tab, e.g. "/access" in the panel of
	 * the tab "access"
	 */
	url: string;
	/**
	 * The open tabs of the scope, as the URL would hold them: "/access/security"
	 * while the tab "access" is open and, in its panel, the tab "security";
	 * "/" while the default tabs are. Each segment is encoded with
	 * `encodeURIComponent`.
	 */
	pathname: string;
	/**
	 * Opens the tabs of a path, e.g. "/access"
	 */
	setPathname: (pathname: string) => void;
}

/**
 * The nearest {@link UnroutedScope}, null outside of every one. Read it with
 * {@link useUnroutedScope}.
 * Internal to the routing and RoutedTabs, not exported from the package root.
 */
export const UnroutedScopeContext =
	React.createContext<UnroutedScopeValue | null>(null);

/**
 * Props of {@link UnroutedScope}
 */
export interface UnroutedScopeProps {
	/**
	 * Whether the content does not own the URL. `false` passes the scope around
	 * it on, so that the prop can change without remounting the content.
	 * Default: true
	 */
	active?: boolean;
	/**
	 * The content
	 */
	children: React.ReactNode;
}

/**
 * Marks content that does not own the URL: `RoutedTabs` and
 * `RoutedTabPanelWrapper` in it that have no Route of their own (see
 * {@link UnroutedScopeValue.route}) keep the open tab in this component's state
 * instead of the URL. HistoryRouter renders one around its content (outside
 * of every Route), DialogContextProvider one around each pushed dialog, and a
 * `disableRouting` Form one around its page. Its state lives as long as it
 * does: a new dialog or Form starts on the default tabs.
 * Internal to the routing, not exported from the package root.
 * @param props The props
 */
const UnroutedScope = (props: UnroutedScopeProps) => {
	const { active = true, children } = props;
	const parent = useContext(UnroutedScopeContext);
	const route = useContext(RouteContext);
	const id = useId();
	const [pathname, setPathname] = useState("/");
	const own = useMemo(
		(): UnroutedScopeValue => ({ route, id, url: "", pathname, setPathname }),
		[route, id, pathname],
	);
	return (
		<UnroutedScopeContext.Provider value={active ? own : parent}>
			{children}
		</UnroutedScopeContext.Provider>
	);
};

/**
 * The scope whose state holds the open tab of a RoutedTabs and its panels, or
 * null when they have a Route of their own, whose URL holds it: the nearest
 * {@link UnroutedScope} if no Route is rendered between it and the caller.
 * Internal to the routing and RoutedTabs, not exported from the package root.
 * @returns The scope, null under a Route of the caller's own
 */
export const useUnroutedScope = (): UnroutedScopeValue | null => {
	const route = useContext(RouteContext);
	const scope = useContext(UnroutedScopeContext);
	return scope && scope.route === route ? scope : null;
};

export default React.memo(UnroutedScope);
