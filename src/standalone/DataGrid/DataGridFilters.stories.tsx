import type { Meta, StoryObj } from "@storybook/react-vite";
// eslint-disable-next-line import/no-unresolved
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import {
	Box,
	createTheme,
	getContrastRatio,
	ThemeProvider,
} from "@mui/material";
import { LocalizationProvider } from "@mui/x-date-pickers";
import { AdapterMoment } from "@mui/x-date-pickers/AdapterMoment";
import {
	DataGrid,
	DataGridNoPersist,
	GridMultiSelectFilter,
	GridMultiSelectFilterBackend,
	GridSingleSelectFilter,
	GridSingleSelectFilterBackend,
} from "./index";
import type {
	DataGridData,
	DataGridProps,
	IDataGridColumnDef,
	IDataGridLoadDataParameters,
} from "./DataGrid";

// ─── Sample data ────────────────────────────────────────────────────────────
import React, { useEffect, useMemo, useState } from "react";
import type { IDataGridFilterBarProps } from "./Header/FilterBar";
import type { BaseSelectorData, MultiSelectorData } from "../Selector";
import { Framework } from "../../framework";
import ccI18n from "../../i18n";
import createTestModel from "../../stories/test-utils/TestModel";

type Task = {
	id: string;
	name: string;
	age: number;
	role: string;
	status: string;
	kind: string;
	active: boolean;
	updated: string;
	price: number;
};

const TASKS: Task[] = [
	["Alice Müller", 32, "admin", "open", "alpha", true],
	["Bob Smith", 28, "user", "done", "beta", true],
	["Carol Jones", 45, "manager", "open", "beta", false],
	["Dave Brown", 22, "user", "lost", "gamma", true],
	["Eve Davis", 38, "admin", "done", "alpha", false],
	["Frank Wilson", 55, "manager", "open", "gamma", true],
].map(([name, age, role, status, kind, active], i) => ({
	id: String(i + 1),
	name: name as string,
	age: age as number,
	role: role as string,
	status: status as string,
	kind: kind as string,
	active: active as boolean,
	updated: "2026-08-01T10:00:00.000Z",
	price: 10 * (i + 1),
}));

/** the columns whose filters loadTasks applies */
const FILTERED_FIELDS = ["name", "role", "active", "status"];
/**
 * Applies the custom data of the filter bars below (status, kinds) and the
 * first condition of the name, role, active and status column filters
 */

const loadTasks = ({
	page,
	rows,
	additionalFilters,
	fieldFilter,
}: IDataGridLoadDataParameters): DataGridData => {
	let data = [...TASKS];
	if (additionalFilters.status)
		data = data.filter((r) => r.status === additionalFilters.status);
	const kinds = additionalFilters.kinds as string[] | undefined;
	if (kinds?.length) data = data.filter((r) => kinds.includes(r.kind));
	Object.entries(fieldFilter).forEach(([field, filter]) => {
		const value = (row: Task) => String(row[field as keyof Task]).toLowerCase();
		const wanted = filter.value1.toLowerCase();
		if (!wanted || !FILTERED_FIELDS.includes(field)) return;
		if (filter.type === "inSet")
			data = data.filter((r) => wanted.split(",").includes(value(r)));
		else if (filter.type === "equals")
			data = data.filter((r) => value(r) === wanted);
		else if (filter.type === "startsWith")
			data = data.filter((r) => value(r).startsWith(wanted));
		else if (filter.type === "contains")
			data = data.filter((r) => value(r).includes(wanted));
	});
	return {
		rowsTotal: TASKS.length,
		rowsFiltered: data.length,
		rows: data.slice((page - 1) * rows, page * rows),
	};
};

const ROLE_FILTER = [
	{ value: "admin", getLabelText: () => "Admin" },
	{ value: "manager", getLabelText: () => "Manager" },
	{ value: "user", getLabelText: () => "User" },
];

const COLUMNS: IDataGridColumnDef[] = [
	{ field: "name", headerName: "Name", type: "string", filterable: true },
	{
		field: "age",
		headerName: "Age",
		type: "number",
		filterable: true,
		width: [60, 100],
	},
	{
		field: "role",
		headerName: "Role",
		type: "enum",
		filterable: true,
		filterData: ROLE_FILTER,
	},
	{
		field: "active",
		headerName: "Active",
		type: "boolean",
		filterable: true,
		width: [60, 100],
	},
];

// ─── Decorator ───────────────────────────────────────────────────────────────

const STATUS_OPTIONS: BaseSelectorData[] = [
	{ value: "", label: "All" },
	{ value: "open", label: "Open" },
	{ value: "done", label: "Done" },
	{ value: "lost", label: "Lost" },
];

const KIND_OPTIONS: MultiSelectorData[] = [
	{ value: "alpha", label: "Alpha" },
	{ value: "beta", label: "Beta" },
	{ value: "gamma", label: "Gamma" },
];

/**
 * A filter bar with the two plain helpers for the custom data keys status and
 * kinds. It changes one key of the custom data at a time (the functional form
 * of setCustomData keeps the others).
 */
const StatusKindsBar = (props: IDataGridFilterBarProps) => {
	const { customData, setCustomData, inDialog } = props;
	return (
		<>
			<GridSingleSelectFilter
				label="Status"
				options={STATUS_OPTIONS}
				field="status"
				selected={customData.status as string | undefined}
				onSelect={(status) => setCustomData((prev) => ({ ...prev, status }))}
				dialog={inDialog}
			/>
			<GridMultiSelectFilter
				label="Kinds"
				options={KIND_OPTIONS}
				field="kinds"
				selected={customData.kinds as string[] | undefined}
				onSelect={(kinds) => setCustomData((prev) => ({ ...prev, kinds }))}
				dialog={inDialog}
			/>
		</>
	);
};

// ─── Decorator ───────────────────────────────────────────────────────────────

const withGrid = (Story: React.ComponentType) => (
	<LocalizationProvider dateAdapter={AdapterMoment}>
		<Box sx={{ height: 500 }}>
			<DataGridNoPersist>
				<Story />
			</DataGridNoPersist>
		</Box>
	</LocalizationProvider>
);

// ─── Meta ─────────────────────────────────────────────────────────────────────

/**
 * Filtering in the DataGrid: the column filters (the popup behind each
 * filterable column's "Filter" button), and the filter bar for the grid's
 * custom data with its helpers GridSingleSelectFilter, GridMultiSelectFilter,
 * GridSingleSelectFilterBackend and GridMultiSelectFilterBackend. Below
 * `enableFilterDialogWidth` (600px unless set) the bar turns into a "Filter"
 * button that opens it in a panel over the rows.
 */
const meta: Meta<typeof DataGrid> = {
	title: "Standalone/DataGrid/Filters",
	component: DataGrid,
	decorators: [withGrid],
	parameters: { layout: "fullscreen" },
};
export default meta;

type Story = StoryObj<typeof DataGrid>;

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** The header content of a column (`column-header-<field>`) */
const headerOf = (root: HTMLElement, field: string) =>
	root.querySelector<HTMLElement>(`[class~="column-header-${field}"]`);

/** The header "Filter" button of a column */
const filterButtonOf = (root: HTMLElement, field: string) =>
	within(headerOf(root, field)!).getByRole("button", { name: /filter/i });

/** The open column filter popup (the header's hidden menus are popovers too) */
const openPopup = () =>
	waitFor(() => {
		const paper = document.querySelector<HTMLElement>(
			".MuiPopover-root:not(.MuiModal-hidden) .MuiPopover-paper",
		);
		if (!paper) throw new Error("the filter popup is not open");
		return paper;
	});

/** Class hooks for the parts the stories look at */
const STORY_CLASSES: DataGridProps["classes"] = {
	columnHeaderFilterPopup: "story-filter-popup",
	columnHeaderFilterPopupEnum: "story-filter-popup",
	columnHeaderFilterPopupDateTime: "story-filter-popup",
	filterClearBtn: "story-clear-filter",
	customFilterContainerHeader: "story-filter-panel-title",
};

