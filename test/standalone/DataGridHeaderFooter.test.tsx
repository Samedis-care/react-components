import React from "react";
import {
	afterEach,
	beforeAll,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from "vitest";
import {
	act,
	cleanup,
	fireEvent,
	isInaccessible,
	render,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import { createTheme, gridClasses, ThemeProvider } from "@mui/material";
import { Refresh, Tune } from "@mui/icons-material";
import type { SvgIconComponent } from "@mui/icons-material";
import { computeAccessibleName } from "dom-accessibility-api";
import ccI18n from "../../src/i18n";
import DataGrid, {
	DataGridCustomDataActionButton,
	DataGridData,
	DataGridProps,
	DataGridRowData,
	IDataGridColumnDef,
	IDataGridColumnsState,
	IDataGridLoadDataParameters,
	IDataGridState,
	useDataGridColumnState,
	useDataGridColumnsWidthState,
	useDataGridState,
} from "../../src/standalone/DataGrid/DataGrid";
import { dataGridGetQuery } from "../../src/standalone/DataGrid/CallbackUtil";
import type { IDataGridFilterBarProps } from "../../src/standalone/DataGrid/Header/FilterBar";
import type { IDataGridExporter } from "../../src/standalone/DataGrid/Header";
import userEvent from "@testing-library/user-event";

// The header, the footer and the column settings: what the user sees around
// the rows. MultiGrid reports the rendered rows as state.pages on every
// render; without it the tests own the paging (as in DataGridCore.test.tsx).
vi.mock("../../src/standalone/Virtualized/MultiGrid", () => ({
	default: () => null,
}));

// matchMedia stub: evaluates (min-width:Npx)/(max-width:Npx) against a fake
// viewport width and notifies MUI's useMediaQuery subscriptions on resizeTo()
let viewportWidth = 1200;

const mediaListeners = new Set<() => void>();

const evaluateQuery = (query: string) => {
	const max = /max-width:\s*([\d.]+)px/.exec(query);
	const min = /min-width:\s*([\d.]+)px/.exec(query);
	if (!max && !min) return false;
	return (
		(!max || viewportWidth <= parseFloat(max[1])) &&
		(!min || viewportWidth >= parseFloat(min[1]))
	);
};

/** md and up: 1200, sm: 700, xs (a phone): 320 */
const stubViewport = (width: number) => {
	viewportWidth = width;
};

const resizeTo = (width: number) =>
	act(() => {
		viewportWidth = width;
		mediaListeners.forEach((cb) => cb());
	});

beforeAll(async () => {
	await ccI18n.changeLanguage("en");
	Object.defineProperty(window, "matchMedia", {
		configurable: true,
		value: (query: string) =>
			({
				get matches() {
					return evaluateQuery(query);
				},
				media: query,
				onchange: null,
				addListener: (cb: () => void) => mediaListeners.add(cb),
				removeListener: (cb: () => void) => mediaListeners.delete(cb),
				addEventListener: (_type: string, cb: () => void) =>
					mediaListeners.add(cb),
				removeEventListener: (_type: string, cb: () => void) =>
					mediaListeners.delete(cb),
				dispatchEvent: () => false,
			}) as unknown as MediaQueryList,
	});
	window.ResizeObserver ??= class {
		observe() {}
		unobserve() {}
		disconnect() {}
	} as never;
});

beforeEach(() => {
	stubViewport(1200);
});

afterEach(async () => {
	cleanup();
	vi.useRealTimers();
	vi.restoreAllMocks();
	probe = null;
	mediaListeners.clear();
	if (ccI18n.language !== "en") await ccI18n.changeLanguage("en");
});

const theme = createTheme();

const COLUMNS: IDataGridColumnDef[] = [
	{
		field: "name",
		headerName: "Name",
		type: "string",
		filterable: true,
		sortable: true,
	},
	{
		field: "role",
		headerName: "Role",
		type: "string",
		filterable: true,
		sortable: true,
	},
];

const ROWS: DataGridRowData[] = [
	{ id: "1", name: "Alice", role: "admin" },
	{ id: "2", name: "Bob", role: "user" },
];

const ok = (): DataGridData => ({ rowsTotal: 2, rows: ROWS });
const loadSpy = (impl: (p: IDataGridLoadDataParameters) => DataGridData = ok) =>
	vi.fn<(p: IDataGridLoadDataParameters) => DataGridData>(impl);
const NAME_FILTER = { type: "contains" as const, value1: "b", value2: "" };

type Probe = {
	state: IDataGridState;
	setState: React.Dispatch<React.SetStateAction<IDataGridState>>;
	columnState: IDataGridColumnsState;
	setColumnState: React.Dispatch<React.SetStateAction<IDataGridColumnsState>>;
	widths: Record<string, number>;
	setWidths: React.Dispatch<React.SetStateAction<Record<string, number>>>;
};

let probe: Probe | null = null;

/**
 * A filter bar renders inside all of the grid's providers, so it can read and
 * drive the grid's state through the exported hooks, as app filter bars do
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const ProbeBar = React.memo(function ProbeBar(_p: IDataGridFilterBarProps) {
	const [state, setState] = useDataGridState();
	const [columnState, setColumnState] = useDataGridColumnState();
	const [widths, setWidths] = useDataGridColumnsWidthState();
	probe = { state, setState, columnState, setColumnState, widths, setWidths };
	return null;
});

/**
 * The grid with the probe as its filter bar (pass filterBar: undefined to
 * leave it out). The header, its search and the footer get test classes.
 */
const Grid = ({ classes, ...props }: Partial<DataGridProps>) => (
	<ThemeProvider theme={theme}>
		<DataGrid
			columns={COLUMNS}
			loadData={ok}
			filterBar={ProbeBar}
			// the bar has no width in jsdom: 0 keeps it in the header
			enableFilterDialogWidth={0}
			classes={{
				header: "test-header",
				search: "test-search",
				footer: "test-footer",
				...classes,
			}}
			{...props}
		/>
	</ThemeProvider>
);

/** no load running or queued */
const idle = () => waitFor(() => expect(probe?.state.refreshData).toBe(0));
/** past the 500ms debounce of the reload after a query change */
const passDebounce = () => act(() => void vi.advanceTimersByTime(700));

const deferred = <T,>() => {
	let resolve!: (v: T) => void;
	let reject!: (e: unknown) => void;
	const promise = new Promise<T>((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
};

const select = (selectedRows: string[], selectAll = false) =>
	act(() =>
		probe!.setState((p) => ({
			...p,
			selectAll,
			selectedRows,
			selectionUpdatedByProps: false,
		})),
	);

describe("footer actions", () => {
	it("[ISSUE-3495-ITEM-4] Delete keeps the selection when onDelete returns or resolves false, as nothing was deleted", async () => {
		let pending = deferred<boolean | void>();
		const onDelete = vi.fn<NonNullable<DataGridProps["onDelete"]>>(
			() => pending.promise,
		);
		render(<Grid onDelete={onDelete} />);
		await idle();
		select(["1", "2"]);
		const del = screen.getByRole("button", { name: "Delete" });
		/** clicks Delete, then lets onDelete resolve with the value */
		const deleteAndResolve = async (value: boolean | void) => {
			pending = deferred<boolean | void>();
			fireEvent.click(del);
			await act(async () => {
				pending.resolve(value);
				// the footer awaited the promise first, so it has handled it by now
				await pending.promise;
			});
		};

		await deleteAndResolve(false);
		expect(onDelete).toHaveBeenCalledTimes(1);
		expect(probe!.state.selectedRows, "resolved false").toEqual(["1", "2"]);
		expect(del).toBeEnabled();

		onDelete.mockReturnValueOnce(false);
		await act(async () => {
			fireEvent.click(del);
			await Promise.resolve();
		});
		expect(onDelete).toHaveBeenCalledTimes(2);
		expect(probe!.state.selectedRows, "returned false").toEqual(["1", "2"]);

		// anything else is a delete that ran: the selection is cleared
		await deleteAndResolve(undefined);
		expect(onDelete).toHaveBeenCalledTimes(3);
		expect(probe!.state.selectedRows).toEqual([]);
		// unavailable, but still focusable since ISSUE-3495-ITEM-16
		expect(del).toHaveAttribute("aria-disabled", "true");
	});
	it("[ISSUE-3495-ITEM-24] a page load does not re-render the action bar, and a custom button still gets the rows loaded meanwhile", async () => {
		const people: DataGridRowData[] = [
			...ROWS,
			{ id: "3", name: "Carol", role: "user" },
			{ id: "4", name: "Dave", role: "admin" },
		];
		const loadData: DataGridProps["loadData"] = ({ page, rows }) => ({
			rowsTotal: people.length,
			rows: people.slice((page - 1) * rows, page * rows),
		});
		// the action bar asks on every render
		const isDisabled = vi.fn(() => false);
		const onClick = vi.fn();
		render(
			<Grid
				rowsPerPage={2}
				loadData={loadData}
				customDataActionButtons={[
					{ icon: <Tune />, label: "Archive", isDisabled, onClick },
				]}
			/>,
		);
		await idle();
		select(["1", "3"]);
		isDisabled.mockClear();
		// the user scrolls down to the second page
		act(() => probe!.setState((p) => ({ ...p, pages: [0, 1] })));
		await waitFor(() => expect(Object.keys(probe!.state.rows)).toHaveLength(4));
		await idle();
		expect(isDisabled).not.toHaveBeenCalled();
		fireEvent.click(screen.getByRole("button", { name: "Archive" }));
		expect(onClick).toHaveBeenCalledExactlyOnceWith(
			false,
			["1", "3"],
			expect.objectContaining({ count: 2, rows: [people[0], people[2]] }),
		);
	});
	it("[ISSUE-3506-ITEM-15] Delete passes onDelete the number of rows it removes and the selected rows the grid has loaded with their labels", async () => {
		const onDelete = vi.fn<NonNullable<DataGridProps["onDelete"]>>();
		// 5 rows match, 2 of them are loaded (MultiGrid is mocked)
		const loadData = () => ({ rowsTotal: 5, rows: ROWS });
		render(
			<Grid
				loadData={loadData}
				rowsPerPage={2}
				enableSelectAll
				enableDeleteAll
				onDelete={onDelete}
			/>,
		);
		await idle();
		const del = screen.getByRole("button", { name: "Delete" });

		select(["2"]);
		fireEvent.click(del);
		const filter = onDelete.mock.calls[0][2];
		expect(onDelete).toHaveBeenLastCalledWith(false, ["2"], filter, {
			filter,
			count: 1,
			rows: [ROWS[1]],
			// the text of the first shown column, as the row's checkbox is named
			rowLabels: ["Bob"],
		});

		// select all, Alice unticked again: the 4 others, Bob of them loaded
		select(["1"], true);
		fireEvent.click(del);
		expect(onDelete).toHaveBeenLastCalledWith(
			true,
			["1"],
			expect.anything(),
			expect.objectContaining({
				count: 4,
				rows: [ROWS[1]],
				rowLabels: ["Bob"],
			}),
		);
	});

	it("[ISSUE-3506-ITEM-15] the rows' labels are those of getRowLabel, else the text of the first column shown, also for a custom button", async () => {
		const onDelete = vi.fn<NonNullable<DataGridProps["onDelete"]>>();
		const onClick = vi.fn();
		const archive: DataGridCustomDataActionButton[] = [
			{ icon: <Tune />, label: "Archive", isDisabled: () => false, onClick },
		];
		const { rerender } = render(
			<Grid onDelete={onDelete} customDataActionButtons={archive} />,
		);
		await idle();
		select(["1", "2"]);
		// the user hides the Name column
		act(() => probe!.setState((p) => ({ ...p, columnHidden: { name: true } })));
		fireEvent.click(screen.getByRole("button", { name: "Delete" }));
		expect(onDelete.mock.lastCall?.[3].rowLabels).toEqual(["admin", "user"]);
		fireEvent.click(screen.getByRole("button", { name: "Archive" }));
		expect(onClick).toHaveBeenLastCalledWith(
			false,
			["1", "2"],
			expect.objectContaining({ rowLabels: ["admin", "user"] }),
		);

		rerender(
			<Grid
				onDelete={onDelete}
				customDataActionButtons={archive}
				getRowLabel={(row) => `${row.name as string} (${row.role as string})`}
			/>,
		);
		fireEvent.click(screen.getByRole("button", { name: "Delete" }));
		expect(onDelete.mock.lastCall?.[3].rowLabels).toEqual([
			"Alice (admin)",
			"Bob (user)",
		]);
	});

	it("[ISSUE-3495-ITEM-32] a custom action re-renders only when the count it is asked about changes, and a click hands it the latest selection", async () => {
		// the action is asked on every render of its button
		const isDisabled = vi.fn((numSelected: 0 | 1 | 2) => numSelected === 0);
		const onClick = vi.fn();
		const actions: DataGridCustomDataActionButton[] = [
			{ icon: <Tune />, label: "Archive", isDisabled, onClick },
		];
		const { rerender } = render(<Grid customDataActionButtons={actions} />);
		await idle();
		select(["1", "2"]);
		expect(isDisabled).toHaveBeenLastCalledWith(2);
		isDisabled.mockClear();

		// still several rows, and a change of the bar that is not the action's:
		// nothing for the action to show anew
		select(["1", "2", "3"]);
		rerender(<Grid customDataActionButtons={actions} deleting />);
		expect(isDisabled).not.toHaveBeenCalled();

		fireEvent.click(screen.getByRole("button", { name: "Archive" }));
		expect(onClick).toHaveBeenCalledExactlyOnceWith(
			false,
			["1", "2", "3"],
			expect.objectContaining({ count: 3, rows: ROWS }),
		);
	});

	it("[ISSUE-3495-ITEM-32] a custom action that did not re-render for a new selection or a hidden column gets the details of the latest selection, with its rows' labels", async () => {
		const isDisabled = vi.fn(() => false);
		const onClick = vi.fn<DataGridCustomDataActionButton["onClick"]>();
		render(
			<Grid
				customDataActionButtons={[
					{ icon: <Tune />, label: "Archive", isDisabled, onClick },
				]}
			/>,
		);
		await idle();
		// two rows, of them only Alice loaded
		select(["1", "3"]);
		isDisabled.mockClear();

		// still two rows, now Bob loaded, and the user hides the Name column:
		// nothing for the action to show anew
		select(["2", "3"]);
		act(() => probe!.setState((p) => ({ ...p, columnHidden: { name: true } })));
		expect(isDisabled).not.toHaveBeenCalled();

		fireEvent.click(screen.getByRole("button", { name: "Archive" }));
		expect(onClick).toHaveBeenCalledExactlyOnceWith(false, ["2", "3"], {
			filter: { quickFilter: "", fieldFilter: {}, additionalFilters: {} },
			count: 2,
			rows: [ROWS[1]],
			// the text of the first column shown, Role
			rowLabels: ["user"],
		});
	});

	it("[ISSUE-3506-ITEM-11] while deleting, Delete keeps focus but is unavailable and shows its progress, and the footer's actions are busy", async () => {
		const onDelete = vi.fn();
		const { rerender } = render(<Grid onDelete={onDelete} deleting />);
		await idle();
		select(["1"]);
		const del = screen.getByRole("button", { name: "Delete" });
		del.focus();
		expect(del).toHaveAttribute("aria-disabled", "true");
		expect(within(del).getByRole("progressbar")).toHaveAccessibleName("Delete");
		expect(del.closest("[aria-busy=true]")).not.toBeNull();
		fireEvent.click(del);
		expect(onDelete).not.toHaveBeenCalled();

		rerender(<Grid onDelete={onDelete} deleting={false} />);
		expect(del).toHaveFocus();
		expect(del).not.toHaveAttribute("aria-disabled");
		expect(within(del).queryByRole("progressbar")).toBeNull();
		expect(document.querySelector("[aria-busy=true]")).toBeNull();
		fireEvent.click(del);
		expect(onDelete).toHaveBeenCalledOnce();
	});

	it("[ISSUE-3495-ITEM-7] Edit does not throw when the one selected row of a select all is not loaded", async () => {
		const onEdit = vi.fn();
		// pages of 2 of 3 rows: only page 1 is loaded (MultiGrid is mocked)
		const loadData = () => ({ rowsTotal: 3, rows: ROWS });
		const errors: unknown[] = [];
		const onWindowError = (event: ErrorEvent) => {
			errors.push(event.error);
			event.preventDefault();
		};
		window.addEventListener("error", onWindowError);
		vi.spyOn(console, "error").mockImplementation(() => {});
		try {
			render(
				<Grid
					loadData={loadData}
					rowsPerPage={2}
					enableSelectAll
					onEdit={onEdit}
				/>,
			);
			await idle();
			// both loaded rows unticked: the one selected row is row 3
			select(["1", "2"], true);
			const edit = screen.getByRole("button", { name: "Edit" });
			try {
				fireEvent.click(edit);
			} catch (e) {
				errors.push(e);
			}
		} finally {
			window.removeEventListener("error", onWindowError);
		}
		expect(errors.map(String)).toEqual([]);
	});

	it("[ISSUE-3495-ITEM-7] the selection count passed to the actions is never negative after a failed reload", async () => {
		let fail = false;
		const loadData = vi.fn(() =>
			fail ? Promise.reject(new Error("down")) : Promise.resolve(ok()),
		);
		// enabled for any count, so the click reaches onClick
		const isDisabled = vi.fn<DataGridCustomDataActionButton["isDisabled"]>(
			() => false,
		);
		const onClick = vi.fn<DataGridCustomDataActionButton["onClick"]>();
		vi.spyOn(console, "error").mockImplementation(() => {});
		render(
			<Grid
				loadData={loadData}
				enableSelectAll
				customDataActionButtons={[
					{
						icon: null,
						label: "Act",
						isDisabled,
						supportsSelectAll: true,
						onClick,
					},
				]}
			/>,
		);
		await idle();
		select(["1"], true);
		fail = true;
		await openMenu("Reset", "Refresh");
		await idle();
		await waitFor(() => expect(probe!.state.dataLoadError).not.toBeNull());
		fireEvent.click(screen.getByRole("button", { name: "Act" }));
		expect(
			Math.min(...isDisabled.mock.calls.map(([numSelected]) => numSelected)),
		).toBeGreaterThanOrEqual(0);
		expect(onClick.mock.calls.at(-1)?.[2].count).toBeGreaterThanOrEqual(0);
	});

	it("[ISSUE-3495-ITEM-7] after a failed reload nothing counts as selected: Edit, Delete of a select all and an action disabled for none are unavailable", async () => {
		let fail = false;
		const loadData = vi.fn(() =>
			fail ? Promise.reject(new Error("down")) : Promise.resolve(ok()),
		);
		const onDelete = vi.fn();
		const onClick = vi.fn();
		vi.spyOn(console, "error").mockImplementation(() => {});
		render(
			<Grid
				loadData={loadData}
				enableSelectAll
				enableDeleteAll
				onDelete={onDelete}
				onEdit={vi.fn()}
				customDataActionButtons={[
					{
						icon: null,
						label: "Act",
						isDisabled: (n) => n === 0,
						supportsSelectAll: true,
						onClick,
					},
				]}
			/>,
		);
		await idle();
		// everything but row 1: row 2 is the one selected row
		select(["1"], true);
		const edit = screen.getByRole("button", { name: "Edit" });
		const del = screen.getByRole("button", { name: "Delete" });
		const custom = screen.getByRole("button", { name: "Act" });
		expect(edit).toBeEnabled();
		expect(del).not.toHaveAttribute("aria-disabled");
		expect(custom).toBeEnabled();

		fail = true;
		await openMenu("Reset", "Refresh");
		await idle();
		await waitFor(() => expect(probe!.state.dataLoadError).not.toBeNull());
		expect(edit).toBeDisabled();
		expect(del).toHaveAttribute("aria-disabled", "true");
		expect(custom).toBeDisabled();
		fireEvent.click(del);
		fireEvent.click(custom);
		expect(onDelete).not.toHaveBeenCalled();
		expect(onClick).not.toHaveBeenCalled();
	});

	it("[ISSUE-3495-ITEM-7] with select all, Edit is disabled until the one selected row is loaded, then edits that row", async () => {
		const people: DataGridRowData[] = [
			...ROWS,
			{ id: "3", name: "Carol", role: "user" },
		];
		const loadData: DataGridProps["loadData"] = ({ page, rows }) => ({
			rowsTotal: people.length,
			rows: people.slice((page - 1) * rows, page * rows),
		});
		const onEdit = vi.fn();
		render(
			<Grid
				loadData={loadData}
				rowsPerPage={2}
				enableSelectAll
				onEdit={onEdit}
			/>,
		);
		await idle();
		// both rows of page 1 unticked: the one selected row is row 3, on page 2
		select(["1", "2"], true);
		const edit = screen.getByRole("button", { name: "Edit" });
		expect(edit).toBeDisabled();
		fireEvent.click(edit);
		expect(onEdit).not.toHaveBeenCalled();

		// the user scrolls down to the second page
		act(() => probe!.setState((p) => ({ ...p, pages: [0, 1] })));
		await waitFor(() => expect(Object.keys(probe!.state.rows)).toHaveLength(3));
		await idle();
		expect(edit).toBeEnabled();
		fireEvent.click(edit);
		expect(onEdit).toHaveBeenCalledExactlyOnceWith("3");
	});
});

const header = () => document.querySelector<HTMLElement>(".test-header")!;

const footer = () => document.querySelector<HTMLElement>(".test-footer")!;

describe("search", () => {
	it("[ISSUE-3495-ITEM-18] on a phone the search popover puts focus into its field and the button exposes the popover", async () => {
		stubViewport(320);
		render(<Grid filterBar={undefined} />);
		const search = await screen.findByRole("button", { name: "Search" });
		fireEvent.click(search);
		const field = await screen.findByRole("textbox");
		await waitFor(() => expect(field).toHaveFocus());
		expect(search).toHaveAttribute("aria-expanded", "true");
		expect(search).toHaveAttribute("aria-haspopup");
	});

	it("[ISSUE-3495-ITEM-18] on a phone the popover is a dialog named after the Search button, which controls it while it is open", async () => {
		stubViewport(320);
		render(<Grid filterBar={undefined} />);
		const search = await screen.findByRole("button", { name: "Search" });
		expect(search).toHaveAttribute("aria-haspopup", "dialog");
		expect(search).toHaveAttribute("aria-expanded", "false");
		expect(search).not.toHaveAttribute("aria-controls");
		fireEvent.click(search);
		const dialog = await screen.findByRole("dialog", { name: "Search" });
		expect(dialog).toHaveAttribute("aria-modal", "true");
		expect(search).toHaveAttribute("aria-controls", dialog.id);
		const field = within(dialog).getByRole("textbox");
		fireEvent.keyDown(field, { key: "Escape" });
		await waitFor(() =>
			expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
		);
		expect(search).toHaveAttribute("aria-expanded", "false");
		expect(search).not.toHaveAttribute("aria-controls");
	});

	it("[ISSUE-3495-ITEM-18] the search field of the wider layouts does not take focus when the grid mounts", async () => {
		render(<Grid />);
		await idle();
		expect(within(header()).getByRole("textbox")).not.toHaveFocus();
	});
});

/** The column settings panel (with MultiGrid mocked, the only table) */
const settingsPanel = () =>
	document.querySelector("table")!.closest<HTMLElement>(".MuiPaper-root")!;

const settingsRows = () =>
	Array.from(
		settingsPanel().querySelectorAll("tbody tr"),
		(row) => row.querySelector("td, th")!.textContent,
	);

const searchBox = () => within(header()).getByRole("textbox");

const typeSearch = (value: string) =>
	act(() => void fireEvent.change(searchBox(), { target: { value } }));

describe("column settings", () => {
	const openSettings = () =>
		fireEvent.click(screen.getByRole("button", { name: "Columns" }));
	it("[ISSUE-3495-ITEM-2] the column search ignores case", async () => {
		render(<Grid />);
		await idle();
		openSettings();
		typeSearch("Name");
		expect(settingsRows()).toEqual(["Name"]);
	});
	it("[ISSUE-3495-ITEM-2] the column search ignores leading and trailing spaces, and case in letters with umlauts", async () => {
		const columns: IDataGridColumnDef[] = [
			{ field: "device", headerName: "Gerätename", type: "string" },
			{ field: "maker", headerName: "Hersteller", type: "string" },
		];
		render(<Grid columns={columns} />);
		await idle();
		openSettings();
		typeSearch("  GERÄT ");
		expect(settingsRows()).toEqual(["Gerätename"]);
		typeSearch("hersteller");
		expect(settingsRows()).toEqual(["Hersteller"]);
		// only spaces: no filter
		typeSearch("   ");
		expect(settingsRows()).toEqual(["Gerätename", "Hersteller"]);
		// the box keeps what was typed
		expect(searchBox()).toHaveValue("   ");
	});
	it("[ISSUE-3495-ITEM-10] applies classes.settingsTable to the settings table", async () => {
		render(<Grid classes={{ settingsTable: "my-table" }} />);
		await idle();
		expect(document.querySelector("table.my-table")).not.toBeNull();
	});
	it("[ISSUE-3495-ITEM-13] each checkbox is named with its column, and the column name is the row header", async () => {
		const columns: IDataGridColumnDef[] = [
			...COLUMNS,
			{ field: "id", headerName: "ID", type: "string", forcePin: true },
		];
		render(<Grid columns={columns} />);
		await idle();
		openSettings();
		const panel = within(settingsPanel());
		expect(
			panel.getAllByRole("rowheader").map((cell) => cell.textContent),
		).toEqual(["Name", "Role", "ID"]);
		expect(
			panel.getByRole("checkbox", { name: /Visible.*Name|Name.*Visible/ }),
		).toBeChecked();
		const pinId = panel.getByRole("checkbox", { name: /Pin.*ID|ID.*Pin/ });
		expect(pinId).toBeDisabled();
		// why it cannot be changed
		expect(pinId).toHaveAccessibleDescription();
	});
	it("[ISSUE-3495-ITEM-13] the Pin of a hidden column says why it cannot be changed, and the table is named", async () => {
		const columns: IDataGridColumnDef[] = [
			...COLUMNS,
			{ field: "id", headerName: "ID", type: "string", forcePin: true },
		];
		render(<Grid columns={columns} />);
		await idle();
		openSettings();
		const panel = within(settingsPanel());
		expect(panel.getByRole("table")).toHaveAccessibleName("Columns");
		expect(
			panel.getByRole("checkbox", { name: "Pin ID" }),
		).toHaveAccessibleDescription("This column is always pinned");
		const visibleRole = panel.getByRole("checkbox", { name: "Visible Role" });
		const pinRole = panel.getByRole("checkbox", { name: "Pin Role" });
		expect(pinRole).toBeEnabled();
		expect(pinRole).not.toHaveAccessibleDescription();
		fireEvent.click(visibleRole);
		expect(pinRole).toBeDisabled();
		expect(pinRole).toHaveAccessibleDescription(
			"Hidden columns cannot be pinned",
		);
		fireEvent.click(visibleRole);
		expect(pinRole).toBeEnabled();
		expect(pinRole).not.toHaveAccessibleDescription();
		expect(visibleRole).not.toHaveAccessibleDescription();
	});
	it("[ISSUE-3495-ITEM-13] the names and the reasons are translated", async () => {
		await ccI18n.changeLanguage("de");
		const columns: IDataGridColumnDef[] = [
			...COLUMNS,
			{ field: "id", headerName: "ID", type: "string", forcePin: true },
			{ field: "notes", headerName: "Notes", type: "string", hidden: true },
		];
		render(<Grid columns={columns} />);
		await idle();
		fireEvent.click(screen.getByRole("button", { name: "Spalten" }));
		const panel = within(settingsPanel());
		expect(panel.getByRole("table")).toHaveAccessibleName("Spalten");
		expect(
			panel.getByRole("checkbox", { name: "Sichtbar Notes" }),
		).not.toBeChecked();
		expect(
			panel.getByRole("checkbox", { name: "Anheften ID" }),
		).toHaveAccessibleDescription("Diese Spalte ist immer angeheftet");
		expect(
			panel.getByRole("checkbox", { name: "Anheften Notes" }),
		).toHaveAccessibleDescription(
			"Ausgeblendete Spalten können nicht angeheftet werden",
		);
	});
	it("[ISSUE-3495-ITEM-19] in settings mode the search box says that it searches the columns", async () => {
		render(<Grid searchPlaceholder={"Search people"} />);
		await idle();
		expect(searchBox()).toHaveAttribute("placeholder", "Search people");
		openSettings();
		const field = searchBox();
		const purpose = `${field.getAttribute("placeholder") ?? ""} ${
			field.getAttribute("aria-label") ?? ""
		}`;
		expect(purpose).toMatch(/column/i);
	});
	it("[ISSUE-3495-ITEM-19] the search box is named and labelled Search columns while the settings are open, and gets the grid's placeholder back when they close", async () => {
		render(<Grid searchPlaceholder={"Search people"} />);
		await idle();
		openSettings();
		expect(searchBox()).toHaveAccessibleName("Search columns");
		expect(searchBox()).toHaveAttribute("placeholder", "Search columns");
		fireEvent.click(
			within(settingsPanel()).getByRole("button", { name: "Close" }),
		);
		expect(searchBox()).toHaveAttribute("placeholder", "Search people");
		expect(searchBox()).not.toHaveAccessibleName("Search columns");
	});
	it("[ISSUE-3495-ITEM-19] a column search without a match shows a row that says so, announced by a polite status", async () => {
		render(<Grid />);
		await idle();
		openSettings();
		const panel = within(settingsPanel());
		// the live region is there, empty, before the result changes
		const status = panel.getByRole("status");
		expect(status).toBeEmptyDOMElement();
		typeSearch("zzz");
		expect(panel.getByRole("cell", { name: "No matching column" })).toBe(
			settingsPanel().querySelector("tbody td"),
		);
		expect(panel.getByRole("status")).toBe(status);
		expect(status).toHaveTextContent("No matching column");
		typeSearch("na");
		expect(
			panel.queryByRole("cell", { name: "No matching column" }),
		).toBeNull();
		expect(status).toBeEmptyDOMElement();
	});
	it("[ISSUE-3495-ITEM-19] applies classes.settingsStatus to the status", async () => {
		render(<Grid classes={{ settingsStatus: "my-status" }} />);
		await idle();
		openSettings();
		expect(within(settingsPanel()).getByRole("status")).toHaveClass(
			"my-status",
		);
	});
	it("[ISSUE-3495-ITEM-19] on a phone the Search button says that it searches the columns while the settings are open", async () => {
		stubViewport(320);
		render(<Grid filterBar={undefined} />);
		await screen.findByRole("button", { name: "Search" });
		openSettings();
		fireEvent.click(screen.getByRole("button", { name: "Search columns" }));
		const field = await screen.findByRole("textbox", {
			name: "Search columns",
		});
		expect(field).toHaveAttribute("placeholder", "Search columns");
	});
	it("[ISSUE-3495-ITEM-24] the closed settings panel does not re-sort its columns while the user types a search", async () => {
		render(<Grid />);
		await idle();
		const compare = vi.spyOn(String.prototype, "localeCompare");
		for (const value of ["a", "ab", "abc"]) typeSearch(value);
		expect(compare).not.toHaveBeenCalled();
	});
	it("[ISSUE-3495-ITEM-24] the closed settings panel does not re-render its table while the user types a search", async () => {
		let reads = 0;
		// each row of the settings table shows its column's headerName
		const columns: IDataGridColumnDef[] = COLUMNS.map((column) => ({
			...column,
			get headerName() {
				reads++;
				return column.headerName;
			},
		}));
		render(<Grid columns={columns} />);
		await idle();
		reads = 0;
		for (const value of ["a", "ab", "abc"]) typeSearch(value);
		expect(reads).toBe(0);
	});

	const ROLE_FILTER = { type: "contains" as const, value1: "adm", value2: "" };
	/** what the grid asks loadData for now (without the paging) */
	const query = () =>
		dataGridGetQuery(probe!.state, probe!.columnState, undefined);
	/** the settings row header of a column, as read out: its name and marks */
	const rowHeaderOf = (headerName: string) =>
		computeAccessibleName(
			within(settingsPanel()).getByRole("rowheader", {
				name: new RegExp(`^${headerName}\\b`),
			}),
		);
	it("[ISSUE-3495-ITEM-25] unticking Visible keeps the column's sort and filter: the grid does not reload, and still asks for the rows sorted and filtered by it", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const loadData = loadSpy();
		render(
			<Grid
				loadData={loadData}
				defaultSort={[{ field: "name", direction: 1 }]}
				defaultFilter={[{ field: "name", filter: NAME_FILTER }]}
			/>,
		);
		await idle();
		const before = query();
		expect(before.fieldFilter).toEqual({ name: NAME_FILTER });
		loadData.mockClear();

		openSettings();
		fireEvent.click(
			within(settingsPanel()).getByRole("checkbox", { name: "Visible Name" }),
		);
		passDebounce();
		await idle();
		expect(probe!.state.columnHidden.name).toBe(true);
		expect(loadData).not.toHaveBeenCalled();
		expect(query()).toEqual(before);
	});
	it.each(["defaultFilter", "overrideFilter"] as const)(
		"[ISSUE-3495-ITEM-25] ticking Visible of a column hidden by default keeps the filter %s puts on it, without a reload",
		async (prop) => {
			vi.useFakeTimers({ shouldAdvanceTime: true });
			const loadData = loadSpy();
			const columns = [COLUMNS[0], { ...COLUMNS[1], hidden: true }];
			const filter = { [prop]: [{ field: "role", filter: ROLE_FILTER }] };
			render(<Grid loadData={loadData} columns={columns} {...filter} />);
			await idle();
			expect(loadData.mock.lastCall![0].fieldFilter).toEqual({
				role: ROLE_FILTER,
			});
			loadData.mockClear();

			openSettings();
			fireEvent.click(
				within(settingsPanel()).getByRole("checkbox", {
					name: "Visible Role",
				}),
			);
			passDebounce();
			await idle();
			expect(probe!.state.columnHidden.role).toBe(false);
			expect(loadData).not.toHaveBeenCalled();
			expect(query().fieldFilter).toEqual({ role: ROLE_FILTER });
		},
	);
	it("[ISSUE-3495-ITEM-25] the settings mark each column that sorts or filters the list, hidden or not, and follow its sort and filter", async () => {
		const columns = [COLUMNS[0], { ...COLUMNS[1], hidden: true }];
		render(
			<Grid
				columns={columns}
				defaultSort={[
					{ field: "role", direction: -1 },
					{ field: "name", direction: 1 },
				]}
				defaultFilter={[{ field: "role", filter: ROLE_FILTER }]}
			/>,
		);
		await idle();
		openSettings();
		expect(rowHeaderOf("Name")).toBe("Name Sort 2: ascending");
		expect(rowHeaderOf("Role")).toBe("Role Sort 1: descending Filtered");

		// the user sorts by "name" alone and filters it; "role" keeps its filter
		act(() =>
			probe!.setColumnState((p) => ({
				...p,
				name: { ...p.name, sort: -1, sortOrder: 1, filter: NAME_FILTER },
				role: { ...p.role, sort: 0, sortOrder: undefined },
			})),
		);
		expect(rowHeaderOf("Name")).toBe("Name Sort 1: descending Filtered");
		expect(rowHeaderOf("Role")).toBe("Role Filtered");

		// a filter without a value filters nothing, so it is not marked
		act(() =>
			probe!.setColumnState((p) => ({
				...p,
				role: { ...p.role, filter: { ...ROLE_FILTER, value1: "" } },
			})),
		);
		expect(rowHeaderOf("Role")).toBe("Role");
	});
	it("[ISSUE-3495-ITEM-25] the Visible checkbox keeps its name and is described by the marks of its column", async () => {
		const columns = [COLUMNS[0], { ...COLUMNS[1], hidden: true }];
		render(
			<Grid
				columns={columns}
				defaultSort={[{ field: "role", direction: 1 }]}
				defaultFilter={[{ field: "role", filter: ROLE_FILTER }]}
			/>,
		);
		await idle();
		openSettings();
		const panel = within(settingsPanel());
		expect(
			panel.getByRole("checkbox", { name: "Visible Role" }),
		).toHaveAccessibleDescription("Sort 1: ascending Filtered");
		expect(
			panel.getByRole("checkbox", { name: "Visible Name" }),
		).not.toHaveAccessibleDescription();
		// the Pin of the hidden column still says why it cannot be changed
		expect(
			panel.getByRole("checkbox", { name: "Pin Role" }),
		).toHaveAccessibleDescription("Hidden columns cannot be pinned");
	});
	it("[ISSUE-3495-ITEM-25] the marks are translated", async () => {
		await ccI18n.changeLanguage("de");
		render(
			<Grid
				defaultSort={[{ field: "role", direction: -1 }]}
				defaultFilter={[{ field: "role", filter: ROLE_FILTER }]}
			/>,
		);
		await idle();
		fireEvent.click(screen.getByRole("button", { name: "Spalten" }));
		expect(rowHeaderOf("Role")).toBe("Role Sortierung 1: absteigend Gefiltert");
	});
	it("[ISSUE-3495-ITEM-25] applies classes.settingsColumnQuery to the marks of a column", async () => {
		render(
			<Grid
				classes={{ settingsColumnQuery: "my-marks" }}
				defaultSort={[{ field: "role", direction: 1 }]}
			/>,
		);
		await idle();
		openSettings();
		const marks = settingsPanel().querySelectorAll(".my-marks");
		expect(marks).toHaveLength(1);
		expect(marks[0]).toHaveTextContent("Sort 1: ascending");
	});

	/** the "Visible" checkboxes of the listed columns, ticked or not */
	const visibleStates = () =>
		within(settingsPanel())
			.getAllByRole("checkbox", { name: /^Visible / })
			.map((box) => (box as HTMLInputElement).checked);
	const showHideAll = () =>
		within(settingsPanel()).getByRole("checkbox", { name: "Show/Hide all" });
	it("[ISSUE-3495-ITEM-28] lists the columns in their order, not by name, and pinning a column or searching keeps that order", async () => {
		const columns: IDataGridColumnDef[] = [
			{ field: "zahl", headerName: "Zahl", type: "string" },
			{ field: "name", headerName: "Name", type: "string" },
			{ field: "aerzte", headerName: "Ärzte", type: "string" },
			{ field: "id", headerName: "ID", type: "string", forcePin: true },
		];
		render(<Grid columns={columns} />);
		await idle();
		openSettings();
		expect(settingsRows()).toEqual(["Zahl", "Name", "Ärzte", "ID"]);
		fireEvent.click(
			within(settingsPanel()).getByRole("checkbox", { name: "Pin Ärzte" }),
		);
		expect(probe!.state.columnPinned.aerzte).toBe(true);
		expect(settingsRows()).toEqual(["Zahl", "Name", "Ärzte", "ID"]);
		typeSearch("e");
		expect(settingsRows()).toEqual(["Name", "Ärzte"]);
	});
	it("[ISSUE-3495-ITEM-28] Show/Hide all hides every column while all are shown, shows every column while one is hidden, and is mixed while some are", async () => {
		const columns: IDataGridColumnDef[] = [
			...COLUMNS,
			{ field: "id", headerName: "ID", type: "string", forcePin: true },
		];
		render(<Grid columns={columns} />);
		await idle();
		openSettings();
		expect(showHideAll()).toBeChecked();
		expect(showHideAll()).not.toBePartiallyChecked();

		fireEvent.click(showHideAll());
		expect(probe!.state.columnHidden).toEqual({
			name: true,
			role: true,
			id: true,
		});
		expect(visibleStates()).toEqual([false, false, false]);
		expect(showHideAll()).not.toBeChecked();
		expect(showHideAll()).not.toBePartiallyChecked();

		fireEvent.click(
			within(settingsPanel()).getByRole("checkbox", { name: "Visible Role" }),
		);
		expect(visibleStates()).toEqual([false, true, false]);
		expect(showHideAll()).toBePartiallyChecked();

		fireEvent.click(showHideAll());
		expect(visibleStates()).toEqual([true, true, true]);
		expect(showHideAll()).toBeChecked();
		expect(showHideAll()).not.toBePartiallyChecked();
	});
	it("[ISSUE-3495-ITEM-28] Show/Hide all keeps every column's pin, sort and filter, and the grid does not reload", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const loadData = loadSpy();
		render(
			<Grid
				loadData={loadData}
				columns={[{ ...COLUMNS[0], pinned: true }, COLUMNS[1]]}
				defaultSort={[{ field: "name", direction: 1 }]}
				defaultFilter={[{ field: "role", filter: ROLE_FILTER }]}
			/>,
		);
		await idle();
		const before = query();
		loadData.mockClear();
		openSettings();
		fireEvent.click(showHideAll());
		fireEvent.click(showHideAll());
		passDebounce();
		await idle();
		expect(visibleStates()).toEqual([true, true]);
		expect(probe!.state.columnPinned).toEqual({ name: true, role: false });
		expect(loadData).not.toHaveBeenCalled();
		expect(query()).toEqual(before);
	});
	it("[ISSUE-3495-ITEM-28] while the column search filters the list, Show/Hide all acts on the listed columns only, and is disabled while none matches", async () => {
		render(<Grid />);
		await idle();
		openSettings();
		typeSearch("na");
		expect(settingsRows()).toEqual(["Name"]);
		fireEvent.click(showHideAll());
		expect(probe!.state.columnHidden).toEqual({ name: true, role: false });
		expect(showHideAll()).not.toBeChecked();
		expect(showHideAll()).not.toBePartiallyChecked();
		typeSearch("");
		expect(showHideAll()).toBePartiallyChecked();
		typeSearch("zzz");
		expect(showHideAll()).toBeDisabled();
	});
	it("[ISSUE-3495-ITEM-28] Show/Hide all is translated", async () => {
		await ccI18n.changeLanguage("de");
		render(<Grid />);
		await idle();
		fireEvent.click(screen.getByRole("button", { name: "Spalten" }));
		expect(
			within(settingsPanel()).getByRole("checkbox", {
				name: "Alle anzeigen/ausblenden",
			}),
		).toBeChecked();
	});
});

const openMenu = async (trigger: string, item?: string) => {
	fireEvent.click(screen.getByRole("button", { name: trigger }));
	if (item)
		fireEvent.click(await screen.findByRole("menuitem", { name: item }));
};

describe("reset menu", () => {
	it("[ISSUE-3495-ITEM-23] Reset all loads the grid once", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const loadData = loadSpy();
		render(<Grid loadData={loadData} />);
		await idle();
		passDebounce();
		await idle();
		loadData.mockClear();

		await openMenu("Reset", "Reset all");
		await idle();
		passDebounce();
		await idle();
		passDebounce();
		await idle();
		expect(loadData).toHaveBeenCalledOnce();
	});

	it("[ISSUE-3495-ITEM-3] Reset column settings that hides a filtered column again drops its filter, as hiding it in the settings does", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const loadData = loadSpy();
		const columns = [COLUMNS[0], { ...COLUMNS[1], hidden: true }];
		render(<Grid loadData={loadData} columns={columns} />);
		await idle();
		// the user shows "role" in the settings and filters it
		act(() =>
			probe!.setState((p) => ({
				...p,
				columnHidden: { ...p.columnHidden, role: false },
			})),
		);
		act(() =>
			probe!.setColumnState((p) => ({
				...p,
				role: {
					...p.role,
					filter: { type: "contains", value1: "adm", value2: "" },
				},
			})),
		);
		passDebounce();
		await idle();

		await openMenu("Reset", "Reset column settings");
		passDebounce();
		await idle();
		expect(probe!.state.columnHidden.role).toBe(true);
		// what the next load asks for: nothing of the column the user can't see
		expect(probe!.columnState.role.filter).toBeUndefined();
	});

	it("[ISSUE-3495-ITEM-3] after Reset column settings drops a filter, the grid loads once, without the filter of the column hidden again", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const loadData = loadSpy();
		const columns = [COLUMNS[0], { ...COLUMNS[1], hidden: true }];
		render(<Grid loadData={loadData} columns={columns} />);
		await idle();
		// the user shows "role" and filters it and "name"
		act(() =>
			probe!.setState((p) => ({
				...p,
				columnHidden: { ...p.columnHidden, role: false },
			})),
		);
		act(() =>
			probe!.setColumnState((p) => ({
				...p,
				name: { ...p.name, filter: NAME_FILTER },
				role: {
					...p.role,
					filter: { type: "contains", value1: "adm", value2: "" },
				},
			})),
		);
		passDebounce();
		await idle();
		expect(Object.keys(loadData.mock.lastCall![0].fieldFilter)).toEqual([
			"name",
			"role",
		]);
		loadData.mockClear();

		await openMenu("Reset", "Reset column settings");
		passDebounce();
		await idle();
		passDebounce();
		await idle();
		expect(loadData).toHaveBeenCalledOnce();
		expect(Object.keys(loadData.mock.lastCall![0].fieldFilter)).toEqual([
			"name",
		]);
	});

	it("[ISSUE-3495-ITEM-3] Reset column settings keeps the filters of the columns it leaves visible, and does not reload when it drops no filter", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const loadData = loadSpy();
		const columns = [COLUMNS[0], { ...COLUMNS[1], hidden: true }];
		render(<Grid loadData={loadData} columns={columns} />);
		await idle();
		// the user shows "role" without filtering it, pins "name" and filters it
		act(() =>
			probe!.setState((p) => ({
				...p,
				columnHidden: { ...p.columnHidden, role: false },
				columnPinned: { ...p.columnPinned, name: true },
			})),
		);
		act(() =>
			probe!.setColumnState((p) => ({
				...p,
				name: { ...p.name, filter: NAME_FILTER },
			})),
		);
		passDebounce();
		await idle();
		loadData.mockClear();

		await openMenu("Reset", "Reset column settings");
		passDebounce();
		await idle();
		expect(probe!.state.columnHidden.role).toBe(true);
		expect(probe!.state.columnPinned.name).toBe(false);
		expect(probe!.columnState.name.filter).toEqual(NAME_FILTER);
		expect(loadData).not.toHaveBeenCalled();
	});

	it("[ISSUE-3495-ITEM-23] Reset all after a change of the search, a filter, a sort and the custom data loads once, with the default query", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const loadData = loadSpy();
		render(
			<Grid
				loadData={loadData}
				defaultCustomData={{ a: 1 }}
				defaultSort={[{ field: "role", direction: 1 }]}
			/>,
		);
		await idle();
		typeSearch("b");
		act(() => {
			probe!.setState((p) => ({ ...p, customData: { a: 2 } }));
			probe!.setColumnState((p) => ({
				...p,
				name: { ...p.name, filter: NAME_FILTER, sort: 1, sortOrder: 1 },
				role: { ...p.role, sort: 0, sortOrder: undefined },
			}));
		});
		passDebounce();
		await idle();
		loadData.mockClear();

		await openMenu("Reset", "Reset all");
		await idle();
		passDebounce();
		await idle();
		passDebounce();
		await idle();
		expect(loadData).toHaveBeenCalledOnce();
		expect(loadData.mock.lastCall![0]).toMatchObject({
			page: 1,
			quickFilter: "",
			additionalFilters: { a: 1 },
			fieldFilter: {},
			sort: [{ field: "role", direction: 1 }],
		});
	});

	it("[ISSUE-3495-ITEM-23] Reset all while a search still waits for its reload loads once, without the search", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const loadData = loadSpy();
		render(<Grid loadData={loadData} />);
		await idle();
		// the clock moves on: Reset all's load gets an id (Date.now()) of its own
		passDebounce();
		loadData.mockClear();
		const box = searchBox();

		// the menu is open, so the search's reload is still waiting when the
		// user clicks Reset all
		await openMenu("Reset");
		const resetAll = await screen.findByRole("menuitem", { name: "Reset all" });
		act(() => void fireEvent.change(box, { target: { value: "b" } }));
		fireEvent.click(resetAll);
		await idle();
		passDebounce();
		await idle();
		passDebounce();
		await idle();
		expect(loadData).toHaveBeenCalledOnce();
		expect(loadData.mock.lastCall![0].quickFilter).toBe("");
	});

	it("[ISSUE-3495-ITEM-23] after Reset all, a search reloads the grid once more", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const loadData = loadSpy();
		render(<Grid loadData={loadData} />);
		await idle();
		// the clock moves on: Reset all's load gets an id (Date.now()) of its own
		passDebounce();
		await openMenu("Reset", "Reset all");
		await idle();
		loadData.mockClear();

		typeSearch("b");
		passDebounce();
		await idle();
		passDebounce();
		await idle();
		expect(loadData).toHaveBeenCalledOnce();
		expect(loadData.mock.lastCall![0].quickFilter).toBe("b");
	});

	it("[ISSUE-3495-ITEM-23] Reset all keeps a selection the app controls, as a reload does", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const onSelectionChange = vi.fn();
		render(
			<Grid selection={[false, ["1"]]} onSelectionChange={onSelectionChange} />,
		);
		await idle();
		// the clock moves on: Reset all's load gets an id (Date.now()) of its own
		passDebounce();
		// the user ticks Bob too
		select(["1", "2"]);
		expect(onSelectionChange).toHaveBeenLastCalledWith(false, ["1", "2"]);
		onSelectionChange.mockClear();

		await openMenu("Reset", "Reset all");
		passDebounce();
		await idle();
		expect(probe!.state).toMatchObject({
			selectAll: false,
			selectedRows: ["1", "2"],
		});
		expect(onSelectionChange).not.toHaveBeenCalled();
	});

	it("[ISSUE-3495-ITEM-23] Reset all clears a selection the grid holds itself, and reports it", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const onSelectionChange = vi.fn();
		render(<Grid onSelectionChange={onSelectionChange} />);
		await idle();
		// the clock moves on: Reset all's load gets an id (Date.now()) of its own
		passDebounce();
		select(["2"], true);
		onSelectionChange.mockClear();

		await openMenu("Reset", "Reset all");
		passDebounce();
		await idle();
		expect(probe!.state).toMatchObject({ selectAll: false, selectedRows: [] });
		expect(onSelectionChange).toHaveBeenCalledExactlyOnceWith(false, []);
	});
});

