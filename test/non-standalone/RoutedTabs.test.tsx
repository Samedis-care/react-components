import React, { Suspense, useMemo, useState } from "react";
import {
	describe,
	it,
	expect,
	vi,
	afterEach,
	beforeEach,
	type MockInstance,
} from "vitest";
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import { createTheme, Tab, TabProps, ThemeProvider } from "@mui/material";
import { createMemoryHistory, History, InitialEntry } from "history";
import HistoryRouter from "../../src/standalone/Routes/HistoryRouter";
import Routes from "../../src/standalone/Routes/Routes";
import Route from "../../src/standalone/Routes/Route";
import useLocation from "../../src/standalone/Routes/useLocation";
import {
	getTabId,
	getTabPanelId,
	RoutedTabPanelWrapper,
	RoutedTabPanelWrapperProps,
	RoutedTabs,
	RoutedTabsProps,
	useRoutedTabPanel,
} from "../../src/non-standalone/RoutedTabs";

let errSpy: MockInstance<typeof console.error>;

beforeEach(() => {
	// a navigation scrolls the window to the top; jsdom does not implement it
	vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
	errSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
	vi.unstubAllEnvs();
});

const mem = (...entries: InitialEntry[]) =>
	createMemoryHistory({ initialEntries: entries });

interface DemoProps {
	tabsProps?: Partial<RoutedTabsProps>;
	mainPanel?: React.ReactElement;
	securityPanel?: React.ReactElement;
}

/**
 * The consumer shape (SCF and IMF forms): the default tab ("") first in the
 * bar and its panel last in the wrapper.
 */
const Demo = (props: DemoProps) => {
	const tab = useRoutedTabPanel();
	return (
		<>
			<RoutedTabs aria-label="Settings" {...props.tabsProps}>
				<Tab label="Main" value="" />
				<Tab label="Security" value="security" />
				<Tab label="Notifications" value="notifications" />
			</RoutedTabs>
			<RoutedTabPanelWrapper>
				{[
					tab("security", props.securityPanel ?? <div>SECURITY PANEL</div>),
					tab("notifications", <div>NOTIF PANEL</div>),
					tab("", props.mainPanel ?? <div>MAIN PANEL</div>),
				]}
			</RoutedTabPanelWrapper>
		</>
	);
};

const routed = (
	history: History,
	element: React.ReactElement,
	routePath = "/settings/*",
) => (
	<HistoryRouter history={history}>
		<Routes>{[<Route key="page" path={routePath} element={element} />]}</Routes>
	</HistoryRouter>
);

const renderAt = (
	history: History,
	element: React.ReactElement = <Demo />,
	routePath = "/settings/*",
) => render(routed(history, element, routePath));

/** The labels of the tabs with aria-selected="true" */
const selected = () =>
	screen
		.getAllByRole("tab")
		.filter((t) => t.getAttribute("aria-selected") === "true")
		.map((t) => t.textContent);
const tabEl = (name: string) => screen.getByRole("tab", { name });
/** The console.error messages MUI logged (e.g. an invalid Tabs value) */
const muiErrors = () =>
	errSpy.mock.calls
		.map((call) => String(call[0]))
		.filter((message) => message.includes("MUI:"));