/**
 * ISSUE-3494-ITEM-16: in an enum column's filter every checkbox is unnamed ("checkbox,
 * not checked"); axe's label rule fails on the open popup
 */
export const Issue3494Item16EnumFilterCheckboxesAreNamed: Story = {
	args: {
		columns: COLUMNS,
		loadData: loadTasks,
		classes: STORY_CLASSES,
	},
	parameters: {
		a11y: {
			test: "error",
			context: { include: [".story-filter-popup"] },
			options: { runOnly: { type: "rule", values: ["label"] } },
		},
	},
	play: async ({ canvas, canvasElement }) => {
		await expect(await canvas.findByText("Alice Müller")).toBeVisible();
		await userEvent.click(filterButtonOf(canvasElement, "role"));
		const paper = await openPopup();
		await expect(paper.querySelectorAll("input[type=checkbox]")).toHaveLength(
			4,
		);
	},
};

/**
 * ISSUE-3494-ITEM-17: a text column's filter has an unnamed condition select and an
 * unnamed value field; axe's aria-input-field-name and label rules fail. Named, they
 * show their labels "Condition" and "Value"; once a value is typed, the chained
 * condition's select is "Condition 2"
 */
export const Issue3494Item17ConditionAndValueAreNamed: Story = {
	args: {
		columns: COLUMNS,
		loadData: loadTasks,
		classes: STORY_CLASSES,
	},
	parameters: {
		a11y: {
			test: "error",
			context: { include: [".story-filter-popup"] },
			options: {
				runOnly: { type: "rule", values: ["aria-input-field-name", "label"] },
			},
		},
	},
	play: async ({ canvas, canvasElement }) => {
		await expect(await canvas.findByText("Alice Müller")).toBeVisible();
		await userEvent.click(filterButtonOf(canvasElement, "name"));
		const paper = await openPopup();
		// the popup grows in: wait until it is shown
		await waitFor(() =>
			expect(within(paper).getByRole("combobox")).toBeVisible(),
		);
		await expect(within(paper).getByRole("textbox")).toBeVisible();
		await expect(
			within(paper).getByRole("combobox", { name: "Condition" }),
		).toBeVisible();
		const value = within(paper).getByRole("textbox", { name: "Value" });
		await userEvent.type(value, "a");
		await expect(
			await within(paper).findByRole("combobox", { name: "Condition 2" }),
		).toBeVisible();
	},
};

/**
 * ISSUE-3494-ITEM-18: the "Clear filter" button is unnamed; its tooltip labels the span
 * around it instead (axe: button-name, aria-prohibited-attr)
 */
export const Issue3494Item18ClearFilterButtonIsNamed: Story = {
	args: {
		columns: COLUMNS,
		loadData: loadTasks,
		classes: STORY_CLASSES,
		defaultFilter: [
			{
				field: "name",
				filter: { type: "contains", value1: "o", value2: "" },
			},
		],
	},
	parameters: {
		a11y: {
			test: "error",
			context: { include: [".story-filter-popup"] },
			options: {
				runOnly: {
					type: "rule",
					values: ["button-name", "aria-prohibited-attr"],
				},
			},
		},
	},
	play: async ({ canvas, canvasElement }) => {
		await expect(await canvas.findByText("Bob Smith")).toBeVisible();
		await userEvent.click(filterButtonOf(canvasElement, "name"));
		const paper = await openPopup();
		// the popup grows in: wait until it is shown
		await waitFor(() =>
			expect(paper.querySelector(".story-clear-filter")).toBeVisible(),
		);
	},
};

/**
 * ISSUE-3494-ITEM-19: between two conditions of a text column's filter, AND and OR
 * are two toggle buttons named "Combine conditions". A click on the word already
 * picked keeps it, a click on the other word picks that one, and axe finds
 * nothing on the group. It is no taller than the value field.
 */
export const Issue3494Item19AndOrAreToggleButtons: Story = {
	args: {
		columns: COLUMNS,
		loadData: loadTasks,
		classes: STORY_CLASSES,
	},
	parameters: {
		a11y: {
			test: "error",
			context: { include: ['[aria-label="Combine conditions"]'] },
		},
	},
	play: async ({ canvas, canvasElement }) => {
		await expect(await canvas.findByText("Alice Müller")).toBeVisible();
		await userEvent.click(filterButtonOf(canvasElement, "name"));
		const paper = await openPopup();
		const value = within(paper).getByRole("textbox");
		await userEvent.type(value, "a");
		const group = await within(paper).findByRole("group", {
			name: "Combine conditions",
		});
		const and = within(group).getByRole("button", { name: "AND" });
		const or = within(group).getByRole("button", { name: "OR" });
		await expect(and).toHaveAttribute("aria-pressed", "true");
		await userEvent.click(and);
		await expect(and).toHaveAttribute("aria-pressed", "true");
		await userEvent.click(or);
		await expect(or).toHaveAttribute("aria-pressed", "true");
		await expect(and).toHaveAttribute("aria-pressed", "false");
		await expect(group.getBoundingClientRect().height).toBeLessThanOrEqual(
			value.getBoundingClientRect().height,
		);
	},
};

/**
 * ISSUE-3494-ITEM-21: Tab to the "Admin" checkbox in the Role filter. MUI marks it
 * focus-visible, but the only cue is the ripple's faint tint.
 */
export const Issue3494Item21FilterCheckboxShowsFocus: Story = {
	args: { columns: COLUMNS, loadData: loadTasks },
	play: async ({ canvas, canvasElement }) => {
		await expect(await canvas.findByText("Alice Müller")).toBeVisible();
		filterButtonOf(canvasElement, "role").focus();
		await userEvent.keyboard("{Enter}");
		const paper = await openPopup();
		const admin = paper.querySelectorAll<HTMLInputElement>(
			"input[type=checkbox]",
		)[1];
		await waitFor(() =>
			expect(paper.contains(document.activeElement)).toBe(true),
		);
		for (let i = 0; i < 5 && document.activeElement !== admin; i++)
			await userEvent.tab();
		await expect(admin).toHaveFocus();
		const root = admin.parentElement!;
		await waitFor(() => expect(root).toHaveClass("Mui-focusVisible"));
		const ring = (element: Element | null) => {
			if (!element) return false;
			const style = getComputedStyle(element);
			return (
				(style.outlineStyle !== "none" &&
					parseFloat(style.outlineWidth) >= 2) ||
				style.boxShadow !== "none"
			);
		};
		await expect(
			ring(root) || ring(root.querySelector(":scope > svg")),
			"no outline or ring on the focused checkbox",
		).toBe(true);
	},
};

/**
 * ISSUE-3494-ITEM-21: asserts the keyboard focus ring on a filter control, a 2px solid
 * outline of at least 3:1 against the white popup or panel
 * @param element The element that draws the ring: the icon of a checkbox or radio, a
 * button itself
 * @param what The control, for the failure messages
 */
const expectFocusRing = async (element: Element | null, what: string) => {
	if (!element) throw new Error(`${what} is not rendered`);
	const style = getComputedStyle(element);
	await expect(
		{ style: style.outlineStyle, width: parseFloat(style.outlineWidth) },
		`the outline of ${what}`,
	).toEqual({ style: "solid", width: 2 });
	await expect(
		getContrastRatio(style.outlineColor, "#fff"),
		`the contrast of the outline of ${what} against the popup`,
	).toBeGreaterThanOrEqual(3);
};

/**
 * ISSUE-3494-ITEM-21: Tabs (at most max times) until control has the focus, and waits
 * until MUI marks it as keyboard focus
 * @param control The element to focus: a checkbox's or radio's input, a button
 * @param max The most Tab presses
 * @returns The control's root, which MUI marks Mui-focusVisible
 */