const makeExporter = (
	over: Partial<IDataGridExporter<unknown>> = {},
): IDataGridExporter<unknown> => ({
	id: "xlsx",
	getLabel: () => "Excel",
	getWorkingLabel: () => "Working",
	getReadyLabel: () => "Ready",
	getErrorLabel: () => "Failed",
	onRequest: vi.fn(() => Promise.resolve({ file: 1 })),
	onDownload: vi.fn(),
	...over,
});

describe("export", () => {
	it("[ISSUE-3495-ITEM-5] autoDownload hands onDownload the data just requested", async () => {
		let n = 0;
		const onDownload = vi.fn<(data: unknown) => void>();
		const exporter = makeExporter({
			onRequest: vi.fn(() => Promise.resolve({ file: ++n })),
			onDownload,
			autoDownload: true,
		});
		render(<Grid exporters={[exporter]} />);
		await idle();
		await openMenu("Export", "Excel");
		await waitFor(() => expect(onDownload).toHaveBeenCalledTimes(1));
		await waitFor(() =>
			expect(screen.queryByRole("menu")).not.toBeInTheDocument(),
		);
		await openMenu("Export", "Excel");
		await waitFor(() => expect(onDownload).toHaveBeenCalledTimes(2));
		expect(onDownload.mock.calls.map((call) => call[0])).toEqual([
			{ file: 1 },
			{ file: 2 },
		]);
	});

	it("[ISSUE-3495-ITEM-15] the working entry is marked unavailable, and the ready entry is announced", async () => {
		const request = deferred<unknown>();
		render(
			<Grid
				exporters={[makeExporter({ onRequest: vi.fn(() => request.promise) })]}
			/>,
		);
		await idle();
		await openMenu("Export", "Excel");
		const working = await screen.findByRole("menuitem", { name: "Working" });
		expect(working).toHaveAttribute("aria-disabled", "true");
		await act(async () => {
			request.resolve({});
			await request.promise;
		});
		await screen.findByRole("menuitem", { name: "Ready" });
		expect(
			screen
				.getAllByRole("status")
				.some((region) => region.textContent?.includes("Ready")),
		).toBe(true);
	});

	it("[ISSUE-3495-ITEM-15] the spinner of the working entry is hidden from assistive technology, its label names the entry", async () => {
		render(
			<Grid
				exporters={[
					makeExporter({ onRequest: vi.fn(() => new Promise(() => {})) }),
				]}
			/>,
		);
		await idle();
		await openMenu("Export", "Excel");
		const working = await screen.findByRole("menuitem", { name: "Working" });
		expect(working.querySelector(".MuiCircularProgress-root")).toHaveAttribute(
			"aria-hidden",
			"true",
		);
		expect(within(working).queryByRole("progressbar")).not.toBeInTheDocument();
	});

	it("[ISSUE-3495-ITEM-15] an export that turns ready after the menu was closed is announced by a status that was there before, which empties once it is downloaded", async () => {
		const request = deferred<unknown>();
		const onDownload = vi.fn();
		render(
			<Grid
				exporters={[
					makeExporter({ onRequest: vi.fn(() => request.promise), onDownload }),
				]}
			/>,
		);
		await idle();
		await openMenu("Export", "Excel");
		await screen.findByRole("menuitem", { name: "Working" });
		fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
		await waitFor(() =>
			expect(screen.queryByRole("menu")).not.toBeInTheDocument(),
		);
		const regions = screen.getAllByRole("status");
		expect(regions.map((region) => region.textContent)).not.toContain("Ready");
		await act(async () => {
			request.resolve({ file: 1 });
			await request.promise;
		});
		expect(screen.getAllByRole("status")).toEqual(regions);
		expect(regions.map((region) => region.textContent)).toContain("Ready");
		await openMenu("Export", "Ready");
		expect(onDownload).toHaveBeenCalledOnce();
		await waitFor(() =>
			expect(screen.queryByRole("menu")).not.toBeInTheDocument(),
		);
		expect(regions.map((region) => region.textContent)).not.toContain("Ready");
	});

	it("[ISSUE-3495-ITEM-15] an export that fails after the menu was closed is announced, and the status empties once the failed entry is clicked", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const request = deferred<unknown>();
		// the click on the failed entry requests it again (ISSUE-3495-ITEM-27)
		const onRequest = vi
			.fn<IDataGridExporter<unknown>["onRequest"]>()
			.mockReturnValueOnce(request.promise)
			.mockReturnValue(new Promise(() => {}));
		render(<Grid exporters={[makeExporter({ onRequest })]} />);
		await idle();
		await openMenu("Export", "Excel");
		await screen.findByRole("menuitem", { name: "Working" });
		fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
		await waitFor(() =>
			expect(screen.queryByRole("menu")).not.toBeInTheDocument(),
		);
		const regions = screen.getAllByRole("status");
		await act(async () => {
			request.reject(new Error("export failed"));
			await request.promise.catch(() => {});
		});
		// the error label and the error's message (ISSUE-3495-ITEM-27)
		expect(regions.map((region) => region.textContent)).toContain(
			"Failed export failed",
		);
		await openMenu("Export", "Failed");
		expect(
			await screen.findByRole("menuitem", { name: "Working" }),
		).toBeInTheDocument();
		// the status outside the menu, and the one inside the open menu
		expect(
			regions.some((region) => region.textContent?.includes("Failed")),
		).toBe(false);
		expect(
			screen
				.getAllByRole("status")
				.some((region) => region.textContent?.includes("Failed")),
		).toBe(false);
	});

	/** requests the export and closes the menu once the entry shows `label` */
	const exportUntil = async (label: string) => {
		await openMenu("Export", "Excel");
		await screen.findByRole("menuitem", { name: label });
		fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
		await waitFor(() =>
			expect(screen.queryByRole("menu")).not.toBeInTheDocument(),
		);
	};

	/** what the export menu's status regions say */
	const statusTexts = () =>
		screen.getAllByRole("status").map((region) => region.textContent);

	it("[ISSUE-3495-ITEM-27] a ready export goes back to idle once the search changes, and a click then requests the export of the new search", async () => {
		const exporter = makeExporter();
		render(<Grid exporters={[exporter]} />);
		await idle();
		await exportUntil("Ready");
		typeSearch("bob");
		expect(statusTexts()).not.toContain("Ready");
		await openMenu("Export", "Excel");
		await screen.findByRole("menuitem", { name: "Ready" });
		expect(
			vi.mocked(exporter.onRequest).mock.calls.map((call) => call[0]),
		).toEqual(["", "bob"]);
		expect(exporter.onDownload).not.toHaveBeenCalled();
	});

	it.each<[string, () => void]>([
		[
			"a column filter",
			() =>
				probe!.setColumnState((p) => ({
					...p,
					name: { ...p.name, filter: NAME_FILTER },
				})),
		],
		[
			"the sort",
			() =>
				probe!.setColumnState((p) => ({
					...p,
					role: { ...p.role, sort: -1, sortOrder: 0 },
				})),
		],
		[
			"the filter bar's custom data",
			() => probe!.setState((p) => ({ ...p, customData: { role: "user" } })),
		],
		[
			"the shown columns",
			() =>
				probe!.setState((p) => ({
					...p,
					columnHidden: { ...p.columnHidden, role: true },
				})),
		],
		[
			"the pinned columns",
			// the first column: the order stays, onRequest gets it locked
			() =>
				probe!.setState((p) => ({
					...p,
					columnPinned: { ...p.columnPinned, name: true },
				})),
		],
	])(
		"[ISSUE-3495-ITEM-27] a ready export goes back to idle once %s changes",
		async (_change, change) => {
			const exporter = makeExporter();
			render(<Grid exporters={[exporter]} />);
			await idle();
			await exportUntil("Ready");
			act(change);
			await openMenu("Export");
			expect(
				await screen.findByRole("menuitem", { name: "Excel" }),
			).toBeInTheDocument();
		},
	);

	it("[ISSUE-3495-ITEM-27] a ready export stays ready while the grid shows the same query: after a Refresh, a forceRefreshToken reload, and with new definitions of the same columns", async () => {
		const exporter = makeExporter();
		const loadData = loadSpy();
		const { rerender } = render(
			<Grid exporters={[exporter]} loadData={loadData} />,
		);
		await idle();
		await exportUntil("Ready");
		await openMenu("Reset", "Refresh");
		await idle();
		const loads = loadData.mock.calls.length;
		rerender(
			<Grid
				exporters={[exporter]}
				loadData={loadData}
				forceRefreshToken={"reload"}
				columns={COLUMNS.map((column) => ({ ...column }))}
			/>,
		);
		// past the reload's debounce
		await waitFor(() =>
			expect(loadData.mock.calls.length).toBeGreaterThan(loads),
		);
		await idle();
		await openMenu("Export");
		expect(
			await screen.findByRole("menuitem", { name: "Ready" }),
		).toBeInTheDocument();
	});

	it("[ISSUE-3495-ITEM-27] a dropped export stays dropped when the search changes back", async () => {
		render(<Grid exporters={[makeExporter()]} />);
		await idle();
		await exportUntil("Ready");
		typeSearch("bob");
		typeSearch("");
		await openMenu("Export");
		expect(
			await screen.findByRole("menuitem", { name: "Excel" }),
		).toBeInTheDocument();
	});

	it("[ISSUE-3495-ITEM-27] an export whose search changes while it runs is dropped: the entry is idle at once, and its result neither turns it ready nor downloads", async () => {
		const request = deferred<unknown>();
		const exporter = makeExporter({
			onRequest: vi.fn(() => request.promise),
			autoDownload: true,
		});
		render(<Grid exporters={[exporter]} />);
		await idle();
		await exportUntil("Working");
		typeSearch("bob");
		await act(async () => {
			request.resolve({ file: 1 });
			await request.promise;
		});
		expect(exporter.onDownload).not.toHaveBeenCalled();
		expect(statusTexts()).not.toContain("Ready");
		await openMenu("Export");
		expect(
			await screen.findByRole("menuitem", { name: "Excel" }),
		).toBeInTheDocument();
	});

	it.each<[string, (first: ReturnType<typeof deferred<unknown>>) => void]>([
		["result", (first) => first.resolve({ file: "all" })],
		["failure", (first) => first.reject(new Error("Server down"))],
	])(
		"[ISSUE-3495-ITEM-27] the %s of a dropped export does not replace the export requested after it",
		async (_outcome, settleFirst) => {
			vi.spyOn(console, "error").mockImplementation(() => {});
			const first = deferred<unknown>();
			const second = deferred<unknown>();
			const onRequest = vi
				.fn<IDataGridExporter<unknown>["onRequest"]>()
				.mockReturnValueOnce(first.promise)
				.mockReturnValueOnce(second.promise);
			const onDownload = vi.fn();
			render(<Grid exporters={[makeExporter({ onRequest, onDownload })]} />);
			await idle();
			await exportUntil("Working");
			typeSearch("bob");
			await exportUntil("Working");
			await act(async () => {
				settleFirst(first);
				await first.promise.catch(() => {});
			});
			await openMenu("Export");
			expect(
				await screen.findByRole("menuitem", { name: "Working" }),
			).toBeInTheDocument();
			await act(async () => {
				second.resolve({ file: "bob" });
				await second.promise;
			});
			fireEvent.click(await screen.findByRole("menuitem", { name: "Ready" }));
			expect(onDownload).toHaveBeenCalledExactlyOnceWith(
				{ file: "bob" },
				undefined,
			);
		},
	);

	it("[ISSUE-3495-ITEM-27] the failure of an export dropped while it runs is reported, but not shown", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const error = new Error("Server down");
		const onError = vi.fn();
		const request = deferred<unknown>();
		render(
			<Grid
				exporters={[makeExporter({ onRequest: vi.fn(() => request.promise) })]}
				onError={onError}
			/>,
		);
		await idle();
		await exportUntil("Working");
		typeSearch("bob");
		await act(async () => {
			request.reject(error);
			await request.promise.catch(() => {});
		});
		expect(onError).toHaveBeenCalledExactlyOnceWith(error);
		expect(statusTexts().some((text) => text?.includes("Failed"))).toBe(false);
		await openMenu("Export");
		expect(
			await screen.findByRole("menuitem", { name: "Excel" }),
		).toBeInTheDocument();
	});

	it("[ISSUE-3495-ITEM-27] a failed export says why: the error's message describes the entry and is announced with the error label", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const error = new Error("Server down");
		const onError = vi.fn();
		render(
			<Grid
				exporters={[
					makeExporter({ onRequest: vi.fn(() => Promise.reject(error)) }),
				]}
				onError={onError}
			/>,
		);
		await idle();
		await openMenu("Export", "Excel");
		const failed = await screen.findByRole("menuitem", { name: "Failed" });
		expect(onError).toHaveBeenCalledExactlyOnceWith(error);
		expect(failed).toHaveAccessibleDescription("Server down");
		// shown below the label, not only to assistive technology
		expect(
			within(failed)
				.getAllByText("Server down")
				.some((element) => !element.closest("[role=status]")),
		).toBe(true);
		// the status inside the menu and the one beside it (hidden while the
		// menu is open)
		const announced = screen
			.getAllByRole("status", { hidden: true })
			.filter((region) => region.textContent?.includes("Failed"));
		expect(announced).toHaveLength(2);
		for (const region of announced)
			expect(region).toHaveTextContent("Failed Server down");
	});

	it.each<[string, unknown]>([
		["an error without a message", new Error("")],
		["a value that is no error", undefined],
	])(
		"[ISSUE-3495-ITEM-27] a failed export whose request rejects with %s shows the error label alone",
		async (_kind, reason) => {
			vi.spyOn(console, "error").mockImplementation(() => {});
			render(
				<Grid
					exporters={[
						makeExporter({
							onRequest: vi.fn(() =>
								// eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- the case under test
								Promise.reject(reason),
							),
						}),
					]}
				/>,
			);
			await idle();
			await openMenu("Export", "Excel");
			const failed = await screen.findByRole("menuitem", { name: "Failed" });
			expect(failed).not.toHaveAttribute("aria-describedby");
			// the label, and the label in the status inside the entry
			expect(failed).toHaveTextContent(/^FailedFailed$/);
			expect(
				screen
					.getAllByRole("status", { hidden: true })
					.map((region) => region.textContent)
					.filter(Boolean),
			).toEqual(["Failed", "Failed"]);
		},
	);

	it("[ISSUE-3495-ITEM-27] an export whose onRequest throws at once shows the failure", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const onError = vi.fn();
		const onRequest = vi.fn(() => {
			throw new Error("Bad query");
		});
		render(
			<Grid exporters={[makeExporter({ onRequest })]} onError={onError} />,
		);
		await idle();
		await openMenu("Export", "Excel");
		const failed = await screen.findByRole("menuitem", { name: "Failed" });
		expect(failed).toHaveAccessibleDescription("Bad query");
		expect(onError).toHaveBeenCalledOnce();
	});

	it("[ISSUE-3495-ITEM-27] a click on a failed export requests it again", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const onRequest = vi
			.fn<IDataGridExporter<unknown>["onRequest"]>()
			.mockRejectedValueOnce(new Error("Server down"))
			.mockResolvedValueOnce({ file: 2 });
		const onDownload = vi.fn();
		render(<Grid exporters={[makeExporter({ onRequest, onDownload })]} />);
		await idle();
		await openMenu("Export", "Excel");
		fireEvent.click(await screen.findByRole("menuitem", { name: "Failed" }));
		const ready = await screen.findByRole("menuitem", { name: "Ready" });
		expect(onRequest).toHaveBeenCalledTimes(2);
		expect(onRequest.mock.calls[1]).toEqual(onRequest.mock.calls[0]);
		expect(ready).not.toHaveAttribute("aria-describedby");
		expect(statusTexts().some((text) => text?.includes("Server down"))).toBe(
			false,
		);
		fireEvent.click(ready);
		expect(onDownload).toHaveBeenCalledExactlyOnceWith({ file: 2 }, undefined);
	});
});

