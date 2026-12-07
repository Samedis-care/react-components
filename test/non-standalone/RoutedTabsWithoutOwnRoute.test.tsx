/**
 * RoutedTabs where the URL is not theirs: in a dialog pushed with useDialogContext, in a
 * disableRouting Form and outside of every Route they keep the open tab in component state.
 */
import React, { useState } from "react";
import { describe, expect, it } from "vitest";
import {
	cleanup,
	fireEvent,
	render,
	screen,
	within,
} from "@testing-library/react";
import { Tab } from "@mui/material";
import { createMemoryHistory } from "history";
import { Framework } from "../../src/framework";
import { setFrameworkHistory } from "../../src/framework/History";
import DialogContextProvider, {
	useDialogContext,
} from "../../src/framework/DialogContextProvider";
import HistoryRouter from "../../src/standalone/Routes/HistoryRouter";
import Routes from "../../src/standalone/Routes/Routes";
import Route from "../../src/standalone/Routes/Route";
import Form from "../../src/backend-components/Form/Form";
import FormField from "../../src/backend-components/Form/Field";
import DefaultFormPage from "../../src/backend-components/Form/DefaultFormPage";
import DefaultErrorComponent from "../../src/backend-components/Form/DefaultErrorComponent";
import {
	RoutedTabPanelWrapper,
	RoutedTabs,
	useRoutedTabPanel,
} from "../../src/non-standalone/RoutedTabs";
import {
	LOAD,
	leavePrompts,
	makeDirty,
	makePeopleModel,
	mountDialogPage,
	setupPageTests,
	TestPage,
} from "../backend-components/Form/pageFixture";

setupPageTests();

/**
 * A bar "General" (the default tab) and "Security", each with a panel
 */
const SettingsTabs = (props: { label?: string }) => {
	const tab = useRoutedTabPanel();
	return (
		<>
			<RoutedTabs aria-label={props.label ?? "Settings"}>
				<Tab label="General" value="" />
				<Tab label="Security" value="security" />
			</RoutedTabs>
			<RoutedTabPanelWrapper>
				{[
					tab("security", <div>SECURITY PANEL</div>),
					tab("", <div>GENERAL PANEL</div>),
				]}
			</RoutedTabPanelWrapper>
		</>
	);
};

/**
 * A bar "Main" and "Access" whose "Access" panel has a bar of its own (SettingsTabs)
 */
const NestedTabs = () => {
	const tab = useRoutedTabPanel();
	return (
		<>
			<RoutedTabs aria-label="Record">
				<Tab label="Main" value="" />
				<Tab label="Access" value="access" />
			</RoutedTabs>
			<RoutedTabPanelWrapper>
				{[
					tab("access", <SettingsTabs label="Access settings" />),
					tab("", <div>MAIN PANEL</div>),
				]}
			</RoutedTabPanelWrapper>
		</>
	);
};

/** A plain dialog element around the content */
const Dialog = (props: { name: string; children: React.ReactNode }) => (
	<div role="dialog" aria-label={props.name}>
		{props.children}
	</div>
);

/** A button that pushes the dialog with useDialogContext */
const Opener = (props: { label?: string; dialog: React.ReactNode }) => {
	const [pushDialog] = useDialogContext();
	return (
		<button type="button" onClick={() => pushDialog(props.dialog)}>
			{props.label ?? "Open"}
		</button>
	);
};

/** Framework on a memory history at `at`, with the element as the page of the Route `path` */
const renderPage = (
	element: React.ReactElement,
	at = "/page",
	path = "/page/*",
) => {
	const history = createMemoryHistory({ initialEntries: [at] });
	setFrameworkHistory(history);
	render(
		<Framework>
			<Routes>{[<Route key="page" path={path} element={element} />]}</Routes>
		</Framework>,
	);
	return history;
};

const tabEl = (name: string, container: HTMLElement = document.body) =>
	within(container).getByRole("tab", { name });
/** The labels of the selected tabs in the tablist named `bar` */
const selected = (bar: string) =>
	within(screen.getByRole("tablist", { name: bar }))
		.getAllByRole("tab")
		.filter((t) => t.getAttribute("aria-selected") === "true")
		.map((t) => t.textContent);
/** The element the tab's aria-controls names, and the one the panel's aria-labelledby names */
const wiring = (tab: HTMLElement) => {
	const panel = document.getElementById(tab.getAttribute("aria-controls")!);
	const labelledBy = panel?.getAttribute("aria-labelledby");
	return {
		panel,
		labelledBy: labelledBy && document.getElementById(labelledBy),
	};
};