const tabTo = async (control: HTMLElement, max = 10) => {
	for (let i = 0; i < max && document.activeElement !== control; i++)
		await userEvent.tab();
	await expect(control).toHaveFocus();
	const root = control.closest<HTMLElement>(".MuiButtonBase-root")!;
	await waitFor(() => expect(root).toHaveClass("Mui-focusVisible"));
	return root;
};

/** ISSUE-3494-ITEM-21: opens a column's filter popup with the keyboard */
const openPopupByKeyboard = async (
	canvasElement: HTMLElement,
	field: string,
) => {
	filterButtonOf(canvasElement, field).focus();
	await userEvent.keyboard("{Enter}");
	const paper = await openPopup();
	await waitFor(() =>
		expect(paper.contains(document.activeElement)).toBe(true),
	);
	return paper;
};

/**
 * ISSUE-3494-ITEM-21: Tab to the radios of the Active column's filter (a boolean
 * column), then move down with the arrow key: the focused radio's circle has a focus
 * ring, not only the ripple's faint tint
 */
export const Issue3494Item21BooleanFilterRadioShowsFocus: Story = {
	args: { columns: COLUMNS, loadData: loadTasks },
	play: async ({ canvas, canvasElement }) => {
		await expect(await canvas.findByText("Alice Müller")).toBeVisible();
		const paper = await openPopupByKeyboard(canvasElement, "active");
		const [any, yes] = within(paper).getAllByRole("radio");
		const anyRoot = await tabTo(any);
		await expectFocusRing(anyRoot.querySelector("svg"), "the focused radio");
		await userEvent.keyboard("{ArrowDown}");
		await expect(yes).toHaveFocus();
		const yesRoot = yes.closest<HTMLElement>(".MuiButtonBase-root")!;
		await waitFor(() => expect(yesRoot).toHaveClass("Mui-focusVisible"));
		await expectFocusRing(
			yesRoot.querySelector("svg"),
			"the radio the arrow key focused",
		);
		await expect(anyRoot.querySelector("svg")).toHaveStyle({
			outlineStyle: "none",
		});
	},
};

/**
 * ISSUE-3494-ITEM-21: in a text column's filter, Tab from the value to AND and OR,
 * which join two conditions: the focused word has a focus ring
 */
export const Issue3494Item21AndOrShowsFocus: Story = {
	args: { columns: COLUMNS, loadData: loadTasks },
	play: async ({ canvas, canvasElement }) => {
		await expect(await canvas.findByText("Alice Müller")).toBeVisible();
		const paper = await openPopupByKeyboard(canvasElement, "name");
		await userEvent.type(
			within(paper).getByRole("textbox", { name: "Value" }),
			"a",
		);
		const group = await within(paper).findByRole("group", {
			name: "Combine conditions",
		});
		const and = within(group).getByRole("button", { name: "AND" });
		await expectFocusRing(await tabTo(and), 'the focused "AND"');
		await userEvent.keyboard("{ArrowRight}");
		const or = within(group).getByRole("button", { name: "OR" });
		await expect(or).toHaveFocus();
		await waitFor(() => expect(or).toHaveClass("Mui-focusVisible"));
		await expectFocusRing(or, 'the focused "OR"');
	},
};

/** ISSUE-3494-ITEM-21: an app's theme ring, as MUI's createTheme({ focusVisible }) takes it */
const GREEN_RING = createTheme({
	focusVisible: { outlineColor: "rgb(0, 128, 0)" },
});

/**
 * ISSUE-3494-ITEM-21: with a theme that sets MUI's `focusVisible` ring (here
 * `outlineColor: rgb(0, 128, 0)`), the focused radio of a boolean column's filter
 * shows that ring, as MUI's controls do
 */
export const Issue3494Item21FilterRadioShowsTheThemeRing: Story = {
	args: { columns: COLUMNS, loadData: loadTasks },
	decorators: [
		(Story) => (
			<ThemeProvider theme={GREEN_RING}>
				<Story />
			</ThemeProvider>
		),
	],
	play: async ({ canvas, canvasElement }) => {
		await expect(await canvas.findByText("Alice Müller")).toBeVisible();
		const paper = await openPopupByKeyboard(canvasElement, "active");
		const root = await tabTo(within(paper).getAllByRole("radio")[0]);
		const style = getComputedStyle(root.querySelector("svg")!);
		await expect(
			{ style: style.outlineStyle, color: style.outlineColor },
			"the theme's ring around the focused radio",
		).toEqual({ style: "solid", color: "rgb(0, 128, 0)" });
	},
};

/** The bar's "Filter" button, which opens the filter panel */
const panelButtonOf = (root: HTMLElement) => {
	const button = root.querySelector<HTMLElement>(
		".components-care-data-grid-filter-bar .MuiButton-root",
	);
	if (!button) throw new Error("no filter panel button");
	return button;
};

/** The calls of a loadData spy */
const loadCalls = (loadData: unknown) =>
	(loadData as ReturnType<typeof fn>).mock.calls as [
		IDataGridLoadDataParameters,
	][];

const lastLoad = (loadData: unknown) => loadCalls(loadData).at(-1)?.[0];

/** Opens a bar select (BaseSelector) and picks an option */
const pickInBar = async (combobox: HTMLElement, option: string) => {
	await userEvent.click(combobox);
	const listbox = await within(document.body).findByRole("listbox");
	await userEvent.click(within(listbox).getByRole("option", { name: option }));
};

// ─── Filter bar and panel ────────────────────────────────────────────────────

/**
 * The filter bar with GridSingleSelectFilter ("Status") and
 * GridMultiSelectFilter ("Kinds") next to the search. Picking a value writes
 * the custom data, the grid reloads with it as additionalFilters, and the
 * changed filter is outlined (theme secondary colour).
 */
export const FilterBarHelpers: Story = {
	args: {
		columns: COLUMNS,
		loadData: fn(loadTasks),
		filterBar: StatusKindsBar,
	},
	play: async ({ args, canvas, canvasElement }) => {
		await expect(await canvas.findByText("Alice Müller")).toBeVisible();
		const bar = canvasElement.querySelector<HTMLElement>(
			".components-care-data-grid-filter-bar",
		);
		if (!bar) throw new Error("no filter bar");
		const [status, kinds] = within(bar).getAllByRole("combobox");
		await expect(status).toHaveValue("All");
		await expect(
			bar.querySelector(".MuiAutocomplete-root.Mui-active"),
		).toBeNull();
		await pickInBar(status, "Open");
		await waitFor(
			() =>
				expect(lastLoad(args.loadData)?.additionalFilters).toEqual({
					status: "open",
				}),
			{ timeout: 3000 },
		);
		await waitFor(() => expect(canvas.queryByText("Bob Smith")).toBeNull());
		await expect(status).toHaveValue("Open");
		await expect(status.closest(".MuiAutocomplete-root")).toHaveClass(
			"Mui-active",
		);
		await pickInBar(kinds, "Beta");
		await waitFor(
			() =>
				expect(lastLoad(args.loadData)?.additionalFilters).toEqual({
					status: "open",
					kinds: ["beta"],
				}),
			{ timeout: 3000 },
		);
		await expect(await canvas.findByText("Carol Jones")).toBeVisible();
		await expect(canvas.queryByText("Alice Müller")).toBeNull();
	},
};

/** Opens the filter panel with the bar's "Filter" button and returns it */
const openPanel = async (canvasElement: HTMLElement) => {
	await userEvent.click(panelButtonOf(canvasElement));
	return waitFor(() => {
		const element = Array.from(
			canvasElement.querySelectorAll<HTMLElement>(".story-filter-panel"),
		).find((paper) => paper.textContent.includes("Filter selection"));
		if (!element) throw new Error("the panel is not open");
		return element;
	});
};