describe("header action bar", () => {
	it("[ISSUE-3495-ITEM-32] on a phone with a filter bar, More options sits in a Grid item of the bar, as the bar's other buttons do", async () => {
		stubViewport(320);
		render(<Grid />);
		await idle();
		const item = screen.getByRole("button", {
			name: "More options",
		}).parentElement;
		expect(item).toHaveClass(gridClasses.root);
		expect(item).not.toHaveClass(gridClasses.container);
	});
	it("[ISSUE-3495-ITEM-1] on a phone with a filter bar, More options → Export opens the export menu", async () => {
		stubViewport(320);
		render(<Grid exporters={[makeExporter()]} />);
		await idle();
		await openMenu("More options", "Export");
		expect(
			await screen.findByRole("menuitem", { name: "Excel" }),
		).toBeInTheDocument();
	});

	it("[ISSUE-3495-ITEM-1] a phone's More options → Export does not pop the export menu open after the screen widens", async () => {
		stubViewport(320);
		render(<Grid exporters={[makeExporter()]} />);
		await idle();
		await openMenu("More options", "Export");
		// close whatever opened, as the user does before turning the phone
		fireEvent.keyDown(document.activeElement ?? document.body, {
			key: "Escape",
		});
		await waitFor(() =>
			expect(screen.queryByRole("menu")).not.toBeInTheDocument(),
		);
		resizeTo(1200);
		expect(
			screen.queryByRole("menuitem", { name: "Excel" }),
		).not.toBeInTheDocument();
	});

	it("[ISSUE-3495-ITEM-1] a ready export stays ready across the switch between the wide layout and the phone's More options", async () => {
		render(<Grid exporters={[makeExporter()]} />);
		await idle();
		await openMenu("Export", "Excel");
		expect(
			await screen.findByRole("menuitem", { name: "Ready" }),
		).toBeInTheDocument();
		fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
		await waitFor(() =>
			expect(screen.queryByRole("menu")).not.toBeInTheDocument(),
		);
		resizeTo(320);
		await openMenu("More options", "Export");
		expect(
			await screen.findByRole("menuitem", { name: "Ready" }),
		).toBeInTheDocument();
		fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
		await waitFor(() =>
			expect(screen.queryByRole("menu")).not.toBeInTheDocument(),
		);
		resizeTo(1200);
		await openMenu("Export");
		expect(
			await screen.findByRole("menuitem", { name: "Ready" }),
		).toBeInTheDocument();
	});
});