describe("RoutedTabs: bugs", () => {
	it("[ISSUE-3500-ITEM-1] the default tab navigates to the route url, without a trailing slash", () => {
		const h = mem("/settings/security");
		renderAt(h);
		fireEvent.click(tabEl("Main"));
		expect(selected()).toEqual(["Main"]);
		expect(screen.getByText("MAIN PANEL")).toBeInTheDocument();
		expect(h.location.pathname).toBe("/settings");
	});

	it("[ISSUE-3500-ITEM-1] a nested default tab navigates to the outer tab's url, without a trailing slash", () => {
		const Inner = () => {
			const tab = useRoutedTabPanel();
			return (
				<>
					<RoutedTabs aria-label="Security">
						<Tab label="Password" value="" />
						<Tab label="2FA" value="2fa" />
					</RoutedTabs>
					<RoutedTabPanelWrapper>
						{[tab("2fa", <div>2FA PANEL</div>), tab("", <div>PW PANEL</div>)]}
					</RoutedTabPanelWrapper>
				</>
			);
		};
		const h = mem("/settings/security/2fa");
		renderAt(h, <Demo securityPanel={<Inner />} />);
		fireEvent.click(tabEl("Password"));
		expect(h.location.pathname).toBe("/settings/security");
	});

	it("[ISSUE-3500-ITEM-1] under a Route at /*, the default tab navigates to /, and the tabs keep the query and hash", () => {
		const h = mem("/security?q=1#x");
		renderAt(h, <Demo />, "/*");
		fireEvent.click(tabEl("Main"));
		expect(h.location).toMatchObject({
			pathname: "/",
			search: "?q=1",
			hash: "#x",
		});
		expect(screen.getByText("MAIN PANEL")).toBeInTheDocument();
		fireEvent.click(tabEl("Notifications"));
		expect(h.location).toMatchObject({
			pathname: "/notifications",
			search: "?q=1",
			hash: "#x",
		});
	});

	it("[ISSUE-3500-ITEM-2] a segment that no tab has selects the default tab, whose panel is shown, without a MUI error", () => {
		renderAt(mem("/settings/unknown"));
		expect(screen.getByText("MAIN PANEL")).toBeInTheDocument();
		expect(muiErrors()).toEqual([]);
		expect(selected()).toEqual(["Main"]);
	});

	it("[ISSUE-3500-ITEM-2] without a default tab, the route's own url logs no MUI error", () => {
		const NoDefault = () => {
			const tab = useRoutedTabPanel();
			return (
				<>
					<RoutedTabs aria-label="Settings">
						<Tab label="General" value="general" />
						<Tab label="Security" value="security" />
					</RoutedTabs>
					<RoutedTabPanelWrapper>
						{[
							tab("general", <div>GENERAL PANEL</div>),
							tab("security", <div>SECURITY PANEL</div>),
						]}
					</RoutedTabPanelWrapper>
				</>
			);
		};
		renderAt(mem("/settings"), <NoDefault />);
		expect(
			screen.getByRole("tablist", { name: "Settings" }),
		).toBeInTheDocument();
		expect(muiErrors()).toEqual([]);
	});

	it("[ISSUE-3500-ITEM-2] without a default tab, a segment that no tab has selects no tab, the first tab keeps the tab stop and a click still opens a tab", () => {
		const NoDefault = () => {
			const tab = useRoutedTabPanel();
			return (
				<>
					<RoutedTabs aria-label="Settings">
						<Tab label="General" value="general" />
						<Tab label="Security" value="security" />
					</RoutedTabs>
					<RoutedTabPanelWrapper>
						{[
							tab("general", <div>GENERAL PANEL</div>),
							tab("security", <div>SECURITY PANEL</div>),
						]}
					</RoutedTabPanelWrapper>
				</>
			);
		};
		const h = mem("/settings/unknown");
		renderAt(h, <NoDefault />);
		expect(selected()).toEqual([]);
		expect(
			screen.getAllByRole("tab").map((t) => t.getAttribute("tabindex")),
		).toEqual(["0", "-1"]);
		expect(muiErrors()).toEqual([]);
		fireEvent.click(tabEl("Security"));
		expect(h.location.pathname).toBe("/settings/security");
		expect(selected()).toEqual(["Security"]);
		expect(screen.getByText("SECURITY PANEL")).toBeInTheDocument();
	});

	it("[ISSUE-3500-ITEM-2] a path inside the default panel selects the default tab, and a click on another tab opens it", () => {
		const h = mem("/settings/records/5");
		renderAt(h);
		expect(selected()).toEqual(["Main"]);
		expect(screen.getByText("MAIN PANEL")).toBeInTheDocument();
		fireEvent.click(tabEl("Security"));
		expect(h.location.pathname).toBe("/settings/security");
		expect(selected()).toEqual(["Security"]);
		expect(muiErrors()).toEqual([]);
	});

	it("[ISSUE-3500-ITEM-2] a tab removed while current selects the default tab, without a MUI error", () => {
		const Dyn = (props: { billing: boolean }) => {
			const tab = useRoutedTabPanel();
			return (
				<>
					<RoutedTabs aria-label="Contract">
						<Tab label="Main" value="" />
						{props.billing && <Tab label="Billing" value="billing" />}
					</RoutedTabs>
					<RoutedTabPanelWrapper>
						{[
							...(props.billing ? [tab("billing", <div>BILLING</div>)] : []),
							tab("", <div>MAIN PANEL</div>),
						]}
					</RoutedTabPanelWrapper>
				</>
			);
		};
		const h = mem("/settings/billing");
		const { rerender } = renderAt(h, <Dyn billing />);
		expect(selected()).toEqual(["Billing"]);
		rerender(routed(h, <Dyn billing={false} />));
		expect(selected()).toEqual(["Main"]);
		expect(screen.getByText("MAIN PANEL")).toBeInTheDocument();
		expect(muiErrors()).toEqual([]);
	});

	it("[ISSUE-3500-ITEM-3] a segment in other letter case selects the tab whose panel it shows", () => {
		renderAt(mem("/settings/Security"));
		expect(screen.getByText("SECURITY PANEL")).toBeInTheDocument();
		expect(selected()).toEqual(["Security"]);
	});

	it('[ISSUE-3500-ITEM-3] a "//" in front of the route selects the tab whose panel it shows', () => {
		renderAt(mem("//settings/security"));
		expect(screen.getByText("SECURITY PANEL")).toBeInTheDocument();
		expect(selected()).toEqual(["Security"]);
	});

	/** A bar with the Tabs given, the default tab first, and their panels */
	const Values = (props: { tabs: React.ReactElement[]; panels: string[] }) => {
		const tab = useRoutedTabPanel();
		return (
			<>
				<RoutedTabs aria-label="Settings">
					<Tab label="Main" value="" />
					{props.tabs}
				</RoutedTabs>
				<RoutedTabPanelWrapper>
					{[
						...props.panels.map((name) =>
							tab(name, <div>{`PANEL ${name}`}</div>),
						),
						tab("", <div>MAIN PANEL</div>),
					]}
				</RoutedTabPanelWrapper>
			</>
		);
	};

	it("[ISSUE-3500-ITEM-3] a percent-encoded segment selects the tab whose panel it shows, as a browser history keeps it", () => {
		const h = mem("/settings/my%20tab");
		renderAt(
			h,
			<Values
				tabs={[<Tab key="m" label="My tab" value="my tab" />]}
				panels={["my tab"]}
			/>,
		);
		expect(screen.getByText("PANEL my tab")).toBeInTheDocument();
		expect(selected()).toEqual(["My tab"]);
	});

	it("[ISSUE-3500-ITEM-3] a Tab without value is selected at its index, which a click on it opens", () => {
		const h = mem("/settings");
		renderAt(
			h,
			<Values tabs={[<Tab key="s" label="Second" />]} panels={["1"]} />,
		);
		fireEvent.click(tabEl("Second"));
		expect(h.location.pathname).toBe("/settings/1");
		expect(screen.getByText("PANEL 1")).toBeInTheDocument();
		expect(selected()).toEqual(["Second"]);
		expect(muiErrors()).toEqual([]);
	});

	it('[ISSUE-3500-ITEM-3] a value with "/" is not selected at an encoded "/", where the default panel shows', () => {
		renderAt(
			mem("/settings/a%2Fb"),
			<Values
				tabs={[<Tab key="ab" label="AB" value="a/b" />]}
				panels={["a/b"]}
			/>,
		);
		expect(screen.getByText("MAIN PANEL")).toBeInTheDocument();
		expect(selected()).toEqual(["Main"]);
	});

	it("[ISSUE-3500-ITEM-3] warns in development, once per bar and Tab, about a value that is not one path segment", () => {
		vi.stubEnv("NODE_ENV", "development");
		const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
		const h = mem("/settings");
		// new elements on every call, as a parent's render makes them
		const page = () => (
			// StrictMode runs the effects of the first mount twice
			<React.StrictMode>
				{routed(
					h,
					<Values
						tabs={[
							<Tab key="ok" label="Fine" value="fine" />,
							<Tab key="ab" label="AB" value="a/b" />,
							<Tab key="none" label="None" />,
							<Tab key="num" label="Number" value={4} />,
						]}
						panels={["fine", "a/b"]}
					/>,
				)}
			</React.StrictMode>
		);
		const { rerender } = render(page());
		expect(warn.mock.calls.map((call) => String(call[0]))).toEqual([
			expect.stringMatching(/^RoutedTabs: the Tab value "a\/b" has a "\/"/),
			expect.stringMatching(/^RoutedTabs: the Tab at index 3 has no value/),
			expect.stringMatching(
				/^RoutedTabs: the value of the Tab at index 4 is 4, not a string/,
			),
		]);
		rerender(page());
		act(() => h.push("/settings/fine"));
		expect(warn).toHaveBeenCalledTimes(3);
		expect(selected()).toEqual(["Fine"]);
	});

	it("[ISSUE-3500-ITEM-3] warns about no Tab whose value is one path segment, nor in production", () => {
		vi.stubEnv("NODE_ENV", "development");
		const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
		renderAt(mem("/settings/security"));
		expect(warn).not.toHaveBeenCalled();
		cleanup();
		vi.stubEnv("NODE_ENV", "production");
		renderAt(
			mem("/settings"),
			<Values tabs={[<Tab key="ab" label="AB" value="a/b" />]} panels={[]} />,
		);
		expect(warn).not.toHaveBeenCalled();
	});

	it("[ISSUE-3500-ITEM-13] useRoutedTabPanel returns the same function on every render", () => {
		const seen = new Set<unknown>();
		const Probe = () => {
			seen.add(useRoutedTabPanel());
			useLocation();
			return null;
		};
		const h = mem("/settings");
		renderAt(h, <Probe />);
		act(() => h.push("/settings/a"));
		act(() => h.push("/settings/b"));
		expect(seen.size).toBe(1);
	});

	it.each([
		["its whole tab bar and panels", "layout"],
		["only the tabs and the panel entries", "children"],
	] as const)(
		"[ISSUE-3500-ITEM-13] a page that memoizes %s, tab among the dependencies, renders neither a tab, the panel nor the panel content again when it renders again",
		(_what, memoized) => {
			const renders = { tab: 0, panel: 0, content: 0 };
			const CountedTab = (props: TabProps) => {
				renders.tab++;
				return <Tab {...props} />;
			};
			const MainContent = () => {
				renders.content++;
				return <div>MAIN PANEL</div>;
			};
			// the theme's style function runs on every render of the panel element
			const theme = createTheme({
				components: {
					CcRoutedTabPanelWrapper: {
						styleOverrides: {
							root: () => {
								renders.panel++;
								return {};
							},
						},
					},
				},
			});
			// renders again on every click, as a form page does on every keystroke
			const LayoutPage = () => {
				const [edits, setEdits] = useState(0);
				const tab = useRoutedTabPanel();
				const layout = useMemo(
					() => (
						<>
							<RoutedTabs aria-label="Settings">
								<CountedTab label="Main" value="" />
								<CountedTab label="Security" value="security" />
							</RoutedTabs>
							<RoutedTabPanelWrapper>
								{tab("security", <div>SECURITY PANEL</div>)}
								{tab("", <MainContent />)}
							</RoutedTabPanelWrapper>
						</>
					),
					[tab],
				);
				return (
					<>
						<button type="button" onClick={() => setEdits((n) => n + 1)}>
							{`Edit ${edits}`}
						</button>
						{layout}
					</>
				);
			};
			const ChildrenPage = () => {
				const [edits, setEdits] = useState(0);
				const tab = useRoutedTabPanel();
				const tabs = useMemo(
					() => [
						<CountedTab key="main" label="Main" value="" />,
						<CountedTab key="security" label="Security" value="security" />,
					],
					[],
				);
				const panels = useMemo(
					() => [
						tab("security", <div>SECURITY PANEL</div>),
						tab("", <MainContent />),
					],
					[tab],
				);
				return (
					<>
						<button type="button" onClick={() => setEdits((n) => n + 1)}>
							{`Edit ${edits}`}
						</button>
						<RoutedTabs aria-label="Settings">{tabs}</RoutedTabs>
						<RoutedTabPanelWrapper>{panels}</RoutedTabPanelWrapper>
					</>
				);
			};
			render(
				<ThemeProvider theme={theme}>
					{routed(
						mem("/settings"),
						memoized === "layout" ? <LayoutPage /> : <ChildrenPage />,
					)}
				</ThemeProvider>,
			);
			expect(screen.getByText("MAIN PANEL")).toBeInTheDocument();
			expect(renders.tab).toBeGreaterThan(0);
			expect(renders.panel).toBeGreaterThan(0);
			Object.assign(renders, { tab: 0, panel: 0, content: 0 });

			fireEvent.click(screen.getByRole("button", { name: "Edit 0" }));
			fireEvent.click(screen.getByRole("button", { name: "Edit 1" }));
			expect(
				screen.getByRole("button", { name: "Edit 2" }),
			).toBeInTheDocument();
			expect(renders).toEqual({ tab: 0, panel: 0, content: 0 });

			// the bar still follows the URL
			fireEvent.click(tabEl("Security"));
			expect(selected()).toEqual(["Security"]);
			expect(screen.getByText("SECURITY PANEL")).toBeInTheDocument();
		},
	);

	it("[ISSUE-3500-ITEM-14] the panel wrapper renders a single tab entry", () => {
		const Single = () => {
			const tab = useRoutedTabPanel();
			// typed as an array today (TS2745 for one child); the cast keeps this compiling after the fix
			const only = tab(
				"",
				<div>ONLY PANEL</div>,
			) as unknown as RoutedTabPanelWrapperProps["children"];
			return <RoutedTabPanelWrapper>{only}</RoutedTabPanelWrapper>;
		};
		renderAt(mem("/settings"), <Single />);
		expect(screen.getByText("ONLY PANEL")).toBeInTheDocument();
	});

	it("[ISSUE-3500-ITEM-14] the panel wrapper skips a false entry of a conditional tab", () => {
		const Conditional = (props: { admin: boolean }) => {
			const tab = useRoutedTabPanel();
			// `cond && tab(…)` is TS2322 today; the cast keeps this compiling after the fix
			const entries = [
				props.admin && tab("sync", <div>SYNC PANEL</div>),
				tab("", <div>MAIN PANEL</div>),
			] as unknown as RoutedTabPanelWrapperProps["children"];
			return <RoutedTabPanelWrapper>{entries}</RoutedTabPanelWrapper>;
		};
		renderAt(mem("/settings"), <Conditional admin={false} />);
		expect(screen.getByText("MAIN PANEL")).toBeInTheDocument();
	});

	it("[ISSUE-3500-ITEM-15] RoutedTabs forwards its ref on React 18 too: it is memo(forwardRef(...))", () => {
		const inner = (RoutedTabs as unknown as { type: { $$typeof: symbol } })
			.type;
		expect(inner.$$typeof).toBe(Symbol.for("react.forward_ref"));
	});

	it("[ISSUE-3500-ITEM-15] the ref reaches the Tabs root, which holds the tablist, without a React error", () => {
		const ref = React.createRef<HTMLDivElement>();
		renderAt(mem("/settings"), <Demo tabsProps={{ ref }} />);
		const tablist = screen.getByRole("tablist", { name: "Settings" });
		expect(ref.current).toHaveClass("MuiTabs-root");
		expect(ref.current).toContainElement(tablist);
		expect(errSpy).not.toHaveBeenCalled();
	});

	it("[ISSUE-3475-ITEM-16] the panel wrapper shows a tab's panel also when the default tab's entry is listed first", () => {
		const DefaultFirst = () => {
			const tab = useRoutedTabPanel();
			return (
				<>
					<RoutedTabs aria-label="Settings">
						<Tab label="Main" value="" />
						<Tab label="Security" value="security" />
					</RoutedTabs>
					<RoutedTabPanelWrapper>
						{[
							tab("", <div>MAIN PANEL</div>),
							tab("security", <div>SECURITY PANEL</div>),
						]}
					</RoutedTabPanelWrapper>
				</>
			);
		};
		renderAt(mem("/settings/security"), <DefaultFirst />);
		const panel = screen.getByRole("tabpanel", { name: "Security" });
		expect(panel).toHaveTextContent("SECURITY PANEL");
		expect(screen.queryByText("MAIN PANEL")).toBeNull();
	});

	it("[ISSUE-3500-ITEM-6] the current panel is a tabpanel named and controlled by its tab, and takes focus when it has no focusable content", () => {
		renderAt(mem("/settings/security"));
		const panel = screen.getByRole("tabpanel", { name: "Security" });
		expect(panel).toHaveTextContent("SECURITY PANEL");
		expect(panel.id).not.toBe("");
		expect(tabEl("Security")).toHaveAttribute("aria-controls", panel.id);
		expect(panel).toHaveAttribute("tabindex", "0");
	});

	it("[FOLLOWUP-ROUTED-TABS-ROOT-IDS] under a Route at /*, every tab and its panel reference each other", () => {
		renderAt(mem("/security"), <Demo />, "/*");
		const panel = screen.getByRole("tabpanel", { name: "Security" });
		expect(tabEl("Security")).toHaveAttribute("aria-controls", panel.id);
		expect(panel).toHaveAttribute("aria-labelledby", tabEl("Security").id);
		// the exported helpers give the same ids for the url "/" and without it
		expect(getTabPanelId("/", "security")).toBe(panel.id);
		expect(getTabId("/", "security")).toBe(tabEl("Security").id);
		expect(getTabPanelId("/settings/", "a")).toBe(
			getTabPanelId("/settings", "a"),
		);
	});

	it("[ISSUE-3500-ITEM-6] the tabpanel is labelled by its tab, and every tab names and controls its own panel", () => {
		renderAt(mem("/settings/security"));
		const panel = screen.getByRole("tabpanel", { name: "Security" });
		const tabs = screen.getAllByRole("tab");
		expect(panel).toHaveAttribute("aria-labelledby", tabEl("Security").id);
		// every Tab is identifiable and points at its panel, also the one not shown
		for (const tab of tabs) expect(tab.id).not.toBe("");
		expect(new Set(tabs.map((tab) => tab.id)).size).toBe(tabs.length);
		const controls = tabs.map((tab) => tab.getAttribute("aria-controls"));
		expect(controls.every((id) => !!id)).toBe(true);
		expect(new Set(controls).size).toBe(tabs.length);
		expect(tabEl("Security")).toHaveAttribute("aria-controls", panel.id);
	});

	it("[ISSUE-3500-ITEM-6] the default panel is a tabpanel named by the default tab, and the wiring follows the tab that opens", () => {
		const h = mem("/settings");
		renderAt(h);
		const main = screen.getByRole("tabpanel", { name: "Main" });
		expect(main).toHaveTextContent("MAIN PANEL");
		expect(tabEl("Main")).toHaveAttribute("aria-controls", main.id);
		const mainId = main.id;
		fireEvent.click(tabEl("Security"));
		const security = screen.getByRole("tabpanel", { name: "Security" });
		expect(security.id).not.toBe(mainId);
		expect(tabEl("Security")).toHaveAttribute("aria-controls", security.id);
		expect(tabEl("Security").id).not.toBe(tabEl("Main").id);
	});

	it("[ISSUE-3500-ITEM-6] a panel with focusable content is no tab stop, so Tab reaches its first control", () => {
		renderAt(
			mem("/settings/security"),
			<Demo securityPanel={<button type="button">Edit security</button>} />,
		);
		const panel = screen.getByRole("tabpanel", { name: "Security" });
		expect(panel).not.toHaveAttribute("tabindex");
		expect(panel).toContainElement(
			screen.getByRole("button", { name: "Edit security" }),
		);
	});

	it("[ISSUE-3500-ITEM-6] nested bar: each panel is named and controlled by the tab of its own bar", () => {
		const Inner = () => {
			const tab = useRoutedTabPanel();
			return (
				<>
					<RoutedTabs aria-label="Security">
						<Tab label="Password" value="" />
						<Tab label="2FA" value="2fa" />
					</RoutedTabs>
					<RoutedTabPanelWrapper>
						{[tab("2fa", <div>2FA PANEL</div>), tab("", <div>PW PANEL</div>)]}
					</RoutedTabPanelWrapper>
				</>
			);
		};
		renderAt(mem("/settings/security/2fa"), <Demo securityPanel={<Inner />} />);
		const outer = screen.getByRole("tabpanel", { name: "Security" });
		const inner = screen.getByRole("tabpanel", { name: "2FA" });
		expect(outer).toContainElement(inner);
		expect(outer.id).not.toBe(inner.id);
		expect(tabEl("Security")).toHaveAttribute("aria-controls", outer.id);
		expect(tabEl("2FA")).toHaveAttribute("aria-controls", inner.id);
	});

	it("[ISSUE-3500-ITEM-6] a panel that gains or loses its control after mount follows it in the tab order", async () => {
		let setControl: (value: boolean) => void = () => undefined;
		const Content = () => {
			const [control, set] = React.useState(false);
			setControl = set;
			return control ? (
				<button type="button">Edit</button>
			) : (
				<div>TEXT ONLY</div>
			);
		};
		const OnlyPanel = () => {
			const tab = useRoutedTabPanel();
			return (
				<RoutedTabPanelWrapper>{[tab("", <Content />)]}</RoutedTabPanelWrapper>
			);
		};
		renderAt(mem("/settings"), <OnlyPanel />);
		const panel = screen.getByRole("tabpanel");
		expect(panel).toHaveAttribute("tabindex", "0");

		// the content changes by itself: the wrapper does not re-render
		act(() => setControl(true));
		await waitFor(() => expect(panel).not.toHaveAttribute("tabindex"));

		act(() => setControl(false));
		await waitFor(() => expect(panel).toHaveAttribute("tabindex", "0"));
	});

	it("[ISSUE-3500-ITEM-6] a focused panel keeps its tab stop until it loses focus", async () => {
		let setControl: (value: boolean) => void = () => undefined;
		const Content = () => {
			const [control, set] = React.useState(false);
			setControl = set;
			return control ? (
				<button type="button">Edit</button>
			) : (
				<div>TEXT ONLY</div>
			);
		};
		const OnlyPanel = () => {
			const tab = useRoutedTabPanel();
			return (
				<RoutedTabPanelWrapper>{[tab("", <Content />)]}</RoutedTabPanelWrapper>
			);
		};
		renderAt(mem("/settings"), <OnlyPanel />);
		const panel = screen.getByRole("tabpanel");
		panel.focus();
		expect(panel).toHaveFocus();

		act(() => setControl(true));
		await screen.findByRole("button", { name: "Edit" });
		await act(async () => {
			await Promise.resolve();
		});
		// dropping the tab stop now would drop focus to the body
		expect(panel).toHaveAttribute("tabindex", "0");

		panel.blur();
		await waitFor(() => expect(panel).not.toHaveAttribute("tabindex"));
	});

	it("[ISSUE-3500-ITEM-6] controls Tab does not reach do not take the panel out of the tab order", () => {
		const OnlyPanel = () => {
			const tab = useRoutedTabPanel();
			return (
				<RoutedTabPanelWrapper>
					{[
						tab(
							"",
							<>
								<button type="button" tabIndex={-1}>
									Skipped
								</button>
								<button type="button" tabIndex={-2}>
									Skipped too
								</button>
								<div hidden>
									<button type="button">Hidden</button>
								</div>
								<div inert>
									<input />
								</div>
								<fieldset disabled>
									<input />
								</fieldset>
							</>,
						),
					]}
				</RoutedTabPanelWrapper>
			);
		};
		renderAt(mem("/settings"), <OnlyPanel />);
		expect(screen.getByRole("tabpanel")).toHaveAttribute("tabindex", "0");
	});

	it("[ISSUE-3500-ITEM-6] the panel is a CcRoutedTabPanelWrapper root that takes a className and the theme's styles", () => {
		const theme = createTheme({
			components: {
				CcRoutedTabPanelWrapper: {
					styleOverrides: { root: { display: "flex" } },
				},
			},
		});
		const Styled = () => {
			const tab = useRoutedTabPanel();
			return (
				<RoutedTabPanelWrapper className="panel-extra">
					{[tab("", <div>MAIN PANEL</div>)]}
				</RoutedTabPanelWrapper>
			);
		};
		render(
			<ThemeProvider theme={theme}>
				{routed(mem("/settings"), <Styled />)}
			</ThemeProvider>,
		);
		const panel = screen.getByRole("tabpanel");
		expect(panel.className).toContain("CcRoutedTabPanelWrapper-root");
		expect(panel).toHaveClass("panel-extra");
		expect(panel).toHaveStyle({ display: "flex" });
	});

	it("[ISSUE-3500-ITEM-6] linkTabsToPanels={false} leaves the tabs without an id or aria-controls", () => {
		const Navigation = () => (
			<RoutedTabs aria-label="Navigation" linkTabsToPanels={false}>
				<Tab label="Main" value="" />
				<Tab label="Security" value="security" />
			</RoutedTabs>
		);
		renderAt(mem("/settings"), <Navigation />);
		for (const tab of screen.getAllByRole("tab")) {
			expect(tab).not.toHaveAttribute("id");
			expect(tab).not.toHaveAttribute("aria-controls");
		}
	});

	it("[ISSUE-3500-ITEM-6] the ids encode the url and the value so that different pairs never collide", () => {
		// an outer tab "security-2fa" and a nested "2fa" under "security" used to share an id
		expect(getTabPanelId("/settings", "security-2fa")).not.toBe(
			getTabPanelId("/settings/security", "2fa"),
		);
		expect(getTabId("/a-b", "")).not.toBe(getTabId("/a/b", ""));
		expect(getTabId("/settings", "über")).not.toBe(
			getTabId("/settings", "uber"),
		);
	});

	it("[ISSUE-3500-ITEM-11] the tab bar stays rendered while the new tab's panel suspends", async () => {
		let release: (() => void) | null = null;
		const LazyPanel = React.lazy(
			() =>
				new Promise<{ default: React.ComponentType }>((resolve) => {
					release = () => resolve({ default: () => <div>LAZY PANEL</div> });
				}),
		);
		const WithLazy = () => {
			const tab = useRoutedTabPanel();
			return (
				<>
					<RoutedTabs aria-label="Settings">
						<Tab label="Main" value="" />
						<Tab label="Lazy" value="lazy" />
					</RoutedTabs>
					<RoutedTabPanelWrapper>
						{[tab("lazy", <LazyPanel />), tab("", <div>MAIN PANEL</div>)]}
					</RoutedTabPanelWrapper>
				</>
			);
		};
		const h = mem("/settings");
		// a Suspense boundary above the routed page, as CRUD's form wrapper has
		render(
			<HistoryRouter history={h}>
				<Suspense fallback={<div>PAGE FALLBACK</div>}>
					<Routes>
						{[<Route key="page" path="/settings/*" element={<WithLazy />} />]}
					</Routes>
				</Suspense>
			</HistoryRouter>,
		);
		fireEvent.click(tabEl("Lazy"));
		await act(async () => {});
		try {
			// a fix may show the new tab selected over a loading panel, or keep the old
			// panel until the new one is ready (a transition): either way the bar stays
			expect(screen.queryByText("PAGE FALLBACK")).toBeNull();
			expect(screen.getByRole("tablist", { name: "Settings" })).toBeVisible();
		} finally {
			await act(async () => {
				release?.();
				await Promise.resolve();
			});
		}
		expect(await screen.findByText("LAZY PANEL")).toBeInTheDocument();
		expect(selected()).toEqual(["Lazy"]);
	});

	/**
	 * A bar with a Main and a Lazy tab, whose Lazy panel (a button) loads its
	 * code on first open, below a Suspense boundary above the bar, as CRUD's form
	 * wrapper has
	 * @param wrapperProps Props for the RoutedTabPanelWrapper
	 * @returns The page, and `release`, which delivers the panel's code
	 */
	const lazyTabsPage = (wrapperProps?: Partial<RoutedTabPanelWrapperProps>) => {
		let resolveCode: (() => void) | null = null;
		const LazyPanel = React.lazy(
			() =>
				new Promise<{ default: React.ComponentType }>((resolve) => {
					resolveCode = () =>
						resolve({ default: () => <button>LAZY BUTTON</button> });
				}),
		);
		const WithLazy = () => {
			const tab = useRoutedTabPanel();
			return (
				<>
					<RoutedTabs aria-label="Settings">
						<Tab label="Main" value="" />
						<Tab label="Lazy" value="lazy" />
					</RoutedTabs>
					<RoutedTabPanelWrapper {...wrapperProps}>
						{[tab("lazy", <LazyPanel />), tab("", <div>MAIN PANEL</div>)]}
					</RoutedTabPanelWrapper>
				</>
			);
		};
		const page = (
			<Suspense fallback={<div>PAGE FALLBACK</div>}>
				<WithLazy />
			</Suspense>
		);
		const release = () =>
			act(async () => {
				resolveCode?.();
				await Promise.resolve();
			});
		return { page, release };
	};

	it("[ISSUE-3500-ITEM-11] while the new tab's panel loads, the panel is a busy tab stop around a loading status, and the tab keeps the focus", async () => {
		const { page, release } = lazyTabsPage();
		renderAt(mem("/settings"), page);
		act(() => tabEl("Lazy").focus());
		fireEvent.click(tabEl("Lazy"));
		await act(async () => {});
		try {
			const panel = screen.getByRole("tabpanel", { name: "Lazy" });
			expect(panel).toHaveAttribute("aria-busy", "true");
			expect(panel).toHaveAttribute("tabindex", "0");
			const status = within(panel).getByRole("status");
			// announced although the panel around it is busy
			expect(status).toHaveAttribute("aria-busy", "false");
			expect(
				within(status).getByRole("progressbar", { name: "Loading…" }),
			).toBeInTheDocument();
			expect(tabEl("Lazy")).toHaveFocus();
		} finally {
			await release();
		}
		const panel = screen.getByRole("tabpanel", { name: "Lazy" });
		expect(
			await within(panel).findByRole("button", { name: "LAZY BUTTON" }),
		).toBeInTheDocument();
		expect(panel).not.toHaveAttribute("aria-busy");
		expect(within(panel).queryByRole("status")).toBeNull();
		await waitFor(() => expect(panel).not.toHaveAttribute("tabindex"));
		expect(tabEl("Lazy")).toHaveFocus();
	});

	it("[ISSUE-3500-ITEM-11] a link straight to a tab whose panel suspends shows the bar over the busy panel, also in StrictMode", async () => {
		const { page, release } = lazyTabsPage();
		render(
			<React.StrictMode>
				{routed(mem("/settings/lazy"), page)}
			</React.StrictMode>,
		);
		await act(async () => {});
		try {
			expect(screen.queryByText("PAGE FALLBACK")).toBeNull();
			expect(selected()).toEqual(["Lazy"]);
			expect(screen.getByRole("tabpanel", { name: "Lazy" })).toHaveAttribute(
				"aria-busy",
				"true",
			);
		} finally {
			await release();
		}
		expect(
			await screen.findByRole("button", { name: "LAZY BUTTON" }),
		).toBeInTheDocument();
		expect(screen.getByRole("tabpanel", { name: "Lazy" })).not.toHaveAttribute(
			"aria-busy",
		);
	});

	it("[ISSUE-3500-ITEM-11] fallback replaces the loader, and with fallback={null} the panel is empty and busy", async () => {
		const custom = lazyTabsPage({ fallback: <p>LOADING LAZY</p> });
		const { unmount } = renderAt(mem("/settings/lazy"), custom.page);
		await act(async () => {});
		try {
			const panel = screen.getByRole("tabpanel", { name: "Lazy" });
			expect(panel).toHaveTextContent("LOADING LAZY");
			expect(within(panel).queryByRole("status")).toBeNull();
			expect(panel).toHaveAttribute("aria-busy", "true");
		} finally {
			await custom.release();
		}
		expect(
			await screen.findByRole("button", { name: "LAZY BUTTON" }),
		).toBeInTheDocument();
		expect(screen.queryByText("LOADING LAZY")).toBeNull();
		expect(screen.getByRole("tabpanel", { name: "Lazy" })).not.toHaveAttribute(
			"aria-busy",
		);
		unmount();

		const none = lazyTabsPage({ fallback: null });
		renderAt(mem("/settings/lazy"), none.page);
		await act(async () => {});
		try {
			const panel = screen.getByRole("tabpanel", { name: "Lazy" });
			expect(panel).toBeEmptyDOMElement();
			expect(panel).toHaveAttribute("aria-busy", "true");
		} finally {
			await none.release();
		}
		expect(
			await screen.findByRole("button", { name: "LAZY BUTTON" }),
		).toBeInTheDocument();
	});

	it("[ISSUE-3500-ITEM-27] the theme sets the panel's fallback and className under CcRoutedTabPanelWrapper.defaultProps (typed, checked by tsc -p tsconfig-test.json), and props replace them", async () => {
		const theme = createTheme({
			components: {
				CcRoutedTabPanelWrapper: {
					defaultProps: {
						fallback: <p>THEME LOADING</p>,
						className: "theme-panel",
					},
				},
			},
		});
		const themed = lazyTabsPage();
		const { unmount } = render(
			<ThemeProvider theme={theme}>
				{routed(mem("/settings/lazy"), themed.page)}
			</ThemeProvider>,
		);
		await act(async () => {});
		try {
			const panel = screen.getByRole("tabpanel", { name: "Lazy" });
			expect(panel).toHaveTextContent("THEME LOADING");
			expect(within(panel).queryByRole("status")).toBeNull();
			expect(panel).toHaveAttribute("aria-busy", "true");
			expect(panel).toHaveClass("theme-panel");
		} finally {
			await themed.release();
		}
		expect(
			await screen.findByRole("button", { name: "LAZY BUTTON" }),
		).toBeInTheDocument();
		unmount();

		const own = lazyTabsPage({
			fallback: <p>OWN LOADING</p>,
			className: "own-panel",
		});
		render(
			<ThemeProvider theme={theme}>
				{routed(mem("/settings/lazy"), own.page)}
			</ThemeProvider>,
		);
		await act(async () => {});
		try {
			const panel = screen.getByRole("tabpanel", { name: "Lazy" });
			expect(panel).toHaveTextContent("OWN LOADING");
			expect(screen.queryByText("THEME LOADING")).toBeNull();
			expect(panel).toHaveClass("own-panel");
			expect(panel).not.toHaveClass("theme-panel");
		} finally {
			await own.release();
		}
		expect(
			await screen.findByRole("button", { name: "LAZY BUTTON" }),
		).toBeInTheDocument();
	});

	/**
	 * A bar with a Main and a Report tab, at the Report panel. The panel shows
	 * the figures of a month, a PREVIOUS MONTH button, disabled on the first
	 * month, and a NEXT MONTH button, disabled on the last month (3). The
	 * figures of each month suspend until `release` delivers
	 * them, as a suspending query whose key is the month does, so NEXT MONTH
	 * makes the panel suspend again after it has shown.
	 * @returns The Report panel at month 1, shown; its NEXT MONTH button; and
	 * `release`, which delivers the figures that are loading
	 */
	const renderMonthlyReport = async () => {
		const pending: (() => void)[] = [];
		const figures = new Map<number, React.ReactElement>();
		const figuresOf = (month: number) => {
			let element = figures.get(month);
			if (element === undefined) {
				const Figures = React.lazy(
					() =>
						new Promise<{ default: React.ComponentType }>((resolve) => {
							pending.push(() =>
								resolve({ default: () => <p>FIGURES OF MONTH {month}</p> }),
							);
						}),
				);
				element = <Figures />;
				figures.set(month, element);
			}
			return element;
		};
		const MonthlyReport = () => {
			const [month, setMonth] = useState(1);
			return (
				<>
					{figuresOf(month)}
					<button
						disabled={month === 1}
						onClick={() => setMonth((prev) => prev - 1)}
					>
						PREVIOUS MONTH
					</button>
					<button
						disabled={month === 3}
						onClick={() => setMonth((prev) => prev + 1)}
					>
						NEXT MONTH
					</button>
				</>
			);
		};
		const WithReport = () => {
			const tab = useRoutedTabPanel();
			return (
				<>
					<RoutedTabs aria-label="Settings">
						<Tab label="Main" value="" />
						<Tab label="Report" value="report" />
					</RoutedTabs>
					<RoutedTabPanelWrapper>
						{[tab("report", <MonthlyReport />), tab("", <div>MAIN PANEL</div>)]}
					</RoutedTabPanelWrapper>
				</>
			);
		};
		const release = () =>
			act(async () => {
				for (const resolve of pending.splice(0)) resolve();
				await Promise.resolve();
			});
		renderAt(mem("/settings/report"), <WithReport />);
		await release();
		const panel = screen.getByRole("tabpanel", { name: "Report" });
		const next = await within(panel).findByRole("button", {
			name: "NEXT MONTH",
		});
		return { panel, next, release };
	};

	it("[ISSUE-3500-ITEM-28] a panel that suspends again while a control in it has the focus moves the focus to the panel, a busy tab stop, and back to the control when it shows again", async () => {
		const { panel, next, release } = await renderMonthlyReport();
		act(() => next.focus());
		fireEvent.click(next);
		await act(async () => {});
		try {
			expect(panel).toHaveAttribute("aria-busy", "true");
			expect(next).not.toBeVisible();
			expect(panel).toHaveAttribute("tabindex", "0");
			expect(panel).toHaveFocus();
		} finally {
			await release();
		}
		expect(await within(panel).findByText("FIGURES OF MONTH 2")).toBeVisible();
		expect(next).toHaveFocus();
		expect(panel).not.toHaveAttribute("aria-busy");
		await waitFor(() => expect(panel).not.toHaveAttribute("tabindex"));
	});

	it("[ISSUE-3500-ITEM-28] the focus stays on the panel when its control comes back disabled, and the panel stays a tab stop until it loses the focus", async () => {
		const { panel, next, release } = await renderMonthlyReport();
		act(() => next.focus());
		fireEvent.click(next);
		await release();
		await within(panel).findByText("FIGURES OF MONTH 2");
		// month 3, the last
		fireEvent.click(next);
		await act(async () => {});
		try {
			expect(panel).toHaveFocus();
		} finally {
			await release();
		}
		await within(panel).findByText("FIGURES OF MONTH 3");
		expect(next).toBeDisabled();
		expect(panel).toHaveFocus();
		expect(panel).toHaveAttribute("tabindex", "0");
		act(() =>
			within(panel).getByRole("button", { name: "PREVIOUS MONTH" }).focus(),
		);
		expect(panel).not.toHaveAttribute("tabindex");
	});

	it("[ISSUE-3500-ITEM-28] focus that leaves the panel while it loads is not pulled back into its content", async () => {
		const { panel, next, release } = await renderMonthlyReport();
		act(() => next.focus());
		fireEvent.click(next);
		await act(async () => {});
		try {
			expect(panel).toHaveFocus();
			act(() => tabEl("Report").focus());
		} finally {
			await release();
		}
		await within(panel).findByText("FIGURES OF MONTH 2");
		expect(tabEl("Report")).toHaveFocus();
	});

	it("[ISSUE-3500-ITEM-28] a button in a panel that opens a tab whose panel loads leaves the focus on the panel, also after the button has gone", async () => {
		let resolveCode: (() => void) | null = null;
		const LazyPanel = React.lazy(
			() =>
				new Promise<{ default: React.ComponentType }>((resolve) => {
					resolveCode = () =>
						resolve({ default: () => <button>LAZY BUTTON</button> });
				}),
		);
		const history = mem("/settings");
		const WithOpenButton = () => {
			const tab = useRoutedTabPanel();
			return (
				<>
					<RoutedTabs aria-label="Settings">
						<Tab label="Main" value="" />
						<Tab label="Lazy" value="lazy" />
					</RoutedTabs>
					<RoutedTabPanelWrapper>
						{[
							tab("lazy", <LazyPanel />),
							tab(
								"",
								<button onClick={() => history.push("/settings/lazy")}>
									OPEN LAZY
								</button>,
							),
						]}
					</RoutedTabPanelWrapper>
				</>
			);
		};
		renderAt(history, <WithOpenButton />);
		const open = screen.getByRole("button", { name: "OPEN LAZY" });
		act(() => open.focus());
		fireEvent.click(open);
		await act(async () => {});
		const panel = screen.getByRole("tabpanel", { name: "Lazy" });
		try {
			expect(panel).toHaveAttribute("aria-busy", "true");
			expect(panel).toHaveFocus();
		} finally {
			await act(async () => {
				resolveCode?.();
				await Promise.resolve();
			});
		}
		expect(
			await within(panel).findByRole("button", { name: "LAZY BUTTON" }),
		).toBeInTheDocument();
		expect(open).not.toBeInTheDocument();
		expect(panel).toHaveFocus();
		expect(panel).toHaveAttribute("tabindex", "0");
	});

	it("[ISSUE-3500-ITEM-14] the panel wrapper takes conditional entries as separate JSX children, and tab takes any element", () => {
		const Sync = (props: { interval: number }) => (
			<div>SYNC PANEL {props.interval}</div>
		);
		const Conditional = (props: { admin: boolean }) => {
			const tab = useRoutedTabPanel();
			return (
				<RoutedTabPanelWrapper>
					{props.admin &&
						tab("sync", React.createElement(Sync, { interval: 5 }))}
					{props.admin ? tab("audit", <div>AUDIT PANEL</div>) : null}
					{tab("", <div>MAIN PANEL</div>)}
				</RoutedTabPanelWrapper>
			);
		};
		const h = mem("/settings/sync");
		const { rerender } = renderAt(h, <Conditional admin />);
		expect(screen.getByText("SYNC PANEL 5")).toBeInTheDocument();
		act(() => h.push("/settings/audit"));
		expect(screen.getByText("AUDIT PANEL")).toBeInTheDocument();
		rerender(routed(h, <Conditional admin={false} />));
		expect(screen.getByText("MAIN PANEL")).toBeInTheDocument();
		expect(screen.queryByText("AUDIT PANEL")).toBeNull();
	});

	/** The Tabs root of the bar */
	const tabsRoot = () => document.querySelector(".MuiTabs-root") as HTMLElement;

	it("[ISSUE-3500-ITEM-10] the bar scrolls by default instead of cutting off the tabs that do not fit", () => {
		renderAt(mem("/settings"));
		const scroller = document.querySelector(".MuiTabs-scroller");
		expect(scroller).toHaveClass("MuiTabs-scrollableX");
		expect(scroller).not.toHaveClass("MuiTabs-fixed");
	});

	it("[ISSUE-3500-ITEM-10] centered works with the scrolling default and logs no MUI error", () => {
		renderAt(mem("/settings"), <Demo tabsProps={{ centered: true }} />);
		const root = tabsRoot();
		expect(root).toHaveClass("CcRoutedTabs-centered");
		expect(root.querySelector(".MuiTabs-scroller")).toHaveClass(
			"MuiTabs-scrollableX",
		);
		expect(muiErrors()).toEqual([]);
	});

	it("[ISSUE-3500-ITEM-10] fullWidth is a scrolling bar whose tabs grow; a vertical one stays MUI's", () => {
		renderAt(mem("/settings"), <Demo tabsProps={{ variant: "fullWidth" }} />);
		let root = tabsRoot();
		expect(root).toHaveClass("CcRoutedTabs-fullWidth");
		expect(root.querySelector(".MuiTabs-scroller")).toHaveClass(
			"MuiTabs-scrollableX",
		);
		cleanup();
		renderAt(
			mem("/settings"),
			<Demo tabsProps={{ variant: "fullWidth", orientation: "vertical" }} />,
		);
		root = tabsRoot();
		expect(root).not.toHaveClass("CcRoutedTabs-fullWidth");
		expect(root.querySelector(".MuiTabs-scroller")).toHaveClass(
			"MuiTabs-fixed",
		);
		expect(tabEl("Main")).toHaveClass("MuiTab-fullWidth");
	});

	it("[ISSUE-3500-ITEM-10] the theme sets the defaults under CcRoutedTabs, and a prop overrides them", () => {
		const theme = createTheme({
			components: {
				CcRoutedTabs: {
					defaultProps: { variant: "fullWidth", centered: true },
				},
			},
		});
		const root = tabsRoot;
		render(
			<ThemeProvider theme={theme}>
				{routed(mem("/settings"), <Demo />)}
			</ThemeProvider>,
		);
		expect(root()).toHaveClass("CcRoutedTabs-fullWidth");
		expect(root()).toHaveClass("CcRoutedTabs-centered");
		cleanup();
		render(
			<ThemeProvider theme={theme}>
				{routed(
					mem("/settings"),
					<Demo tabsProps={{ variant: "standard", centered: false }} />,
				)}
			</ThemeProvider>,
		);
		expect(root()).not.toHaveClass("CcRoutedTabs-fullWidth");
		expect(root()).not.toHaveClass("CcRoutedTabs-centered");
		expect(root().querySelector(".MuiTabs-scroller")).toHaveClass(
			"MuiTabs-fixed",
		);
	});

	it("[ISSUE-3500-ITEM-10] a focused tab is scrolled fully into view, and the bar's onFocus still runs", () => {
		// jsdom has no scrollIntoView
		const scrollIntoView = vi.fn();
		Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
			value: scrollIntoView,
			configurable: true,
		});
		try {
			const onFocus = vi.fn();
			renderAt(mem("/settings"), <Demo tabsProps={{ onFocus }} />);
			act(() => tabEl("Security").focus());
			expect(scrollIntoView).toHaveBeenCalledTimes(1);
			expect(scrollIntoView).toHaveBeenCalledWith({
				block: "nearest",
				inline: "nearest",
			});
			expect(scrollIntoView.mock.contexts[0]).toBe(tabEl("Security"));
			expect(onFocus).toHaveBeenCalledTimes(1);
		} finally {
			delete (HTMLElement.prototype as Partial<HTMLElement>).scrollIntoView;
		}
	});

	it("[ISSUE-3500-ITEM-12] a bar without aria-label or aria-labelledby does not compile (checked by tsc -p tsconfig-test.json)", () => {
		const tabs = <Tab label="Main" value="" />;
		const bars = [
			// @ts-expect-error the tablist needs a name: aria-label or aria-labelledby
			<RoutedTabs key="none">{tabs}</RoutedTabs>,
			// @ts-expect-error an aria-label that may be undefined names nothing
			<RoutedTabs key="undefined" aria-label={undefined}>
				{tabs}
			</RoutedTabs>,
			<RoutedTabs key="label" aria-label="Settings">
				{tabs}
			</RoutedTabs>,
			<RoutedTabs key="labelledby" aria-labelledby="heading">
				{tabs}
			</RoutedTabs>,
			<RoutedTabs key="both" aria-label="Settings" aria-labelledby="heading">
				{tabs}
			</RoutedTabs>,
		];
		// @ts-expect-error RoutedTabsProps holds the name too
		const props: RoutedTabsProps = { children: tabs };
		for (const bar of bars) expect(bar.type).toBe(RoutedTabs);
		expect(props.children).toBe(tabs);
	});

	it("[ISSUE-3500-ITEM-12] aria-label or aria-labelledby names the tablist, and with both the element it points at does", () => {
		renderAt(mem("/settings"));
		expect(screen.getByRole("tablist")).toHaveAccessibleName("Settings");
		cleanup();
		const Labelled = (props: { tabsProps: Partial<RoutedTabsProps> }) => (
			<>
				<h2 id="settings-heading">Account settings</h2>
				<Demo tabsProps={props.tabsProps} />
			</>
		);
		renderAt(
			mem("/settings"),
			<Labelled
				tabsProps={{
					"aria-label": undefined,
					"aria-labelledby": "settings-heading",
				}}
			/>,
		);
		expect(screen.getByRole("tablist")).toHaveAccessibleName(
			"Account settings",
		);
		cleanup();
		renderAt(
			mem("/settings"),
			<Labelled tabsProps={{ "aria-labelledby": "settings-heading" }} />,
		);
		const tablist = screen.getByRole("tablist");
		expect(tablist).toHaveAccessibleName("Account settings");
		expect(tablist).toHaveAttribute("aria-label", "Settings");
	});
});