/**
 * Narrower than enableFilterDialogWidth, the bar is a "Filter" button. It
 * opens the panel over the rows, where the helpers render as a radio list
 * and a checkbox list, so an option is one click. A pick applies at once, as
 * in the bar, and the panel's footer shows the rows it leaves. "Reset" sets
 * the panel's filters back to defaultCustomData; "Show results" hides the
 * panel, and the button's icon marks the changed custom filters. On a phone
 * the panel shows the bar's selects instead (Issue3494Item32FilterPanelOnAPhone).
 */
export const FilterPanelHelpers: Story = {
	args: {
		columns: COLUMNS,
		loadData: fn(loadTasks),
		filterBar: StatusKindsBar,
		enableFilterDialogWidth: 100000,
		// the settings panel shares this slot; it is hidden and has no violations
		classes: { contentOverlayPaper: "story-filter-panel" },
	},
	parameters: {
		a11y: {
			test: "error",
			// the grid behind the panel has violations of its own
			context: { include: [".story-filter-panel"] },
		},
	},
	play: async ({ args, canvas, canvasElement }) => {
		await expect(await canvas.findByText("Alice Müller")).toBeVisible();
		// the bar is not shown; the button is
		await expect(canvasElement.querySelector("[role=combobox]")).toBeNull();
		const button = panelButtonOf(canvasElement);
		await expect(button).toHaveTextContent("Filter");
		// named apart from the column filter buttons, which keep "Filter"
		await expect(button).toHaveAccessibleName("Filter selection");
		await expect(
			canvas.getAllByRole("button", { name: "Filter" }),
		).not.toContain(button);
		await expect(button).toHaveAttribute("aria-expanded", "false");
		const icon = button.querySelector("svg");
		await expect(icon).not.toHaveClass("CcDataGrid-customFilterActiveIcon");
		const panel = await openPanel(canvasElement);
		await expect(
			within(panel).getByRole("heading", { name: "Filter selection" }),
		).toBeVisible();
		// the options are listed: no selects
		await expect(within(panel).queryAllByRole("combobox")).toHaveLength(0);
		const count = within(panel).getByRole("status");
		await waitFor(() => expect(count).toHaveTextContent("Total: 6"));
		await expect(count).not.toHaveTextContent("Filtered");
		await userEvent.click(within(panel).getByRole("radio", { name: "Open" }));
		await userEvent.click(
			within(panel).getByRole("checkbox", { name: "Beta" }),
		);
		await expect(
			within(panel).getByRole("radio", { name: "Open" }),
		).toBeChecked();
		await waitFor(
			() =>
				expect(lastLoad(args.loadData)?.additionalFilters).toEqual({
					status: "open",
					kinds: ["beta"],
				}),
			{ timeout: 3000 },
		);
		// the rows behind the panel are filtered already, and the panel says so
		await waitFor(() =>
			expect(count).toHaveTextContent("Filtered: 1 Total: 6"),
		);
		await userEvent.click(
			within(panel).getByRole("button", { name: "Show results" }),
		);
		await waitFor(() => expect(panel).not.toBeVisible());
		await expect(await canvas.findByText("Carol Jones")).toBeVisible();
		await expect(button).toBeVisible();
		await expect(button).toHaveAttribute("aria-expanded", "false");
		await expect(button.querySelector("svg")).toHaveClass(
			"CcDataGrid-customFilterActiveIcon",
		);
		// reopened, the panel shows the same selection; Reset clears it
		await userEvent.click(button);
		await waitFor(() => expect(panel).toBeVisible());
		await expect(button).toHaveAttribute("aria-expanded", "true");
		await expect(
			within(panel).getByRole("radio", { name: "Open" }),
		).toBeChecked();
		await expect(
			within(panel).getByRole("checkbox", { name: "Beta" }),
		).toBeChecked();
		await userEvent.click(within(panel).getByRole("button", { name: "Reset" }));
		await waitFor(() =>
			expect(within(panel).getByRole("radio", { name: "All" })).toBeChecked(),
		);
		await expect(
			within(panel).getByRole("checkbox", { name: "Beta" }),
		).not.toBeChecked();
		await waitFor(() => expect(count).not.toHaveTextContent("Filtered"));
		await expect(count).toHaveTextContent("Total: 6");
		await expect(panel).toBeVisible();
	},
};

/**
 * ISSUE-3494-ITEM-21: Tab to the bar's "Filter" button, open the panel with Enter and
 * Tab through it: the button, a radio of "Status", a checkbox of "Kinds", "Reset" and
 * "Show results" each have a focus ring while they have the focus
 */
export const Issue3494Item21FilterPanelShowsFocus: Story = {
	args: {
		columns: COLUMNS,
		loadData: loadTasks,
		filterBar: StatusKindsBar,
		enableFilterDialogWidth: 100000,
		classes: { contentOverlayPaper: "story-filter-panel" },
	},
	play: async ({ canvas, canvasElement }) => {
		await expect(await canvas.findByText("Alice Müller")).toBeVisible();
		const button = panelButtonOf(canvasElement);
		await expectFocusRing(await tabTo(button, 15), 'the "Filter" button');
		await userEvent.keyboard("{Enter}");
		const panel = await waitFor(() => {
			const element = Array.from(
				canvasElement.querySelectorAll<HTMLElement>(".story-filter-panel"),
			).find((paper) => paper.textContent.includes("Filter selection"));
			if (!element) throw new Error("the panel is not open");
			return element;
		});
		const all = within(panel).getByRole("radio", { name: "All" });
		await expectFocusRing(
			(await tabTo(all)).querySelector("svg"),
			'the radio "All"',
		);
		const alpha = within(panel).getByRole("checkbox", { name: "Alpha" });
		await expectFocusRing(
			(await tabTo(alpha)).querySelector(":scope > svg"),
			'the checkbox "Alpha"',
		);
		for (const name of ["Reset", "Show results"]) {
			const footerButton = within(panel).getByRole("button", { name });
			await expectFocusRing(await tabTo(footerButton), `"${name}"`);
		}
	},
};

/** Status options with a [text, node] label, a disabled and a hidden entry */
const FLAGGED_STATUS_OPTIONS: BaseSelectorData[] = [
	{ value: "", label: "All" },
	{
		value: "open",
		label: [
			"Open",
			<span key="open">
				<b>Open</b> <i>(new tasks)</i>
			</span>,
		],
	},
	{ value: "done", label: "Done" },
	{ value: "lost", label: "Lost", isDisabled: true },
	{ value: "archived", label: "Archived", hidden: true },
];

/** Kinds options with a [text, node] label, a disabled and a hidden entry */
const FLAGGED_KIND_OPTIONS: MultiSelectorData[] = [
	{
		value: "alpha",
		label: [
			"Alpha",
			<span key="alpha">
				<b>Alpha</b> <i>(main)</i>
			</span>,
		],
	},
	{ value: "beta", label: "Beta", isDisabled: true },
	{ value: "gamma", label: "Gamma" },
	{ value: "legacy", label: "Legacy", hidden: true },
];

/** The two plain helpers with the flagged options above */
const FlaggedOptionsBar = (props: IDataGridFilterBarProps) => {
	const { customData, setCustomData, inDialog } = props;
	return (
		<>
			<GridSingleSelectFilter
				label="Status"
				options={FLAGGED_STATUS_OPTIONS}
				field="status"
				selected={customData.status as string | undefined}
				onSelect={(status) => setCustomData((prev) => ({ ...prev, status }))}
				dialog={inDialog}
			/>
			<GridMultiSelectFilter
				label="Kinds"
				options={FLAGGED_KIND_OPTIONS}
				field="kinds"
				selected={customData.kinds as string[] | undefined}
				onSelect={(kinds) => setCustomData((prev) => ({ ...prev, kinds }))}
				dialog={inDialog}
			/>
		</>
	);
};