/** what an svg draws, its viewBox and path data: tells the icons apart */
const glyphOf = (svg: SVGSVGElement | null | undefined) => ({
	viewBox: svg?.getAttribute("viewBox"),
	paths: Array.from(svg?.querySelectorAll("path") ?? [], (path) =>
		path.getAttribute("d"),
	),
});

/** the glyph of a Material icon */
const materialGlyph = (Icon: SvgIconComponent) => {
	const { container, unmount } = render(<Icon />);
	const glyph = glyphOf(container.querySelector("svg"));
	unmount();
	return glyph;
};

describe("header action bar icons", () => {
	it.each([
		["a wide screen", 1200],
		["a tablet", 700],
	])(
		"[ISSUE-3460-ITEM-12] on %s the Columns and Reset buttons show MUI's Tune and Refresh",
		async (_screen, width) => {
			stubViewport(width);
			const tune = materialGlyph(Tune);
			const refresh = materialGlyph(Refresh);
			render(<Grid />);
			await idle();
			const columns = screen.getByRole("button", { name: "Columns" });
			const reset = screen.getByRole("button", { name: "Reset" });
			expect(glyphOf(columns.querySelector("svg"))).toEqual(tune);
			expect(glyphOf(reset.querySelector("svg"))).toEqual(refresh);
		},
	);

	it("[ISSUE-3460-ITEM-12] on a phone, More options shows MUI's Tune for Columns and Refresh for Reset", async () => {
		stubViewport(320);
		const tune = materialGlyph(Tune);
		const refresh = materialGlyph(Refresh);
		render(<Grid />);
		await idle();
		await openMenu("More options");
		const columns = await screen.findByRole("menuitem", { name: "Columns" });
		const reset = screen.getByRole("menuitem", { name: "Reset" });
		expect(glyphOf(columns.querySelector("svg"))).toEqual(tune);
		expect(glyphOf(reset.querySelector("svg"))).toEqual(refresh);
	});
});

