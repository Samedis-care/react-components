import React from "react";
import {
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	onTestFinished,
	vi,
} from "vitest";
import {
	act,
	cleanup,
	fireEvent,
	render,
	renderHook,
	screen,
} from "@testing-library/react";
import { createTheme, List, ThemeProvider } from "@mui/material";
import {
	Action,
	createBrowserHistory,
	createHashHistory,
	createMemoryHistory,
	createPath,
	History,
} from "history";
import MaterialMenuItem from "../../src/standalone/Portal/MenuItem/Material";
import type { MenuItemProps } from "../../src/standalone/Portal/Menu";
import HistoryRouter from "../../src/standalone/Routes/HistoryRouter";
import Route from "../../src/standalone/Routes/Route";
import Routes from "../../src/standalone/Routes/Routes";
import useLocation from "../../src/standalone/Routes/useLocation";
import RoutedMenu, {
	IRoutedMenuItemDefinition,
	IRoutedMenuProps,
	useRoutedMenuLogic,
	UseRoutedMenuLogicResult,
} from "../../src/non-standalone/Portal/Menu";

beforeEach(() => {
	// useNavigate scrolls the window to the top; jsdom does not implement it
	vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
});

afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
});

const theme = createTheme();

const Wrap = ({ children }: { children: React.ReactNode }) => (
	<List>{children}</List>
);

/** The entry button whose text is exactly `title` (also inside a collapsed group) */
const entry = (title: string) => {
	const found = screen
		.getAllByRole("button", { hidden: true })
		.filter((b) => b.textContent === title);
	if (found.length !== 1)
		throw new Error(`${found.length} entries titled "${title}"`);
	return found[0];
};

/** The titles of all rendered entries, in DOM order */
const titles = () =>
	screen.getAllByRole("button", { hidden: true }).map((b) => b.textContent);
/** The titles of the highlighted (active) entries */
const selected = () =>
	screen
		.queryAllByRole("button", { hidden: true })
		.filter((b) => b.classList.contains("Mui-selected"))
		.map((b) => b.textContent);
/** "less" for an expanded group, "more" for a collapsed one, "none" for a leaf */
const chevron = (el: HTMLElement) =>
	el.querySelector("[data-testid=ExpandLessIcon]")
		? "less"
		: el.querySelector("[data-testid=ExpandMoreIcon]")
			? "more"
			: "none";

const middleClick = (el: HTMLElement, button = 1) =>
	fireEvent(el, new MouseEvent("auxclick", { bubbles: true, button }));

type MenuOverrides = Partial<Omit<IRoutedMenuProps, "definition">>;

/** Renders RoutedMenu inside a HistoryRouter of `history` */
const mountWith = <H extends History>(
	defs: IRoutedMenuItemDefinition[],
	history: H,
	props: MenuOverrides = {},
) => {
	const result = render(
		<ThemeProvider theme={theme}>
			<HistoryRouter history={history}>
				<RoutedMenu
					definition={defs}
					wrapper={Wrap}
					menuItem={MaterialMenuItem}
					{...props}
				/>
			</HistoryRouter>
		</ThemeProvider>,
	);
	return { history, ...result };
};

/** Renders RoutedMenu with a memory history that starts at `start` */
const mount = (
	defs: IRoutedMenuItemDefinition[],
	start: string,
	props: MenuOverrides = {},
) => mountWith(defs, createMemoryHistory({ initialEntries: [start] }), props);

const leaf = (
	title: string,
	route?: string,
	extra: Partial<IRoutedMenuItemDefinition> = {},
): IRoutedMenuItemDefinition => ({
	title,
	route,
	shouldRender: true,
	...extra,
});

/** Profile and Users, defined once (the hook's definition stays the same) */
const USERS_MENU = [leaf("Profile", "/profile"), leaf("Users", "/users")];

// ---------------------------------------------------------------------------
// Bugs: these tests assert the expected behavior and fail until fixed
// ---------------------------------------------------------------------------

const group = (
	title: string,
	children: IRoutedMenuItemDefinition[],
	extra: Partial<IRoutedMenuItemDefinition> = {},
): IRoutedMenuItemDefinition => ({
	title,
	shouldRender: true,
	children,
	...extra,
});

// ---------------------------------------------------------------------------
// Bugs: these tests assert the expected behavior and fail until fixed
// ---------------------------------------------------------------------------