/**
 * ISSUE-3494-ITEM-12: the panel lists the options as the bar's dropdown does.
 * An entry with hidden ("Archived", "Legacy") is left out, one with isDisabled
 * ("Lost", "Beta") is shown greyed and cannot be picked, and a `[text, node]`
 * label shows only its node ("Open (new tasks)", "Alpha (main)").
 */
export const Issue3494Item12PanelOptionsLikeTheBar: Story = {
	args: {
		columns: COLUMNS,
		loadData: fn(loadTasks),
		filterBar: FlaggedOptionsBar,
		enableFilterDialogWidth: 100000,
		classes: { contentOverlayPaper: "story-filter-panel" },
	},
	parameters: {
		a11y: {
			test: "error",
			// the grid behind the panel has violations of its own
			context: { include: [".story-filter-panel"] },
		},
	},
	play: async ({ args, canvas, canvasElement }) => {
		await expect(await canvas.findByText("Alice Müller")).toBeVisible();
		const panel = await openPanel(canvasElement);
		await expect(within(panel).getAllByRole("radio")).toHaveLength(4);
		await expect(within(panel).getAllByRole("checkbox")).toHaveLength(3);
		await expect(within(panel).queryByText("Archived")).toBeNull();
		await expect(within(panel).queryByText("Legacy")).toBeNull();
		// named by the node alone (the native inputs are transparent)
		await expect(
			within(panel).getByRole("radio", { name: "Open (new tasks)" }),
		).toBeEnabled();
		await expect(
			within(panel).getByRole("checkbox", { name: "Alpha (main)" }),
		).toBeEnabled();
		await expect(within(panel).getByText("Open")).toBeVisible();
		const lost = within(panel).getByRole("radio", { name: "Lost" });
		const beta = within(panel).getByRole("checkbox", { name: "Beta" });
		await expect(lost).toBeDisabled();
		await expect(beta).toBeDisabled();
		// a click on a disabled entry's text changes nothing
		await userEvent.click(within(panel).getByText("Lost"));
		await userEvent.click(within(panel).getByText("Beta"));
		await expect(lost).not.toBeChecked();
		await expect(beta).not.toBeChecked();
		await userEvent.click(
			within(panel).getByRole("radio", { name: "Open (new tasks)" }),
		);
		await waitFor(
			() =>
				expect(lastLoad(args.loadData)?.additionalFilters).toEqual({
					status: "open",
				}),
			{ timeout: 3000 },
		);
	},
};

const OWNER_TO_DATA = (data: Record<string, unknown>): BaseSelectorData => ({
	value: data.id as string,
	label: `${data.first_name as string} ${data.last_name as string}`,
});

const TEAM_TO_DATA = (data: Record<string, unknown>): MultiSelectorData => ({
	value: data.id as string,
	label: data.department as string,
});

const BackendBarHost = (props: Partial<DataGridProps>) => {
	const model = useMemo(createTestModel, []);
	const Bar = useMemo(
		() =>
			function BackendBar(barProps: IDataGridFilterBarProps) {
				const { customData, setCustomData, inDialog } = barProps;
				return (
					<>
						<GridSingleSelectFilterBackend
							label="Owner"
							model={model}
							modelToSelectorData={OWNER_TO_DATA}
							selected={(customData.owner as string | undefined) ?? null}
							onSelect={(owner) =>
								setCustomData((prev) => ({ ...prev, owner }))
							}
							dialog={inDialog}
						/>
						<GridMultiSelectFilterBackend
							label="Teams"
							model={model}
							modelToSelectorData={TEAM_TO_DATA}
							selected={(customData.teams as string[] | undefined) ?? []}
							onSelect={(teams) =>
								setCustomData((prev) => ({ ...prev, teams }))
							}
							dialog={inDialog}
						/>
					</>
				);
			},
		[model],
	);
	return (
		<Framework>
			<Box sx={{ height: 500 }}>
				<DataGridNoPersist>
					<DataGrid
						columns={COLUMNS}
						loadData={loadTasks}
						filterBar={Bar}
						{...props}
					/>
				</DataGridNoPersist>
			</Box>
		</Framework>
	);
};

/**
 * GridSingleSelectFilterBackend ("Owner") and GridMultiSelectFilterBackend
 * ("Teams") load their options through a model. Picking an owner writes its
 * id into the custom data and outlines the filter.
 */
export const BackendFilterBarHelpers: Story = {
	args: { loadData: fn(loadTasks) },
	render: (args) => <BackendBarHost loadData={args.loadData} />,
	play: async ({ args, canvas, canvasElement }) => {
		await expect(await canvas.findByText("Alice Müller")).toBeVisible();
		const bar = canvasElement.querySelector<HTMLElement>(
			".components-care-data-grid-filter-bar",
		);
		if (!bar) throw new Error("no filter bar");
		const [owner] = within(bar).getAllByRole("combobox");
		await userEvent.click(owner);
		const listbox = await within(document.body).findByRole("listbox");
		await userEvent.click(
			await within(listbox).findByRole("option", { name: "Bob Smith" }),
		);
		await waitFor(
			() =>
				expect(lastLoad(args.loadData)?.additionalFilters).toEqual({
					owner: "2",
				}),
			{ timeout: 3000 },
		);
		await expect(owner.closest(".MuiAutocomplete-root")).toHaveClass(
			"Mui-active",
		);
	},
};

// ─── Defaults from defaultCustomData ─────────────────────────────────────────

const STATUS_KINDS_DEFAULTS = { status: "open", kinds: ["beta"] };

/**
 * The helpers take their default from the grid's defaultCustomData, here
 * `{ status: "open", kinds: ["beta"] }`: at the default neither is outlined.
 * Picking "All" outlines the status filter, because it differs from the
 * default, and "Reset filter" restores the default, which removes the outline.
 */
export const Issue3494Item4HelpersFollowDefaultCustomData: Story = {
	args: {
		columns: COLUMNS,
		loadData: fn(loadTasks),
		filterBar: StatusKindsBar,
		defaultCustomData: STATUS_KINDS_DEFAULTS,
	},
	play: async ({ args, canvas, canvasElement }) => {
		await expect(await canvas.findByText("Carol Jones")).toBeVisible();
		await expect(canvas.queryByText("Bob Smith")).toBeNull();
		const bar = canvasElement.querySelector<HTMLElement>(
			".components-care-data-grid-filter-bar",
		);
		if (!bar) throw new Error("no filter bar");
		const [status, kinds] = within(bar).getAllByRole("combobox");
		await expect(status).toHaveValue("Open");
		// the multi-select lists its selection in the input
		await expect((kinds as HTMLInputElement).value.trim()).toBe("Beta");
		await expect(
			bar.querySelector(".MuiAutocomplete-root.Mui-active"),
		).toBeNull();
		await pickInBar(status, "All");
		await waitFor(
			() =>
				expect(lastLoad(args.loadData)?.additionalFilters).toEqual({
					status: "",
					kinds: ["beta"],
				}),
			{ timeout: 3000 },
		);
		await expect(await canvas.findByText("Bob Smith")).toBeVisible();
		await expect(status.closest(".MuiAutocomplete-root")).toHaveClass(
			"Mui-active",
		);
		await expect(kinds.closest(".MuiAutocomplete-root")).not.toHaveClass(
			"Mui-active",
		);
		await userEvent.click(canvas.getByRole("button", { name: "Reset" }));
		await userEvent.click(
			await within(document.body).findByRole("menuitem", {
				name: "Reset filter",
			}),
		);
		await waitFor(() => expect(status).toHaveValue("Open"));
		await expect(
			bar.querySelector(".MuiAutocomplete-root.Mui-active"),
		).toBeNull();
		await waitFor(
			() =>
				expect(lastLoad(args.loadData)?.additionalFilters).toEqual(
					STATUS_KINDS_DEFAULTS,
				),
			{ timeout: 3000 },
		);
		// the rows of the default filter (not those of a reload in between)
		await waitFor(async () => {
			await expect(canvas.getByText("Carol Jones")).toBeVisible();
			await expect(canvas.queryByText("Bob Smith")).toBeNull();
		});
	},
};