/**
 * What assistive technology learns from a button that opens a menu, before and
 * while the menu is open: the button says that it opens a menu, aria-expanded
 * follows the menu, aria-controls is the menu's id while it is open, and the
 * menu is named by the button
 * @param trigger The button that opens the menu
 * @param item The name of an item of that menu
 */
const menuButtonState = async (trigger: HTMLElement, item: string) => {
	const attributes = () => ({
		"aria-haspopup": trigger.getAttribute("aria-haspopup"),
		"aria-expanded": trigger.getAttribute("aria-expanded"),
	});
	const closed = {
		...attributes(),
		"aria-controls": trigger.getAttribute("aria-controls"),
	};
	fireEvent.click(trigger);
	const menu = (await screen.findByRole("menuitem", { name: item })).closest(
		"[role='menu']",
	)!;
	return {
		closed,
		open: {
			...attributes(),
			"aria-controls is the menu's id":
				menu.id !== "" && trigger.getAttribute("aria-controls") === menu.id,
			"the menu's name": computeAccessibleName(menu),
		},
	};
};

const menuButtonExpected = (name: string) => ({
	closed: {
		"aria-haspopup": "menu",
		"aria-expanded": "false",
		"aria-controls": null,
	},
	open: {
		"aria-haspopup": "menu",
		"aria-expanded": "true",
		"aria-controls is the menu's id": true,
		"the menu's name": name,
	},
});