describe("RoutedMenu bugs", () => {
	it("[ISSUE-3479-ITEM-1] a right click on a routed entry does not open a tab", () => {
		const open = vi.spyOn(window, "open").mockImplementation(() => null);
		mount([leaf("Profile", "/profile"), leaf("Users", "/users")], "/profile");
		middleClick(entry("Users"), 2);
		expect(open).not.toHaveBeenCalled();
	});
	it("[ISSUE-3479-ITEM-1] useRoutedMenuLogic's entries react to the middle button only, also in a custom rendering", () => {
		const open = vi.spyOn(window, "open").mockImplementation(() => null);
		const onAuxClick = vi.fn();
		// an app's own menu: the converted handlers go onto its elements unfiltered
		const Custom = (props: { definition: IRoutedMenuItemDefinition[] }) => {
			const { definition } = useRoutedMenuLogic(props);
			return (
				<>
					{definition.map((def) => (
						<button
							key={def.title}
							type={"button"}
							onClick={def.onClick}
							onAuxClick={def.onAuxClick}
						>
							{def.title}
						</button>
					))}
				</>
			);
		};
		const history = createMemoryHistory({ initialEntries: ["/profile"] });
		render(
			<HistoryRouter history={history}>
				<Custom
					definition={[
						leaf("Profile", "/profile"),
						leaf("Users", "/users", { onAuxClick }),
					]}
				/>
			</HistoryRouter>,
		);
		// right, back and forward
		for (const button of [2, 3, 4]) middleClick(entry("Users"), button);
		expect(open).not.toHaveBeenCalled();
		expect(onAuxClick).not.toHaveBeenCalled();
		middleClick(entry("Users"));
		expect(open.mock.calls).toEqual([["/users"]]);
		expect(onAuxClick).toHaveBeenCalledTimes(1);
		expect(history.location.pathname).toBe("/profile");
	});
	it("[ISSUE-3498-ITEM-1] params of a route inside a group are filled from the current URL", () => {
		const { history } = mount(
			[
				leaf("Home", "/"),
				group("Project", [
					leaf("Review", "/projects/:id/review"),
					leaf("Capture", "/projects/:id/capture"),
				]),
			],
			"/projects/42/review",
		);
		fireEvent.click(entry("Capture"));
		expect(history.location.pathname).toBe("/projects/42/capture");
	});
	it("[ISSUE-3498-ITEM-1] a param in the first segment is filled from a nested entry, also for the new-tab gestures", () => {
		const open = vi.spyOn(window, "open").mockImplementation(() => null);
		const { history } = mount(
			[
				leaf("Home", "/"),
				group("Tenant", [leaf("A", "/:tenant/a"), leaf("B", "/:tenant/b")]),
			],
			"/t1/a",
		);
		fireEvent.click(entry("B"), { ctrlKey: true });
		middleClick(entry("B"));
		expect(open.mock.calls).toEqual([["/t1/b", "_blank"], ["/t1/b"]]);
		fireEvent.click(entry("B"));
		expect(history.location.pathname).toBe("/t1/b");
	});
	it("[ISSUE-3498-ITEM-1] an entry whose route needs a param that the current URL does not provide is hidden", () => {
		// the development error is tested below
		vi.spyOn(console, "error").mockImplementation(() => undefined);
		const defs = [
			leaf("Home", "/"),
			leaf("Tenant page", "/:tenant/page"),
			group("Apps", [
				leaf("Y", "/apps/:app/y"),
				// the URL has a value for :app, none for :appId
				leaf("X", "/apps/:appId/x"),
			]),
			leaf("Project", "/projects/:id"),
		];
		mount(defs, "/apps/a1/y");
		expect(titles()).toEqual(["Home", "Apps", "Y"]);
		cleanup();
		mount(defs, "/projects/7");
		expect(titles()).toEqual(["Home", "Apps", "Project"]);
	});
	it("[ISSUE-3498-ITEM-1] useRoutedMenuLogic hides an entry with an unresolved param, and its handlers do not navigate", () => {
		vi.spyOn(console, "error").mockImplementation(() => undefined);
		const open = vi.spyOn(window, "open").mockImplementation(() => null);
		const onClick = vi.fn();
		const onAuxClick = vi.fn();
		const history = createMemoryHistory({ initialEntries: ["/"] });
		const { result } = renderHook(
			() =>
				useRoutedMenuLogic({
					definition: [
						leaf("Home", "/"),
						leaf("Tenant page", "/:tenant/page", { onClick, onAuxClick }),
					],
				}),
			{
				wrapper: ({ children }) => (
					<HistoryRouter history={history}>{children}</HistoryRouter>
				),
			},
		);
		const [home, tenantPage] = result.current.definition;
		expect(home.shouldRender).toBe(true);
		expect(tenantPage.shouldRender).toBe(false);
		// an app's own renderer that shows it anyway
		const click = { button: 0 } as React.MouseEvent;
		act(() => tenantPage.onClick?.(click));
		act(() => tenantPage.onClick?.({ ...click, ctrlKey: true }));
		act(() => tenantPage.onAuxClick?.({ ...click, button: 1 }));
		expect(onClick).toHaveBeenCalledTimes(2);
		expect(onAuxClick).toHaveBeenCalledTimes(1);
		expect(open).not.toHaveBeenCalled();
		expect(history.index).toBe(0);
		expect(history.location.pathname).toBe("/");
	});

	/** Entries with unresolved params on "/", and two the app hides itself */
	const UNRESOLVED = (): IRoutedMenuItemDefinition[] => [
		leaf("Home", "/"),
		leaf("Tenant page", "/:tenant/page"),
		group("Project", [leaf("Capture", "/projects/:id/:step")]),
		leaf("Tenant", "/:tenant"),
		leaf("Admin", "/:tenant/admin", { shouldRender: false }),
		group("Hidden", [leaf("X", "/:tenant/x")], { shouldRender: false }),
	];
	it("[ISSUE-3498-ITEM-1] in development, each hidden entry and missing param is reported once per mounted menu", () => {
		vi.stubEnv("NODE_ENV", "development");
		const error = vi
			.spyOn(console, "error")
			.mockImplementation(() => undefined);
		const history = createMemoryHistory({ initialEntries: ["/"] });
		const defs = UNRESOLVED();
		const renderMenu = () =>
			render(
				<React.StrictMode>
					<ThemeProvider theme={theme}>
						<HistoryRouter history={history}>
							<RoutedMenu
								definition={defs}
								wrapper={Wrap}
								menuItem={MaterialMenuItem}
							/>
						</HistoryRouter>
					</ThemeProvider>
				</React.StrictMode>,
			);
		const reports = [
			[
				expect.stringMatching(
					/^RoutedMenu: the entry "Tenant page" \(route "\/:tenant\/page"\) is hidden, because the current URL "\/" has no value for its param ":tenant"/,
				),
			],
			[
				expect.stringMatching(
					/the entry "Project > Capture" \(route "\/projects\/:id\/:step"\) .* its param ":id"/,
				),
			],
			[
				expect.stringMatching(
					/the entry "Project > Capture" \(route "\/projects\/:id\/:step"\) .* its param ":step"/,
				),
			],
			[
				expect.stringMatching(
					/the entry "Tenant" \(route "\/:tenant"\) .* its param ":tenant"/,
				),
			],
		];
		try {
			const { rerender } = renderMenu();
			expect(titles()).toEqual(["Home", "Project"]);
			expect(error.mock.calls).toEqual(reports);
			// away (where /:tenant reads the tenant) and back, a rebuilt definition
			act(() => history.push("/other"));
			act(() => history.back());
			defs.splice(0, defs.length, ...UNRESOLVED());
			rerender(
				<React.StrictMode>
					<ThemeProvider theme={theme}>
						<HistoryRouter history={history}>
							<RoutedMenu
								definition={[...defs]}
								wrapper={Wrap}
								menuItem={MaterialMenuItem}
							/>
						</HistoryRouter>
					</ThemeProvider>
				</React.StrictMode>,
			);
			expect(error).toHaveBeenCalledTimes(4);
			// a menu mounted anew reports again
			cleanup();
			renderMenu();
			expect(error).toHaveBeenCalledTimes(8);
		} finally {
			vi.unstubAllEnvs();
		}
	});
	it("[ISSUE-3498-ITEM-1] in production, the entry is only hidden", () => {
		vi.stubEnv("NODE_ENV", "production");
		const error = vi
			.spyOn(console, "error")
			.mockImplementation(() => undefined);
		try {
			mount(UNRESOLVED(), "/");
			expect(titles()).toEqual(["Home", "Project"]);
			expect(error).not.toHaveBeenCalled();
		} finally {
			vi.unstubAllEnvs();
		}
	});
	it("[ISSUE-3498-ITEM-2] a path that matches no entry clears the highlight", () => {
		const { history } = mount(
			[leaf("Profile", "/profile"), leaf("Users", "/users")],
			"/users",
		);
		expect(selected()).toEqual(["Users"]);
		act(() => history.push("/not-in-menu"));
		expect(selected()).toEqual([]);
	});
	it("[ISSUE-3498-ITEM-2] an action entry clicked on a path that matches no entry is not left highlighted", () => {
		mount(
			[
				leaf("Profile", "/profile"),
				leaf("Logout", undefined, { onClick: vi.fn() }),
			],
			"/elsewhere",
		);
		fireEvent.click(entry("Logout"));
		expect(selected()).toEqual([]);
	});
	it("[ISSUE-3498-ITEM-2] a click never renders an entry that the URL does not match as active, not even for one render", () => {
		vi.spyOn(window, "open").mockImplementation(() => null);
		const activeRenders: string[] = [];
		const Recording = React.memo(function Recording(props: MenuItemProps) {
			if (props.active) activeRenders.push(props.title);
			return <MaterialMenuItem {...props} />;
		});
		const { history } = mount(
			[
				leaf("Profile", "/profile"),
				leaf("Users", "/users"),
				leaf("Logout", undefined, { onClick: vi.fn() }),
			],
			"/users",
			{ menuItem: Recording },
		);
		activeRenders.length = 0;
		// on a matched path: the URL's entry stays the only active one
		fireEvent.click(entry("Logout"));
		fireEvent.click(entry("Profile"), { ctrlKey: true });
		expect(activeRenders).toEqual([]);
		expect(selected()).toEqual(["Users"]);
		// on a path that matches no entry: nothing becomes active
		act(() => history.push("/elsewhere"));
		activeRenders.length = 0;
		fireEvent.click(entry("Logout"));
		fireEvent.click(entry("Users"), { ctrlKey: true });
		expect(activeRenders).toEqual([]);
		expect(selected()).toEqual([]);
		expect(history.location.pathname).toBe("/elsewhere");
	});
	it("[ISSUE-3498-ITEM-2] after a swap to a menu that matches none of its entries, an entry with the old entry's title is not highlighted", () => {
		const top = [leaf("Profile", "/profile"), leaf("Users", "/users")];
		const admin = [
			leaf("Users", "/admin/users"),
			leaf("Roles", "/admin/roles"),
		];
		const Switching = () => {
			const { pathname } = useLocation();
			return (
				<RoutedMenu
					definition={pathname.startsWith("/admin") ? admin : top}
					wrapper={Wrap}
					menuItem={MaterialMenuItem}
				/>
			);
		};
		const history = createMemoryHistory({ initialEntries: ["/users"] });
		render(
			<ThemeProvider theme={theme}>
				<HistoryRouter history={history}>
					<Switching />
				</HistoryRouter>
			</ThemeProvider>,
		);
		expect(selected()).toEqual(["Users"]);
		act(() => history.push("/admin/unknown"));
		expect(titles()).toEqual(["Users", "Roles"]);
		expect(selected()).toEqual([]);
		act(() => history.push("/admin/roles"));
		expect(selected()).toEqual(["Roles"]);
	});
	it("[ISSUE-3498-ITEM-2] useRoutedMenuLogic's active id follows the URL only: empty on a path that matches no entry, and its setter changes nothing", () => {
		const history = createMemoryHistory({ initialEntries: ["/users"] });
		const { result } = renderHook(
			() =>
				useRoutedMenuLogic({
					definition: USERS_MENU,
				}),
			{
				wrapper: ({ children }: { children: React.ReactNode }) => (
					<HistoryRouter history={history}>{children}</HistoryRouter>
				),
			},
		);
		expect(result.current.controlledState[0]).toBe("Users");
		act(() => result.current.controlledState[1]("Profile"));
		expect(result.current.controlledState[0]).toBe("Users");
		act(() => history.push("/elsewhere"));
		expect(result.current.controlledState[0]).toBe("");
		act(() => result.current.controlledState[1]("Profile"));
		expect(result.current.controlledState[0]).toBe("");
	});
	it("[ISSUE-3498-ITEM-3] an exact match in a later group wins over a prefix match in an earlier group", () => {
		mount(
			[
				group("Settings", [leaf("General", "/settings")]),
				group("Advanced", [leaf("Expert", "/settings/expert")]),
			],
			"/settings/expert",
		);
		expect(selected()).toEqual(["Expert"]);
		expect(chevron(entry("Settings"))).toBe("more");
	});
	it("[ISSUE-3498-ITEM-3] a literal route wins over a param route that matches the same path", () => {
		mount(
			[leaf("New app", "/apps/new"), leaf("App", "/apps/:app")],
			"/apps/new",
		);
		expect(selected()).toEqual(["New app"]);
	});
	it("[ISSUE-3498-ITEM-3] an entry of the level above wins over a less specific match inside a group", () => {
		mount(
			[
				group("Reports", [leaf("Overview", "/reports")]),
				leaf("Device report", "/reports/devices"),
			],
			"/reports/devices",
		);
		expect(selected()).toEqual(["Device report"]);
		expect(chevron(entry("Reports"))).toBe("more");
	});
	it("[ISSUE-3498-ITEM-3] more segments win over a longer route string, and the params come from the same entry", () => {
		// General and Users are hidden (and reported in development): the import
		// page has no value for :application
		vi.spyOn(console, "error").mockImplementation(() => undefined);
		mount(
			[
				leaf("Apps", "/apps"),
				group("Application", [
					leaf("General", "/apps/:application"),
					leaf("Users", "/apps/:application/users"),
				]),
				group("Import", [leaf("Upload", "/apps/new/import")]),
			],
			"/apps/new/import/upload",
		);
		expect(selected()).toEqual(["Upload"]);
		expect(titles()).toEqual(["Apps", "Application", "Import", "Upload"]);
		expect(chevron(entry("Application"))).toBe("more");
		expect(chevron(entry("Import"))).toBe("less");
	});
	it("[ISSUE-3498-ITEM-3] on a tie the deeper entry wins, also over an earlier one", () => {
		mount(
			[
				leaf("Home", "/"),
				leaf("All settings", "/settings"),
				group("Settings", [
					leaf("General", "/settings"),
					leaf("Profile", "/settings/profile"),
				]),
			],
			"/settings",
		);
		expect(selected()).toEqual(["General"]);
		expect(chevron(entry("Settings"))).toBe("less");
	});
	it("[ISSUE-3498-ITEM-4] a route ending in /* navigates to the path, not to a literal *", () => {
		const { history } = mount(
			[leaf("Home", "/"), leaf("Devices", "/devices/*")],
			"/devices/5",
		);
		expect(selected()).toEqual(["Devices"]);
		fireEvent.click(entry("Devices"));
		expect(history.location.pathname).toBe("/devices");
	});
	it("[ISSUE-3498-ITEM-5] forceExpand on a routed group keeps it expanded", () => {
		mount(
			[
				leaf("Home", "/"),
				group("Pinned", [leaf("Child", "/child")], { forceExpand: true }),
			],
			"/",
		);
		expect(chevron(entry("Pinned"))).toBe("less");
	});
	it("[ISSUE-3498-ITEM-5] forceExpand: false on a group does not keep the group of the current URL collapsed", () => {
		mount(
			[
				leaf("Home", "/"),
				group("Settings", [leaf("Profile", "/settings/profile")], {
					forceExpand: false,
				}),
			],
			"/settings/profile",
		);
		expect(selected()).toEqual(["Profile"]);
		expect(chevron(entry("Settings"))).toBe("less");
	});
	it("[ISSUE-3498-ITEM-6] a Ctrl-click opens the history's href of the route (hash history)", () => {
		const open = vi.spyOn(window, "open").mockImplementation(() => null);
		window.history.replaceState(null, "", "/app/index.html#/users");
		try {
			const history = createHashHistory();
			mountWith(
				[leaf("Users", "/users"), leaf("Profile", "/profile")],
				history,
			);
			expect(selected()).toEqual(["Users"]);
			fireEvent.click(entry("Profile"), { ctrlKey: true });
			expect(open.mock.calls).toEqual([
				[history.createHref("/profile"), "_blank"],
			]);
		} finally {
			cleanup();
			window.history.replaceState(null, "", "/");
		}
	});
	it("[ISSUE-3498-ITEM-6] Meta, Shift and middle click open the history's href too, e.g. below a base path", () => {
		const open = vi.spyOn(window, "open").mockImplementation(() => null);
		const history = createMemoryHistory({ initialEntries: ["/users"] });
		// a history whose URLs lie below a base path
		vi.spyOn(history, "createHref").mockImplementation(
			(to) => `/base${typeof to === "string" ? to : createPath(to)}`,
		);
		mountWith(
			[leaf("Users", "/users"), leaf("Profile", "/profile?tab=info")],
			history,
		);
		fireEvent.click(entry("Profile"), { metaKey: true });
		fireEvent.click(entry("Profile"), { shiftKey: true });
		middleClick(entry("Profile"));
		expect(open.mock.calls).toEqual([
			["/base/profile?tab=info", "_blank"],
			["/base/profile?tab=info", "_blank"],
			["/base/profile?tab=info"],
		]);
		fireEvent.click(entry("Profile"));
		expect(history.location).toMatchObject({
			pathname: "/profile",
			search: "?tab=info",
		});
	});
	it("[ISSUE-3498-ITEM-6] a route with leading slashes opens the path a plain click navigates to, not a host", () => {
		// what `${useRouteInfo().url}/devices` gives under a Route at the root
		const open = vi.spyOn(window, "open").mockImplementation(() => null);
		const { history } = mount(
			[leaf("Users", "/users"), leaf("Devices", "//devices")],
			"/users",
		);
		fireEvent.click(entry("Devices"), { ctrlKey: true });
		middleClick(entry("Devices"));
		expect(open.mock.calls).toEqual([["/devices", "_blank"], ["/devices"]]);
		fireEvent.click(entry("Devices"));
		expect(history.location.pathname).toBe("/devices");
	});
});