/**
 * ISSUE-3494-ITEM-22: on a 320px phone, without enableFilterDialogWidth, the bar's
 * filters are about 44px wide: neither "Open" nor "Beta" can be read
 */
export const Issue3494Item22FilterBarIsReadableOnAPhone: Story = {
	args: {
		columns: COLUMNS,
		loadData: loadTasks,
		filterBar: StatusKindsBar,
		defaultCustomData: { status: "open", kinds: ["beta"] },
	},
	globals: { viewport: { value: "mobile1", isRotated: false } },
	play: async ({ canvas, canvasElement }) => {
		// open and beta: Carol only
		await expect(await canvas.findByText("Carol Jones")).toBeVisible();
		// either the panel's button replaces the bar, or the bar can be read
		if (
			canvasElement.querySelector(
				".components-care-data-grid-filter-bar .MuiButton-root",
			)
		)
			return;
		const inputs = within(
			canvasElement.querySelector<HTMLElement>(
				".components-care-data-grid-filter-bar",
			)!,
		).getAllByRole<HTMLInputElement>("combobox");
		await waitFor(() => expect(inputs[0]).toHaveValue("Open"));
		for (const input of inputs)
			await expect(
				input.scrollWidth,
				`"${input.value}" is cut to ${input.clientWidth}px`,
			).toBeLessThanOrEqual(input.clientWidth);
	},
};

/**
 * On a 320px phone, the grid's default enableFilterDialogWidth turns the bar
 * into the "Filter" button. Its panel shows each filter at full width: the
 * selects with "Open" and "Beta" of the defaults can be read, and the page
 * does not scroll sideways.
 */
export const Issue3494Item22FilterPanelOnAPhone: Story = {
	args: {
		columns: COLUMNS,
		loadData: loadTasks,
		filterBar: StatusKindsBar,
		defaultCustomData: STATUS_KINDS_DEFAULTS,
		// the settings panel shares this slot; it is hidden and has no violations
		classes: { contentOverlayPaper: "story-filter-panel" },
	},
	globals: { viewport: { value: "mobile1", isRotated: false } },
	parameters: {
		a11y: {
			test: "error",
			// the grid behind the panel has violations of its own
			context: { include: [".story-filter-panel"] },
		},
	},
	play: async ({ canvas, canvasElement }) => {
		await expect(await canvas.findByText("Carol Jones")).toBeVisible();
		await expect(canvasElement.querySelector("[role=combobox]")).toBeNull();
		const panel = await openPanel(canvasElement);
		await waitFor(() => expect(panel).toBeVisible());
		const status = within(panel).getByRole<HTMLInputElement>("combobox", {
			name: "Status",
		});
		const kinds = within(panel).getByRole<HTMLInputElement>("combobox", {
			name: "Kinds",
		});
		await expect(status).toHaveValue("Open");
		await expect(kinds.value.trim()).toBe("Beta");
		const panelRight = panel.getBoundingClientRect().right;
		const shown: Array<[string, HTMLElement]> = [
			["Open", status],
			["Beta", kinds],
			["Status", within(panel).getByText("Status")],
			["Kinds", within(panel).getByText("Kinds")],
		];
		for (const [name, element] of shown) {
			await expect(element).toBeVisible();
			// an ellipsis cuts a block; an inline label would overflow the panel
			await expect(
				element.scrollWidth,
				`"${name}" is cut to ${element.clientWidth}px`,
			).toBeLessThanOrEqual(element.clientWidth);
			const { width, right } = element.getBoundingClientRect();
			await expect(width, `"${name}" has no width`).toBeGreaterThan(0);
			await expect(right, `"${name}" overflows the panel`).toBeLessThanOrEqual(
				panelRight,
			);
		}
		await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
			document.documentElement.clientWidth,
		);
	},
};

/**
 * ISSUE-3494-ITEM-32: on a 320px phone the panel holds the bar's selects (one
 * row each, not a list of every option). A pick applies at once, and the
 * footer with the row count, "Reset" and "Show results" fits the width and
 * the first screen without scrolling the page sideways.
 */
export const Issue3494Item32FilterPanelOnAPhone: Story = {
	args: {
		columns: COLUMNS,
		loadData: fn(loadTasks),
		filterBar: StatusKindsBar,
		enableFilterDialogWidth: 100000,
		// a filter is set, so the panel shows values
		overrideCustomData: { status: "open", kinds: ["beta"] },
		classes: { contentOverlayPaper: "story-filter-panel" },
	},
	globals: { viewport: { value: "mobile1", isRotated: false } },
	parameters: {
		a11y: {
			test: "error",
			// the grid behind the panel has violations of its own
			context: { include: [".story-filter-panel"] },
		},
	},
	play: async ({ args, canvas, canvasElement }) => {
		await expect(await canvas.findByText("Carol Jones")).toBeVisible();
		const panel = await openPanel(canvasElement);
		await waitFor(() => expect(panel).toBeVisible());
		await expect(within(panel).queryAllByRole("radio")).toHaveLength(0);
		await expect(within(panel).queryAllByRole("checkbox")).toHaveLength(0);
		const status = within(panel).getByRole("combobox", { name: "Status" });
		const kinds = within(panel).getByRole("combobox", { name: "Kinds" });
		await expect(status).toHaveValue("Open");
		await expect((kinds as HTMLInputElement).value.trim()).toBe("Beta");
		const reset = within(panel).getByRole("button", { name: "Reset" });
		const show = within(panel).getByRole("button", { name: "Show results" });
		const count = within(panel).getByRole("status");
		await waitFor(() =>
			expect(count).toHaveTextContent("Filtered: 1 Total: 6"),
		);
		const box = panel.getBoundingClientRect();
		for (const element of [status, kinds, reset, show, count]) {
			const rect = element.getBoundingClientRect();
			await expect(rect.left, element.outerHTML).toBeGreaterThanOrEqual(
				box.left,
			);
			await expect(rect.right, element.outerHTML).toBeLessThanOrEqual(
				box.right,
			);
		}
		// the two filters and the buttons are all on the first screen
		await expect(show.getBoundingClientRect().bottom).toBeLessThanOrEqual(
			window.innerHeight,
		);
		await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
			document.documentElement.clientWidth,
		);
		// a pick in the select applies at once, and the count follows
		await pickInBar(status, "Lost");
		await waitFor(
			() =>
				expect(lastLoad(args.loadData)?.additionalFilters).toEqual({
					status: "lost",
					kinds: ["beta"],
				}),
			{ timeout: 3000 },
		);
		await expect(status).toHaveValue("Lost");
		await expect(status.closest(".MuiAutocomplete-root")).toHaveClass(
			"Mui-active",
		);
		await waitFor(() =>
			expect(count).toHaveTextContent("Filtered: 0 Total: 6"),
		);
		await userEvent.click(reset);
		await waitFor(() => expect(status).toHaveValue("All"));
		await expect((kinds as HTMLInputElement).value.trim()).toBe("");
		await waitFor(() => expect(count).toHaveTextContent(/^Total: 6$/));
		await userEvent.click(show);
		await waitFor(() => expect(panel).not.toBeVisible());
		await expect(await canvas.findByText("Alice Müller")).toBeVisible();
	},
};