describe("RoutedTabs: scroll position", () => {
	it.each([
		["a click", false],
		["an arrow key with selectionFollowsFocus", true],
	])(
		"[ISSUE-3475-ITEM-20] opening a tab with %s keeps the page where it is",
		(_how, selectionFollowsFocus) => {
			const history = mem("/settings");
			renderAt(history, <Demo tabsProps={{ selectionFollowsFocus }} />);
			const scrollTo = vi
				.spyOn(window, "scrollTo")
				.mockImplementation(() => undefined);
			document.documentElement.scrollTop = 300;
			try {
				if (selectionFollowsFocus) {
					act(() => tabEl("Main").focus());
					fireEvent.keyDown(tabEl("Main"), { key: "ArrowRight" });
				} else {
					fireEvent.click(tabEl("Security"));
				}
				expect(history.location.pathname).toBe("/settings/security");
				expect(selected()).toEqual(["Security"]);
				expect(scrollTo).not.toHaveBeenCalled();
				expect(document.documentElement.scrollTop).toBe(300);
			} finally {
				document.documentElement.scrollTop = 0;
			}
		},
	);
});

describe("RoutedTabs: classes", () => {
	it("[ISSUE-3500-ITEM-25] puts each key of its classes prop on the element of MUI's Tabs", () => {
		renderAt(
			mem("/settings"),
			<Demo
				tabsProps={{
					classes: {
						root: "x-root",
						scroller: "x-scroller",
						list: "x-list",
						indicator: "x-indicator",
					},
				}}
			/>,
		);
		const root = document.querySelector(".MuiTabs-root")!;
		expect({
			root: root.classList.contains("x-root"),
			scroller: root
				.querySelector(".MuiTabs-scroller")!
				.classList.contains("x-scroller"),
			list: screen.getByRole("tablist").classList.contains("x-list"),
			indicator: root
				.querySelector(".MuiTabs-indicator")!
				.classList.contains("x-indicator"),
		}).toEqual({ root: true, scroller: true, list: true, indicator: true });
	});

	it("[ISSUE-3500-ITEM-25] puts the classes of the theme's CcRoutedTabs default props on MUI's Tabs", () => {
		const theme = createTheme({
			components: {
				CcRoutedTabs: {
					defaultProps: { classes: { indicator: "x-theme-indicator" } },
				},
			},
		});
		render(
			<ThemeProvider theme={theme}>
				{routed(mem("/settings"), <Demo />)}
			</ThemeProvider>,
		);
		expect(document.querySelector(".MuiTabs-indicator")).toHaveClass(
			"x-theme-indicator",
		);
	});

	it("[ISSUE-3500-ITEM-25] classes has no centered key, as the bar centers its tabs with CcRoutedTabs-centered (checked by tsc -p tsconfig-test.json)", () => {
		const classes: RoutedTabsProps["classes"] = {
			indicator: "x-indicator",
			// @ts-expect-error MUI's centered class never applies to the bar
			centered: "x-centered",
		};
		renderAt(
			mem("/settings"),
			<Demo tabsProps={{ classes, centered: true }} />,
		);
		expect(document.querySelector(".MuiTabs-root")).toHaveClass(
			"CcRoutedTabs-centered",
		);
		expect(document.querySelector(".x-centered")).toBeNull();
	});
});