describe("RoutedMenu: one reading of a route for the highlight and the navigation", () => {
	it("[ISSUE-3498-ITEM-4] a route ending in /* fills its params and opens the path without * in a new tab", () => {
		const open = vi.spyOn(window, "open").mockImplementation(() => null);
		mount(
			[
				leaf("Devices", "/devices"),
				leaf("Device", "/devices/:id/*"),
				leaf("Everything", "/*"),
			],
			"/devices/5/edit",
		);
		expect(selected()).toEqual(["Device"]);
		middleClick(entry("Device"));
		fireEvent.click(entry("Everything"), { ctrlKey: true });
		expect(open.mock.calls).toEqual([["/devices/5"], ["/", "_blank"]]);
	});
	it("[ISSUE-3498-ITEM-4] a route with a query string or hash is highlighted by its path and navigates with them", () => {
		// Device is hidden (and reported in development) where the URL has no
		// value for :id
		vi.spyOn(console, "error").mockImplementation(() => undefined);
		const { history } = mount(
			[
				leaf("Home", "/"),
				leaf("Open tasks", "/tasks?tab=open#list"),
				leaf("Device", "/devices/:id?tab=info"),
			],
			"/tasks?tab=open",
		);
		expect(selected()).toEqual(["Open tasks"]);
		act(() => history.push("/devices/5"));
		expect(selected()).toEqual(["Device"]);
		fireEvent.click(entry("Device"));
		expect(history.location).toMatchObject({
			pathname: "/devices/5",
			search: "?tab=info",
			hash: "",
		});
		fireEvent.click(entry("Open tasks"));
		expect(history.location).toMatchObject({
			pathname: "/tasks",
			search: "?tab=open",
			hash: "#list",
		});
		expect(selected()).toEqual(["Open tasks"]);
	});
	it("[ISSUE-3498-ITEM-4] outside of a Route, a route without a leading slash is read from the root for the highlight and the click alike", () => {
		window.history.replaceState(null, "", "/apps/a1");
		try {
			const { history } = mountWith(
				[leaf("Apps", "/apps/:app"), leaf("Users", "users")],
				createBrowserHistory(),
			);
			expect(selected()).toEqual(["Apps"]);
			fireEvent.click(entry("Users"));
			expect(history.location.pathname).toBe("/users");
			expect(selected()).toEqual(["Users"]);
		} finally {
			cleanup();
			window.history.replaceState(null, "", "/");
		}
	});
	it("[ISSUE-3498-ITEM-4] inside a Route, a route without a leading slash is resolved against the Route, also on a page without an entry", () => {
		// Role is hidden (and reported in development) where the URL has no
		// value for :role
		vi.spyOn(console, "error").mockImplementation(() => undefined);
		const menu = [
			leaf("Apps", "/apps"),
			leaf("Roles", "roles"),
			leaf("Role", "roles/:role/*"),
			leaf("Users", "users?sort=name"),
		];
		const history = createMemoryHistory({
			initialEntries: ["/apps/a%2Fb/roles"],
		});
		render(
			<ThemeProvider theme={theme}>
				<HistoryRouter history={history}>
					<Routes>
						{[
							<Route
								key={"app"}
								path={"/apps/:app/*"}
								element={
									<RoutedMenu
										definition={menu}
										wrapper={Wrap}
										menuItem={MaterialMenuItem}
									/>
								}
							/>,
						]}
					</Routes>
				</HistoryRouter>
			</ThemeProvider>,
		);
		expect(selected()).toEqual(["Roles"]);
		expect(titles()).toEqual(["Apps", "Roles", "Users"]);
		act(() => history.push("/apps/a%2Fb/roles/r9/edit"));
		expect(selected()).toEqual(["Role"]);
		act(() => history.push("/apps/a%2Fb/settings"));
		expect(selected()).toEqual(["Apps"]);
		fireEvent.click(entry("Users"));
		expect(history.location).toMatchObject({
			pathname: "/apps/a%2Fb/users",
			search: "?sort=name",
		});
		expect(selected()).toEqual(["Users"]);
	});
});