/** Do the two boxes share a point? */
const intersects = (a: DOMRect, b: DOMRect) =>
	a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/**
 * ISSUE-3494-ITEM-39: on a 320px phone with a filter bar and an add button, the
 * filter panel's button ("Filter" and its icon) runs 12px under "More options"
 * (24px in Russian), so a tap on its right edge opens the menu instead of the
 * panel. In English and in Russian the button, "More options" and "New" keep
 * their names, no two of the header's buttons overlap, the page does not
 * scroll sideways, and the button's text shows as its tooltip.
 */
export const Issue3494Item39FilterButtonFitsOnAPhone: Story = {
	args: {
		columns: COLUMNS,
		loadData: loadTasks,
		filterBar: StatusKindsBar,
		onAddNew: fn(),
		classes: { header: "story-header" },
	},
	globals: { viewport: { value: "mobile1", isRotated: false } },
	parameters: {
		a11y: {
			test: "error",
			// the rows below the header have violations of their own
			context: { include: [".story-header"] },
		},
	},
	play: async ({ canvas, canvasElement }) => {
		await expect(await canvas.findByText("Alice Müller")).toBeVisible();
		const body = within(document.body);
		const header = canvasElement.querySelector<HTMLElement>(".story-header")!;
		const languages = [
			{
				lng: "en",
				name: "Filter selection",
				text: "Filter",
				more: "More options",
				add: "New",
			},
			{
				lng: "ru",
				name: "Фильтр: выбор фильтров",
				text: "Фильтр",
				more: "Другие параметры",
				add: "Новый",
			},
		];
		try {
			for (const { lng, name, text, more, add } of languages) {
				await ccI18n.changeLanguage(lng);
				const button = await canvas.findByRole(
					"button",
					{ name },
					{ timeout: 3000 },
				);
				// both keep their names
				await expect(canvas.getByRole("button", { name: more })).toBeVisible();
				await expect(canvas.getByRole("button", { name: add })).toBeVisible();
				const buttons = within(header)
					.getAllByRole("button")
					.map((element) => ({
						label: element.getAttribute("aria-label") ?? element.textContent,
						rect: element.getBoundingClientRect(),
					}));
				for (const [index, a] of buttons.entries())
					for (const b of buttons.slice(index + 1))
						await expect(
							intersects(a.rect, b.rect),
							`${lng}: "${a.label}" at ${a.rect.left}-${a.rect.right} overlaps "${b.label}" at ${b.rect.left}-${b.rect.right}`,
						).toBe(false);
				await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
					document.documentElement.clientWidth,
				);
				const box = button.getBoundingClientRect();
				// a tap on the button's right edge reaches the button
				const hit = document.elementFromPoint(
					box.right - 2,
					box.top + box.height / 2,
				);
				await expect(
					button.contains(hit),
					`${lng}: the right edge hits ${hit?.outerHTML}`,
				).toBe(true);
				// the text the button has no room for shows as its tooltip
				await userEvent.hover(button);
				const tooltip = await body.findByRole("tooltip");
				await expect(tooltip.textContent).toBe(text);
				await userEvent.unhover(button);
				await waitFor(() => expect(body.queryByRole("tooltip")).toBeNull());
			}
		} finally {
			await ccI18n.changeLanguage("en");
		}
	},
};

const barEvents: string[] = [];
/** Logs when the bar mounts and unmounts */
const CountingBar = (props: IDataGridFilterBarProps) => {
	const { inDialog } = props;
	useEffect(() => {
		barEvents.push(`mount:${String(inDialog)}`);
		return () => {
			barEvents.push(`unmount:${String(inDialog)}`);
		};
	}, [inDialog]);
	return <StatusKindsBar {...props} />;
};

/**
 * ISSUE-3494-ITEM-5: the bar is wide enough (enableFilterDialogWidth 200 at 1200px).
 * Opening the column settings hides the bar; hidden, it measures 0px wide and
 * switches to the panel mode, so its filters unmount, and closing the
 * settings mounts them again.
 */
export const Issue3494Item5ColumnSettingsKeepTheFilterBar: Story = {
	args: {
		columns: COLUMNS,
		loadData: loadTasks,
		filterBar: CountingBar,
		enableFilterDialogWidth: 200,
	},
	play: async ({ canvas }) => {
		await expect(await canvas.findByText("Alice Müller")).toBeVisible();
		await waitFor(() =>
			expect(canvas.getAllByRole("combobox")).toHaveLength(2),
		);
		const before = [...barEvents];
		await userEvent.click(canvas.getByRole("button", { name: "Columns" }));
		await userEvent.click(await canvas.findByRole("button", { name: "Close" }));
		await waitFor(() =>
			expect(canvas.getAllByRole("combobox")).toHaveLength(2),
		);
		await expect(barEvents).toEqual(before);
	},
};

/** Waits two frames, so that the resize observers have reported a new layout */
const nextFrames = () =>
	new Promise<void>((resolve) =>
		requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
	);

/**
 * A grid in a tab that stays mounted while another tab is shown. Hidden
 * (display: none), its filter bar measures 0px, which says nothing about the
 * room the header has for it, so the bar keeps the mode it mounted with.
 * Shown, the header has the room, and the bar's filters were mounted once.
 */
export const Issue3494Item5HiddenGridKeepsTheFilterBar: Story = {
	args: {
		columns: COLUMNS,
		loadData: loadTasks,
		filterBar: CountingBar,
	},
	decorators: [
		(Story) => (
			<Box className="story-hidden-tab" sx={{ display: "none", height: 1 }}>
				<Story />
			</Box>
		),
	],
	beforeEach: () => {
		barEvents.length = 0;
	},
	play: async ({ canvas, canvasElement }) => {
		await waitFor(() => expect(barEvents).toContain("mount:false"));
		await nextFrames();
		// the app shows the tab
		canvasElement.querySelector<HTMLElement>(
			".story-hidden-tab",
		)!.style.display = "block";
		await expect(await canvas.findByText("Alice Müller")).toBeVisible();
		await waitFor(() =>
			expect(canvas.getAllByRole("combobox")).toHaveLength(2),
		);
		await expect(barEvents).toEqual(["mount:false"]);
	},
};

/**
 * A grid in a 420px box: the search and the header buttons take the header's
 * width and leave the filter bar 0px. The bar is shown but has no room, so
 * it is the "Filter" button, as below enableFilterDialogWidth.
 */
export const Issue3494Item5BarWithoutRoomIsTheFilterButton: Story = {
	args: {
		columns: COLUMNS,
		loadData: loadTasks,
		filterBar: StatusKindsBar,
	},
	decorators: [
		(Story) => (
			<Box sx={{ width: 420, height: 1 }}>
				<Story />
			</Box>
		),
	],
	play: async ({ canvas, canvasElement }) => {
		await expect(await canvas.findByText("Alice Müller")).toBeVisible();
		const bar = canvasElement.querySelector<HTMLElement>(
			".components-care-data-grid-filter-bar",
		);
		if (!bar) throw new Error("no filter bar");
		// the container the bar measures has no room
		await expect(bar.parentElement!.clientWidth).toBe(0);
		await expect(
			await within(bar).findByRole("button", { name: "Filter selection" }),
		).toBeVisible();
		await expect(within(bar).queryAllByRole("combobox")).toHaveLength(0);
	},
};

/**
 * A grid that gets wider while its filter panel is open. The panel takes the
 * header's place, so the bar is hidden and cannot measure its room: the
 * panel stays open. "Show results" closes it, and the header, which has the
 * room now, shows the bar's filters.
 */