const customActions: DataGridProps["customDataActionButtons"] = [
	{
		icon: <Tune />,
		label: "Archive",
		isDisabled: () => false,
		onClick: () => {},
	},
	{
		icon: <Refresh />,
		label: "Copy",
		isDisabled: () => false,
		onClick: () => {},
	},
];

describe("menu buttons", () => {
	it.each([
		["a wide screen", "Reset", 1200, "Refresh"],
		["a wide screen", "Export", 1200, "Excel"],
		["a tablet", "Reset", 700, "Refresh"],
		["a tablet", "Export", 700, "Excel"],
	])(
		"[ISSUE-3459-ITEM-11] on %s the %s button announces its menu and names it",
		async (_screen, trigger, width, item) => {
			stubViewport(width);
			render(<Grid exporters={[makeExporter()]} />);
			await idle();
			expect(
				await menuButtonState(
					screen.getByRole("button", { name: trigger }),
					item,
				),
			).toEqual(menuButtonExpected(trigger));
		},
	);

	it("[ISSUE-3459-ITEM-11] on a phone with a filter bar, More options announces its menu and names it", async () => {
		stubViewport(320);
		render(<Grid exporters={[makeExporter()]} />);
		await idle();
		expect(
			await menuButtonState(
				screen.getByRole("button", { name: "More options" }),
				"Columns",
			),
		).toEqual(menuButtonExpected("More options"));
		// its Reset and Export entries open menus, Columns does not
		expect(
			["Columns", "Reset", "Export"].map((name) =>
				screen.getByRole("menuitem", { name }).getAttribute("aria-haspopup"),
			),
		).toEqual([null, "menu", "menu"]);
	});

	it.each([
		["Reset", "Refresh"],
		["Export", "Excel"],
	])(
		"[ISSUE-3459-ITEM-11] on a phone with a filter bar, the %s menu opened from More options is named after its entry",
		async (entry, item) => {
			stubViewport(320);
			render(<Grid exporters={[makeExporter()]} />);
			await idle();
			await openMenu("More options", entry);
			const menu = (
				await screen.findByRole("menuitem", { name: item })
			).closest("[role='menu']")!;
			expect(computeAccessibleName(menu)).toBe(entry);
		},
	);

	it("[ISSUE-3459-ITEM-11] on a phone the footer's More announces its menu and names it", async () => {
		stubViewport(320);
		render(<Grid customDataActionButtons={customActions} />);
		await idle();
		expect(
			await menuButtonState(
				screen.getByRole("button", { name: "More" }),
				"Archive",
			),
		).toEqual(menuButtonExpected("More"));
	});
});