describe("useRoutedMenuLogic: what a menu rendered by the app needs", () => {
	/** A HistoryRouter of `history` around the hook */
	const inRouter = (history: History) =>
		function InRouter({ children }: { children: React.ReactNode }) {
			return <HistoryRouter history={history}>{children}</HistoryRouter>;
		};

	const LINK_TARGETS = [
		leaf("Home", "/"),
		group("Project", [
			leaf("Review", "/projects/:id/review"),
			leaf("Capture", "/projects/:id/capture"),
		]),
		leaf("Open tasks", "/tasks?tab=open#list"),
		leaf("Devices", "/devices/*"),
		leaf("Log out", undefined, { onClick: () => undefined }),
		leaf("Tenant page", "/:tenant/page"),
	];
	it("[ISSUE-3498-ITEM-9] each entry has the URL of its target as the history writes it, with the params filled in", () => {
		// Tenant page is hidden (and reported in development): no :tenant here
		vi.spyOn(console, "error").mockImplementation(() => undefined);
		const history = createMemoryHistory({
			initialEntries: ["/projects/42/review"],
		});
		// a history whose URLs lie below a base path
		vi.spyOn(history, "createHref").mockImplementation(
			(to) => `/base${typeof to === "string" ? to : createPath(to)}`,
		);
		const { result } = renderHook(
			() => useRoutedMenuLogic({ definition: LINK_TARGETS }),
			{ wrapper: inRouter(history) },
		);
		const [home, project, tasks, devices, logout, tenant] =
			result.current.definition;
		expect(home.href).toBe("/base/");
		// a group without route and an action have no target
		expect(project.href).toBeUndefined();
		expect(project.children?.map((entry) => entry.href)).toEqual([
			"/base/projects/42/review",
			"/base/projects/42/capture",
		]);
		expect(tasks.href).toBe("/base/tasks?tab=open#list");
		expect(devices.href).toBe("/base/devices");
		expect(logout.href).toBeUndefined();
		expect(tenant.shouldRender).toBe(false);
		expect(tenant.href).toBeUndefined();
	});

	const CURRENT_TREE = [
		leaf("Home", "/"),
		group("Settings", [
			leaf("Profile", "/settings/profile"),
			group("Advanced", [leaf("Expert", "/settings/advanced/expert")]),
		]),
		leaf("Users", "/users"),
	];
	/** Each entry as `id current containsCurrent`, depth first */
	const flags = (entries: UseRoutedMenuLogicResult["definition"]): string[] =>
		entries.flatMap((entry) => [
			`${entry.menuItemId} ${entry.current} ${entry.containsCurrent}`,
			...flags(entry.children ?? []),
		]);
	it("[ISSUE-3498-ITEM-9] the entry of the current URL is current, the groups above it contain it, and each entry has its menu item id", () => {
		const history = createMemoryHistory({
			initialEntries: ["/settings/advanced/expert/7"],
		});
		const { result } = renderHook(
			() => useRoutedMenuLogic({ definition: CURRENT_TREE }),
			{ wrapper: inRouter(history) },
		);
		expect(flags(result.current.definition)).toEqual([
			"Home false false",
			"Settings false true",
			"Settings@Profile false false",
			"Settings@Advanced false true",
			"Settings@Advanced@Expert true false",
			"Users false false",
		]);
		act(() => history.push("/elsewhere"));
		expect(
			flags(result.current.definition).filter((f) => f.includes("true")),
		).toEqual([]);
	});

	/** A menu of links, as an app renders it from the hook */
	const LinkMenu = (props: { definition: IRoutedMenuItemDefinition[] }) => {
		const { definition } = useRoutedMenuLogic(props);
		return (
			<nav>
				{definition.map((entry) => (
					<a
						key={entry.menuItemId}
						href={entry.href}
						onClick={entry.onClick}
						onAuxClick={entry.onAuxClick}
						aria-current={entry.current ? "page" : undefined}
					>
						{entry.title}
					</a>
				))}
			</nav>
		);
	};
	it("[ISSUE-3498-ITEM-9] an entry rendered as a link navigates in the app on a plain click and leaves the new-tab gestures to the browser", () => {
		const open = vi.spyOn(window, "open").mockImplementation(() => null);
		const onClick = vi.fn();
		const onAuxClick = vi.fn();
		// what reaches the browser after the handlers: whether it would follow the
		// link; then keep jsdom from following it
		const followed: boolean[] = [];
		const browser = (evt: Event) => {
			followed.push(!evt.defaultPrevented);
			evt.preventDefault();
		};
		window.addEventListener("click", browser);
		window.addEventListener("auxclick", browser);
		try {
			const history = createMemoryHistory({ initialEntries: ["/profile"] });
			render(
				<HistoryRouter history={history}>
					<LinkMenu
						definition={[
							leaf("Profile", "/profile"),
							leaf("Users", "/users", { onClick, onAuxClick }),
						]}
					/>
				</HistoryRouter>,
			);
			const users = screen.getByRole("link", { name: "Users" });
			expect(users).toHaveAttribute("href", "/users");
			for (const modifier of ["ctrlKey", "metaKey", "shiftKey", "altKey"])
				fireEvent.click(users, { [modifier]: true });
			fireEvent(
				users,
				new MouseEvent("auxclick", {
					bubbles: true,
					cancelable: true,
					button: 1,
				}),
			);
			expect(followed).toEqual([true, true, true, true, true]);
			expect(open).not.toHaveBeenCalled();
			expect(history.location.pathname).toBe("/profile");
			expect(onClick).toHaveBeenCalledTimes(4);
			expect(onAuxClick).toHaveBeenCalledTimes(1);
			// a plain click stays in the app
			fireEvent.click(users);
			expect(followed).toHaveLength(6);
			expect(followed[5]).toBe(false);
			expect(history.location.pathname).toBe("/users");
			expect(history.index).toBe(1);
			expect(onClick).toHaveBeenCalledTimes(5);
			expect(screen.getByRole("link", { name: "Users" })).toHaveAttribute(
				"aria-current",
				"page",
			);
			expect(screen.getByRole("link", { name: "Profile" })).not.toHaveAttribute(
				"aria-current",
			);
		} finally {
			window.removeEventListener("click", browser);
			window.removeEventListener("auxclick", browser);
		}
	});
});