/**
 * A form page with a bar "General" (the default tab, with the first name) and "More"
 */
const TabbedFormPage: TestPage = (props) => {
	const tab = useRoutedTabPanel();
	return (
		<DefaultFormPage
			{...props}
			customProps={{
				...props.customProps,
				open: () => {},
				hasCustomSubmitHandler: false,
			}}
			autoBack={false}
		>
			<RoutedTabs aria-label="Person">
				<Tab label="General" value="" />
				<Tab label="More" value="more" />
			</RoutedTabs>
			<RoutedTabPanelWrapper>
				{[
					tab("more", <div>MORE PANEL</div>),
					tab("", <FormField name="first_name" />),
				]}
			</RoutedTabPanelWrapper>
		</DefaultFormPage>
	);
};

describe("RoutedTabs without a Route of their own", () => {
	it("[ISSUE-3500-ITEM-16] in a dialog pushed with useDialogContext, the tabs open their panels from state: no error, the URL stays and the dialog stays open", async () => {
		const history = renderPage(
			<Opener
				dialog={
					<Dialog name="Edit">
						<SettingsTabs />
					</Dialog>
				}
			/>,
		);
		fireEvent.click(screen.getByRole("button", { name: "Open" }));
		const dialog = await screen.findByRole("dialog", { name: "Edit" });
		expect(selected("Settings")).toEqual(["General"]);
		expect(within(dialog).getByText("GENERAL PANEL")).toBeInTheDocument();

		fireEvent.click(tabEl("Security", dialog));
		expect(within(dialog).getByText("SECURITY PANEL")).toBeInTheDocument();
		expect(within(dialog).queryByText("GENERAL PANEL")).toBeNull();
		expect(selected("Settings")).toEqual(["Security"]);
		const { panel, labelledBy } = wiring(tabEl("Security", dialog));
		expect(panel).toHaveTextContent("SECURITY PANEL");
		expect(labelledBy).toBe(tabEl("Security", dialog));
		expect(history.location.pathname).toBe("/page");
		expect(history.index).toBe(0);
		expect(screen.getByRole("dialog", { name: "Edit" })).toBe(dialog);

		fireEvent.click(tabEl("General", dialog));
		expect(within(dialog).getByText("GENERAL PANEL")).toBeInTheDocument();
		expect(history.location.pathname).toBe("/page");
	});

	it("[ISSUE-3500-ITEM-16] a dialog pushed under the page's Route (as a CRUD record page pushes its dialogs) keeps its tabs in state, so opening a tab does not close it", async () => {
		const history = renderPage(
			<DialogContextProvider>
				<Opener
					dialog={
						<Dialog name="Edit">
							<SettingsTabs />
						</Dialog>
					}
				/>
			</DialogContextProvider>,
			"/rec",
			"/rec/*",
		);
		fireEvent.click(screen.getByRole("button", { name: "Open" }));
		const dialog = await screen.findByRole("dialog", { name: "Edit" });
		fireEvent.click(tabEl("Security", dialog));
		expect(screen.getByRole("dialog", { name: "Edit" })).toBe(dialog);
		expect(within(dialog).getByText("SECURITY PANEL")).toBeInTheDocument();
		expect(history.location.pathname).toBe("/rec");
	});

	it("[ISSUE-3500-ITEM-16] the tabs of two dialogs keep a tab of their own, and no id is given twice", async () => {
		renderPage(
			<>
				<Opener
					label="Open A"
					dialog={
						<Dialog name="A">
							<SettingsTabs label="A settings" />
						</Dialog>
					}
				/>
				<Opener
					label="Open B"
					dialog={
						<Dialog name="B">
							<SettingsTabs label="B settings" />
						</Dialog>
					}
				/>
			</>,
		);
		fireEvent.click(screen.getByRole("button", { name: "Open A" }));
		fireEvent.click(screen.getByRole("button", { name: "Open B" }));
		const a = await screen.findByRole("dialog", { name: "A" });
		const b = await screen.findByRole("dialog", { name: "B" });
		fireEvent.click(tabEl("Security", b));
		expect(selected("B settings")).toEqual(["Security"]);
		expect(selected("A settings")).toEqual(["General"]);
		expect(within(a).getByText("GENERAL PANEL")).toBeInTheDocument();

		const ids = Array.from(document.querySelectorAll("[id]")).map(
			(element) => element.id,
		);
		expect(new Set(ids).size).toBe(ids.length);
		for (const dialog of [a, b]) {
			for (const tab of within(dialog).getAllByRole("tab")) {
				if (tab.getAttribute("aria-selected") !== "true") continue;
				const { panel, labelledBy } = wiring(tab);
				expect(dialog).toContainElement(panel);
				expect(labelledBy).toBe(tab);
			}
		}
	});

	it("[ISSUE-3500-ITEM-16] nested bars in a dialog: each keeps its own tab, and opening the outer tab again starts the inner bar on its default tab, as a tab's URL does", async () => {
		renderPage(
			<Opener
				dialog={
					<Dialog name="Edit">
						<NestedTabs />
					</Dialog>
				}
			/>,
		);
		fireEvent.click(screen.getByRole("button", { name: "Open" }));
		const dialog = await screen.findByRole("dialog", { name: "Edit" });
		expect(within(dialog).getByText("MAIN PANEL")).toBeInTheDocument();

		fireEvent.click(tabEl("Access", dialog));
		expect(selected("Access settings")).toEqual(["General"]);
		fireEvent.click(tabEl("Security", dialog));
		expect(within(dialog).getByText("SECURITY PANEL")).toBeInTheDocument();
		expect(selected("Access settings")).toEqual(["Security"]);
		expect(selected("Record")).toEqual(["Access"]);
		// the inner panel is named by the inner tab, the outer one by the outer tab
		const inner = wiring(tabEl("Security", dialog));
		expect(inner.panel).toHaveTextContent(/^SECURITY PANEL$/);
		expect(inner.labelledBy).toBe(tabEl("Security", dialog));
		const outer = wiring(tabEl("Access", dialog));
		expect(outer.panel).toContainElement(inner.panel);
		expect(outer.labelledBy).toBe(tabEl("Access", dialog));

		fireEvent.click(tabEl("Main", dialog));
		expect(within(dialog).getByText("MAIN PANEL")).toBeInTheDocument();
		fireEvent.click(tabEl("Access", dialog));
		expect(selected("Access settings")).toEqual(["General"]);
		expect(within(dialog).getByText("GENERAL PANEL")).toBeInTheDocument();
	});

	it("[ISSUE-3500-ITEM-16] a page rendered straight in a HistoryRouter, outside of every Route, keeps its open tab in state", () => {
		const history = createMemoryHistory({ initialEntries: ["/page"] });
		render(
			<HistoryRouter history={history}>
				<SettingsTabs />
			</HistoryRouter>,
		);
		expect(screen.getByText("GENERAL PANEL")).toBeInTheDocument();
		fireEvent.click(tabEl("Security"));
		expect(screen.getByText("SECURITY PANEL")).toBeInTheDocument();
		expect(selected("Settings")).toEqual(["Security"]);
		expect(history.location.pathname).toBe("/page");
		expect(history.index).toBe(0);
	});

	it("[ISSUE-3500-ITEM-16] another tab mounts its panel anew, also when both panels are the same component, as under a Route", () => {
		const Counter = (props: { name: string }) => {
			const [count, setCount] = useState(0);
			return (
				<button type="button" onClick={() => setCount((c) => c + 1)}>
					{props.name + " " + String(count)}
				</button>
			);
		};
		const CounterTabs = () => {
			const tab = useRoutedTabPanel();
			return (
				<>
					<RoutedTabs aria-label="Counters">
						<Tab label="One" value="" />
						<Tab label="Two" value="two" />
					</RoutedTabs>
					<RoutedTabPanelWrapper>
						{[
							tab("two", <Counter name="Two" />),
							tab("", <Counter name="One" />),
						]}
					</RoutedTabPanelWrapper>
				</>
			);
		};
		render(
			<HistoryRouter history={createMemoryHistory()}>
				<CounterTabs />
			</HistoryRouter>,
		);
		fireEvent.click(screen.getByRole("button", { name: "One 0" }));
		expect(screen.getByRole("button", { name: "One 1" })).toBeInTheDocument();
		fireEvent.click(tabEl("Two"));
		expect(screen.getByRole("button", { name: "Two 0" })).toBeInTheDocument();
		fireEvent.click(tabEl("One"));
		expect(screen.getByRole("button", { name: "One 0" })).toBeInTheDocument();
	});

	it('[ISSUE-3500-ITEM-16] a value with a space, a "%" or an escape selects its tab and shows its panel in state, as in the URL', () => {
		const values = ["my tab", "100%", "a%20b"];
		const TextTabs = () => {
			const tab = useRoutedTabPanel();
			return (
				<>
					<RoutedTabs aria-label="Texts">
						<Tab label="Default" value="" />
						{values.map((value) => (
							<Tab key={value} label={"Tab " + value} value={value} />
						))}
					</RoutedTabs>
					<RoutedTabPanelWrapper>
						{values.map((value) => tab(value, <div>{"PANEL " + value}</div>))}
						{tab("", <div>DEFAULT PANEL</div>)}
					</RoutedTabPanelWrapper>
				</>
			);
		};
		render(
			<HistoryRouter history={createMemoryHistory()}>
				<TextTabs />
			</HistoryRouter>,
		);
		for (const value of values) {
			fireEvent.click(tabEl("Tab " + value));
			expect(selected("Texts")).toEqual(["Tab " + value]);
			expect(screen.getByRole("tabpanel")).toHaveTextContent(
				new RegExp("^PANEL " + value + "$"),
			);
		}
	});

	it("[ISSUE-3500-ITEM-16] a Route inside the dialog is the tabs' own: under the Routes of a HistoryRouter in the dialog they route in its history", async () => {
		const inner = createMemoryHistory({ initialEntries: ["/settings"] });
		const history = renderPage(
			<Opener
				dialog={
					<Dialog name="Wizard">
						<HistoryRouter history={inner}>
							<Routes>
								{[
									<Route
										key="settings"
										path="/settings/*"
										element={<SettingsTabs />}
									/>,
								]}
							</Routes>
						</HistoryRouter>
					</Dialog>
				}
			/>,
		);
		fireEvent.click(screen.getByRole("button", { name: "Open" }));
		const dialog = await screen.findByRole("dialog", { name: "Wizard" });
		fireEvent.click(tabEl("Security", dialog));
		expect(within(dialog).getByText("SECURITY PANEL")).toBeInTheDocument();
		expect(inner.location.pathname).toBe("/settings/security");
		expect(history.location.pathname).toBe("/page");
	});

	it("[ISSUE-3500-ITEM-16] the same form page keeps its tab in the URL in a routed Form, and in state in a FullFormDialog with a disableRouting Form, where the edit stays", async () => {
		const routedHistory = renderPage(
			<Form
				model={makePeopleModel()}
				id={"1"}
				errorComponent={DefaultErrorComponent}
				customProps={{ goBack: () => {} }}
			>
				{TabbedFormPage}
			</Form>,
			"/rec",
			"/rec/*",
		);
		await screen.findByDisplayValue("Alice", undefined, LOAD);
		fireEvent.click(tabEl("More"));
		expect(await screen.findByText("MORE PANEL")).toBeInTheDocument();
		expect(routedHistory.location.pathname).toBe("/rec/more");
		cleanup();

		const { open, history } = mountDialogPage(TabbedFormPage);
		await open();
		await makeDirty();
		const dialog = screen.getByRole("dialog", { name: "Edit person" });
		fireEvent.click(tabEl("More", dialog));
		expect(await within(dialog).findByText("MORE PANEL")).toBeInTheDocument();
		expect(history.location.pathname).toBe("/page");
		expect(leavePrompts()).toHaveLength(0);
		fireEvent.click(tabEl("General", dialog));
		expect(
			await within(dialog).findByDisplayValue("AliceX"),
		).toBeInTheDocument();
		expect(screen.getByRole("dialog", { name: "Edit person" })).toBe(dialog);
	});

	it("[ISSUE-3500-ITEM-16] disableRouting set on a mounted Form takes effect: its tabs leave the URL from then on", async () => {
		const model = makePeopleModel();
		const ToggledForm = () => {
			const [disableRouting, setDisableRouting] = useState(false);
			return (
				<>
					<button type="button" onClick={() => setDisableRouting(true)}>
						Disable routing
					</button>
					<Form
						model={model}
						id={"1"}
						errorComponent={DefaultErrorComponent}
						customProps={{ goBack: () => {} }}
						disableRouting={disableRouting}
					>
						{TabbedFormPage}
					</Form>
				</>
			);
		};
		const history = renderPage(<ToggledForm />, "/rec", "/rec/*");
		await screen.findByDisplayValue("Alice", undefined, LOAD);
		fireEvent.click(tabEl("More"));
		expect(await screen.findByText("MORE PANEL")).toBeInTheDocument();
		expect(history.location.pathname).toBe("/rec/more");
		fireEvent.click(tabEl("General"));
		expect(
			await screen.findByDisplayValue("Alice", undefined, LOAD),
		).toBeInTheDocument();
		expect(history.location.pathname).toBe("/rec");

		fireEvent.click(screen.getByRole("button", { name: "Disable routing" }));
		fireEvent.click(tabEl("More"));
		expect(await screen.findByText("MORE PANEL")).toBeInTheDocument();
		expect(history.location.pathname).toBe("/rec");
		expect(selected("Person")).toEqual(["More"]);
	});
});