describe("row counts", () => {
	const counts =
		(rowsTotal: number, rowsFiltered?: number) => (): DataGridData => ({
			rowsTotal,
			rowsFiltered,
			rows: ROWS,
		});
	const countText = () => footer().querySelector(".my-count")!.textContent;
	const CLASSES = { paginationText: "my-count" };

	it("[ISSUE-3495-ITEM-11] groups the digits of large counts", async () => {
		render(<Grid loadData={counts(12345, 1234)} classes={CLASSES} />);
		await idle();
		expect(countText()).toBe("Filtered: 1,234 Total: 12,345");
	});

	it("[ISSUE-3495-ITEM-11] groups the digits of the total alone", async () => {
		render(<Grid loadData={counts(12345)} classes={CLASSES} />);
		await idle();
		expect(countText()).toBe("Total: 12,345");
	});

	it("[ISSUE-3495-ITEM-11] each language groups the digits and spaces the text its own way", async () => {
		render(<Grid loadData={counts(12345, 1234)} classes={CLASSES} />);
		await idle();
		await act(() => ccI18n.changeLanguage("de"));
		expect(countText()).toBe("Gefiltert: 1.234 Gesamt: 12.345");
		// a no-break space before the colon, a narrow one between the groups
		await act(() => ccI18n.changeLanguage("fr"));
		expect(countText()).toBe(
			"Filtré\u00a0: 1\u202f234 Total\u00a0: 12\u202f345",
		);
	});

	it("[ISSUE-3495-ITEM-11] on a phone the digits are grouped too", async () => {
		stubViewport(320);
		render(<Grid loadData={counts(12345, 1234)} classes={CLASSES} />);
		await idle();
		expect(screen.getByText("#1,234/12,345")).toBeVisible();
	});

	it("[ISSUE-3495-ITEM-21] on a phone the counts are also given in words", async () => {
		stubViewport(320);
		render(<Grid loadData={counts(10, 3)} classes={CLASSES} />);
		await idle();
		expect(footer().textContent).toMatch(/Filtered: 3.*Total: 10/);
	});

	it("[ISSUE-3495-ITEM-21] on a phone assistive technology reads the words in the count, not #filtered/total", async () => {
		stubViewport(320);
		render(<Grid loadData={counts(10, 3)} classes={CLASSES} />);
		await idle();
		expect(isInaccessible(screen.getByText("#3/10"))).toBe(true);
		const words = screen.getByText("Filtered: 3 Total: 10");
		expect(isInaccessible(words)).toBe(false);
		expect(footer().querySelector(".my-count")).toContainElement(words);
	});

	it("[ISSUE-3495-ITEM-21] on a phone assistive technology reads the total alone in words, in the user's language", async () => {
		stubViewport(320);
		render(<Grid loadData={counts(10)} classes={CLASSES} />);
		await idle();
		expect(isInaccessible(screen.getByText("#10"))).toBe(true);
		expect(isInaccessible(screen.getByText("Total: 10"))).toBe(false);
		await act(() => ccI18n.changeLanguage("de"));
		expect(isInaccessible(screen.getByText("Gesamt: 10"))).toBe(false);
	});
});

describe("select all", () => {
	it("[ISSUE-3495-ITEM-6] with disableSelection the hidden select all cannot be ticked", async () => {
		const onDelete = vi.fn();
		render(
			<Grid
				disableSelection
				enableSelectAll
				enableDeleteAll
				onDelete={onDelete}
			/>,
		);
		await idle();
		const all = screen.queryByRole("checkbox", { name: "All" });
		if (all) expect(all).toBeDisabled();
	});

	it("[ISSUE-3495-ITEM-6] with prohibitMultiSelect the disabled select all looks disabled", async () => {
		render(<Grid enableSelectAll prohibitMultiSelect />);
		await idle();
		const label = screen
			.getByRole("checkbox", { name: "All" })
			.closest("label")!;
		expect(label).toHaveClass("Mui-disabled");
	});

	it("[ISSUE-3495-ITEM-6] with disableSelection Space cannot tick the hidden select all, so Delete does not delete everything", async () => {
		const user = userEvent.setup();
		const onDelete = vi.fn();
		render(
			<Grid
				disableSelection
				enableSelectAll
				enableDeleteAll
				onDelete={onDelete}
			/>,
		);
		await idle();
		const all = screen.getByRole("checkbox", { name: "All" });
		all.focus();
		expect(all).not.toHaveFocus();
		await user.keyboard(" ");
		expect(all).not.toBeChecked();
		expect(probe!.state.selectAll).toBe(false);
		const del = screen.getByRole("button", { name: "Delete" });
		expect(del).toHaveAttribute("aria-disabled", "true");
		fireEvent.click(del);
		expect(onDelete).not.toHaveBeenCalled();
	});

	it("[ISSUE-3495-ITEM-6] the select all and its caption follow disableSelection and prohibitMultiSelect changed after mount", async () => {
		const all = () => screen.getByRole("checkbox", { name: "All" });
		const caption = () => all().closest("label")!;
		const { rerender } = render(<Grid enableSelectAll disableSelection />);
		await idle();
		expect(all()).toBeDisabled();
		expect(caption()).toHaveClass("Mui-disabled");

		rerender(<Grid enableSelectAll />);
		expect(all()).toBeEnabled();
		expect(caption()).not.toHaveClass("Mui-disabled");

		rerender(<Grid enableSelectAll prohibitMultiSelect />);
		expect(all()).toBeDisabled();
		expect(caption()).toHaveClass("Mui-disabled");

		rerender(<Grid enableSelectAll />);
		expect(all()).toBeEnabled();
		expect(caption()).not.toHaveClass("Mui-disabled");
	});
});

describe("phone layout", () => {
	const onAddNew = () => [
		{ label: "New", onClick: vi.fn() },
		{ label: "Invite", icon: <Tune />, onClick: vi.fn() },
		{ label: "Import list", onClick: undefined, disableHint: "Not allowed" },
	];
	const headerButtons = () =>
		within(header())
			.getAllByRole("button")
			.map((button) => computeAccessibleName(button));
	const archive = customActions.slice(0, 1);

	it("[ISSUE-3495-ITEM-22] on a phone the add buttons after the first are entries of More options, below its other entries", async () => {
		stubViewport(320);
		const buttons = onAddNew();
		render(<Grid filterBar={undefined} onAddNew={buttons} />);
		await screen.findByRole("button", { name: "Search" });
		// the first one stays, named by its label (ActionButton small, ISSUE-3482-ITEM-1)
		expect(headerButtons()).toEqual(["Search", "More options", "New"]);
		await openMenu("More options");
		const menu = await screen.findByRole("menu");
		expect(
			within(menu)
				.getAllByRole("menuitem")
				.map((item) => item.textContent),
		).toEqual(["Columns", "Reset", "Invite", "Import listNot allowed"]);
		expect(within(menu).getByRole("separator")).toBeInTheDocument();
		expect(
			within(menu).getByRole("menuitem", { name: /Import list/ }),
		).toHaveAttribute("aria-disabled", "true");
		fireEvent.click(within(menu).getByRole("menuitem", { name: "Invite" }));
		expect(buttons[1].onClick).toHaveBeenCalledOnce();
		expect(buttons[0].onClick).not.toHaveBeenCalled();
		await waitFor(() =>
			expect(screen.queryByRole("menu")).not.toBeInTheDocument(),
		);
	});

	it("[ISSUE-3495-ITEM-22] on wider screens every add button is in the header", async () => {
		stubViewport(700);
		render(<Grid filterBar={undefined} onAddNew={onAddNew()} />);
		expect(
			await screen.findByRole("button", { name: "Invite" }),
		).toBeInTheDocument();
		expect(
			screen.queryByRole("button", { name: "More options" }),
		).not.toBeInTheDocument();
		expect(
			screen.getByRole("button", { name: "Import list" }),
		).toBeInTheDocument();
	});

	it("[ISSUE-3495-ITEM-22] on a phone Columns and Reset stay beside one add button, a third button beside it moves them into More options", async () => {
		stubViewport(320);
		const { rerender } = render(
			<Grid filterBar={undefined} onAddNew={vi.fn<() => void>()} />,
		);
		await screen.findByRole("button", { name: "Search" });
		expect(headerButtons()).toEqual(["Search", "Columns", "Reset", "New"]);

		rerender(
			<Grid
				filterBar={undefined}
				onAddNew={vi.fn<() => void>()}
				exporters={[makeExporter()]}
			/>,
		);
		expect(headerButtons()).toEqual(["Search", "More options", "New"]);

		// without an add button all four fit
		rerender(
			<Grid
				filterBar={undefined}
				exporters={[makeExporter()]}
				onImport={vi.fn()}
			/>,
		);
		expect(headerButtons()).toEqual([
			"Search",
			"Columns",
			"Reset",
			"Export",
			"Import",
		]);
	});

	it("[ISSUE-3495-ITEM-22] on a phone one custom action is an entry of More when select all, Edit and Delete are in the bar too", async () => {
		stubViewport(320);
		const { rerender } = render(
			<Grid
				enableSelectAll
				onEdit={vi.fn()}
				onDelete={vi.fn()}
				customDataActionButtons={archive}
			/>,
		);
		await idle();
		const bar = within(footer());
		expect(bar.queryByRole("button", { name: "Archive" })).toBeNull();
		await openMenu("More");
		expect(
			await screen.findByRole("menuitem", { name: "Archive" }),
		).toBeInTheDocument();

		// three actions leave room for it
		rerender(
			<Grid
				onEdit={vi.fn()}
				onDelete={vi.fn()}
				customDataActionButtons={archive}
			/>,
		);
		await waitFor(() =>
			expect(bar.getByRole("button", { name: "Archive" })).toBeInTheDocument(),
		);
		expect(bar.queryByRole("button", { name: "More" })).toBeNull();
	});

	it("[ISSUE-3495-ITEM-32] on a phone, opening the footer's More does not re-render its entries, and an entry hands its action the latest selection", async () => {
		stubViewport(320);
		// each action is asked on every render of its entry
		const isDisabled = vi.fn((numSelected: 0 | 1 | 2) => numSelected === 0);
		const onClick = vi.fn();
		const actions: DataGridCustomDataActionButton[] = [
			{ icon: <Tune />, label: "Archive", isDisabled, onClick },
			{ icon: <Refresh />, label: "Copy", isDisabled, onClick: vi.fn() },
		];
		render(<Grid customDataActionButtons={actions} />);
		await idle();
		select(["1", "2"]);
		isDisabled.mockClear();

		fireEvent.click(screen.getByRole("button", { name: "More" }));
		const archive = await screen.findByRole("menuitem", { name: "Archive" });
		select(["1", "2", "3"]);
		expect(isDisabled).not.toHaveBeenCalled();

		fireEvent.click(archive);
		expect(onClick).toHaveBeenCalledExactlyOnceWith(
			false,
			["1", "2", "3"],
			expect.objectContaining({ count: 3, rows: ROWS }),
		);
		await waitFor(() =>
			expect(screen.queryByRole("menu")).not.toBeInTheDocument(),
		);
	});

	it("[ISSUE-3495-ITEM-32] on a phone, opening More options does not re-render its add button entries", async () => {
		stubViewport(320);
		let reads = 0;
		// each entry shows its button's label
		const invite = {
			icon: <Tune />,
			onClick: vi.fn(),
			get label() {
				reads++;
				return "Invite";
			},
		};
		render(
			<Grid
				filterBar={undefined}
				onAddNew={[{ label: "New", onClick: vi.fn() }, invite]}
			/>,
		);
		await screen.findByRole("button", { name: "Search" });
		reads = 0;
		await openMenu("More options");
		const entry = await screen.findByRole("menuitem", { name: "Invite" });
		expect(reads).toBe(0);
		fireEvent.click(entry);
		expect(invite.onClick).toHaveBeenCalledOnce();
	});

	it("[ISSUE-3495-ITEM-22] the hidden select all takes no place on a phone, and keeps it on wider screens", async () => {
		stubViewport(320);
		render(<Grid onEdit={vi.fn()} customDataActionButtons={archive} />);
		await idle();
		expect(
			within(footer()).queryByRole("checkbox", { name: "All" }),
		).toBeNull();
		// no divider before the first action
		const bar = footer().querySelector("label")!.parentElement!;
		expect(bar.firstElementChild).toBe(footer().querySelector("label"));

		resizeTo(1200);
		const all = within(footer()).getByRole("checkbox", { name: "All" });
		expect(all.closest("label")).toHaveStyle({ opacity: "0" });
	});

	it("[ISSUE-3495-ITEM-22] on a phone the filtered count may break after the slash", async () => {
		stubViewport(320);
		render(
			<Grid
				loadData={() => ({ rowsTotal: 1234, rowsFiltered: 567, rows: ROWS })}
				classes={{ paginationText: "my-count" }}
			/>,
		);
		await idle();
		// what it shows; assistive technology reads the words (ISSUE-3495-ITEM-21)
		const count = within(footer().querySelector(".my-count")!).getByText(
			"#567/1,234",
		);
		expect(count.innerHTML).toBe("#567/<wbr>1,234");
	});
});