describe("RoutedMenu: a group only shows and hides its entries", () => {
	/** "Settings" is a group with a route of its own, which it ignores */
	const SETTINGS = (
		extra: Partial<IRoutedMenuItemDefinition> = {},
	): IRoutedMenuItemDefinition[] => [
		leaf("Home", "/"),
		group("Settings", [leaf("Profile", "/settings/profile")], {
			route: "/settings",
			...extra,
		}),
	];
	it("[ISSUE-3498-ITEM-10] a click on a group with a route expands or collapses it, and neither navigates nor opens a tab", () => {
		const open = vi.spyOn(window, "open").mockImplementation(() => null);
		const onClick = vi.fn();
		const onAuxClick = vi.fn();
		const { history } = mount(SETTINGS({ onClick, onAuxClick }), "/");
		const settings = entry("Settings");
		fireEvent.click(settings);
		expect(settings).toHaveAttribute("aria-expanded", "true");
		fireEvent.click(settings);
		expect(settings).toHaveAttribute("aria-expanded", "false");
		fireEvent.click(settings, { ctrlKey: true });
		middleClick(settings);
		expect(history.index).toBe(0);
		expect(history.location.pathname).toBe("/");
		expect(open).not.toHaveBeenCalled();
		// the definition's own handlers still run
		expect(onClick).toHaveBeenCalledTimes(3);
		expect(onAuxClick).toHaveBeenCalledTimes(1);
	});
	it("[ISSUE-3498-ITEM-10] a group's route takes no part in the highlight: on its path the group is not the current entry, and it has no href", () => {
		const definition = SETTINGS();
		const history = createMemoryHistory({ initialEntries: ["/settings"] });
		const { result } = renderHook(() => useRoutedMenuLogic({ definition }), {
			wrapper: ({ children }: { children: React.ReactNode }) => (
				<HistoryRouter history={history}>{children}</HistoryRouter>
			),
		});
		const settings = result.current.definition[1];
		expect(settings.href).toBeUndefined();
		expect(settings.current).toBe(false);
		expect(result.current.controlledState[0]).toBe("");
	});
	it("[ISSUE-3498-ITEM-10] a param that a group's route lacks neither hides the group nor is reported", () => {
		vi.stubEnv("NODE_ENV", "development");
		const error = vi
			.spyOn(console, "error")
			.mockImplementation(() => undefined);
		try {
			mount(
				[
					leaf("Home", "/"),
					group("Project", [leaf("Tasks", "/tasks")], {
						route: "/projects/:id",
					}),
				],
				"/",
			);
			expect(titles()).toEqual(["Home", "Project", "Tasks"]);
			expect(error).not.toHaveBeenCalled();
		} finally {
			vi.unstubAllEnvs();
		}
	});
	it("[ISSUE-3498-ITEM-10] an entry with an empty children array is no group: it navigates to its route", () => {
		const { history } = mount(
			[leaf("Home", "/"), leaf("Reports", "/reports", { children: [] })],
			"/",
		);
		fireEvent.click(entry("Reports"));
		expect(history.location.pathname).toBe("/reports");
		expect(selected()).toEqual(["Reports"]);
	});
});

describe("RoutedMenu: entries hidden with shouldRender", () => {
	/** "Projects" is shown, the detail page "Capture" is kept out of the menu */
	const PROJECTS = [
		leaf("Home", "/"),
		group("Devices", [
			leaf("Projects", "/projects"),
			leaf("Review", "/projects/:id/review"),
			leaf("Capture", "/projects/:id/capture", { shouldRender: false }),
		]),
	];
	/** "Admin" has no shown entry for the page of "Secret" */
	const ADMIN = [
		leaf("Home", "/"),
		group("Admin", [
			leaf("Public", "/admin/public"),
			leaf("Secret", "/admin/secret", { shouldRender: false }),
		]),
	];
	/** A HistoryRouter of `history` around the hook */
	const inRouter = (history: History) =>
		function InRouter({ children }: { children: React.ReactNode }) {
			return <HistoryRouter history={history}>{children}</HistoryRouter>;
		};
	/** Each entry as `id current containsCurrent forceExpand`, depth first */
	const flags = (entries: UseRoutedMenuLogicResult["definition"]): string[] =>
		entries.flatMap((entry) => [
			`${entry.menuItemId} ${entry.current} ${entry.containsCurrent} ${entry.forceExpand}`,
			...flags(entry.children ?? []),
		]);

	it("[ISSUE-3498-ITEM-11] on the page of a hidden entry, the shown entry whose route matches the URL as a prefix is highlighted, and the params still come from the hidden entry's route", () => {
		const { history } = mount(PROJECTS, "/projects/7/capture");
		expect(selected()).toEqual(["Projects"]);
		expect(chevron(entry("Devices"))).toBe("less");
		fireEvent.click(entry("Review"));
		expect(history.location.pathname).toBe("/projects/7/review");
	});
	it("[ISSUE-3498-ITEM-11] an entry inside a hidden group is hidden too and loses to a shown entry", () => {
		mount(
			[
				leaf("Projects", "/projects"),
				group("Tools", [leaf("Capture", "/projects/:id/capture")], {
					shouldRender: false,
				}),
			],
			"/projects/7/capture",
		);
		expect(titles()).toEqual(["Projects"]);
		expect(selected()).toEqual(["Projects"]);
	});
	it("[ISSUE-3498-ITEM-11] on a page that only a hidden entry matches, nothing is highlighted and its group is not held open", () => {
		mount(ADMIN, "/admin/secret");
		expect(selected()).toEqual([]);
		const admin = entry("Admin");
		expect(admin).toHaveAttribute("aria-expanded", "false");
		fireEvent.click(admin);
		expect(admin).toHaveAttribute("aria-expanded", "true");
		fireEvent.click(admin);
		expect(admin).toHaveAttribute("aria-expanded", "false");
	});
	it("[ISSUE-3498-ITEM-11] an entry hidden because the URL lacks its param loses to a shown entry too", () => {
		// General is hidden (and reported in development): the hidden import page
		// reads "new" as a literal, so the URL has no value for :application
		vi.spyOn(console, "error").mockImplementation(() => undefined);
		mount(
			[
				leaf("Apps", "/apps"),
				leaf("General", "/apps/:application"),
				leaf("Import", "/apps/new/import", { shouldRender: false }),
			],
			"/apps/new/import",
		);
		expect(titles()).toEqual(["Apps"]);
		expect(selected()).toEqual(["Apps"]);
	});
	it("[ISSUE-3498-ITEM-11] useRoutedMenuLogic: a shown match is the current entry; with none, the hidden match stays the active id and marks its groups without forcing them open", () => {
		const history = createMemoryHistory({
			initialEntries: ["/projects/7/capture"],
		});
		const { result } = renderHook(
			() => useRoutedMenuLogic({ definition: PROJECTS }),
			{ wrapper: inRouter(history) },
		);
		expect(result.current.controlledState[0]).toBe("Devices@Projects");
		expect(flags(result.current.definition)).toEqual([
			"Home false false false",
			"Devices false true true",
			"Devices@Projects true false false",
			"Devices@Review false false false",
			"Devices@Capture false false false",
		]);

		const adminHistory = createMemoryHistory({
			initialEntries: ["/admin/secret"],
		});
		const admin = renderHook(() => useRoutedMenuLogic({ definition: ADMIN }), {
			wrapper: inRouter(adminHistory),
		});
		expect(admin.result.current.controlledState[0]).toBe("Admin@Secret");
		expect(flags(admin.result.current.definition)).toEqual([
			"Home false false false",
			"Admin false true false",
			"Admin@Public false false false",
			"Admin@Secret true false false",
		]);
	});
});

