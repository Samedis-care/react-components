/**
 * A disableRouting CRUD under a Route whose record page has routed tabs (an account or
 * profile page that keeps its record in a CRUD without URLs of its own): what the leave
 * guard asks when the user switches tabs and when the user leaves the page.
 */
import React from "react";
import { describe, expect, it } from "vitest";
import {
	act,
	fireEvent,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import { Tab } from "@mui/material";
import { createMemoryHistory } from "history";
import type {
	CrudDispatch,
	CrudFormProps,
} from "../../../src/backend-components/CRUD";
import { PageProps } from "../../../src/backend-components/Form/Form";
import FormField from "../../../src/backend-components/Form/Field";
import DefaultFormPage from "../../../src/backend-components/Form/DefaultFormPage";
import type { ModelUnknown } from "../../../src/backend-integration";
import {
	RoutedTabPanelWrapper,
	RoutedTabs,
	useRoutedTabPanel,
} from "../../../src/non-standalone/RoutedTabs";
import {
	crudEl,
	LOAD,
	peopleModel,
	renderRouted,
	setupCrudTests,
} from "./crudFixture";
import { leavePrompts, makeDirty } from "../Form/pageFixture";

setupCrudTests();

/**
 * A record page with a tab bar: "General" (the default tab, with the first name) and
 * "Logins", each with a panel of its own
 */
const TabbedPage = (props: PageProps<ModelUnknown, CrudFormProps>) => {
	const tab = useRoutedTabPanel();
	return (
		<DefaultFormPage {...props} autoBack={false}>
			<RoutedTabs aria-label={"Account"}>
				<Tab label={"General"} value={""} />
				<Tab label={"Logins"} value={"logins"} />
			</RoutedTabs>
			<RoutedTabPanelWrapper>
				{[
					tab("logins", <div>LOGINS PANEL</div>),
					tab("", <FormField name="first_name" />),
				]}
			</RoutedTabPanelWrapper>
		</DefaultFormPage>
	);
};

/** The labels of the selected tabs in the tablist named `bar` */
const selected = (bar: string) =>
	within(screen.getByRole("tablist", { name: bar }))
		.getAllByRole("tab")
		.filter((t) => t.getAttribute("aria-selected") === "true")
		.map((t) => t.textContent);

/**
 * A page bar "Overview" (the default tab) and "Logins" whose default panel is a
 * disableRouting CRUD on record 1 with TabbedPage, whose bar has a "Logins" tab too
 */
const OuterTabs = (props: { model: ModelUnknown }) => {
	const tab = useRoutedTabPanel();
	return (
		<>
			<RoutedTabs aria-label={"Page"}>
				<Tab label={"Overview"} value={""} />
				<Tab label={"Logins"} value={"logins"} />
			</RoutedTabs>
			<RoutedTabPanelWrapper>
				{[
					tab("logins", <div>PAGE LOGINS PANEL</div>),
					tab(
						"",
						crudEl(
							props.model,
							{ disableRouting: true, initialView: "1" },
							undefined,
							TabbedPage,
						),
					),
				]}
			</RoutedTabPanelWrapper>
		</>
	);
};

describe("disableRouting CRUD under a route: tabs in the record page", () => {
	it("[ISSUE-3500-ITEM-5] a tab switch on a dirty record keeps the edit without asking; leaving the page asks", async () => {
		const h = createMemoryHistory({ initialEntries: ["/rec"] });
		renderRouted(
			h,
			crudEl(
				peopleModel(),
				{ disableRouting: true, initialView: "1" },
				undefined,
				TabbedPage,
			),
		);
		await makeDirty();
		fireEvent.click(screen.getByRole("tab", { name: "Logins" }));
		expect(await screen.findByText("LOGINS PANEL")).toBeInTheDocument();
		expect(h.location.pathname).toBe("/rec");
		expect(leavePrompts()).toHaveLength(0);

		fireEvent.click(screen.getByRole("tab", { name: "General" }));
		expect(await screen.findByDisplayValue("AliceX")).toBeInTheDocument();
		expect(leavePrompts()).toHaveLength(0);

		act(() => h.push("/other"));
		await waitFor(() => expect(leavePrompts()).toHaveLength(1));
		expect(h.location.pathname).not.toBe("/other");
		expect(screen.queryByText("OTHER PAGE")).toBeNull();
	});

	it("[ISSUE-3500-ITEM-16] a tab switch leaves the page's URL alone, and the next record opens on its default tab", async () => {
		const h = createMemoryHistory({ initialEntries: ["/rec"] });
		const ref = React.createRef<CrudDispatch>();
		renderRouted(
			h,
			crudEl(
				peopleModel(),
				{ disableRouting: true, initialView: "1" },
				ref,
				TabbedPage,
			),
		);
		await screen.findByDisplayValue("Alice", undefined, LOAD);
		fireEvent.click(screen.getByRole("tab", { name: "Logins" }));
		expect(await screen.findByText("LOGINS PANEL")).toBeInTheDocument();
		expect(h.location.pathname).toBe("/rec");
		expect(h.index).toBe(0);

		act(() => ref.current!.openView("2"));
		expect(
			await screen.findByDisplayValue("Bob", undefined, LOAD),
		).toBeInTheDocument();
		expect(selected("Account")).toEqual(["General"]);
		expect(screen.queryByText("LOGINS PANEL")).toBeNull();
		expect(h.location.pathname).toBe("/rec");
	});

	it("[ISSUE-3500-ITEM-16] in the default panel of a routed bar, the record page's tabs leave the page's bar alone, also one named like a tab of the page", async () => {
		const h = createMemoryHistory({ initialEntries: ["/rec"] });
		renderRouted(h, <OuterTabs model={peopleModel()} />);
		await screen.findByDisplayValue("Alice", undefined, LOAD);
		const record = screen.getByRole("tablist", { name: "Account" });
		fireEvent.click(within(record).getByRole("tab", { name: "Logins" }));
		expect(await screen.findByText("LOGINS PANEL")).toBeInTheDocument();
		expect(screen.queryByText("PAGE LOGINS PANEL")).toBeNull();
		expect(selected("Account")).toEqual(["Logins"]);
		expect(selected("Page")).toEqual(["Overview"]);
		expect(h.location.pathname).toBe("/rec");

		// the page's own bar still routes
		const page = screen.getByRole("tablist", { name: "Page" });
		fireEvent.click(within(page).getByRole("tab", { name: "Logins" }));
		expect(await screen.findByText("PAGE LOGINS PANEL")).toBeInTheDocument();
		expect(h.location.pathname).toBe("/rec/logins");
	});
});