export const Issue3494Item5PanelStaysOpenWhileTheGridWidens: Story = {
	args: {
		columns: COLUMNS,
		loadData: loadTasks,
		filterBar: StatusKindsBar,
		classes: { contentOverlayPaper: "story-filter-panel" },
	},
	decorators: [
		(Story) => (
			<Box className="story-grid-box" sx={{ width: 420, height: 1 }}>
				<Story />
			</Box>
		),
	],
	play: async ({ canvas, canvasElement }) => {
		await expect(await canvas.findByText("Alice Müller")).toBeVisible();
		const panel = await openPanel(canvasElement);
		await waitFor(() => expect(panel).toBeVisible());
		// the window gets wider
		canvasElement.querySelector<HTMLElement>(".story-grid-box")!.style.width =
			"100%";
		await nextFrames();
		await expect(panel).toBeVisible();
		await userEvent.click(
			within(panel).getByRole("button", { name: "Show results" }),
		);
		await waitFor(() =>
			expect(canvas.getAllByRole("combobox")).toHaveLength(2),
		);
		await expect(
			canvasElement.querySelector(
				".components-care-data-grid-filter-bar .MuiButton-root",
			),
		).toBeNull();
	},
};

// ─── Date column filter ──────────────────────────────────────────────────────

/** The columns above, and a date column whose filter is a date picker */
const COLUMNS_WITH_DATE: IDataGridColumnDef[] = [
	...COLUMNS,
	{ field: "updated", headerName: "Updated", type: "date", filterable: true },
];

/**
 * The date of the "updated" column filter each load asked for, in order, a
 * load with the same filter as the one before left out ("" for none)
 */
const updatedFilters = (loadData: unknown) =>
	loadCalls(loadData)
		.map(([params]) => params.fieldFilter.updated?.value1 ?? "")
		.filter((value, index, all) => index === 0 || value !== all[index - 1]);

/**
 * Types into the focused field one key at a time, each key a separate event
 * as a person types
 * @param keys The keys to type
 * @param pauseMs The pause after each key
 */
const typeKeys = async (keys: string, pauseMs = 300) => {
	for (const key of keys) {
		await userEvent.keyboard(key);
		await new Promise((resolve) => {
			setTimeout(resolve, pauseMs);
		});
	}
};

/**
 * ISSUE-3474-ITEM-12: a date column's filter takes the date once the user is
 * done with it. Typing 08/05/2026 and Enter loads the rows of Aug 5. Retyping
 * the day as 12 passes through Aug 1, a real date, and the user pauses after
 * the 1 for longer than the grid's 500ms debounce: no load asks for Aug 1. Escape
 * closes the popup, which moves focus out of the field, and the grid loads the
 * rows of Aug 12 once.
 */
export const Issue3474Item12DateFilterTakesTheDateWhenDone: Story = {
	args: {
		columns: COLUMNS_WITH_DATE,
		loadData: fn(loadTasks),
		classes: STORY_CLASSES,
	},
	play: async ({ args, canvas, canvasElement }) => {
		await expect(await canvas.findByText("Alice Müller")).toBeVisible();
		await userEvent.click(filterButtonOf(canvasElement, "updated"));
		const paper = await openPopup();
		const [month, day] = within(paper).getAllByRole("spinbutton");

		await userEvent.click(month);
		await typeKeys("08052026");
		await userEvent.keyboard("{Enter}");
		await waitFor(
			() =>
				expect(updatedFilters(args.loadData).at(-1)).toBe(
					"2026-08-05T12:00:00.000Z",
				),
			{ timeout: 3000 },
		);

		await userEvent.click(day);
		// longer than the grid's debounce, so a reported Aug 1 would be loaded
		await typeKeys("1", 700);
		await typeKeys("2", 700);
		await expect(day).toHaveTextContent("12");
		await userEvent.keyboard("{Escape}");
		await waitFor(
			() =>
				expect(updatedFilters(args.loadData).at(-1)).toBe(
					"2026-08-12T12:00:00.000Z",
				),
			{ timeout: 3000 },
		);
		await expect(updatedFilters(args.loadData)).toEqual([
			"",
			"2026-08-05T12:00:00.000Z",
			"2026-08-12T12:00:00.000Z",
		]);
	},
};

// ─── Focus across the bar's modes ────────────────────────────────────────────

let setHostWidth: (width: number) => void = () => {};
/** A grid whose width the play function changes */
const ResizableGridHost = (props: Partial<DataGridProps>) => {
	const [width, setWidth] = useState(1100);
	setHostWidth = setWidth;
	return (
		<Box sx={{ width }}>
			<DataGrid columns={COLUMNS} loadData={loadTasks} {...props} />
		</Box>
	);
};

/**
 * axe in error mode on the bar or its "Filter" button: the stories set no
 * searchPlaceholder, so the search field next to the bar has no name
 */
const BAR_A11Y = {
	a11y: {
		test: "error",
		context: { include: [".components-care-data-grid-filter-bar"] },
	},
};

/**
 * ISSUE-3494-ITEM-24: focus is in the bar's "Status" filter when the grid gets narrower
 * than enableFilterDialogWidth (a zoom, a smaller window): the bar turns into
 * the "Filter" button and focus falls to the page
 */
export const Issue3494Item24FocusMovesToTheFilterButton: Story = {
	args: {
		columns: COLUMNS,
		loadData: loadTasks,
		filterBar: StatusKindsBar,
		enableFilterDialogWidth: 400,
	},
	render: (args) => <ResizableGridHost {...args} />,
	parameters: BAR_A11Y,
	play: async ({ canvas, canvasElement }) => {
		await expect(await canvas.findByText("Alice Müller")).toBeVisible();
		const status = (await canvas.findAllByRole("combobox"))[0];
		status.focus();
		await expect(status).toHaveFocus();
		setHostWidth(600);
		const button = await waitFor(() => {
			const element = panelButtonOf(canvasElement);
			if (!element) throw new Error("the bar did not switch to the button");
			return element;
		});
		await waitFor(() => expect(button).toHaveFocus());
	},
};

/**
 * ISSUE-3494-ITEM-24: focus is on the "Filter" button when the grid gets wider than
 * enableFilterDialogWidth (a zoom out, a larger window): the bar's filters
 * replace the button, and focus moves to the first of them, "Status"
 */
export const Issue3494Item24FocusMovesToTheBarFilters: Story = {
	args: {
		columns: COLUMNS,
		loadData: loadTasks,
		filterBar: StatusKindsBar,
		enableFilterDialogWidth: 400,
	},
	render: (args) => <ResizableGridHost {...args} />,
	parameters: BAR_A11Y,
	play: async ({ canvas, canvasElement }) => {
		await expect(await canvas.findByText("Alice Müller")).toBeVisible();
		await waitFor(() =>
			expect(canvas.getAllByRole("combobox")).toHaveLength(2),
		);
		setHostWidth(600);
		const button = await waitFor(() => panelButtonOf(canvasElement));
		button.focus();
		await expect(button).toHaveFocus();
		setHostWidth(1100);
		await waitFor(() =>
			expect(canvas.getAllByRole("combobox")).toHaveLength(2),
		);
		await waitFor(() =>
			expect(canvas.getAllByRole("combobox")[0]).toHaveFocus(),
		);
		await expect(canvas.getAllByRole("combobox")[0]).toHaveAccessibleName(
			"Status",
		);
	},
};

/**
 * ISSUE-3494-ITEM-24: focus outside the bar, in the search field, stays there when the
 * bar turns into the "Filter" button
 */
export const Issue3494Item24FocusElsewhereStaysThere: Story = {
	args: {
		columns: COLUMNS,
		loadData: loadTasks,
		filterBar: StatusKindsBar,
		enableFilterDialogWidth: 400,
	},
	render: (args) => <ResizableGridHost {...args} />,
	parameters: BAR_A11Y,
	play: async ({ canvas, canvasElement }) => {
		await expect(await canvas.findByText("Alice Müller")).toBeVisible();
		await waitFor(() =>
			expect(canvas.getAllByRole("combobox")).toHaveLength(2),
		);
		const search = canvas.getAllByRole("textbox")[0];
		search.focus();
		await expect(search).toHaveFocus();
		setHostWidth(600);
		await waitFor(() => panelButtonOf(canvasElement));
		await nextFrames();
		await expect(search).toHaveFocus();
	},
};