describe("RoutedMenu: an entry with end is highlighted on its own path only", () => {
	/** A home entry under a base path, with a page kept out of the menu */
	const TENANT = [
		leaf("Start", "/tenant/abc/", { end: true }),
		group("Devices", [
			leaf("Inventory", "/tenant/abc/devices/inventory"),
			leaf("Imports", "/tenant/abc/devices/imports", { shouldRender: false }),
		]),
	];
	/** A HistoryRouter of `history` around the hook */
	const inRouter = (history: History) =>
		function InRouter({ children }: { children: React.ReactNode }) {
			return <HistoryRouter history={history}>{children}</HistoryRouter>;
		};
	/** Each entry as `id current containsCurrent forceExpand`, depth first */
	const flags = (entries: UseRoutedMenuLogicResult["definition"]): string[] =>
		entries.flatMap((entry) => [
			`${entry.menuItemId} ${entry.current} ${entry.containsCurrent} ${entry.forceExpand}`,
			...flags(entry.children ?? []),
		]);

	it("[ISSUE-3498-ITEM-12] a home entry with end under a base path is highlighted on its own path, not on a page without an entry of its own", () => {
		const { history } = mount(TENANT, "/tenant/abc/profile");
		expect(selected()).toEqual([]);
		act(() => history.push("/tenant/abc/"));
		expect(selected()).toEqual(["Start"]);
		act(() => history.push("/tenant/abc"));
		expect(selected()).toEqual(["Start"]);
		act(() => history.push("/tenant/abc/devices/inventory/5"));
		expect(selected()).toEqual(["Inventory"]);
	});
	it("[ISSUE-3498-ITEM-12] without end, a home entry under a base path matches as a prefix and is highlighted on the pages below it", () => {
		mount(
			[
				leaf("Start", "/tenant/abc/"),
				leaf("Inventory", "/tenant/abc/inventory"),
			],
			"/tenant/abc/profile",
		);
		expect(selected()).toEqual(["Start"]);
	});
	it("[ISSUE-3498-ITEM-12] on the page of a hidden entry below a home entry with end, nothing is highlighted, and useRoutedMenuLogic marks the hidden entry's group", () => {
		mount(TENANT, "/tenant/abc/devices/imports");
		expect(selected()).toEqual([]);
		expect(entry("Devices")).toHaveAttribute("aria-expanded", "false");
		cleanup();

		const history = createMemoryHistory({
			initialEntries: ["/tenant/abc/devices/imports"],
		});
		const { result } = renderHook(
			() => useRoutedMenuLogic({ definition: TENANT }),
			{ wrapper: inRouter(history) },
		);
		expect(result.current.controlledState[0]).toBe("Devices@Imports");
		expect(flags(result.current.definition)).toEqual([
			"Start false false false",
			"Devices false true false",
			"Devices@Inventory false false false",
			"Devices@Imports true false false",
		]);
	});
	it("[ISSUE-3498-ITEM-12] an entry with end still reads the params of a page below it for the other entries", () => {
		const error = vi.spyOn(console, "error").mockImplementation(() => {});
		const { history } = mount(
			[
				leaf("General", "/apps/:app", { end: true }),
				leaf("Roles", "/apps/:app/roles"),
			],
			"/apps/a1/history",
		);
		expect(titles()).toEqual(["General", "Roles"]);
		expect(selected()).toEqual([]);
		fireEvent.click(entry("Roles"));
		expect(history.location.pathname).toBe("/apps/a1/roles");
		expect(selected()).toEqual(["Roles"]);
		expect(error).not.toHaveBeenCalled();
	});
	it("[ISSUE-3498-ITEM-12] a route ending in /* still matches the rest with end, as a Route's path does", () => {
		mount([leaf("Devices", "/devices/*", { end: true })], "/devices/5/edit");
		expect(selected()).toEqual(["Devices"]);
	});
});

describe("RoutedMenu: params with reserved characters", () => {
	it("[ISSUE-3475-ITEM-11] fills a param with an encoded slash, space or percent sign into the targets encoded", () => {
		const open = vi.spyOn(window, "open").mockImplementation(() => null);
		const { history } = mount(
			[
				leaf("Results", "/search/:term/results"),
				leaf("Details", "/search/:term/details"),
			],
			"/search/a%2Fb%20c%25/results",
		);
		expect(selected()).toEqual(["Results"]);
		middleClick(entry("Details"));
		expect(open.mock.calls).toEqual([["/search/a%2Fb%20c%25/details"]]);
		fireEvent.click(entry("Details"));
		expect(history.location.pathname).toBe("/search/a%2Fb%20c%25/details");
		expect(selected()).toEqual(["Details"]);
	});
});

describe("RoutedMenu: focus when the menu is swapped", () => {
	// IMF's admin UI picks a whole flat menu per path: the app menu (with "Back")
	// below /apps/<id>, the top menu elsewhere
	const appMenu = [
		leaf("Back", "/apps"),
		leaf("General", "/apps/:app"),
		leaf("Roles", "/apps/:app/roles"),
	];
	const topMenu = [leaf("Profile", "/profile"), leaf("Apps", "/apps")];
	const SwappingMenu = () => {
		const { pathname } = useLocation();
		return (
			<RoutedMenu
				definition={/^\/apps\/.+/.test(pathname) ? appMenu : topMenu}
				wrapper={Wrap}
				menuItem={MaterialMenuItem}
			/>
		);
	};

	it("[ISSUE-3498-ITEM-8] Enter on an entry that the navigation removes moves focus to the entry of the new location", () => {
		const history = createMemoryHistory({ initialEntries: ["/apps/a1/roles"] });
		render(
			<ThemeProvider theme={theme}>
				<HistoryRouter history={history}>
					<SwappingMenu />
				</HistoryRouter>
			</ThemeProvider>,
		);
		const back = entry("Back");
		back.focus();
		fireEvent.keyDown(back, { key: "Enter" });
		expect(history.location.pathname).toBe("/apps");
		expect(entry("Apps")).toHaveClass("Mui-selected");
		expect(document.activeElement).toBe(entry("Apps"));
	});
});

describe("RoutedMenu: a click on the entry of the current location", () => {
	/** The action of each navigation of `history` from now on */
	const recordActions = (history: History) => {
		const actions: Action[] = [];
		history.listen(({ action }) => actions.push(action));
		return actions;
	};

	it("[ISSUE-3498-ITEM-13] replaces its history entry, so a single Back leaves the page", () => {
		const onClick = vi.fn();
		const history = createMemoryHistory({
			initialEntries: ["/profile", "/users"],
			initialIndex: 1,
		});
		mountWith(
			[leaf("Profile", "/profile"), leaf("Users", "/users", { onClick })],
			history,
		);
		const actions = recordActions(history);
		fireEvent.click(entry("Users"));
		fireEvent.click(entry("Users"));
		expect(actions).toEqual([Action.Replace, Action.Replace]);
		expect(onClick).toHaveBeenCalledTimes(2);
		expect(history.index).toBe(1);
		expect(selected()).toEqual(["Users"]);
		act(() => history.back());
		expect(history.location.pathname).toBe("/profile");
		expect(selected()).toEqual(["Profile"]);
	});

	it.each([
		["/users", "/users", Action.Replace],
		["/users?page=2#x", "/users", Action.Push],
		["/users/5/edit", "/users", Action.Push],
		["/tasks?tab=open#list", "/tasks?tab=open#list", Action.Replace],
		["/tasks?tab=open", "/tasks?tab=open#list", Action.Push],
		["/tasks?tab=open&page=2#list", "/tasks?tab=open#list", Action.Push],
		// a param is filled in percent-encoded, a memory history keeps it as pushed
		["/devices/über", "/devices/:id", Action.Replace],
		// leading slashes collapse into one, as useNavigate's target
		["/devices", "//devices", Action.Replace],
	])(
		"[ISSUE-3498-ITEM-13] compares pathname, search and hash as a link does: at %s, a click on the entry %s makes a %s",
		(start, route, action) => {
			const { history } = mount([leaf("Entry", route)], start);
			const actions = recordActions(history);
			fireEvent.click(entry("Entry"));
			expect(actions).toEqual([action]);
		},
	);

	it("[ISSUE-3498-ITEM-13] at a URL with a search and a hash, the entry of the page goes to its own route, and Back returns to the URL", () => {
		const { history } = mount(USERS_MENU, "/users?page=2#x");
		fireEvent.click(entry("Users"));
		expect(createPath(history.location)).toBe("/users");
		expect(history.index).toBe(1);
		act(() => history.back());
		expect(createPath(history.location)).toBe("/users?page=2#x");
	});

	it("[ISSUE-3498-ITEM-13] useRoutedMenuLogic: a plain click on the link of the current location replaces its history entry", () => {
		const UsersLink = () => {
			const { definition } = useRoutedMenuLogic({ definition: USERS_MENU });
			const users = definition[1];
			return (
				<a href={users.href} onClick={users.onClick}>
					{users.title}
				</a>
			);
		};
		const history = createMemoryHistory({
			initialEntries: ["/profile", "/users"],
			initialIndex: 1,
		});
		render(
			<HistoryRouter history={history}>
				<UsersLink />
			</HistoryRouter>,
		);
		const actions = recordActions(history);
		// false: the browser does not load the href as a new page
		expect(fireEvent.click(screen.getByRole("link", { name: "Users" }))).toBe(
			false,
		);
		expect(actions).toEqual([Action.Replace]);
		expect(history.index).toBe(1);
	});
});

