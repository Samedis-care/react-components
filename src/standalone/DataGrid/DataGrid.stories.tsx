import React, { useCallback, useContext, useRef, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
/* eslint-disable import/no-unresolved */
import {
	expect,
	fireEvent,
	fn,
	mocked,
	userEvent,
	waitFor,
	within,
} from "storybook/test";
/* eslint-enable import/no-unresolved */
import {
	Box,
	Button,
	createTheme,
	Dialog,
	DialogContent,
	Menu,
	MenuItem,
	TextField,
	ThemeProvider,
	Typography,
} from "@mui/material";
import {
	Mail as MailIcon,
	PlaylistAdd as PlaylistAddIcon,
} from "@mui/icons-material";
import {
	DataGrid,
	DataGridLocalStoragePersist,
	DataGridNoPersist,
	DataGridStorageManagerPersist,
} from "./index";
import type {
	DataGridCustomDataActionButton,
	DataGridData,
	DataGridDispatch,
	DataGridFilterSetting,
	IDataGridColumnDef,
	IDataGridLoadDataParameters,
} from "./DataGrid";
import type { IDataGridFilterBarProps } from "./Header/FilterBar";
import {
	DATA_GRID_PERSIST_VERSION,
	type DataGridPersistentState,
} from "./PersistFormat";
import {
	DATA_GRID_STORAGE_KEY_COLUMN_SIZING,
	DATA_GRID_STORAGE_KEY_FILTERS,
} from "./StorageManagerPersist";
import {
	DefaultGetStorageProviderCallback,
	StorageManager,
	StorageProvider,
} from "../../framework/Storage";

// ─── Sample data ────────────────────────────────────────────────────────────

type Person = {
	id: string;
	name: string;
	age: number;
	role: string;
	active: boolean;
};

const PEOPLE: Person[] = [
	{ id: "1", name: "Alice Müller", age: 32, role: "admin", active: true },
	{ id: "2", name: "Bob Smith", age: 28, role: "user", active: true },
	{ id: "3", name: "Carol Jones", age: 45, role: "manager", active: false },
	{ id: "4", name: "Dave Brown", age: 22, role: "user", active: true },
	{ id: "5", name: "Eve Davis", age: 38, role: "admin", active: false },
	{ id: "6", name: "Frank Wilson", age: 55, role: "manager", active: true },
	{ id: "7", name: "Grace Lee", age: 29, role: "user", active: true },
	{ id: "8", name: "Henry Taylor", age: 41, role: "user", active: false },
	{ id: "9", name: "Iris Martin", age: 34, role: "admin", active: true },
	{ id: "10", name: "Jake White", age: 26, role: "user", active: true },
];

function makeLoadData(source: Person[] = PEOPLE) {
	/* eslint-disable @typescript-eslint/require-await */
	return async ({
		page,
		rows,
		quickFilter,
		additionalFilters,
		sort,
	}: IDataGridLoadDataParameters): Promise<DataGridData> => {
		/* eslint-enable @typescript-eslint/require-await */
		let data = [...source];

		if (additionalFilters.role) {
			data = data.filter((r) => r.role === additionalFilters.role);
		}

		if (quickFilter) {
			const q = quickFilter.toLowerCase();
			data = data.filter((r) =>
				Object.values(r).some((v) => String(v).toLowerCase().includes(q)),
			);
		}

		if (sort.length > 0) {
			const { field, direction } = sort[0];
			data.sort((a, b) => {
				const av = (a as Record<string, unknown>)[field];
				const bv = (b as Record<string, unknown>)[field];
				if (av == null || bv == null) return 0;
				return av < bv ? -direction : av > bv ? direction : 0;
			});
		}

		return {
			rowsTotal: source.length,
			rowsFiltered: data.length,
			rows: data.slice((page - 1) * rows, page * rows),
		};
	};
}

// ─── Column definitions ──────────────────────────────────────────────────────

const COLUMNS: IDataGridColumnDef[] = [
	{
		field: "name",
		headerName: "Name",
		type: "string",
		filterable: true,
		sortable: true,
	},
	{
		field: "age",
		headerName: "Age",
		type: "number",
		filterable: true,
		sortable: true,
		width: [60, 100],
	},
	{
		field: "role",
		headerName: "Role",
		type: "enum",
		filterable: true,
		sortable: true,
		filterData: [
			{ value: "admin", getLabelText: () => "Admin" },
			{ value: "manager", getLabelText: () => "Manager" },
			{ value: "user", getLabelText: () => "User" },
		],
	},
	{
		field: "active",
		headerName: "Active",
		type: "boolean",
		filterable: true,
		sortable: true,
		width: [60, 100],
	},
];

// ─── Decorator ───────────────────────────────────────────────────────────────

const withGrid = (Story: React.ComponentType) => (
	<Box sx={{ height: 500 }}>
		<DataGridNoPersist>
			<Story />
		</DataGridNoPersist>
	</Box>
);

// ─── Meta ─────────────────────────────────────────────────────────────────────

const meta: Meta<typeof DataGrid> = {
	title: "Standalone/DataGrid",
	component: DataGrid,
	decorators: [withGrid],
	parameters: { layout: "fullscreen" },
};
export default meta;

type Story = StoryObj<typeof DataGrid>;

// ─── Stories ──────────────────────────────────────────────────────────────────

export const Basic: Story = {
	args: {
		columns: COLUMNS,
		loadData: makeLoadData(),
	},
	play: async ({ canvas }) => {
		// Data should render
		await expect(await canvas.findByText("Alice Müller")).toBeVisible();
		await expect(canvas.getByText("Bob Smith")).toBeVisible();
		// Verify footer shows total
		await expect(canvas.getByText("Total: 10")).toBeVisible();
	},
};

export const WithDefaultSort: Story = {
	args: {
		columns: COLUMNS,
		loadData: makeLoadData(),
		defaultSort: [{ field: "age", direction: -1 }],
	},
};

export const WithDefaultFilter: Story = {
	args: {
		columns: COLUMNS,
		loadData: makeLoadData(),
		defaultFilter: [
			{ field: "role", filter: { type: "inSet", value1: "admin", value2: "" } },
		],
	},
};

export const WithSelection: Story = {
	render: () => {
		const [selection, setSelection] = useState<[boolean, string[]]>([
			false,
			[],
		]);
		// eslint-disable-next-line react-hooks/exhaustive-deps
		const loadData = useCallback(makeLoadData(), []);
		return (
			<DataGrid
				columns={COLUMNS}
				loadData={loadData}
				selection={selection}
				onSelectionChange={(invert, ids) => setSelection([invert, ids])}
				onDelete={() => {
					setSelection([false, []]);
				}}
			/>
		);
	},
	play: async ({ canvas, canvasElement }) => {
		await expect(await canvas.findByText("Alice Müller")).toBeVisible();
		// the cell hides its children's overflow, so the checkbox root clips
		// the row's box: a round root would cut it down to a circle, and one
		// rounder than the box would cut through the box's border
		const root = canvasElement.querySelector(
			".CcDataGrid-dataCell .MuiCheckbox-root",
		)!;
		await expect(getComputedStyle(root).overflow).toBe("hidden");
		// the theme's shape radius (4px) instead of MUI's round root
		await expect(getComputedStyle(root).borderTopLeftRadius).toBe("4px");
		await expect(
			getComputedStyle(root.querySelector(":scope > svg")!).borderTopLeftRadius,
		).toBe("4px");
	},
};

export const WithActions: Story = {
	args: {
		columns: COLUMNS,
		loadData: makeLoadData(),
		onAddNew: () => alert("Add new"),
		onEdit: (id) => alert(`Edit ${id}`),
		onDelete: (_invert, ids) => alert(`Delete ${ids.join(", ")}`),
	},
};

const makeSelectAllButtons = (): DataGridCustomDataActionButton[] => [
	{
		icon: <PlaylistAddIcon />,
		label: "Add to list",
		isDisabled: (numSelected) => numSelected === 0,
		supportsSelectAll: true,
		onClick: fn(),
	},
	{
		icon: <MailIcon />,
		label: "Invite",
		isDisabled: (numSelected) => numSelected === 0,
		onClick: fn(),
	},
];

/**
 * Select all selects every row the grid shows (here: the users, through custom
 * data), loaded or not. Its checkbox is in the footer and in the header of the
 * selection column. "Add to list" supports it and gets the inverted
 * selection with the filter, the count and the loaded rows. "Invite" doesn't,
 * and delete without enableDeleteAll doesn't either: both are disabled while
 * everything is selected.
 */
export const WithSelectAll: Story = {
	args: {
		columns: COLUMNS,
		loadData: makeLoadData(),
		defaultCustomData: { role: "user" },
		enableSelectAll: true,
		onDelete: fn(),
		customDataActionButtons: makeSelectAllButtons(),
	},
	play: async ({ args, canvas }) => {
		const body = within(document.body);
		await expect(await canvas.findByText("Bob Smith")).toBeVisible();
		await expect(canvas.queryByText("Alice Müller")).not.toBeInTheDocument();

		const [header, all] = canvas.getAllByRole("checkbox", { name: "All" });
		await expect(header.closest(".CcDataGrid-headerCell")).not.toBeNull();
		const deleteButton = canvas.getByRole("button", { name: "Delete" });
		// a row ticked before doesn't carry over: select all selects everything
		await userEvent.click(canvas.getByText("Dave Brown"));
		await expect(all).toBePartiallyChecked();
		await expect(header).toBePartiallyChecked();
		await userEvent.click(all);
		await expect(all).toBeChecked();
		await expect(header).toBeChecked();
		// unselects Bob again
		await userEvent.click(canvas.getByText("Bob Smith"));
		await expect(all).toBePartiallyChecked();
		await expect(header).toBePartiallyChecked();
		await expect(deleteButton).toHaveAttribute("aria-disabled", "true");

		// on xs the custom buttons are in the "More" menu
		const more = canvas.queryByRole("button", { name: "More" });
		if (more) await userEvent.click(more);
		const actionRole = more ? "menuitem" : "button";
		const isDisabled = (element: HTMLElement) =>
			element.matches(":disabled") ||
			element.getAttribute("aria-disabled") === "true";
		await expect(
			isDisabled(await body.findByRole(actionRole, { name: "Invite" })),
		).toBe(true);
		const add = body.getByRole(actionRole, { name: "Add to list" });
		await expect(isDisabled(add)).toBe(false);

		await userEvent.click(add);
		const onAdd = args.customDataActionButtons?.[0].onClick;
		await expect(onAdd).toHaveBeenCalledTimes(1);
		await expect(onAdd).toHaveBeenCalledWith(true, ["2"], {
			filter: {
				quickFilter: "",
				additionalFilters: { role: "user" },
				fieldFilter: {},
			},
			// of the 5 users, not of all 10 people
			count: 4,
			rows: ["4", "7", "8", "10"].map((id) =>
				PEOPLE.find((person) => person.id === id),
			),
			// the name column's text, as the rows' checkboxes are named
			rowLabels: ["4", "7", "8", "10"].map(
				(id) => PEOPLE.find((person) => person.id === id)?.name,
			),
		});
		await expect(args.onDelete).not.toHaveBeenCalled();

		// a click on the partial selection selects everything, the next one nothing
		await userEvent.click(all);
		await expect(all).toBeChecked();
		await userEvent.click(all);
		await expect(all).not.toBeChecked();
		await expect(all).not.toBePartiallyChecked();
		await expect(deleteButton).toHaveAttribute("aria-disabled", "true");

		// the header checkbox is the same control, by keyboard too
		header.focus();
		await userEvent.keyboard(" ");
		await expect(header).toBeChecked();
		await expect(all).toBeChecked();
		await expect(deleteButton).toHaveAttribute("aria-disabled", "true");
		await userEvent.keyboard(" ");
		await expect(header).not.toBeChecked();
		await expect(all).not.toBeChecked();
	},
};

/**
 * The same on a phone, where the custom buttons are in the "More" menu
 */
export const WithSelectAllOnPhone: Story = {
	...WithSelectAll,
	args: {
		...WithSelectAll.args,
		onDelete: fn(),
		customDataActionButtons: makeSelectAllButtons(),
	},
	globals: { viewport: { value: "mobile1", isRotated: false } },
	play: async (context) => {
		await expect(
			await context.canvas.findByRole("button", { name: "More" }),
		).toBeVisible();
		await WithSelectAll.play?.(context);
	},
};

const MANY_PEOPLE: Person[] = Array.from({ length: 120 }, (_, index) => ({
	id: String(index + 1),
	name: `Person ${index + 1}`,
	age: 20 + (index % 50),
	role: ["admin", "manager", "user"][index % 3],
	active: index % 2 === 0,
}));
const FIRST_50_IDS = MANY_PEOPLE.slice(0, 50).map((person) => person.id);

/**
 * With limitSelectAll 50, select all selects the first 50 of the 120 rows by
 * their ids. The grid has loaded the first page (25 rows), so it
 * loads the second one. The selection isn't inverted: delete and "Invite",
 * which doesn't support select all, work with it.
 */
export const WithLimitedSelectAll: Story = {
	args: {
		columns: COLUMNS,
		loadData: fn(makeLoadData(MANY_PEOPLE)),
		searchPlaceholder: "Search",
		enableSelectAll: true,
		limitSelectAll: 50,
		onSelectionChange: fn(),
		onDelete: fn(),
		customDataActionButtons: makeSelectAllButtons(),
	},
	play: async ({ args, canvas }) => {
		await expect(await canvas.findByText("Person 1")).toBeVisible();
		const loadData = mocked(args.loadData);
		await expect(loadData).toHaveBeenCalledTimes(1);

		// more rows match than the limit
		const [header, first] = canvas.getAllByRole("checkbox", {
			name: "First 50",
		});
		await expect(header.closest(".CcDataGrid-headerCell")).not.toBeNull();
		await userEvent.click(header);
		await waitFor(() =>
			expect(args.onSelectionChange).toHaveBeenLastCalledWith(
				false,
				FIRST_50_IDS,
			),
		);
		await expect(header).toBeChecked();
		await expect(first).toBeChecked();
		await expect(loadData).toHaveBeenCalledTimes(2);
		await expect(loadData).toHaveBeenLastCalledWith(
			expect.objectContaining({ page: 2, rows: 25 }),
		);

		await expect(
			canvas.getByRole("button", { name: "Delete" }),
		).not.toHaveAttribute("aria-disabled");
		const invite = canvas.getByRole("button", { name: "Invite" });
		await expect(invite).toBeEnabled();
		await userEvent.click(invite);
		await expect(
			args.customDataActionButtons?.[1].onClick,
		).toHaveBeenCalledWith(false, FIRST_50_IDS, {
			filter: { quickFilter: "", additionalFilters: {}, fieldFilter: {} },
			count: 50,
			// the grid keeps the page loaded for select all
			rows: MANY_PEOPLE.slice(0, 50),
			rowLabels: MANY_PEOPLE.slice(0, 50).map((person) => person.name),
		});

		// a row unticked and ticked again: the same 50 rows are selected
		await userEvent.click(canvas.getByText("Person 3"));
		await expect(first).toBePartiallyChecked();
		await expect(header).toBePartiallyChecked();
		await userEvent.click(canvas.getByText("Person 3"));
		await expect(args.onSelectionChange).toHaveBeenLastCalledWith(false, [
			...FIRST_50_IDS.filter((id) => id !== "3"),
			"3",
		]);
		await expect(first).toBeChecked();
		await expect(header).toBeChecked();

		// a click on the selection clears it
		await userEvent.click(first);
		await expect(first).not.toBeChecked();
		await expect(first).not.toBePartiallyChecked();
		await expect(args.onSelectionChange).toHaveBeenLastCalledWith(false, []);

		// all of them if no more match than the limit
		await userEvent.type(canvas.getByPlaceholderText("Search"), "Person 1");
		await expect(
			await canvas.findByText("Filtered: 32 Total: 120", {}, { timeout: 3000 }),
		).toBeVisible();
		await userEvent.click(canvas.getAllByRole("checkbox", { name: "All" })[1]);
		await waitFor(() =>
			expect(args.onSelectionChange).toHaveBeenLastCalledWith(
				false,
				MANY_PEOPLE.filter((person) => person.name.includes("Person 1")).map(
					(person) => person.id,
				),
			),
		);
		for (const all of canvas.getAllByRole("checkbox", { name: "All" }))
			await expect(all).toBeChecked();

		// nothing matches: there is nothing to select, so it doesn't stay ticked
		const all = canvas.getAllByRole("checkbox", { name: "All" })[1];
		await userEvent.click(all);
		await userEvent.type(canvas.getByPlaceholderText("Search"), "x");
		await expect(
			await canvas.findByText("Filtered: 0 Total: 120", {}, { timeout: 3000 }),
		).toBeVisible();
		const loads = loadData.mock.calls.length;
		await userEvent.click(all);
		await waitFor(() => expect(loadData).toHaveBeenCalledTimes(loads + 1));
		await waitFor(() => expect(all).not.toHaveAttribute("aria-busy"));
		await expect(all).not.toBeChecked();
	},
};

/**
 * The rows the limited select all loads arrive after the click. A click
 * meanwhile, in the footer or the header, unticks it again, a row ticked meanwhile stays the selection, and
 * a failed load leaves the selection as it was and reports the error.
 */
export const LimitedSelectAllWhileLoading: Story = {
	args: {
		columns: COLUMNS,
		loadData: fn(makeLoadData(MANY_PEOPLE)),
		enableSelectAll: true,
		limitSelectAll: 50,
		onSelectionChange: fn(),
		onError: fn(),
	},
	play: async ({ args, canvas }) => {
		await expect(await canvas.findByText("Person 1")).toBeVisible();
		const loadData = mocked(args.loadData);
		const onSelectionChange = mocked(args.onSelectionChange!);
		const [header, first] = canvas.getAllByRole("checkbox", {
			name: "First 50",
		});
		let release = () => {};
		const holdSecondPage = () =>
			new Promise<DataGridData>((resolve) => {
				release = () =>
					resolve({
						rowsTotal: 120,
						rowsFiltered: 120,
						rows: MANY_PEOPLE.slice(25, 50),
					});
			});

		// checked and busy while the second page loads, a click unticks it
		loadData.mockImplementationOnce(holdSecondPage);
		await userEvent.click(first);
		await expect(first).toBeChecked();
		await expect(first).toHaveAttribute("aria-busy", "true");
		await expect(header).toBeChecked();
		await expect(header).toHaveAttribute("aria-busy", "true");
		await userEvent.click(header);
		for (const checkbox of [header, first]) {
			await expect(checkbox).not.toBeChecked();
			await expect(checkbox).not.toHaveAttribute("aria-busy");
		}
		release();

		const error = new Error("offline");
		loadData.mockRejectedValueOnce(error);
		await userEvent.click(first);
		await waitFor(() => expect(args.onError).toHaveBeenCalledWith(error));
		await expect(first).not.toBeChecked();
		await expect(first).not.toHaveAttribute("aria-busy");

		// the click on the row comes later than the one on select all
		loadData.mockImplementationOnce(holdSecondPage);
		await userEvent.click(first);
		await userEvent.click(canvas.getByText("Person 3"));
		await expect(first).toBePartiallyChecked();
		await expect(first).not.toHaveAttribute("aria-busy");
		await expect(onSelectionChange).toHaveBeenLastCalledWith(false, ["3"]);
		release();

		// select all reads the second page the dropped one left in the grid, so
		// it has arrived before this click, and the row stayed selected
		const calls = loadData.mock.calls.length;
		await userEvent.click(first);
		await waitFor(() => expect(first).toBeChecked());
		await expect(loadData).toHaveBeenCalledTimes(calls);
		await expect(onSelectionChange.mock.calls.slice(-2)).toEqual([
			[false, ["3"]],
			[false, FIRST_50_IDS],
		]);
		// the unticked and the failed select all selected nothing
		await expect(
			onSelectionChange.mock.calls.filter(([, ids]) => ids.length === 50),
		).toHaveLength(1);
	},
};

export const DisabledSelection: Story = {
	args: {
		columns: COLUMNS,
		loadData: makeLoadData(),
		disableSelection: true,
	},
};

/**
 * Rewriting a loaded row through the grid's ref, the way a caller would after
 * their own mutation returned the updated record. The row stays where it is and
 * no data is loaded again - until the next refresh, which loads the row from
 * loadData and undoes this.
 */
export const ImperativeRowUpdate: Story = {
	render: () => {
		const gridRef = useRef<DataGridDispatch>(null);
		// eslint-disable-next-line react-hooks/exhaustive-deps
		const loadData = useCallback(makeLoadData(), []);
		const promote = useCallback(
			() =>
				gridRef.current?.updateRow("2", (row) => ({
					role: "manager",
					age: (row.age as number) + 5,
				})),
			[],
		);
		return (
			<Box
				sx={{
					height: "100%",
					display: "flex",
					flexDirection: "column",
					gap: 1,
				}}
			>
				<Button onClick={promote} variant={"contained"}>
					Promote Bob
				</Button>
				<Box sx={{ flexGrow: 1, minHeight: 0 }}>
					<DataGrid ref={gridRef} columns={COLUMNS} loadData={loadData} />
				</Box>
			</Box>
		);
	},
	play: async ({ canvas }) => {
		await expect(await canvas.findByText("Bob Smith")).toBeVisible();
		await expect(canvas.getByText("28")).toBeVisible();

		await userEvent.click(canvas.getByRole("button", { name: "Promote Bob" }));

		// the updated fields are shown, the ones left out of the update stay
		await waitFor(() => expect(canvas.getByText("33")).toBeVisible());
		await expect(canvas.queryByText("28")).not.toBeInTheDocument();
		await expect(canvas.getAllByText("manager")).toHaveLength(3);
		await expect(canvas.getByText("Bob Smith")).toBeVisible();

		// still the same 10 rows, nothing was loaded again
		await expect(canvas.getByText("Total: 10")).toBeVisible();
	},
};

export const Empty: Story = {
	args: {
		columns: COLUMNS,
		loadData: makeLoadData([]),
	},
};

// ID columns without filterData can't show the ID selector and fall back to a text input
const COLUMNS_MANUAL_ID_FILTER: IDataGridColumnDef[] = [
	{
		field: "id",
		headerName: "ID",
		type: "id",
		filterable: true,
		width: [60, 100],
	},
	...COLUMNS,
];

// fixed initial widths keep these out of the "distribute the leftover space"
// pass, so the grid genuinely overflows a dialog sized viewport
const WIDE_COLUMNS: IDataGridColumnDef[] = [
	...COLUMNS,
	...Array.from({ length: 8 }, (_, i): IDataGridColumnDef => ({
		field: `extra${i + 1}`,
		headerName: `Extra ${i + 1}`,
		type: "string",
		width: [200, 200, 200],
	})),
];

/**
 * The reported case: a grid too wide for the dialog it sits in. The dialog paper
 * holds focus from the moment it opens and a click on a cell resolves to the
 * nearest focusable ancestor, so before the scrolling pane became a tab stop that
 * ancestor was the paper and the arrow keys had nothing scrollable to work on.
 */
export const InDialog: Story = {
	render: () => {
		// eslint-disable-next-line react-hooks/exhaustive-deps
		const loadData = useCallback(makeLoadData(), []);
		return (
			<Dialog open fullWidth maxWidth={"sm"}>
				<DialogContent>
					<Box sx={{ height: 400 }}>
						<DataGrid columns={WIDE_COLUMNS} loadData={loadData} />
					</Box>
				</DialogContent>
			</Dialog>
		);
	},
	play: async () => {
		// the dialog renders into a portal, so it is outside the story canvas
		const body = within(document.body);
		await expect(await body.findByText("Alice Müller")).toBeVisible();

		// the scrolling pane is the only one of the four that is a tab stop
		const panes = body
			.getAllByRole("grid")
			.filter((grid) => grid.tabIndex === 0);
		await expect(panes).toHaveLength(1);
		const [pane] = panes;

		// an unnamed grid as a tab stop would be announced without any context
		await expect(pane.getAttribute("aria-label")).toBeTruthy();

		// it really is the overflowing one, and it really is the scroller
		await expect(pane.scrollWidth).toBeGreaterThan(pane.clientWidth);

		// the fix: the click lands focus here instead of leaving it on the paper,
		// which is what the browser reads to decide where arrow keys scroll
		await userEvent.click(within(pane).getByText("Alice Müller"));
		await waitFor(() => expect(pane).toHaveFocus());
	},
};

export const ManualIdFilter: Story = {
	args: {
		columns: COLUMNS_MANUAL_ID_FILTER,
		loadData: makeLoadData(),
	},
	play: async ({ canvas }) => {
		const body = within(document.body);

		await userEvent.click(canvas.getAllByRole("button", { name: "Filter" })[0]);

		// no ID selector, but the plain text filter used by the string columns
		const filterType = await body.findByRole("combobox");
		await waitFor(() => expect(filterType).toBeVisible());
		await expect(filterType).toHaveTextContent("Equals");

		const filterValue = body.getByRole("textbox");
		await userEvent.type(filterValue, "3");
		await expect(filterValue).toHaveValue("3");
	},
};

// ─── Persistence ─────────────────────────────────────────────────────────────

const PERSIST_STORAGE_KEY = "cc-storybook-data-grid-persist";

// "Active" is hidden by default, "Internal Note" was added to the model after
// the user last opened this grid
const COLUMNS_PERSIST: IDataGridColumnDef[] = [
	...COLUMNS.map((column) =>
		column.field === "active" ? { ...column, hidden: true } : column,
	),
	{
		field: "internal_note",
		headerName: "Internal Note",
		type: "string",
		hidden: true,
	},
];

/**
 * A user who has been using this grid since before "Internal Note" existed, so
 * their stored state is in the pre-versioning format and mentions only the
 * columns which existed back then.
 *
 * The new column is not in that data, so it follows its definition and starts
 * hidden. "Active" is hidden by definition too, but the stored data knows the
 * column and has it visible - that's the user's own choice and it stays.
 */
export const NewColumnUsesDefaults: Story = {
	beforeEach: () => {
		localStorage.setItem(
			PERSIST_STORAGE_KEY,
			JSON.stringify({
				columnState: {
					name: { sort: 0 },
					age: { sort: 0 },
					role: { sort: 0 },
					active: {
						sort: 0,
						filter: { type: "equals", value1: "", value2: "" },
					},
				},
				state: {
					search: "",
					hiddenColumns: ["role"],
					lockedColumns: [],
					customData: {},
				},
			}),
		);
		return () => localStorage.removeItem(PERSIST_STORAGE_KEY);
	},
	render: () => {
		// eslint-disable-next-line react-hooks/exhaustive-deps
		const loadData = useCallback(makeLoadData(), []);
		return (
			<DataGridLocalStoragePersist storageKey={PERSIST_STORAGE_KEY}>
				<DataGrid columns={COLUMNS_PERSIST} loadData={loadData} />
			</DataGridLocalStoragePersist>
		);
	},
	play: async ({ canvas, canvasElement }) => {
		await expect(await canvas.findByText("Alice Müller")).toBeVisible();

		// the settings dialog lists every column with a visibility and a pin
		// checkbox, both carrying the field as their value
		const isVisible = (field: string) =>
			canvasElement.querySelector<HTMLInputElement>(
				`input[type="checkbox"][value="${field}"]`,
			)?.checked;

		// untouched by the stored state
		await expect(isVisible("name")).toBe(true);
		// the user hid this one
		await expect(isVisible("role")).toBe(false);
		// new to this user, so it follows its definition
		await expect(isVisible("internal_note")).toBe(false);
		// hidden by definition, but the stored state knows it and has it visible
		await expect(isVisible("active")).toBe(true);

		// what got written back is the current format, and it knows every column
		await waitFor(async () => {
			const stored = JSON.parse(
				localStorage.getItem(PERSIST_STORAGE_KEY) ?? "{}",
			) as { v?: number; shown?: string[]; hidden?: string[] };
			await expect(stored.v).toBe(2);
			await expect(stored.shown).toEqual(["name", "age", "active"]);
			await expect(stored.hidden).toEqual(["role", "internal_note"]);
		});
	},
};

const OVERRIDE_STORAGE_KEY = "cc-storybook-data-grid-override";
// what the link opening the grid sets: admins only, no column filters
const OVERRIDE_CUSTOM_DATA = { role: "admin" };
const OVERRIDE_FILTER: DataGridFilterSetting[] = [];

/**
 * Opened through a link which shows the admins (overrideCustomData) and clears
 * the column filters (overrideFilter). The user has saved users only, with a
 * name filter, and a plain visit still restores that: the grid persists what
 * was stored in place of the overrides, while the search and everything else
 * are persisted as usual. "Show query" reads what the grid shows from its ref.
 * Once the user resets the filters, they are persisted again.
 */
export const OverrideIsNotPersisted: Story = {
	beforeEach: () => {
		localStorage.setItem(
			OVERRIDE_STORAGE_KEY,
			JSON.stringify({
				v: 2,
				filter: { name: { type: "contains", value1: "a", value2: "" } },
				customData: { role: "user" },
			}),
		);
		return () => localStorage.removeItem(OVERRIDE_STORAGE_KEY);
	},
	render: () => {
		const gridRef = useRef<DataGridDispatch>(null);
		// eslint-disable-next-line react-hooks/exhaustive-deps
		const loadData = useCallback(makeLoadData(), []);
		const [query, setQuery] = useState("");
		const showQuery = useCallback(
			() => setQuery(JSON.stringify(gridRef.current?.getQuery())),
			[],
		);
		return (
			<Box
				sx={{
					height: "100%",
					display: "flex",
					flexDirection: "column",
					gap: 1,
				}}
			>
				<Button onClick={showQuery} variant={"contained"}>
					Show query
				</Button>
				<Box component={"pre"} data-testid={"query"} sx={{ m: 0 }}>
					{query}
				</Box>
				<Box sx={{ flexGrow: 1, minHeight: 0 }}>
					<DataGridLocalStoragePersist storageKey={OVERRIDE_STORAGE_KEY}>
						<DataGrid
							ref={gridRef}
							columns={COLUMNS}
							loadData={loadData}
							searchPlaceholder={"Search people"}
							overrideCustomData={OVERRIDE_CUSTOM_DATA}
							overrideFilter={OVERRIDE_FILTER}
						/>
					</DataGridLocalStoragePersist>
				</Box>
			</Box>
		);
	},
	play: async ({ canvas }) => {
		const stored = () =>
			JSON.parse(
				localStorage.getItem(OVERRIDE_STORAGE_KEY) ?? "{}",
			) as DataGridPersistentState;

		// the link's view: admins, no name filter
		await expect(await canvas.findByText("Alice Müller")).toBeVisible();
		await expect(canvas.queryByText("Bob Smith")).not.toBeInTheDocument();
		await userEvent.click(canvas.getByRole("button", { name: "Show query" }));
		await expect(
			JSON.parse(canvas.getByTestId("query").textContent ?? "") as unknown,
		).toEqual({
			quickFilter: "",
			additionalFilters: { role: "admin" },
			fieldFilter: {},
			sort: [],
		});

		// the grid has written (widths are new), keeping the user's filters
		await waitFor(() => expect(stored().width).toBeDefined());
		await expect(stored().customData).toEqual({ role: "user" });
		await expect(stored().filter).toEqual([
			["name", { type: "contains", value1: "a", value2: "" }],
		]);

		// no override touches the search, so it is the user's own
		await userEvent.type(canvas.getByPlaceholderText("Search people"), "e");
		await waitFor(() => expect(stored().search).toBe("e"));
		await expect(stored().customData).toEqual({ role: "user" });

		// after a reset the filters are the user's own again
		await userEvent.click(canvas.getByRole("button", { name: "Reset" }));
		await userEvent.click(
			await within(document.body).findByRole("menuitem", {
				name: "Reset filter",
			}),
		);
		await waitFor(() => expect(stored().customData).toEqual({}));
		await expect(stored().filter).toEqual([]);
		await expect(stored().search).toBeUndefined();
		await expect(await canvas.findByText("Bob Smith")).toBeVisible();
	},
};

const OVERRIDE_SEARCH_STORAGE_KEY = "cc-storybook-data-grid-override-search";
// what the link opening the grid sets: no search
const OVERRIDE_SEARCH = "";

/**
 * Opened through a link which clears the search (overrideSearch). The user
 * left "Bob" in the search box, and a plain visit still restores it: the grid
 * persists the stored search in place of the override, also while the user
 * searches for something else. Once the user resets the filters, the search is
 * persisted again.
 */
export const OverrideSearchIsNotPersisted: Story = {
	beforeEach: () => {
		localStorage.setItem(
			OVERRIDE_SEARCH_STORAGE_KEY,
			JSON.stringify({ v: 2, search: "Bob" }),
		);
		return () => localStorage.removeItem(OVERRIDE_SEARCH_STORAGE_KEY);
	},
	render: () => {
		// eslint-disable-next-line react-hooks/exhaustive-deps
		const loadData = useCallback(makeLoadData(), []);
		return (
			<DataGridLocalStoragePersist storageKey={OVERRIDE_SEARCH_STORAGE_KEY}>
				<DataGrid
					columns={COLUMNS}
					loadData={loadData}
					searchPlaceholder={"Search people"}
					overrideSearch={OVERRIDE_SEARCH}
				/>
			</DataGridLocalStoragePersist>
		);
	},
	play: async ({ canvas }) => {
		const stored = () =>
			JSON.parse(
				localStorage.getItem(OVERRIDE_SEARCH_STORAGE_KEY) ?? "{}",
			) as DataGridPersistentState;

		// the link's view: everyone, an empty search box
		await expect(await canvas.findByText("Alice Müller")).toBeVisible();
		await expect(canvas.getByText("Bob Smith")).toBeVisible();
		const searchBox = canvas.getByPlaceholderText("Search people");
		await expect(searchBox).toHaveValue("");

		// the grid has written (widths are new), keeping the user's search
		await waitFor(() => expect(stored().width).toBeDefined());
		await expect(stored().search).toBe("Bob");

		// a search during the visit isn't persisted either
		await userEvent.type(searchBox, "Carol");
		await waitFor(() =>
			expect(canvas.queryByText("Alice Müller")).not.toBeInTheDocument(),
		);
		await expect(stored().search).toBe("Bob");

		// after a reset the search is the user's own again
		await userEvent.click(canvas.getByRole("button", { name: "Reset" }));
		await userEvent.click(
			await within(document.body).findByRole("menuitem", {
				name: "Reset filter",
			}),
		);
		await waitFor(() => expect(stored().search).toBeUndefined());
		await userEvent.type(searchBox, "Dave");
		await waitFor(() => expect(stored().search).toBe("Dave"));
	},
};

/** A storage, like a server, which records what is written to it */
class RecordingStorage extends StorageProvider {
	data: Record<string, string> = {};
	writes: [key: string, value: string][] = [];
	getItem(key: string): Promise<string | null> {
		return Promise.resolve(this.data[key] ?? null);
	}
	setItem(key: string, value: string | null): void {
		if (value == null) {
			delete this.data[key];
			return;
		}
		this.data[key] = value;
		this.writes.push([key, value]);
	}
	clear(): void {
		this.data = {};
		this.writes = [];
	}
}
const newerFormatStorage = new RecordingStorage();
const NEWER_FORMAT_STORAGE_KEYS = { model: "people" };
/** The key StorageManager stores a bucket under */
const newerFormatBucket = (id: string) =>
	id + "-" + JSON.stringify(NEWER_FORMAT_STORAGE_KEYS);

/**
 * ISSUE-3496-ITEM-7: a newer library version (a tab of a later release, the
 * release before a rollback) stored this grid's state in its own format, in
 * both buckets of DataGridStorageManagerPersist, with the column widths in a
 * place this version doesn't know. This version reads what it can: "Role"
 * stays hidden and the search is "Bo". It fits the column widths to the grid,
 * but leaves the stored data as it is. Only a change, here typing in the
 * search, stores the grid's state, in this version's format.
 */
export const Issue3496Item7NewerFormatIsKeptUntilAChange: Story = {
	beforeEach: () => {
		newerFormatStorage.clear();
		const v = DATA_GRID_PERSIST_VERSION + 1;
		newerFormatStorage.data[
			newerFormatBucket(DATA_GRID_STORAGE_KEY_COLUMN_SIZING)
		] = JSON.stringify({ v, sizing: { name: 320, age: 80, active: 80 } });
		newerFormatStorage.data[newerFormatBucket(DATA_GRID_STORAGE_KEY_FILTERS)] =
			JSON.stringify({
				v,
				shown: ["name", "age", "active"],
				hidden: ["role"],
				search: "Bo",
			});
		StorageManager.configure((_id, keys) => [newerFormatStorage, keys]);
		return () => StorageManager.configure(DefaultGetStorageProviderCallback);
	},
	render: () => {
		// eslint-disable-next-line react-hooks/exhaustive-deps
		const loadData = useCallback(makeLoadData(), []);
		return (
			<DataGridStorageManagerPersist storageKeys={NEWER_FORMAT_STORAGE_KEYS}>
				<DataGrid
					columns={COLUMNS}
					loadData={loadData}
					searchPlaceholder={"Search people"}
				/>
			</DataGridStorageManagerPersist>
		);
	},
	play: async ({ canvas, canvasElement }) => {
		// what was written to a bucket, oldest first
		const writes = (id: string) =>
			newerFormatStorage.writes
				.filter(([key]) => key === newerFormatBucket(id))
				.map(([, value]) => JSON.parse(value) as DataGridPersistentState);
		const headerWidth = (field: string) =>
			canvasElement.querySelector<HTMLElement>(
				`[class~="column-header-${field}"]`,
			)?.parentElement?.style.width;

		// read what it can
		const searchBox = await canvas.findByPlaceholderText("Search people");
		await expect(searchBox).toHaveValue("Bo");
		await expect(await canvas.findByText("Bob Smith")).toBeVisible();
		await expect(canvas.queryByText("Alice Müller")).not.toBeInTheDocument();
		await expect(headerWidth("role")).toBeUndefined();
		// the widths are fitted: "Name" takes the room "Age" and "Active" leave
		await waitFor(() =>
			expect(parseFloat(headerWidth("name") ?? "0")).toBeGreaterThan(400),
		);

		await userEvent.type(searchBox, "b");
		await waitFor(() =>
			expect(writes(DATA_GRID_STORAGE_KEY_FILTERS)).not.toHaveLength(0),
		);
		// the first write is the change, not the fit
		await expect(writes(DATA_GRID_STORAGE_KEY_FILTERS)[0]).toMatchObject({
			v: DATA_GRID_PERSIST_VERSION,
			hidden: ["role"],
			search: "Bob",
		});
		// and the fitted widths go along with it
		const sizing = writes(DATA_GRID_STORAGE_KEY_COLUMN_SIZING)[0];
		await expect(sizing).toMatchObject({
			v: DATA_GRID_PERSIST_VERSION,
			initialResize: true,
		});
		await expect(sizing.width?.name).toBeGreaterThan(400);
		await expect(sizing).not.toHaveProperty("sizing");
	},
};

/** A storage that answers after a delay, like a server */
class DelayedStorage extends StorageProvider {
	data: Record<string, string> = {};
	getItem(key: string): Promise<string | null> {
		return new Promise((resolve) =>
			window.setTimeout(() => resolve(this.data[key] ?? null), 500),
		);
	}
	setItem(key: string, value: string | null): void {
		if (value == null) delete this.data[key];
		else this.data[key] = value;
	}
	clear(): void {
		this.data = {};
	}
}
const tenantStorage = new DelayedStorage();
const TENANTS = ["North", "South"];
/** The storage keys of a tenant's grid */
const tenantKeys = (tenant: string) => ({ model: "people", tenant });
/** The tenant shown, and how to show the next one */
const TenantContext = React.createContext<[string, () => void]>(["", () => {}]);
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const TenantFilterBar = (_props: IDataGridFilterBarProps) => {
	const [tenant, nextTenant] = useContext(TenantContext);
	return (
		<Button variant={"outlined"} onClick={nextTenant}>
			Tenant: {tenant}
		</Button>
	);
};

/**
 * ISSUE-3496-ITEM-15: the page keeps each tenant's grid state under its own
 * storage keys, and the grid's filter bar switches the tenant. Pressing
 * "Tenant: North" (Enter here) changes the storage keys: a Loader takes the grid's place
 * while the next tenant's state loads (half a second here), then the grid
 * opens with it (South's search is "Bo"). Keyboard focus stays on the way:
 * on the Loader while it loads, and then on the tenant button of the new
 * grid, so pressing it again switches back.
 */
export const Issue3496Item15StorageKeyChangeKeepsFocus: Story = {
	parameters: {
		a11y: {
			test: "error",
			config: {
				rules: [
					// the virtualized rows have no cells (ISSUE-3472-ITEM-11)
					{ id: "aria-required-children", enabled: false },
				],
			},
		},
	},
	beforeEach: () => {
		tenantStorage.clear();
		tenantStorage.data[
			DATA_GRID_STORAGE_KEY_FILTERS + "-" + JSON.stringify(tenantKeys("South"))
		] = JSON.stringify({ v: DATA_GRID_PERSIST_VERSION, search: "Bo" });
		StorageManager.configure((_id, keys) => [tenantStorage, keys]);
		return () => StorageManager.configure(DefaultGetStorageProviderCallback);
	},
	render: () => {
		const [tenant, setTenant] = useState(0);
		const nextTenant = useCallback(
			() => setTenant((prev) => (prev + 1) % TENANTS.length),
			[],
		);
		const name = TENANTS[tenant];
		const tenantCtx = React.useMemo(
			(): [string, () => void] => [name, nextTenant],
			[name, nextTenant],
		);
		const storageKeys = React.useMemo(() => tenantKeys(name), [name]);
		// eslint-disable-next-line react-hooks/exhaustive-deps
		const loadData = useCallback(makeLoadData(), []);
		return (
			<TenantContext.Provider value={tenantCtx}>
				<DataGridStorageManagerPersist storageKeys={storageKeys}>
					<DataGrid
						columns={COLUMNS}
						loadData={loadData}
						searchPlaceholder={"Search people"}
						filterBar={TenantFilterBar}
					/>
				</DataGridStorageManagerPersist>
			</TenantContext.Provider>
		);
	},
	play: async ({ canvas }) => {
		const north = await canvas.findByRole(
			"button",
			{ name: "Tenant: North" },
			{ timeout: 3000 },
		);
		await expect(await canvas.findByText("Alice Müller")).toBeVisible();
		north.focus();
		await expect(north).toHaveFocus();
		await userEvent.keyboard("{Enter}");

		// the Loader takes focus from the grid it replaces
		const progress = await canvas.findByRole("progressbar");
		await expect(north).not.toBeInTheDocument();
		await expect(progress.closest('[role="status"]')).toHaveFocus();

		// and hands it to the grid mounted for the new keys
		const south = await canvas.findByRole(
			"button",
			{ name: "Tenant: South" },
			{ timeout: 3000 },
		);
		await expect(south).toHaveFocus();
		await expect(canvas.getByPlaceholderText("Search people")).toHaveValue(
			"Bo",
		);
		await expect(await canvas.findByText("Bob Smith")).toBeVisible();

		// the keyboard switches back
		await userEvent.keyboard("{Enter}");
		await expect(
			await canvas.findByRole(
				"button",
				{ name: "Tenant: North" },
				{ timeout: 3000 },
			),
		).toHaveFocus();
	},
};

/** A storage like DelayedStorage, whose reads wait for release() while held */
class HeldStorage extends DelayedStorage {
	held = false;
	private waiting: (() => void)[] = [];
	getItem(key: string): Promise<string | null> {
		if (!this.held) return super.getItem(key);
		return new Promise((resolve) => {
			this.waiting.push(() => resolve(super.getItem(key)));
		});
	}
	release() {
		this.held = false;
		this.waiting.splice(0).forEach((answer) => answer());
	}
}
const pageStorage = new HeldStorage();

/**
 * ISSUE-3496-ITEM-16: a page whose title, note and tenant switch sit inside
 * DataGridStorageManagerPersist together with its grid, as in a CRUD page.
 * The storage answers like a server, and holds its first answer here until
 * the play function has looked at the page. The page shows at once: only the
 * grid waits for its stored state, with a Loader in its place. Switching the
 * tenant mounts the grid again for the new storage keys (South's search is
 * "Bo"), while the note keeps what was typed into it.
 */
export const Issue3496Item16OnlyTheGridWaits: Story = {
	parameters: {
		a11y: {
			test: "error",
			config: {
				rules: [
					// the virtualized rows have no cells (ISSUE-3472-ITEM-11)
					{ id: "aria-required-children", enabled: false },
				],
			},
		},
	},
	beforeEach: () => {
		pageStorage.clear();
		pageStorage.held = true;
		pageStorage.data[
			DATA_GRID_STORAGE_KEY_FILTERS + "-" + JSON.stringify(tenantKeys("South"))
		] = JSON.stringify({ v: DATA_GRID_PERSIST_VERSION, search: "Bo" });
		StorageManager.configure((_id, keys) => [pageStorage, keys]);
		return () => {
			pageStorage.release();
			StorageManager.configure(DefaultGetStorageProviderCallback);
		};
	},
	render: () => {
		const [tenant, setTenant] = useState(0);
		const nextTenant = useCallback(
			() => setTenant((prev) => (prev + 1) % TENANTS.length),
			[],
		);
		const name = TENANTS[tenant];
		const storageKeys = React.useMemo(() => tenantKeys(name), [name]);
		// eslint-disable-next-line react-hooks/exhaustive-deps
		const loadData = useCallback(makeLoadData(), []);
		return (
			<DataGridStorageManagerPersist storageKeys={storageKeys}>
				<Box sx={{ display: "flex", gap: 2, alignItems: "center", mb: 2 }}>
					<Typography variant={"h6"} component={"h1"} sx={{ flexGrow: 1 }}>
						People
					</Typography>
					<TextField size={"small"} label={"Note"} />
					<Button variant={"outlined"} onClick={nextTenant}>
						Tenant: {name}
					</Button>
				</Box>
				<DataGrid
					columns={COLUMNS}
					loadData={loadData}
					searchPlaceholder={"Search people"}
				/>
			</DataGridStorageManagerPersist>
		);
	},
	play: async ({ canvas }) => {
		// the page shows while the stored state loads, a Loader stands in for
		// the grid
		await expect(canvas.getByRole("heading", { name: "People" })).toBeVisible();
		await expect(canvas.getByRole("progressbar")).toBeVisible();
		await expect(
			canvas.queryByPlaceholderText("Search people"),
		).not.toBeInTheDocument();
		const note = canvas.getByRole("textbox", { name: "Note" });
		await userEvent.type(note, "Call back");
		pageStorage.release();
		await expect(
			await canvas.findByText("Alice Müller", undefined, { timeout: 3000 }),
		).toBeVisible();

		// the grid is mounted again for South's keys, the note keeps its text
		await userEvent.click(
			canvas.getByRole("button", { name: "Tenant: North" }),
		);
		await waitFor(
			() => expect(canvas.queryByText("Alice Müller")).not.toBeInTheDocument(),
			{ timeout: 3000 },
		);
		await expect(
			await canvas.findByText("Bob Smith", undefined, { timeout: 3000 }),
		).toBeVisible();
		await expect(canvas.getByPlaceholderText("Search people")).toHaveValue(
			"Bo",
		);
		await expect(canvas.getByRole("textbox", { name: "Note" })).toBe(note);
		await expect(note).toHaveValue("Call back");
	},
};

/**
 * ISSUE-3492-ITEM-1: the parent holds the selection (shown above the grid). Tick Bob,
 * then search for "Smith": the selection stays Bob's, and the reload reports
 * no change to the parent.
 */
export const Issue3492Item1SearchKeepsControlledSelection: Story = {
	render: () => {
		const [selection, setSelection] = useState<[boolean, string[]]>([
			false,
			[],
		]);
		const onSelectionChange = useCallback(
			(invert: boolean, ids: string[]) => setSelection([invert, ids]),
			[],
		);
		// eslint-disable-next-line react-hooks/exhaustive-deps
		const loadData = useCallback(makeLoadData(), []);
		return (
			<Box
				sx={{
					height: "100%",
					display: "flex",
					flexDirection: "column",
					gap: 1,
				}}
			>
				<Box data-testid={"selection"}>{JSON.stringify(selection)}</Box>
				<Box sx={{ flexGrow: 1, minHeight: 0 }}>
					<DataGrid
						columns={COLUMNS}
						loadData={loadData}
						searchPlaceholder={"Search people"}
						selection={selection}
						onSelectionChange={onSelectionChange}
					/>
				</Box>
			</Box>
		);
	},
	play: async ({ canvas }) => {
		const selection = canvas.getByTestId("selection");
		await userEvent.click(await canvas.findByText("Bob Smith"));
		await waitFor(() => expect(selection).toHaveTextContent('[false,["2"]]'));
		await userEvent.type(canvas.getByPlaceholderText("Search people"), "Smith");
		// the reload has happened once the other people are gone
		await waitFor(
			() => expect(canvas.queryByText("Alice Müller")).not.toBeInTheDocument(),
			{ timeout: 3000 },
		);
		await expect(await canvas.findByText("Bob Smith")).toBeVisible();
		await expect(selection).toHaveTextContent('[false,["2"]]');
	},
};

/** The header content of a column (`column-header-<field>`) */
const headerOf = (root: HTMLElement, field: string) =>
	root.querySelector<HTMLElement>(`[class~="column-header-${field}"]`)!;

/** The scrolling pane: the grid's one tab stop */
const scrollingPane = (root: HTMLElement) =>
	Array.from(root.querySelectorAll<HTMLElement>('[role="grid"]')).find(
		(grid) => grid.tabIndex === 0,
	)!;

const LONG_VALUE = "A very long value that needs quite a lot of room to show";
const AUTO_FIT_COLUMNS: IDataGridColumnDef[] = [
	{
		field: "value",
		headerName: "Value",
		type: "string",
		width: [0, 2000, 150],
	},
	{
		field: "short",
		headerName: "A rather long column header text",
		type: "string",
		width: [0, 2000, 400],
	},
];
const loadAutoFitRows = (): DataGridData => ({
	rowsTotal: 3,
	rows: ["1", "2", "3"].map((id) => ({
		id,
		value: id === "1" ? LONG_VALUE : `Value ${id}`,
		short: `x${id}`,
	})),
});
const AUTO_FIT_CLASSES = {
	columnHeaderResizer: "story-resizer",
	columnHeaderLabel: "story-header-label",
};
/** The width of a column's header cell, in px */
const columnWidth = (root: HTMLElement, field: string) =>
	parseFloat(
		headerOf(root, field).closest<HTMLElement>(".CcDataGrid-headerCell")!.style
			.width,
	);

/**
 * ISSUE-3493-ITEM-4: the columns fill the grid exactly, so nothing scrolls
 * sideways: the empty filler column at the end is left with 0px, and it takes
 * 0px, without the padding and border of a data cell
 */
export const Issue3493Item4ColumnsThatFitDoNotScrollSideways: Story = {
	args: { columns: COLUMNS, loadData: makeLoadData() },
	play: async ({ canvas, canvasElement }) => {
		await expect(await canvas.findByText("Alice Müller")).toBeVisible();
		const pane = scrollingPane(canvasElement);
		const columnsWidth = () =>
			COLUMNS.reduce(
				(sum, column) => sum + columnWidth(canvasElement, column.field),
				0,
			);
		// the first render has shared out the free width: the columns fill the
		// scrolling pane, and the filler is left with 0px
		await waitFor(() =>
			expect(Math.abs(columnsWidth() - pane.clientWidth)).toBeLessThan(1),
		);
		await expect(pane.scrollWidth - pane.clientWidth).toBe(0);
	},
};

/**
 * Waits for the first render's share-out of the free width: the columns (COLUMNS)
 * fill the scrolling pane, and the filler is left with 0px
 */
const columnsFill = (root: HTMLElement, pane: HTMLElement) =>
	waitFor(() =>
		expect(
			Math.abs(
				COLUMNS.reduce(
					(sum, column) => sum + columnWidth(root, column.field),
					0,
				) - pane.clientWidth,
			),
		).toBeLessThan(1),
	);

/** The classes of the stories that drag a resize handle */
const RESIZE_CLASSES = { columnHeaderResizer: "story-resizer" };

/**
 * ISSUE-3493-ITEM-4: a column narrowed by 10px leaves a 10px filler at the end
 * of the rows, narrower than a cell's padding. The rows still end at the
 * grid's edge, and so does the header.
 */
export const Issue3493Item4NarrowedColumnDoesNotScrollSideways: Story = {
	args: {
		columns: COLUMNS,
		loadData: makeLoadData(),
		classes: RESIZE_CLASSES,
	},
	play: async ({ canvas, canvasElement }) => {
		await expect(await canvas.findByText("Alice Müller")).toBeVisible();
		const pane = scrollingPane(canvasElement);
		const header = headerOf(canvasElement, "role").closest<HTMLElement>(
			'[role="grid"]',
		)!;
		await columnsFill(canvasElement, pane);
		const before = columnWidth(canvasElement, "role");
		const resizer = headerOf(canvasElement, "role").querySelector<HTMLElement>(
			".story-resizer",
		)!;
		const { left, top } = resizer.getBoundingClientRect();
		await userEvent.pointer([
			{
				keys: "[MouseLeft>]",
				target: resizer,
				coords: { clientX: left, clientY: top },
			},
			{ coords: { clientX: left - 10, clientY: top } },
			{ keys: "[/MouseLeft]" },
		]);
		await waitFor(() =>
			expect(columnWidth(canvasElement, "role")).toBe(before - 10),
		);
		await expect(pane.scrollWidth - pane.clientWidth).toBe(0);
		await expect(header.scrollWidth - header.clientWidth).toBe(0);
	},
};

/**
 * ISSUE-3493-ITEM-4: without rows the header is the grid's scrolling pane; its
 * columns fill it, so it doesn't scroll sideways either
 */
export const Issue3493Item4EmptyGridDoesNotScrollSideways: Story = {
	args: { columns: COLUMNS, loadData: makeLoadData([]) },
	play: async ({ canvas, canvasElement }) => {
		await expect(
			await canvas.findByText("The list does not contain any data."),
		).toBeVisible();
		const pane = scrollingPane(canvasElement);
		await expect(pane).toContainElement(headerOf(canvasElement, "role"));
		await columnsFill(canvasElement, pane);
		await expect(pane.scrollWidth - pane.clientWidth).toBe(0);
	},
};

/** A theme that pads the data and header cells and gives them side borders */
const PADDED_CELLS_THEME = createTheme({
	components: {
		CcDataGrid: {
			styleOverrides: {
				cell: {
					"&.CcDataGrid-dataCell": {
						padding: 8,
						borderWidth: "0 2px 1px 2px",
					},
					"&.CcDataGrid-headerCell": {
						padding: "0 8px",
						borderWidth: "0 2px",
					},
				},
			},
		},
	},
});
const withPaddedCells = (Story: React.ComponentType) => (
	<ThemeProvider theme={PADDED_CELLS_THEME}>
		<Story />
	</ThemeProvider>
);

/**
 * ISSUE-3493-ITEM-4: a theme's padding and side borders of the data and header
 * cells don't widen the filler: columns that fill the grid still don't scroll
 * it sideways, and the header ends where the rows do
 */
export const Issue3493Item4ThemedCellsDoNotWidenTheFiller: Story = {
	args: { columns: COLUMNS, loadData: makeLoadData() },
	decorators: [withPaddedCells],
	play: async ({ canvas, canvasElement }) => {
		await expect(await canvas.findByText("Alice Müller")).toBeVisible();
		const pane = scrollingPane(canvasElement);
		const header = headerOf(canvasElement, "role").closest<HTMLElement>(
			'[role="grid"]',
		)!;
		await columnsFill(canvasElement, pane);
		await expect(pane.scrollWidth - pane.clientWidth).toBe(0);
		await expect(header.scrollWidth - header.clientWidth).toBe(0);
	},
};

/** 14 columns, far wider than a 900px grid: it scrolls them sideways */
const FOURTEEN_COLUMNS: IDataGridColumnDef[] = Array.from(
	{ length: 14 },
	(_, index) => ({
		field: `column${index + 1}`,
		headerName: `Column ${index + 1}`,
		type: "string",
	}),
);
/** 20 rows, more than the grid shows at once: it scrolls them too */
const loadFourteenColumnRows = ({
	page,
	rows,
}: IDataGridLoadDataParameters): DataGridData => ({
	rowsTotal: 20,
	rows: Array.from({ length: 20 }, (_, row) => ({
		id: `${row + 1}`,
		...Object.fromEntries(
			FOURTEEN_COLUMNS.map((column, index) => [
				column.field,
				`Row ${row + 1}, column ${index + 1}`,
			]),
		),
	})).slice((page - 1) * rows, page * rows),
});
const FOURTEEN_COLUMNS_ARGS = {
	columns: FOURTEEN_COLUMNS,
	loadData: loadFourteenColumnRows,
	// names the search field, so axe checks the grid without its finding there
	searchPlaceholder: "Search rows",
};
/** A 900px wide grid */
const withNarrowGrid = (Story: React.ComponentType) => (
	<Box sx={{ width: 900, height: "100%" }}>
		<Story />
	</Box>
);
/** The page zoomed to 125%, where a 1px border takes 0.8px */
const withZoom = (Story: React.ComponentType) => (
	<Box sx={{ zoom: 1.25, height: "80%" }}>
		<Story />
	</Box>
);

/**
 * ISSUE-3493-ITEM-30: the header and the rows have the same scroll range, so
 * scrolled fully right, the header follows the rows to their end, and the last
 * column's header sits over its cells
 */
const headerScrollsAsFarAsTheRows: Story["play"] = async ({
	canvas,
	canvasElement,
}) => {
	await expect(await canvas.findByText("Row 1, column 1")).toBeVisible();
	const pane = scrollingPane(canvasElement);
	const header = headerOf(canvasElement, "column1").closest<HTMLElement>(
		'[role="grid"]',
	)!;
	await expect(pane.scrollWidth).toBeGreaterThan(pane.clientWidth);

	// scrolled fully right. The empty filler cell after the last column counts
	// towards the end only once it is rendered, in the rows and in the header,
	// so the pane scrolls there a second time
	const lastRenderedCell = (grid: HTMLElement) =>
		grid.querySelector('[role="row"]')!.lastElementChild!;
	pane.scrollTo({ left: pane.scrollWidth });
	await waitFor(() => expect(lastRenderedCell(pane)).toBeEmptyDOMElement());
	await waitFor(() => expect(lastRenderedCell(header)).toBeEmptyDOMElement());
	pane.scrollTo({ left: pane.scrollWidth });
	await waitFor(() => expect(header.scrollLeft).toBe(pane.scrollLeft));
	// the header has the rows' viewport and content width
	await expect(header.clientWidth).toBe(pane.clientWidth);
	await expect(header.scrollWidth).toBe(pane.scrollWidth);
	// the last column's header ends where its cells do
	const lastHeader = headerOf(canvasElement, "column14").closest<HTMLElement>(
		".CcDataGrid-headerCell",
	)!;
	const lastCell = canvas
		.getByText("Row 1, column 14")
		.closest<HTMLElement>(".CcDataGrid-dataCell")!;
	await expect(lastHeader.getBoundingClientRect().right).toBe(
		lastCell.getBoundingClientRect().right,
	);
};

export const Issue3493Item30HeaderScrollsAsFarAsTheRows: Story = {
	args: FOURTEEN_COLUMNS_ARGS,
	decorators: [withNarrowGrid],
	parameters: { a11y: { test: "error" } },
	play: headerScrollsAsFarAsTheRows,
};

/** ISSUE-3493-ITEM-30: the same at a zoom of 125% */
export const Issue3493Item30HeaderScrollsAsFarAsTheRowsZoomed: Story = {
	args: FOURTEEN_COLUMNS_ARGS,
	decorators: [withNarrowGrid, withZoom],
	parameters: { a11y: { test: "error" } },
	play: headerScrollsAsFarAsTheRows,
};

/**
 * ISSUE-3493-ITEM-5: a double click on a resize handle fits the column to its
 * header and its widest value. "A rather long column header text" (values
 * "x1"…) keeps room for its header, and the long value shows in full, without
 * an ellipsis.
 */
export const Issue3493Item5AutoFitFitsHeaderAndValues: Story = {
	args: {
		columns: AUTO_FIT_COLUMNS,
		loadData: loadAutoFitRows,
		classes: AUTO_FIT_CLASSES,
	},
	play: async ({ canvas, canvasElement }) => {
		const cell = (await canvas.findByText(LONG_VALUE)).closest<HTMLElement>(
			".CcDataGrid-dataCell",
		)!;
		const fit = async (field: string, before: number) => {
			await userEvent.dblClick(
				headerOf(canvasElement, field).querySelector(".story-resizer")!,
			);
			await waitFor(() =>
				expect(columnWidth(canvasElement, field)).not.toBe(before),
			);
		};
		await fit("short", 400);
		// the label's text, which cuts itself off with an ellipsis
		const label = within(headerOf(canvasElement, "short")).getByText(
			"A rather long column header text",
		);
		await expect(
			label.scrollWidth,
			"the fitted header is cut off",
		).toBeLessThanOrEqual(label.clientWidth);
		await fit("value", 150);
		await expect(
			cell.scrollWidth,
			"the fitted value is cut off",
		).toBeLessThanOrEqual(cell.clientWidth);
	},
};

/**
 * ISSUE-3493-ITEM-5: the fit makes room for the whole header of a sorted,
 * filterable column: its label, sort arrow, sort priority and filter button
 */
export const Issue3493Item5AutoFitFitsSortedFilterableHeader: Story = {
	args: {
		columns: AUTO_FIT_COLUMNS.map((column) =>
			column.field === "short"
				? { ...column, sortable: true, filterable: true }
				: column,
		),
		loadData: loadAutoFitRows,
		classes: AUTO_FIT_CLASSES,
		defaultSort: [{ field: "short", direction: 1 }],
	},
	play: async ({ canvas, canvasElement }) => {
		await canvas.findByText(LONG_VALUE);
		const header = headerOf(canvasElement, "short");
		await expect(within(header).getByText("1")).toBeVisible();
		await userEvent.dblClick(header.querySelector(".story-resizer")!);
		await waitFor(() =>
			expect(columnWidth(canvasElement, "short")).not.toBe(400),
		);
		// the label is the one part of the header that gives way to the others
		const label = within(header).getByRole("button", {
			name: "A rather long column header text",
		});
		await expect(
			label.scrollWidth,
			"the fitted header is cut off",
		).toBeLessThanOrEqual(label.clientWidth);
	},
};

/**
 * ISSUE-3493-ITEM-13: every row checkbox is named after its row ("Select Alice Müller"),
 * so a screen reader user can tell which row it selects. axe's label rule runs on
 * the row checkboxes as an error (the play only waits for them).
 */
export const Issue3493Item13RowCheckboxesAreNamed: Story = {
	args: {
		columns: COLUMNS,
		loadData: makeLoadData(),
		classes: { selectCheckbox: "story-row-checkbox" },
	},
	parameters: {
		a11y: {
			test: "error",
			context: { include: [".story-row-checkbox"] },
			options: { runOnly: { type: "rule", values: ["label"] } },
		},
	},
	play: async ({ canvas, canvasElement }) => {
		await expect(await canvas.findByText("Alice Müller")).toBeVisible();
		await expect(
			canvasElement.querySelectorAll(".story-row-checkbox input"),
		).toHaveLength(PEOPLE.length);
	},
};

/**
 * ISSUE-3493-ITEM-17: search for "zzz", then press Enter on "Clear filters" in the
 * empty grid. The button goes with the filters it clears, so focus moves to the
 * (now empty) search field first, and stays there while the rows come back.
 */
export const Issue3493Item17ClearFiltersFocusesSearch: Story = {
	args: {
		columns: COLUMNS,
		loadData: makeLoadData(),
		searchPlaceholder: "Search people",
	},
	play: async ({ canvas }) => {
		await expect(await canvas.findByText("Alice Müller")).toBeVisible();
		const search = canvas.getByPlaceholderText("Search people");
		await userEvent.type(search, "zzz");
		const clear = await canvas.findByRole(
			"button",
			{ name: "Clear filters" },
			{ timeout: 3000 },
		);
		clear.focus();
		await userEvent.keyboard("{Enter}");
		await expect(search).toHaveFocus();
		await expect(search).toHaveValue("");
		await expect(
			await canvas.findByText("Alice Müller", {}, { timeout: 3000 }),
		).toBeVisible();
		await expect(search).toHaveFocus();
	},
};

/**
 * The same on a phone, where the search box is a button that opens the field
 * in a popover: focus moves to that button
 */
export const Issue3493Item17ClearFiltersFocusesSearchOnPhone: Story = {
	args: {
		columns: COLUMNS,
		loadData: makeLoadData(),
	},
	globals: { viewport: { value: "mobile1", isRotated: false } },
	play: async ({ canvas, canvasElement }) => {
		await canvas.findByText("Alice Müller");
		const searchButton = canvas.getByRole("button", { name: "Search" });
		await userEvent.click(searchButton);
		// the popover's field is portaled out of the canvas and takes focus
		const field = await within(canvasElement.ownerDocument.body).findByRole(
			"textbox",
		);
		await waitFor(() => expect(field).toHaveFocus());
		await userEvent.keyboard("zzz");
		await userEvent.keyboard("{Escape}");
		const clear = await canvas.findByRole(
			"button",
			{ name: "Clear filters" },
			{ timeout: 3000 },
		);
		clear.focus();
		await userEvent.keyboard("{Enter}");
		await expect(searchButton).toHaveFocus();
		await canvas.findByText("Alice Müller", {}, { timeout: 3000 });
		await expect(searchButton).toHaveFocus();
	},
};

const COLUMNS_LONG_HEADERS: IDataGridColumnDef[] = [
	...COLUMNS,
	{
		field: "notes",
		headerName: "Notes about the person in detail",
		type: "string",
		sortable: true,
		width: [120, 120],
	},
	{
		field: "remarks",
		headerName: "Remarks of the team lead",
		type: "string",
		width: [120, 120],
	},
];

/**
 * ISSUE-3493-ITEM-14: every sortable header has a sort button named with the
 * header's full text. Tab reaches it, Enter sorts, Shift+Enter adds a sort as
 * Shift+click does, and Space steps the sort once. Focus on a cut-off header,
 * sortable or not, shows its full text in the tooltip.
 */
export const Issue3493Item14HeaderSortsByKeyboard: Story = {
	args: {
		columns: COLUMNS_LONG_HEADERS,
		loadData: fn(makeLoadData()),
		// names the search field, so axe checks the grid without its finding there
		searchPlaceholder: "Search people",
	},
	parameters: { a11y: { test: "error" } },
	play: async ({ args, canvas, canvasElement }) => {
		const loadData = mocked(args.loadData);
		const body = within(canvasElement.ownerDocument.body);
		const lastSort = () => loadData.mock.calls.at(-1)?.[0].sort;
		await expect(await canvas.findByText("Alice Müller")).toBeVisible();

		const name = canvas.getByRole("button", { name: "Name" });
		const age = canvas.getByRole("button", { name: "Age" });
		// Tab from the Name header's filter button reaches the Age header
		canvas.getAllByRole("button", { name: "Filter" })[0].focus();
		await userEvent.tab();
		await expect(age).toHaveFocus();

		// Enter sorts by age, ascending; focus stays while the rows reload
		await userEvent.keyboard("{Enter}");
		await waitFor(() =>
			expect(lastSort()).toEqual([{ field: "age", direction: 1 }]),
		);
		await waitFor(() =>
			expect(
				canvas.getAllByText(/^(Alice Müller|Dave Brown)$/)[0],
			).toHaveTextContent("Dave Brown"),
		);
		await expect(age).toHaveFocus();

		// Shift+Enter on Name adds a second sort, as Shift+click does
		name.focus();
		await userEvent.keyboard("{Shift>}{Enter}{/Shift}");
		await waitFor(() =>
			expect(lastSort()).toEqual([
				{ field: "age", direction: 1 },
				{ field: "name", direction: 1 },
			]),
		);

		// Space steps Name's sort once: ascending to descending, not past it
		await userEvent.keyboard(" ");
		await waitFor(() =>
			expect(lastSort()).toEqual([
				{ field: "age", direction: 1 },
				{ field: "name", direction: -1 },
			]),
		);
		await expect(name).toHaveFocus();

		// a cut-off sortable header: its button has the full text as its name,
		// and focus shows the full text in the tooltip
		const notes = canvas.getByRole("button", {
			name: "Notes about the person in detail",
		});
		await expect(notes.scrollWidth).toBeGreaterThan(notes.clientWidth);
		notes.focus();
		await expect(
			await body.findByRole(
				"tooltip",
				{ name: "Notes about the person in detail" },
				{ timeout: 3000 },
			),
		).toBeVisible();

		// a cut-off header that does not sort: Tab reaches its label, and focus
		// shows the full text too
		await userEvent.tab();
		const remarks = canvasElement.ownerDocument.activeElement as HTMLElement;
		await expect(remarks.closest(".CcDataGrid-headerCell")).not.toBeNull();
		await expect(remarks).toHaveTextContent(/^Remarks of the team lead$/);
		await expect(remarks.scrollWidth).toBeGreaterThan(remarks.clientWidth);
		await expect(
			await body.findByRole(
				"tooltip",
				{ name: "Remarks of the team lead" },
				{ timeout: 3000 },
			),
		).toBeVisible();
	},
};

const stopPropagation = (evt: React.SyntheticEvent) => evt.stopPropagation();

/**
 * A control in a cell that opens a menu of the row's files, as a files cell's
 * count does. Neither its clicks nor the menu's reach the cell, which would
 * select the row.
 */
const FilesMenuButton = () => {
	const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
	const openMenu = useCallback((evt: React.MouseEvent<HTMLElement>) => {
		evt.stopPropagation();
		setAnchorEl(evt.currentTarget);
	}, []);
	const closeMenu = useCallback(() => setAnchorEl(null), []);
	return (
		<>
			<Button
				size={"small"}
				aria-haspopup={"menu"}
				aria-expanded={anchorEl != null}
				onClick={openMenu}
				onDoubleClick={stopPropagation}
			>
				Files
			</Button>
			<Menu
				anchorEl={anchorEl}
				open={anchorEl != null}
				onClose={closeMenu}
				onClick={stopPropagation}
				onDoubleClick={stopPropagation}
			>
				<MenuItem onClick={closeMenu}>contract.pdf</MenuItem>
				<MenuItem onClick={closeMenu}>annex.pdf</MenuItem>
			</Menu>
		</>
	);
};

const FILES_COLUMNS: IDataGridColumnDef[] = [
	COLUMNS[0],
	{ field: "files", headerName: "Files", type: "string" },
];
const loadFilesRows = (): DataGridData => ({
	rowsTotal: 5,
	rows: PEOPLE.slice(0, 5).map((person) => ({
		id: person.id,
		name: person.name,
		files: <FilesMenuButton />,
	})),
});

/**
 * ISSUE-3493-ITEM-29: with the mouse resting off the rows, Enter on a cell's
 * button opens its menu under the mouse. The rows are drawn as the mouse is
 * over none of them: the menu's row is not drawn as hovered, neither while the
 * menu is open nor after Escape.
 */
export const Issue3493Item29MenuByKeyboardLeavesNoRowHovered: Story = {
	args: {
		columns: FILES_COLUMNS,
		loadData: loadFilesRows,
		// names the search field, so axe checks the grid without its finding there
		searchPlaceholder: "Search people",
	},
	parameters: { a11y: { test: "error" } },
	play: async ({ canvas, canvasElement }) => {
		const page = canvasElement.ownerDocument;
		await expect(await canvas.findByText("Bob Smith")).toBeVisible();
		/** the cells drawn as hovered (or selected) */
		const markedCells = () =>
			canvasElement.querySelectorAll(".CcDataGrid-dataCellSelected");
		// an element appearing under the resting mouse, as Chromium reports it:
		// a move of the mouse from the element under it onto the new one
		const moveMouse = async (from: Element, to: Element) => {
			await fireEvent.mouseOut(from, { relatedTarget: to });
			await fireEvent.mouseOver(to, { relatedTarget: from });
		};

		// the mouse rests on the footer, off the rows
		const footer = canvas.getByText("Total: 5");
		await fireEvent.mouseOver(footer);
		const button = canvas.getAllByRole("button", { name: "Files" })[1];
		button.focus();
		await userEvent.keyboard("{Enter}");
		const menu = await within(page.body).findByRole("menu");
		const backdrop = menu
			.closest(".MuiModal-root")!
			.querySelector(".MuiBackdrop-root")!;
		await moveMouse(footer, backdrop);
		await expect(markedCells(), "while the menu is open").toHaveLength(0);

		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(backdrop).not.toBeInTheDocument());
		// the backdrop is gone: Chromium reports the footer under the mouse again
		await fireEvent.mouseOver(footer, { relatedTarget: page.body });
		await expect(markedCells(), "after Escape").toHaveLength(0);
	},
};