describe("refresh and the selection count", () => {
	const CLASSES = { paginationText: "my-count" };
	const countText = () => footer().querySelector(".my-count")!.textContent;
	const loadedIds = () => Object.values(probe!.state.rows).map((row) => row.id);
	const PEOPLE: DataGridRowData[] = [
		...ROWS,
		{ id: "3", name: "Carol", role: "user" },
	];
	/** the people whose name contains the search, 3 in total */
	const searchPeople = ({
		quickFilter,
	}: IDataGridLoadDataParameters): DataGridData => {
		const rows = PEOPLE.filter((row) =>
			(row.name as string).toLowerCase().includes(quickFilter.toLowerCase()),
		);
		return {
			rowsTotal: PEOPLE.length,
			rowsFiltered: quickFilter ? rows.length : undefined,
			rows,
		};
	};

	it("[ISSUE-3495-ITEM-26] Refresh clears the rows the user ticked, as every reload does, so Edit and Delete no longer act on a row that is gone", async () => {
		let rows = ROWS;
		const onSelectionChange = vi.fn();
		const onEdit = vi.fn();
		const onDelete = vi.fn();
		render(
			<Grid
				loadData={() => ({ rowsTotal: rows.length, rows })}
				onSelectionChange={onSelectionChange}
				onEdit={onEdit}
				onDelete={onDelete}
			/>,
		);
		await idle();
		select(["2"]);
		const edit = screen.getByRole("button", { name: "Edit" });
		const del = screen.getByRole("button", { name: "Delete" });
		expect(edit).toBeEnabled();
		onSelectionChange.mockClear();

		// Bob is deleted elsewhere
		rows = [ROWS[0]];
		await openMenu("Reset", "Refresh");
		await idle();
		expect(loadedIds()).toEqual(["1"]);
		expect(probe!.state).toMatchObject({ selectAll: false, selectedRows: [] });
		expect(onSelectionChange).toHaveBeenCalledExactlyOnceWith(false, []);
		expect(edit).toBeDisabled();
		expect(del).toHaveAttribute("aria-disabled", "true");
		fireEvent.click(edit);
		fireEvent.click(del);
		expect(onEdit).not.toHaveBeenCalled();
		expect(onDelete).not.toHaveBeenCalled();
	});

	it("[ISSUE-3495-ITEM-26] Refresh keeps select all on and drops the rows unticked from it, as every reload does", async () => {
		const onSelectionChange = vi.fn();
		render(<Grid enableSelectAll onSelectionChange={onSelectionChange} />);
		await idle();
		select(["1"], true);
		onSelectionChange.mockClear();

		await openMenu("Reset", "Refresh");
		await idle();
		expect(probe!.state).toMatchObject({ selectAll: true, selectedRows: [] });
		expect(onSelectionChange).toHaveBeenCalledExactlyOnceWith(true, []);
	});

	it("[ISSUE-3495-ITEM-26] Refresh without a selection reports no selection change", async () => {
		const onSelectionChange = vi.fn();
		render(<Grid onSelectionChange={onSelectionChange} />);
		await idle();
		onSelectionChange.mockClear();

		await openMenu("Reset", "Refresh");
		await idle();
		expect(loadedIds()).toEqual(["1", "2"]);
		expect(onSelectionChange).not.toHaveBeenCalled();
	});

	it("[ISSUE-3495-ITEM-26] Refresh keeps a selection the app controls, as every reload does, and the footer shows it", async () => {
		let rows = ROWS;
		const onSelectionChange = vi.fn();
		render(
			<Grid
				loadData={() => ({ rowsTotal: rows.length, rows })}
				selection={[false, ["2"]]}
				onSelectionChange={onSelectionChange}
				onEdit={vi.fn()}
				classes={CLASSES}
			/>,
		);
		await idle();
		onSelectionChange.mockClear();

		rows = [ROWS[0]];
		await openMenu("Reset", "Refresh");
		await idle();
		expect(loadedIds()).toEqual(["1"]);
		expect(probe!.state).toMatchObject({
			selectAll: false,
			selectedRows: ["2"],
		});
		expect(onSelectionChange).not.toHaveBeenCalled();
		expect(countText()).toBe("Selected: 1 Total: 1");
	});

	it("[ISSUE-3495-ITEM-26] after Refresh the select all checkbox no longer counts a kept limited select all as the first rows: the rows may have changed", async () => {
		render(
			<Grid
				// more rows than the limit: the checkbox reads "First 2"
				loadData={() => ({ rowsTotal: 5, rows: ROWS })}
				enableSelectAll
				limitSelectAll={2}
				selection={[false, ["1", "2"]]}
				onSelectionChange={vi.fn()}
			/>,
		);
		await idle();
		act(() =>
			probe!.setState((p) => ({
				...p,
				limitedSelectAll: { ids: ["1", "2"], limit: 2 },
			})),
		);
		const all = within(footer()).getByRole("checkbox", { name: /First 2/ });
		expect(all).toBeChecked();

		await openMenu("Reset", "Refresh");
		await idle();
		expect(probe!.state.selectedRows).toEqual(["1", "2"]);
		expect(all).not.toBeChecked();
		expect(all).toHaveAttribute("data-indeterminate", "true");
	});

	it("[ISSUE-3495-ITEM-26] the footer says how many rows are selected while a selection exists", async () => {
		render(<Grid classes={CLASSES} />);
		await idle();
		expect(countText()).toBe("Total: 2");
		select(["2"]);
		expect(countText()).toBe("Selected: 1 Total: 2");
		select(["1", "2"]);
		expect(countText()).toBe("Selected: 2 Total: 2");
		select([]);
		expect(countText()).toBe("Total: 2");
	});

	it("[ISSUE-3495-ITEM-26] with select all the footer counts the rows matching the filter minus those unticked, with the filtered count", async () => {
		render(
			<Grid
				loadData={() => ({ rowsTotal: 1000, rowsFiltered: 500, rows: ROWS })}
				enableSelectAll
				classes={CLASSES}
			/>,
		);
		await idle();
		select([], true);
		expect(countText()).toBe("Selected: 500 Filtered: 500 Total: 1,000");
		select(["1"], true);
		expect(countText()).toBe("Selected: 499 Filtered: 500 Total: 1,000");
	});

	it("[ISSUE-3495-ITEM-26] the selected count is translated, and each language orders and spaces it its own way", async () => {
		render(
			<Grid
				loadData={() => ({ rowsTotal: 12345, rowsFiltered: 1234, rows: ROWS })}
				classes={CLASSES}
			/>,
		);
		await idle();
		select(["1", "2"]);
		await act(() => ccI18n.changeLanguage("de"));
		expect(countText()).toBe("Ausgewählt: 2 Gefiltert: 1.234 Gesamt: 12.345");
		await act(() => ccI18n.changeLanguage("fr"));
		expect(countText()).toBe(
			"Sélectionné\u00a0: 2 Filtré\u00a0: 1\u202f234 Total\u00a0: 12\u202f345",
		);
	});

	it("[ISSUE-3495-ITEM-26] on a phone the selected count shows before the counts with a check mark, and assistive technology reads it in words", async () => {
		stubViewport(320);
		render(
			<Grid
				loadData={() => ({ rowsTotal: 10, rowsFiltered: 5, rows: ROWS })}
				enableSelectAll
				classes={CLASSES}
			/>,
		);
		await idle();
		const count = () => footer().querySelector<HTMLElement>(".my-count")!;
		const shown = () => count().querySelector<HTMLElement>("[aria-hidden]")!;
		expect(shown().textContent).toBe("#5/10");
		expect(shown().querySelector("svg")).toBeNull();

		select(["1"], true);
		expect(shown().textContent).toBe("4 #5/10");
		expect(isInaccessible(shown())).toBe(true);
		// a check mark before the selected count
		expect(shown().querySelector("[data-testid='CheckIcon']")).not.toBeNull();
		const words = within(count()).getByText(
			"Selected: 4 Filtered: 5 Total: 10",
		);
		expect(isInaccessible(words)).toBe(false);
	});

	it("[ISSUE-3495-ITEM-26] with a select all the app controls, a row unticked before the search no longer finds it does not lower the count: the one row found is selected, and Edit edits it", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const onEdit = vi.fn();
		render(
			<Grid
				loadData={searchPeople}
				enableSelectAll
				selection={[true, ["1"]]}
				onSelectionChange={vi.fn()}
				onEdit={onEdit}
				classes={CLASSES}
			/>,
		);
		await idle();

		// Alice, unticked, is not found
		typeSearch("bob");
		passDebounce();
		await idle();
		expect(loadedIds()).toEqual(["2"]);
		expect(probe!.state.selectedRows).toEqual(["1"]);
		const edit = screen.getByRole("button", { name: "Edit" });
		expect(edit).toBeEnabled();
		fireEvent.click(edit);
		expect(onEdit).toHaveBeenCalledExactlyOnceWith("2");
		expect(countText()).toBe("Selected: 1 Filtered: 1 Total: 3");
	});

	it("[ISSUE-3495-ITEM-26] with a select all the app controls and two rows found, both count, so Edit does not edit just one of them", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const onEdit = vi.fn();
		render(
			<Grid
				loadData={searchPeople}
				enableSelectAll
				selection={[true, ["1"]]}
				onSelectionChange={vi.fn()}
				onEdit={onEdit}
				classes={CLASSES}
			/>,
		);
		await idle();

		// Bob and Carol; Alice, unticked, is not found
		typeSearch("o");
		passDebounce();
		await idle();
		expect(loadedIds()).toEqual(["2", "3"]);
		const edit = screen.getByRole("button", { name: "Edit" });
		expect(edit).toBeDisabled();
		fireEvent.click(edit);
		expect(onEdit).not.toHaveBeenCalled();
		expect(countText()).toBe("Selected: 2 Filtered: 2 Total: 3");
	});
});