describe("RoutedMenu: the group of the current page can be collapsed", () => {
	const SETTINGS: IRoutedMenuItemDefinition[] = [
		leaf("Home", "/"),
		leaf("About", "/about"),
		group("Settings", [
			leaf("Profile", "/settings/profile"),
			leaf("Notifications", "/settings/notifications"),
		]),
	];
	it("[ISSUE-3498-ITEM-14] on a page inside a group, a click collapses the group and a second click expands it", () => {
		const { history } = mount(SETTINGS, "/settings/profile");
		const settings = entry("Settings");
		expect(chevron(settings)).toBe("less");
		fireEvent.click(settings);
		expect(chevron(settings)).toBe("more");
		expect(settings).toHaveAttribute("aria-expanded", "false");
		// the page and its highlight stay
		expect(history.location.pathname).toBe("/settings/profile");
		expect(selected()).toEqual(["Profile"]);
		fireEvent.click(settings);
		expect(chevron(settings)).toBe("less");
		expect(settings).toHaveAttribute("aria-expanded", "true");
	});
	it("[ISSUE-3498-ITEM-14] a navigation to another entry inside the collapsed group expands it again, one outside leaves it collapsed", () => {
		const { history } = mount(SETTINGS, "/settings/profile");
		fireEvent.click(entry("Settings"));
		act(() => history.push("/settings/notifications"));
		expect(selected()).toEqual(["Notifications"]);
		expect(chevron(entry("Settings"))).toBe("less");
		fireEvent.click(entry("Settings"));
		act(() => history.push("/about"));
		expect(chevron(entry("Settings"))).toBe("more");
		act(() => history.push("/settings/profile"));
		expect(chevron(entry("Settings"))).toBe("less");
	});
	it("[ISSUE-3498-ITEM-14] a group with forceExpand starts expanded, and a click collapses it until the next navigation into it", () => {
		const { history } = mount(
			[
				leaf("Home", "/"),
				leaf("About", "/about"),
				group("Pinned", [leaf("Child", "/child")], { forceExpand: true }),
			],
			"/",
		);
		expect(chevron(entry("Pinned"))).toBe("less");
		fireEvent.click(entry("Pinned"));
		expect(chevron(entry("Pinned"))).toBe("more");
		act(() => history.push("/about"));
		expect(chevron(entry("Pinned"))).toBe("more");
		act(() => history.push("/child"));
		expect(chevron(entry("Pinned"))).toBe("less");
	});
});

describe("RoutedMenu: onSelect, and what an entry's onClick can cancel", () => {
	/** A cancelable middle click, as a browser fires it */
	const cancelableMiddleClick = (el: HTMLElement) =>
		fireEvent(
			el,
			new MouseEvent("auxclick", {
				bubbles: true,
				cancelable: true,
				button: 1,
			}),
		);

	it("[ISSUE-3498-ITEM-15] a plain click on an entry navigates, then calls onSelect with the entry and the click", () => {
		const paths: string[] = [];
		const history = createMemoryHistory({ initialEntries: ["/profile"] });
		const onSelect = vi.fn(() => paths.push(history.location.pathname));
		mountWith(
			[
				leaf("Profile", "/profile"),
				group("Admin", [leaf("Users", "/admin/users?tab=all")]),
			],
			history,
			{ onSelect },
		);
		fireEvent.click(entry("Users"));
		expect(history.location.pathname).toBe("/admin/users");
		expect(onSelect).toHaveBeenCalledTimes(1);
		const [selectedEntry, event] = onSelect.mock.calls[0] as unknown as [
			UseRoutedMenuLogicResult["definition"][number],
			React.MouseEvent,
		];
		expect(selectedEntry).toMatchObject({
			title: "Users",
			route: "/admin/users?tab=all",
			href: "/admin/users?tab=all",
			menuItemId: "Admin@Users",
		});
		expect(event.type).toBe("click");
		// after the navigation
		expect(paths).toEqual(["/admin/users"]);
	});

	it("[ISSUE-3498-ITEM-15] onSelect follows an action's onClick, and is not called for a group, an entry that does nothing, or a click that opens a new tab", () => {
		const open = vi.spyOn(window, "open").mockImplementation(() => null);
		const calls: string[] = [];
		const onSelect = vi.fn((selectedEntry: { title: string }) =>
			calls.push(`onSelect ${selectedEntry.title}`),
		);
		mount(
			[
				leaf("Profile", "/profile"),
				leaf("Users", "/users"),
				group("Settings", [leaf("General", "/settings/general")], {
					onClick: () => calls.push("onClick Settings"),
				}),
				// a section header: no route, no onClick
				leaf("Section"),
				leaf("Log out", undefined, {
					onClick: () => calls.push("onClick Log out"),
				}),
			],
			"/profile",
			{ onSelect },
		);
		fireEvent.click(entry("Settings"));
		expect(chevron(entry("Settings"))).toBe("less");
		fireEvent.click(entry("Section"));
		for (const modifier of ["ctrlKey", "metaKey", "shiftKey"])
			fireEvent.click(entry("Users"), { [modifier]: true });
		middleClick(entry("Users"));
		expect(open).toHaveBeenCalledTimes(4);
		expect(onSelect).not.toHaveBeenCalled();
		fireEvent.click(entry("Log out"));
		expect(calls).toEqual([
			"onClick Settings",
			"onClick Log out",
			"onSelect Log out",
		]);
	});

	it("[ISSUE-3498-ITEM-15] an onClick that calls preventDefault() cancels the navigation and onSelect", () => {
		const onSelect = vi.fn();
		const { history } = mount(
			[
				leaf("Profile", "/profile"),
				leaf("Users", "/users", { onClick: (evt) => evt.preventDefault() }),
			],
			"/profile",
			{ onSelect },
		);
		fireEvent.click(entry("Users"));
		expect(history.location.pathname).toBe("/profile");
		expect(history.index).toBe(0);
		expect(onSelect).not.toHaveBeenCalled();
		expect(selected()).toEqual(["Profile"]);
	});

	it("[ISSUE-3498-ITEM-15] an onClick can navigate elsewhere: with preventDefault() the menu's own navigation does not follow it", () => {
		const history = createMemoryHistory({ initialEntries: ["/profile"] });
		mountWith(
			[
				leaf("Profile", "/profile"),
				leaf("Users", "/users", {
					onClick: (evt) => {
						evt.preventDefault();
						history.push("/users/new");
					},
				}),
			],
			history,
		);
		fireEvent.click(entry("Users"));
		expect(history.location.pathname).toBe("/users/new");
		expect(history.index).toBe(1);
	});

	it("[ISSUE-3498-ITEM-15] preventDefault() in onClick or onAuxClick keeps a new-tab gesture from opening a tab", () => {
		const open = vi.spyOn(window, "open").mockImplementation(() => null);
		const cancel = (evt: React.MouseEvent) => evt.preventDefault();
		mount(
			[
				leaf("Profile", "/profile"),
				leaf("Users", "/users", { onClick: cancel, onAuxClick: cancel }),
			],
			"/profile",
		);
		fireEvent.click(entry("Users"), { ctrlKey: true });
		cancelableMiddleClick(entry("Users"));
		expect(open).not.toHaveBeenCalled();
	});

	it("[ISSUE-3498-ITEM-15] useRoutedMenuLogic: a link calls onSelect after a plain click, not after the browser's new-tab gestures, and a cancelled click is followed by neither the app nor the browser", () => {
		const onSelect = vi.fn();
		// whether the browser would follow the link after the handlers; then keep
		// jsdom from following it
		const followed: boolean[] = [];
		const browser = (evt: Event) => {
			followed.push(!evt.defaultPrevented);
			evt.preventDefault();
		};
		const SelectLinkMenu = (props: {
			definition: IRoutedMenuItemDefinition[];
		}) => {
			const { definition } = useRoutedMenuLogic({ ...props, onSelect });
			return (
				<nav>
					{definition.map((item) => (
						<a
							key={item.menuItemId}
							href={item.href}
							onClick={item.onClick}
							onAuxClick={item.onAuxClick}
						>
							{item.title}
						</a>
					))}
				</nav>
			);
		};
		window.addEventListener("click", browser);
		window.addEventListener("auxclick", browser);
		try {
			const history = createMemoryHistory({ initialEntries: ["/profile"] });
			render(
				<HistoryRouter history={history}>
					<SelectLinkMenu
						definition={[
							leaf("Profile", "/profile"),
							leaf("Users", "/users"),
							leaf("Devices", "/devices", {
								onClick: (evt) => evt.preventDefault(),
							}),
						]}
					/>
				</HistoryRouter>,
			);
			const users = screen.getByRole("link", { name: "Users" });
			fireEvent.click(users, { ctrlKey: true });
			cancelableMiddleClick(users);
			expect(followed).toEqual([true, true]);
			expect(onSelect).not.toHaveBeenCalled();
			fireEvent.click(screen.getByRole("link", { name: "Devices" }));
			expect(followed).toEqual([true, true, false]);
			expect(history.location.pathname).toBe("/profile");
			expect(onSelect).not.toHaveBeenCalled();
			fireEvent.click(users);
			expect(followed).toEqual([true, true, false, false]);
			expect(history.location.pathname).toBe("/users");
			expect(onSelect).toHaveBeenCalledTimes(1);
			expect(onSelect.mock.calls[0][0]).toMatchObject({ title: "Users" });
		} finally {
			window.removeEventListener("click", browser);
			window.removeEventListener("auxclick", browser);
		}
	});

	it("[ISSUE-3498-ITEM-15] the latest onSelect is called, and a new onSelect converts no entry again", () => {
		const first = vi.fn();
		const second = vi.fn();
		let result: UseRoutedMenuLogicResult | null = null;
		const Menu = (props: { onSelect: IRoutedMenuProps["onSelect"] }) => {
			const logic = useRoutedMenuLogic({
				definition: USERS_MENU,
				onSelect: props.onSelect,
			});
			result = logic;
			return (
				<>
					{logic.definition.map((item) => (
						<button
							key={item.menuItemId}
							type={"button"}
							onClick={item.onClick}
						>
							{item.title}
						</button>
					))}
				</>
			);
		};
		const history = createMemoryHistory({ initialEntries: ["/profile"] });
		const { rerender } = render(
			<HistoryRouter history={history}>
				<Menu onSelect={first} />
			</HistoryRouter>,
		);
		const before = result!.definition;
		rerender(
			<HistoryRouter history={history}>
				<Menu onSelect={second} />
			</HistoryRouter>,
		);
		expect(result!.definition).toBe(before);
		fireEvent.click(entry("Users"));
		expect(first).not.toHaveBeenCalled();
		expect(second).toHaveBeenCalledTimes(1);
	});
});

describe("useRoutedMenuLogic: inert entries stay inert", () => {
	it("[ISSUE-3498-ITEM-15] an entry gets onClick and onAuxClick only for what a click on it does", () => {
		// "Tenant page" is hidden (and reported in development): no :tenant here
		vi.spyOn(console, "error").mockImplementation(() => undefined);
		const history = createMemoryHistory({ initialEntries: ["/users"] });
		const { result } = renderHook(
			() =>
				useRoutedMenuLogic({
					definition: [
						leaf("Users", "/users"),
						leaf("Log out", undefined, { onClick: () => undefined }),
						// a section header
						leaf("Section"),
						leaf("Help", undefined, { onAuxClick: () => undefined }),
						group("Settings", [leaf("General", "/settings/general")]),
						group("Reports", [leaf("Monthly", "/reports/monthly")], {
							onClick: () => undefined,
						}),
						leaf("Tenant page", "/:tenant/page"),
					],
				}),
			{
				wrapper: ({ children }: { children: React.ReactNode }) => (
					<HistoryRouter history={history}>{children}</HistoryRouter>
				),
			},
		);
		expect(
			result.current.definition.map(
				(item) =>
					`${item.title}: ${item.onClick ? "onClick" : "-"} ${item.onAuxClick ? "onAuxClick" : "-"}`,
			),
		).toEqual([
			"Users: onClick onAuxClick",
			"Log out: onClick -",
			"Section: - -",
			"Help: - onAuxClick",
			"Settings: - -",
			"Reports: onClick -",
			"Tenant page: - -",
		]);
	});

	it("[ISSUE-3498-ITEM-15] RoutedMenu renders an entry that does nothing, and a click on it changes nothing", () => {
		const open = vi.spyOn(window, "open").mockImplementation(() => null);
		// an exception in a handler reaches the window as an error event
		const errors: unknown[] = [];
		const onError = (evt: ErrorEvent) => {
			errors.push(evt.error);
			evt.preventDefault();
		};
		window.addEventListener("error", onError);
		onTestFinished(() => window.removeEventListener("error", onError));
		const { history } = mount(
			[leaf("Profile", "/profile"), leaf("Section")],
			"/profile",
		);
		fireEvent.click(entry("Section"));
		middleClick(entry("Section"));
		expect(history.index).toBe(0);
		expect(open).not.toHaveBeenCalled();
		expect(selected()).toEqual(["Profile"]);
		expect(errors).toEqual([]);
	});

	it("[ISSUE-3498-ITEM-15] RoutedMenu without wrapper and menuItem renders its entries with MaterialMenuItem", () => {
		const history = createMemoryHistory({ initialEntries: ["/profile"] });
		render(
			<ThemeProvider theme={theme}>
				<HistoryRouter history={history}>
					<RoutedMenu definition={USERS_MENU} />
				</HistoryRouter>
			</ThemeProvider>,
		);
		expect(entry("Profile")).toHaveClass(
			"MuiListItemButton-root",
			"Mui-selected",
		);
		fireEvent.click(entry("Users"));
		expect(history.location.pathname).toBe("/users");
	});
});

describe("RoutedMenu: entry ids", () => {
	/** Every entry whose text is `title`, in DOM order */
	const entries = (title: string) =>
		screen
			.getAllByRole("button", { hidden: true })
			.filter((b) => b.textContent === title);
	/** Each entry as `menuItemId current`, depth first */
	const ids = (items: UseRoutedMenuLogicResult["definition"]): string[] =>
		items.flatMap((item) => [
			`${item.menuItemId} ${item.current}`,
			...ids(item.children ?? []),
		]);
	const inRouter = (history: History) =>
		function InRouter({ children }: { children: React.ReactNode }) {
			return <HistoryRouter history={history}>{children}</HistoryRouter>;
		};

	it("[ISSUE-3479-ITEM-8] of two sibling entries with the same title only the one of the current URL is highlighted", () => {
		const err = vi.spyOn(console, "error");
		mount([leaf("Same", "/a"), leaf("Same", "/b")], "/b");
		const [first, second] = entries("Same");
		expect(second).toHaveClass("Mui-selected");
		expect(first).not.toHaveClass("Mui-selected");
		fireEvent.click(first);
		expect(first).toHaveClass("Mui-selected");
		expect(second).not.toHaveClass("Mui-selected");
		expect(err).not.toHaveBeenCalled();
	});

	it("[ISSUE-3479-ITEM-8] siblings with the same title have menu item ids of their own, and an entry's id stands for its title", () => {
		const history = createMemoryHistory({
			initialEntries: ["/settings/profile"],
		});
		const { result } = renderHook(
			() =>
				useRoutedMenuLogic({
					definition: [
						leaf("Same", "/a"),
						leaf("Same", "/b"),
						group(
							"Settings",
							[
								leaf("Profile", "/settings/profile", { id: "profile" }),
								leaf("Same", "/settings/a"),
								leaf("Same", "/settings/b"),
							],
							{ id: "settings" },
						),
					],
				}),
			{ wrapper: inRouter(history) },
		);
		expect(ids(result.current.definition)).toEqual([
			"Same false",
			"Same#2 false",
			"settings false",
			"settings@profile true",
			"settings@Same false",
			"settings@Same#2 false",
		]);
		expect(result.current.controlledState[0]).toBe("settings@profile");
		act(() => history.push("/settings/b"));
		expect(result.current.controlledState[0]).toBe("settings@Same#2");
	});

	it("[ISSUE-3479-ITEM-8] with ids, the group of the current page is expanded and its entry highlighted", () => {
		mount(
			[
				leaf("Home", "/"),
				group(
					"Settings",
					[leaf("Profile", "/settings/profile", { id: "profile" })],
					{ id: "settings" },
				),
			],
			"/settings/profile",
		);
		expect(entry("Settings")).toHaveAttribute("aria-expanded", "true");
		expect(selected()).toEqual(["Profile"]);
	});
});
