import React, { useCallback, useState } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { createTheme, ThemeProvider } from "@mui/material";
import ccI18n from "../../src/i18n";
import DataGrid, {
	DataGridData,
	DataGridDispatch,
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
import {
	useDataGridFiltersActive,
	useDataGridResetFilters,
} from "../../src/standalone/DataGrid/DataGridUtils";
import type { IDataGridFilterBarProps } from "../../src/standalone/DataGrid/Header/FilterBar";

// MultiGrid reports the rendered row range as state.pages on every render, which
// overwrites what a test sets. Without it the test owns the paging; the cells and
// the empty state are MultiGrid's and Content's (samedis-care-issues#3472, samedis-care-issues#3493) and tested there.
vi.mock("../../src/standalone/Virtualized/MultiGrid", () => ({
	default: () => null,
}));

beforeAll(async () => {
	await ccI18n.changeLanguage("en");
	// jsdom has neither; MUI's useMediaQuery and the filter bar need them
	if (!("matchMedia" in window)) {
		Object.defineProperty(window, "matchMedia", {
			configurable: true,
			value: (query: string) =>
				({
					matches: false,
					media: query,
					onchange: null,
					addListener: () => {},
					removeListener: () => {},
					addEventListener: () => {},
					removeEventListener: () => {},
					dispatchEvent: () => false,
				}) as MediaQueryList,
		});
	}
	window.ResizeObserver ??= class {
		observe() {}
		unobserve() {}
		disconnect() {}
	} as never;
});

afterEach(() => {
	cleanup();
	vi.useRealTimers();
	vi.restoreAllMocks();
	probe = null;
	localStorage.clear();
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
/** 75 rows in pages of 25, the query is only recorded */
const paged = (p: IDataGridLoadDataParameters): DataGridData => ({
	rowsTotal: 75,
	rows: Array.from({ length: 25 }, (_, i) => ({
		id: String((p.page - 1) * 25 + i),
	})),
});

type Probe = {
	state: IDataGridState;
	setState: React.Dispatch<React.SetStateAction<IDataGridState>>;
	columnState: IDataGridColumnsState;
	setColumnState: React.Dispatch<React.SetStateAction<IDataGridColumnsState>>;
	filtersActive: boolean;
	resetFilters: () => void;
	widths: Record<string, number>;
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
	const filtersActive = useDataGridFiltersActive();
	const resetFilters = useDataGridResetFilters();
	const [widths] = useDataGridColumnsWidthState();
	probe = {
		state,
		setState,
		columnState,
		setColumnState,
		filtersActive,
		resetFilters,
		widths,
	};
	return null;
});

const Grid = (
	props: Partial<DataGridProps> & { gridRef?: React.Ref<DataGridDispatch> },
) => {
	const { gridRef, ...rest } = props;
	return (
		<ThemeProvider theme={theme}>
			<DataGrid
				ref={gridRef}
				columns={COLUMNS}
				loadData={ok}
				filterBar={ProbeBar}
				// the bar has no width in jsdom: 0 keeps it in the header
				enableFilterDialogWidth={0}
				{...rest}
			/>
		</ThemeProvider>
	);
};

/** no load running or queued */
const idle = () => waitFor(() => expect(probe?.state.refreshData).toBe(0));

describe("filters active / reset filters", () => {
	const DEFAULT_FILTER = [
		{
			field: "name",
			filter: { type: "contains" as const, value1: "a", value2: "" },
		},
	];

	it.each([
		[
			"a column filter emptied in the filter popup",
			{ type: "contains" as const, value1: "", value2: "" },
			undefined,
		],
		[
			"the default filter with an empty chained condition",
			{
				...DEFAULT_FILTER[0].filter,
				nextFilterType: "and" as const,
				nextFilter: undefined,
			},
			DEFAULT_FILTER,
		],
	])(
		"[ISSUE-3492-ITEM-10] does not count %s as an active filter",
		async (_name, filter, defaultFilter) => {
			render(<Grid defaultFilter={defaultFilter} />);
			await idle();
			act(() =>
				probe!.setColumnState((p) => ({
					...p,
					name: { ...p.name, filter },
				})),
			);
			expect(probe!.filtersActive).toBe(false);
		},
	);

	it.each([
		["a key set to undefined", { k: "v" }, { k: "v", x: undefined }],
		["a default key set to undefined", { k: "v", x: undefined }, { k: "v" }],
	])(
		"[ISSUE-3492-ITEM-10] does not count custom data with %s as an active filter",
		async (_name, defaultCustomData, customData) => {
			render(<Grid defaultCustomData={defaultCustomData} />);
			await idle();
			act(() => probe!.setState((p) => ({ ...p, customData })));
			expect(probe!.filtersActive).toBe(false);
		},
	);

	const setNameFilter =
		(filter: IDataGridColumnsState[string]["filter"]) => () =>
			act(() =>
				probe!.setColumnState((p) => ({
					...p,
					name: { ...p.name, filter },
				})),
			);

	it.each([
		[
			"a column filter with a value",
			undefined,
			setNameFilter({ type: "contains", value1: "b", value2: "" }),
		],
		[
			"an emptied default filter",
			DEFAULT_FILTER,
			setNameFilter({ type: "contains", value1: "", value2: "" }),
		],
		[
			"the default filter with a chained condition that has a value",
			DEFAULT_FILTER,
			setNameFilter({
				...DEFAULT_FILTER[0].filter,
				nextFilterType: "and",
				nextFilter: { type: "contains", value1: "b", value2: "" },
			}),
		],
		[
			"the default filter with another type",
			DEFAULT_FILTER,
			setNameFilter({ ...DEFAULT_FILTER[0].filter, type: "equals" }),
		],
		[
			"custom data with a value next to a key set to undefined",
			undefined,
			() =>
				act(() =>
					probe!.setState((p) => ({
						...p,
						customData: { x: undefined, y: "w" },
					})),
				),
		],
	])(
		"[ISSUE-3492-ITEM-10] still counts %s as an active filter",
		async (_name, defaultFilter, change) => {
			render(<Grid defaultFilter={defaultFilter} />);
			await idle();
			expect(probe!.filtersActive).toBe(false);
			change();
			expect(probe!.filtersActive).toBe(true);
		},
	);

	it("[ISSUE-3492-ITEM-6] a class instance in the custom data does not crash the grid", async () => {
		class DateRange {
			constructor(public from: string) {}
		}
		vi.spyOn(console, "error").mockImplementation(() => {});
		const range = new DateRange("2026-01-01");
		let thrown: unknown = null;
		try {
			render(<Grid defaultCustomData={{ range }} />);
		} catch (e) {
			thrown = e;
		}
		expect(thrown).toBeNull();
		await idle();
		expect(probe!.state.customData).toEqual({ range });
	});

	it.each([
		["a Map", new Map([["from", "2026-01-01"]])],
		["a function", () => "2026-01-01"],
	])(
		"[ISSUE-3492-ITEM-6] %s in the custom data does not crash the grid",
		async (_name, value) => {
			vi.spyOn(console, "error").mockImplementation(() => {});
			render(<Grid defaultCustomData={{ value }} />);
			await idle();
			expect(probe!.state.customData.value).toBe(value);
			expect(probe!.filtersActive).toBe(false);
		},
	);

	it("[ISSUE-3492-ITEM-6] a class instance the filter bar stores counts as a filter until it is the default's again", async () => {
		class DateRange {
			constructor(public from: string) {}
		}
		vi.spyOn(console, "error").mockImplementation(() => {});
		const defaultRange = new DateRange("2026-01-01");
		render(<Grid defaultCustomData={{ range: defaultRange }} />);
		await idle();
		expect(probe!.filtersActive).toBe(false);
		act(() =>
			probe!.setState((p) => ({
				...p,
				customData: { range: new DateRange("2026-02-01") },
			})),
		);
		expect(probe!.filtersActive).toBe(true);
		act(() => probe!.resetFilters());
		expect(probe!.state.customData.range).toBe(defaultRange);
		expect(probe!.filtersActive).toBe(false);
	});
});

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

const loadSpy = (impl: (p: IDataGridLoadDataParameters) => DataGridData = ok) =>
	vi.fn<(p: IDataGridLoadDataParameters) => DataGridData>(impl);

const setSearch = (search: string) =>
	act(() => probe!.setState((p) => ({ ...p, search })));

/**
 * A parent that holds the selection, starting with the selection passed (or
 * none), and passes every change back in, as BackendDataGridMultiSelect does
 */
const ControlledGrid = (props: Partial<DataGridProps>) => {
	const { onSelectionChange, selection: initialSelection, ...rest } = props;
	const [selection, setSelection] = useState<[boolean, string[]]>(
		initialSelection ?? [false, []],
	);
	const handleSelectionChange = useCallback(
		(invert: boolean, ids: string[]) => {
			setSelection([invert, ids]);
			onSelectionChange?.(invert, ids);
		},
		[onSelectionChange],
	);
	return (
		<Grid
			{...rest}
			selection={selection}
			onSelectionChange={handleSelectionChange}
		/>
	);
};

/** what a click on a row does (Content/Cell) */
const toggleRow = (id: string) =>
	act(() =>
		probe!.setState((p) => ({
			...p,
			selectedRows: p.selectedRows.includes(id)
				? p.selectedRows.filter((s) => s !== id)
				: [...p.selectedRows, id],
			selectionUpdatedByProps: false,
		})),
	);

describe("selection", () => {
	it("[ISSUE-3492-ITEM-1] a search keeps a selection set through the selection prop", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const onSelectionChange = vi.fn();
		const SEL: [boolean, string[]] = [false, ["1"]];
		const loadData = loadSpy();
		render(
			<Grid
				loadData={loadData}
				selection={SEL}
				onSelectionChange={onSelectionChange}
			/>,
		);
		await idle();
		loadData.mockClear();
		setSearch("a");
		passDebounce();
		await waitFor(() => expect(loadData).toHaveBeenCalled());
		await idle();
		expect(probe!.state.selectedRows).toEqual(["1"]);
	});

	it("[ISSUE-3492-ITEM-2] mounting with a selection prop does not report an empty selection", async () => {
		const onSelectionChange = vi.fn();
		render(
			<Grid selection={[false, ["1"]]} onSelectionChange={onSelectionChange} />,
		);
		await idle();
		expect(probe!.state.selectedRows).toEqual(["1"]);
		expect(onSelectionChange).not.toHaveBeenCalledWith(false, []);
	});

	it("[ISSUE-3492-ITEM-2] a parent that holds the selection keeps the one it mounts the grid with, and gets the user's first change", async () => {
		const onSelectionChange = vi.fn();
		render(
			<ControlledGrid
				selection={[false, ["1"]]}
				onSelectionChange={onSelectionChange}
			/>,
		);
		await idle();
		expect(onSelectionChange).not.toHaveBeenCalled();
		expect(probe!.state.selectedRows).toEqual(["1"]);
		toggleRow("2");
		expect(onSelectionChange.mock.calls).toEqual([[false, ["1", "2"]]]);
		expect(probe!.state.selectedRows).toEqual(["1", "2"]);
	});

	it("[ISSUE-3492-ITEM-2] a grid without the selection prop reports nothing when it mounts, then the user's first change", async () => {
		const onSelectionChange = vi.fn();
		render(<Grid onSelectionChange={onSelectionChange} />);
		await idle();
		expect(onSelectionChange).not.toHaveBeenCalled();
		toggleRow("2");
		expect(onSelectionChange.mock.calls).toEqual([[false, ["2"]]]);
	});

	it.each<[string, Partial<DataGridProps>]>([
		["with the selection prop", { selection: [false, ["1"]] }],
		["without the selection prop", {}],
	])(
		"[ISSUE-3492-ITEM-2] under StrictMode, a grid %s reports nothing when it mounts",
		async (_case, props) => {
			const onSelectionChange = vi.fn();
			render(
				<React.StrictMode>
					<Grid {...props} onSelectionChange={onSelectionChange} />
				</React.StrictMode>,
			);
			await idle();
			expect(onSelectionChange).not.toHaveBeenCalled();
			toggleRow("2");
			expect(onSelectionChange).toHaveBeenCalledTimes(1);
		},
	);

	it("[ISSUE-3492-ITEM-2] the grid shows the selection prop from its first render", async () => {
		const seen: string[][] = [];
		const LogBar = React.memo(function LogBar(p: IDataGridFilterBarProps) {
			seen.push(useDataGridState()[0].selectedRows);
			return <ProbeBar {...p} />;
		});
		render(<Grid filterBar={LogBar} selection={[false, ["1"]]} />);
		await idle();
		expect(seen.length).toBeGreaterThan(0);
		// every render
		expect(seen).toEqual(seen.map(() => ["1"]));
	});

	it.each<[string, (refreshWith: (token: string) => void) => void]>([
		["search", () => setSearch("a")],
		[
			"column filter",
			() =>
				act(() =>
					probe!.setColumnState((p) => ({
						...p,
						name: {
							...p.name,
							filter: { type: "contains", value1: "a", value2: "" },
						},
					})),
				),
		],
		[
			"sort",
			() =>
				act(() =>
					probe!.setColumnState((p) => ({
						...p,
						role: { ...p.role, sort: 1, sortOrder: 1 },
					})),
				),
		],
		[
			"custom data",
			() => act(() => probe!.setState((p) => ({ ...p, customData: { k: 1 } }))),
		],
		["forceRefreshToken", (refreshWith) => refreshWith("b")],
	])(
		"[ISSUE-3492-ITEM-1] a %s change keeps a controlled selection the user made, and reports nothing",
		async (_trigger, change) => {
			vi.useFakeTimers({ shouldAdvanceTime: true });
			const onSelectionChange = vi.fn();
			const loadData = loadSpy();
			const { rerender } = render(
				<ControlledGrid
					loadData={loadData}
					forceRefreshToken={"a"}
					onSelectionChange={onSelectionChange}
				/>,
			);
			await idle();
			toggleRow("2");
			expect(onSelectionChange).toHaveBeenLastCalledWith(false, ["2"]);
			onSelectionChange.mockClear();
			loadData.mockClear();
			change((token) =>
				rerender(
					<ControlledGrid
						loadData={loadData}
						forceRefreshToken={token}
						onSelectionChange={onSelectionChange}
					/>,
				),
			);
			passDebounce();
			await waitFor(() => expect(loadData).toHaveBeenCalled());
			await idle();
			expect(probe!.state.selectedRows).toEqual(["2"]);
			expect(onSelectionChange).not.toHaveBeenCalled();
		},
	);

	it("[ISSUE-3492-ITEM-1] a search keeps a controlled select all with its exceptions", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const loadData = loadSpy();
		render(<Grid loadData={loadData} selection={[true, ["2"]]} />);
		await idle();
		loadData.mockClear();
		setSearch("a");
		passDebounce();
		await waitFor(() => expect(loadData).toHaveBeenCalled());
		await idle();
		expect(probe!.state.selectAll).toBe(true);
		expect(probe!.state.selectedRows).toEqual(["2"]);
	});

	it("[ISSUE-3492-ITEM-1] a search still clears the ids of a selection without the selection prop", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const onSelectionChange = vi.fn();
		const loadData = loadSpy();
		render(<Grid loadData={loadData} onSelectionChange={onSelectionChange} />);
		await idle();
		toggleRow("2");
		expect(onSelectionChange).toHaveBeenLastCalledWith(false, ["2"]);
		loadData.mockClear();
		setSearch("a");
		passDebounce();
		await waitFor(() => expect(loadData).toHaveBeenCalled());
		await idle();
		expect(probe!.state.selectedRows).toEqual([]);
		expect(onSelectionChange).toHaveBeenLastCalledWith(false, []);
	});

	it("[ISSUE-3492-ITEM-1] after a search, a kept selection of the first rows no longer checks select all", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const loadData = loadSpy();
		render(
			<ControlledGrid loadData={loadData} enableSelectAll limitSelectAll={1} />,
		);
		await idle();
		const selectAll = screen.getByRole("checkbox", { name: "First 1" });
		fireEvent.click(selectAll);
		await waitFor(() => expect(probe!.state.selectedRows).toEqual(["1"]));
		expect(selectAll).toBeChecked();
		loadData.mockClear();
		setSearch("a");
		passDebounce();
		await waitFor(() => expect(loadData).toHaveBeenCalled());
		await idle();
		// still Alice, but no longer known to be the first row of this result
		expect(probe!.state.selectedRows).toEqual(["1"]);
		expect(selectAll).not.toBeChecked();
		expect(selectAll).toHaveAttribute("data-indeterminate", "true");
	});

	it("[ISSUE-3492-ITEM-1] a delete reports the emptied selection to the parent that set it", async () => {
		const onSelectionChange = vi.fn();
		const onDelete = vi.fn(() => Promise.resolve());
		render(
			<Grid
				selection={[false, ["1"]]}
				onSelectionChange={onSelectionChange}
				onDelete={onDelete}
			/>,
		);
		await idle();
		onSelectionChange.mockClear();
		fireEvent.click(screen.getByRole("button", { name: "Delete" }));
		await waitFor(() =>
			expect(onSelectionChange).toHaveBeenCalledWith(false, []),
		);
		expect(onDelete).toHaveBeenCalledWith(
			false,
			["1"],
			expect.anything(),
			expect.anything(),
		);
		expect(probe!.state.selectedRows).toEqual([]);
	});
});

describe("loading", () => {
	it("[ISSUE-3492-ITEM-17] an outdated load stops requesting pages once the query changed", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const page2 = deferred<DataGridData>();
		const loadData = vi.fn((p: IDataGridLoadDataParameters) =>
			p.quickFilter === "" && p.page === 2 ? page2.promise : paged(p),
		);
		render(<Grid loadData={loadData} />);
		await idle();
		// three pages in view: page 2 of the unfiltered list hangs
		act(() => probe!.setState((p) => ({ ...p, pages: [0, 2] })));
		await waitFor(() =>
			expect(loadData).toHaveBeenCalledWith(
				expect.objectContaining({ quickFilter: "", page: 2 }),
			),
		);
		setSearch("b");
		passDebounce();
		await waitFor(() =>
			expect(loadData).toHaveBeenCalledWith(
				expect.objectContaining({ quickFilter: "b", page: 3 }),
			),
		);
		await act(async () => {
			page2.resolve(paged({ page: 2 } as IDataGridLoadDataParameters));
			await page2.promise;
		});
		await idle();
		expect(loadData).not.toHaveBeenCalledWith(
			expect.objectContaining({ quickFilter: "", page: 3 }),
		);
	});
});

describe("loading: the signal", () => {
	type LoadData = (p: IDataGridLoadDataParameters) => Promise<DataGridData>;

	/** page 2 of the unfiltered list hangs until its signal aborts */
	const hangOnPage2: LoadData = (p) =>
		p.quickFilter === "" && p.page === 2
			? new Promise((_resolve, reject) =>
					p.signal?.addEventListener("abort", () =>
						reject(new DOMException("aborted", "AbortError")),
					),
				)
			: Promise.resolve(paged(p));

	/** three pages in view, page 2 of the unfiltered list is loading */
	const loadPage2 = async (loadData: ReturnType<typeof vi.fn<LoadData>>) => {
		await idle();
		act(() => probe!.setState((p) => ({ ...p, pages: [0, 2] })));
		await waitFor(() =>
			expect(loadData).toHaveBeenCalledWith(
				expect.objectContaining({ quickFilter: "", page: 2 }),
			),
		);
		return loadData.mock.lastCall![0].signal!;
	};

	it("[ISSUE-3492-ITEM-17] loadData gets a signal that aborts once a reload replaced the query", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const loadData = vi.fn<LoadData>(hangOnPage2);
		render(<Grid loadData={loadData} />);
		const signal = await loadPage2(loadData);
		expect(signal).toBeInstanceOf(AbortSignal);
		expect(signal.aborted).toBe(false);
		setSearch("b");
		passDebounce();
		await waitFor(() =>
			expect(loadData).toHaveBeenCalledWith(
				expect.objectContaining({ quickFilter: "b" }),
			),
		);
		expect(signal.aborted).toBe(true);
		const next = loadData.mock.lastCall![0].signal!;
		expect(next).not.toBe(signal);
		expect(next.aborted).toBe(false);
		await idle();
	});

	it("[ISSUE-3492-ITEM-17] a load of a replaced query that rejects (its abort) is neither logged nor shown", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const error = vi.spyOn(console, "error");
		const page2 = deferred<DataGridData>();
		const loadData = vi.fn<LoadData>((p) =>
			p.quickFilter === "" && p.page === 2
				? page2.promise
				: Promise.resolve(paged(p)),
		);
		render(<Grid loadData={loadData} />);
		await loadPage2(loadData);
		setSearch("b");
		passDebounce();
		await waitFor(() =>
			expect(loadData).toHaveBeenCalledWith(
				expect.objectContaining({ quickFilter: "b" }),
			),
		);
		// what fetch rejects with once its signal aborted
		await act(async () => {
			page2.reject(new DOMException("aborted", "AbortError"));
			await page2.promise.catch(() => {});
		});
		await idle();
		expect(probe!.state.dataLoadError).toBeNull();
		expect(probe!.state.rowsTotal).toBe(75);
		expect(error).not.toHaveBeenCalledWith(
			"[Components-Care] [DataGrid] LoadData: ",
			expect.anything(),
		);
	});

	it("[ISSUE-3492-ITEM-17] an unmount aborts the running load, which requests no further page", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const page2 = deferred<DataGridData>();
		const loadData = vi.fn<LoadData>((p) =>
			p.page === 2 ? page2.promise : Promise.resolve(paged(p)),
		);
		const { unmount } = render(<Grid loadData={loadData} />);
		const signal = await loadPage2(loadData);
		unmount();
		expect(signal.aborted).toBe(true);
		await act(async () => {
			page2.resolve(paged({ page: 2 } as IDataGridLoadDataParameters));
			await page2.promise;
		});
		await act(() => vi.advanceTimersByTimeAsync(700));
		expect(loadData).not.toHaveBeenCalledWith(
			expect.objectContaining({ page: 3 }),
		);
	});

	it("[ISSUE-3492-ITEM-17] an unmount drops the reload still waiting for its debounce", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const { unmount } = render(<Grid loadData={paged} />);
		await idle();
		setSearch("b");
		expect(vi.getTimerCount()).toBeGreaterThan(0);
		unmount();
		// nothing left to fire once the test environment is gone
		expect(vi.getTimerCount()).toBe(0);
	});

	it("[ISSUE-3492-ITEM-17] under StrictMode the remount's load shows the first page, the aborted one nothing", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const error = vi.spyOn(console, "error");
		// a backend that takes a moment and honours the signal
		const loadData = vi.fn<LoadData>(
			(p) =>
				new Promise((resolve, reject) => {
					p.signal?.addEventListener("abort", () =>
						reject(new DOMException("aborted", "AbortError")),
					);
					setTimeout(() => resolve(paged(p)), 10);
				}),
		);
		render(
			<React.StrictMode>
				<Grid loadData={loadData} />
			</React.StrictMode>,
		);
		await idle();
		expect(probe!.state.rows[0]).toEqual({ id: "0" });
		expect(probe!.state.rowsTotal).toBe(75);
		expect(probe!.state.dataLoadError).toBeNull();
		expect(error).not.toHaveBeenCalledWith(
			"[Components-Care] [DataGrid] LoadData: ",
			expect.anything(),
		);
	});
});

describe("limited select all: the signal", () => {
	type LoadData = (p: IDataGridLoadDataParameters) => Promise<DataGridData>;

	/** the promise chains of the loads settle (they run in microtasks) */
	const settle = () =>
		act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

	/** the first request of page 2 waits for release(), the others answer */
	const holdPage2 = () => {
		const page2 = deferred<DataGridData>();
		let held = false;
		const loadData = vi.fn<LoadData>((p) => {
			if (p.page !== 2 || held) return Promise.resolve(paged(p));
			held = true;
			return page2.promise;
		});
		const release = async () => {
			await act(async () => {
				page2.resolve(paged({ page: 2 } as IDataGridLoadDataParameters));
				await page2.promise;
			});
			await settle();
		};
		return { loadData, release };
	};

	/**
	 * Clicks "First 60" of the 75 rows: the grid has page 1, so select all
	 * requests page 2 and then page 3
	 * @returns The signal page 2 is requested with
	 */
	const selectFirst60 = async (
		loadData: ReturnType<typeof vi.fn<LoadData>>,
	) => {
		await idle();
		fireEvent.click(screen.getByRole("checkbox", { name: "First 60" }));
		await waitFor(() =>
			expect(loadData).toHaveBeenCalledWith(
				expect.objectContaining({ page: 2 }),
			),
		);
		const { signal } = loadData.mock.lastCall![0];
		expect(signal).toBeInstanceOf(AbortSignal);
		expect(signal!.aborted).toBe(false);
		return signal!;
	};

	const requestedPage3 = (
		loadData: ReturnType<typeof vi.fn<LoadData>>,
		quickFilter = "",
	) =>
		loadData.mock.calls.some(
			([p]) => p.page === 3 && p.quickFilter === quickFilter,
		);

	it("[ISSUE-3492-ITEM-30] an unmount aborts the request of the limited select all, which requests no further page", async () => {
		const { loadData, release } = holdPage2();
		const { unmount } = render(
			<Grid loadData={loadData} enableSelectAll limitSelectAll={60} />,
		);
		const signal = await selectFirst60(loadData);
		unmount();
		expect(signal.aborted).toBe(true);
		await release();
		expect(requestedPage3(loadData)).toBe(false);
	});

	it("[ISSUE-3492-ITEM-30] a later click aborts the request of the limited select all, which requests no further page", async () => {
		const { loadData, release } = holdPage2();
		render(<Grid loadData={loadData} enableSelectAll limitSelectAll={60} />);
		const signal = await selectFirst60(loadData);
		const selectAll = screen.getByRole("checkbox", { name: "First 60" });
		expect(selectAll).toHaveAttribute("aria-busy", "true");
		fireEvent.click(selectAll);
		expect(signal.aborted).toBe(true);
		expect(selectAll).not.toBeChecked();
		expect(selectAll).not.toHaveAttribute("aria-busy");
		await release();
		expect(requestedPage3(loadData)).toBe(false);
		expect(probe!.state.selectedRows).toEqual([]);

		// the click after it loads its rows to the end and selects them
		fireEvent.click(selectAll);
		await waitFor(() => expect(probe!.state.selectedRows).toHaveLength(60));
		expect(probe!.state.selectedRows).toEqual(
			Array.from({ length: 60 }, (_, i) => String(i)),
		);
		expect(selectAll).toBeChecked();
		expect(selectAll).not.toHaveAttribute("aria-busy");
	});

	it("[ISSUE-3492-ITEM-30] a reload aborts the request of the limited select all, which requests no further page of the old query", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const { loadData, release } = holdPage2();
		// the selection is kept over the reload (controlled)
		render(
			<ControlledGrid
				loadData={loadData}
				enableSelectAll
				limitSelectAll={60}
			/>,
		);
		const signal = await selectFirst60(loadData);
		const selectAll = screen.getByRole("checkbox", { name: "First 60" });
		setSearch("b");
		passDebounce();
		await waitFor(() =>
			expect(loadData).toHaveBeenCalledWith(
				expect.objectContaining({ quickFilter: "b" }),
			),
		);
		expect(signal.aborted).toBe(true);
		// the click is dropped: the checkbox shows the selection it started from
		expect(selectAll).not.toHaveAttribute("aria-busy");
		expect(selectAll).not.toBeChecked();
		await release();
		await idle();
		expect(requestedPage3(loadData)).toBe(false);
		expect(probe!.state.selectedRows).toEqual([]);
	});

	it("[ISSUE-3492-ITEM-30] the request a later click aborted rejects, which is neither logged nor reported", async () => {
		const error = vi.spyOn(console, "error");
		const onError = vi.fn();
		// a backend that honours the signal, as fetch does
		const loadData = vi.fn<LoadData>((p) =>
			p.page === 2
				? new Promise((_resolve, reject) =>
						p.signal?.addEventListener("abort", () =>
							reject(new DOMException("aborted", "AbortError")),
						),
					)
				: Promise.resolve(paged(p)),
		);
		render(
			<Grid
				loadData={loadData}
				enableSelectAll
				limitSelectAll={60}
				onError={onError}
			/>,
		);
		const signal = await selectFirst60(loadData);
		fireEvent.click(screen.getByRole("checkbox", { name: "First 60" }));
		expect(signal.aborted).toBe(true);
		await settle();
		expect(onError).not.toHaveBeenCalled();
		expect(error).not.toHaveBeenCalledWith(
			"[Components-Care] [DataGrid] Select all: ",
			expect.anything(),
		);
	});

	/** the props that turn select all off: each disables its checkbox */
	const SELECT_ALL_OFF: [string, Partial<DataGridProps>][] = [
		["enableSelectAll false", { enableSelectAll: false }],
		["disableSelection", { disableSelection: true }],
		["prohibitMultiSelect", { prohibitMultiSelect: true }],
	];

	it.each(SELECT_ALL_OFF)(
		"[ISSUE-3492-ITEM-35] %s while the limited select all loads aborts its request, and what it loads selects nothing",
		async (_prop, off) => {
			const { loadData, release } = holdPage2();
			const onSelectionChange = vi.fn();
			const { rerender } = render(
				<Grid
					loadData={loadData}
					enableSelectAll
					limitSelectAll={60}
					onSelectionChange={onSelectionChange}
				/>,
			);
			const signal = await selectFirst60(loadData);
			onSelectionChange.mockClear();
			rerender(
				<Grid
					loadData={loadData}
					enableSelectAll
					limitSelectAll={60}
					onSelectionChange={onSelectionChange}
					{...off}
				/>,
			);
			expect(signal.aborted).toBe(true);
			await release();
			expect(requestedPage3(loadData)).toBe(false);
			expect(probe!.state.selectAll).toBe(false);
			expect(probe!.state.selectedRows).toEqual([]);
			expect(probe!.state.limitedSelectAll).toBeNull();
			expect(onSelectionChange).not.toHaveBeenCalled();
		},
	);

	it.each(SELECT_ALL_OFF)(
		"[ISSUE-3492-ITEM-35] select all on again after %s shows the selection as it is, and a click selects the first rows",
		async (_prop, off) => {
			const { loadData, release } = holdPage2();
			const { rerender } = render(
				<Grid loadData={loadData} enableSelectAll limitSelectAll={60} />,
			);
			const signal = await selectFirst60(loadData);
			rerender(
				<Grid
					loadData={loadData}
					enableSelectAll
					limitSelectAll={60}
					{...off}
				/>,
			);
			rerender(
				<Grid loadData={loadData} enableSelectAll limitSelectAll={60} />,
			);
			expect(signal.aborted).toBe(true);
			const selectAll = screen.getByRole("checkbox", { name: "First 60" });
			expect(selectAll).toBeEnabled();
			expect(selectAll).not.toBeChecked();
			expect(selectAll).not.toHaveAttribute("aria-busy");
			await release();
			expect(probe!.state.selectedRows).toEqual([]);
			expect(selectAll).not.toBeChecked();

			fireEvent.click(selectAll);
			await waitFor(() => expect(probe!.state.selectedRows).toHaveLength(60));
			expect(probe!.state.selectedRows).toEqual(
				Array.from({ length: 60 }, (_, i) => String(i)),
			);
			expect(selectAll).toBeChecked();
			expect(selectAll).not.toHaveAttribute("aria-busy");
		},
	);

	it.each([
		["10", 10, "First 10"],
		["undefined", undefined, "All"],
	])(
		"[ISSUE-3492-ITEM-36] limitSelectAll changed to %s while the limited select all loads aborts its request, and what it loads selects nothing",
		async (_limit, limitSelectAll, label) => {
			const { loadData, release } = holdPage2();
			const onSelectionChange = vi.fn();
			const { rerender } = render(
				<Grid
					loadData={loadData}
					enableSelectAll
					limitSelectAll={60}
					onSelectionChange={onSelectionChange}
				/>,
			);
			const signal = await selectFirst60(loadData);
			onSelectionChange.mockClear();
			rerender(
				<Grid
					loadData={loadData}
					enableSelectAll
					limitSelectAll={limitSelectAll}
					onSelectionChange={onSelectionChange}
				/>,
			);
			expect(signal.aborted).toBe(true);
			const selectAll = screen.getByRole("checkbox", { name: label });
			expect(selectAll).not.toBeChecked();
			expect(selectAll).not.toHaveAttribute("aria-busy");
			await release();
			expect(requestedPage3(loadData)).toBe(false);
			expect(probe!.state.selectAll).toBe(false);
			expect(probe!.state.selectedRows).toEqual([]);
			expect(probe!.state.limitedSelectAll).toBeNull();
			expect(onSelectionChange).not.toHaveBeenCalled();
			expect(selectAll).not.toBeChecked();
		},
	);

	it("[ISSUE-3492-ITEM-36] a click after limitSelectAll changed while the limited select all loaded selects the first rows by the new limit", async () => {
		const { loadData, release } = holdPage2();
		const { rerender } = render(
			<Grid loadData={loadData} enableSelectAll limitSelectAll={60} />,
		);
		await selectFirst60(loadData);
		rerender(<Grid loadData={loadData} enableSelectAll limitSelectAll={10} />);
		await release();
		const selectAll = screen.getByRole("checkbox", { name: "First 10" });
		fireEvent.click(selectAll);
		await waitFor(() => expect(probe!.state.selectedRows).toHaveLength(10));
		expect(probe!.state.selectedRows).toEqual(
			Array.from({ length: 10 }, (_, i) => String(i)),
		);
		expect(selectAll).toBeChecked();
		expect(selectAll).not.toHaveAttribute("aria-busy");
	});

	it("[ISSUE-3492-ITEM-36] limitSelectAll changed and changed back while the limited select all loads leaves it ended: the checkbox shows the selection as it is", async () => {
		const { loadData, release } = holdPage2();
		const { rerender } = render(
			<Grid loadData={loadData} enableSelectAll limitSelectAll={60} />,
		);
		const signal = await selectFirst60(loadData);
		rerender(<Grid loadData={loadData} enableSelectAll limitSelectAll={10} />);
		rerender(<Grid loadData={loadData} enableSelectAll limitSelectAll={60} />);
		expect(signal.aborted).toBe(true);
		const selectAll = screen.getByRole("checkbox", { name: "First 60" });
		expect(selectAll).not.toBeChecked();
		expect(selectAll).not.toHaveAttribute("aria-busy");
		await release();
		expect(requestedPage3(loadData)).toBe(false);
		expect(probe!.state.selectedRows).toEqual([]);
		expect(selectAll).not.toBeChecked();
	});

	it("[ISSUE-3492-ITEM-36] a rerender with the same limitSelectAll keeps the limited select all loading, which selects the first rows", async () => {
		const { loadData, release } = holdPage2();
		const { rerender } = render(
			<Grid loadData={loadData} enableSelectAll limitSelectAll={60} />,
		);
		const signal = await selectFirst60(loadData);
		rerender(<Grid loadData={loadData} enableSelectAll limitSelectAll={60} />);
		expect(signal.aborted).toBe(false);
		const selectAll = screen.getByRole("checkbox", { name: "First 60" });
		expect(selectAll).toHaveAttribute("aria-busy", "true");
		await release();
		await waitFor(() => expect(probe!.state.selectedRows).toHaveLength(60));
		expect(probe!.state.selectedRows).toEqual(
			Array.from({ length: 60 }, (_, i) => String(i)),
		);
		expect(selectAll).toBeChecked();
		expect(selectAll).not.toHaveAttribute("aria-busy");
	});
});

describe("limited select all: a changed limit", () => {
	/** the first n of the 75 rows, by id */
	const first = (n: number) => Array.from({ length: n }, (_, i) => String(i));
	/** 75 rows, the last page ends them */
	const loadData = (p: IDataGridLoadDataParameters): DataGridData => ({
		rowsTotal: 75,
		rows: first(75)
			.slice((p.page - 1) * p.rows, p.page * p.rows)
			.map((id) => ({ id })),
	});

	/**
	 * Clicks the select all checkbox of the 75 rows, labelled label under
	 * limitSelectAll limit, and waits until it has selected its rows
	 * @returns Rerenders the grid with another limitSelectAll
	 */
	const selectLimited = async (
		limit: number,
		label: string,
		onSelectionChange = vi.fn(),
	) => {
		const grid = (limitSelectAll: number | undefined) => (
			<Grid
				loadData={loadData}
				enableSelectAll
				limitSelectAll={limitSelectAll}
				onSelectionChange={onSelectionChange}
			/>
		);
		const { rerender } = render(grid(limit));
		await idle();
		const selectAll = screen.getByRole("checkbox", { name: label });
		fireEvent.click(selectAll);
		await waitFor(() =>
			expect(probe!.state.selectedRows).toHaveLength(Math.min(limit, 75)),
		);
		expect(selectAll).toBeChecked();
		onSelectionChange.mockClear();
		return (limitSelectAll: number | undefined) =>
			rerender(grid(limitSelectAll));
	};

	it("[ISSUE-3492-ITEM-37] limitSelectAll changed to 10 after 'First 60' selected its rows: 'First 10' is indeterminate over the 60, and a click selects the first 10", async () => {
		const onSelectionChange = vi.fn();
		const setLimit = await selectLimited(60, "First 60", onSelectionChange);
		setLimit(10);
		const selectAll = screen.getByRole("checkbox", { name: "First 10" });
		expect(selectAll).not.toBeChecked();
		expect(selectAll).toHaveAttribute("data-indeterminate", "true");
		expect(probe!.state.selectedRows).toEqual(first(60));
		expect(onSelectionChange).not.toHaveBeenCalled();

		fireEvent.click(selectAll);
		await waitFor(() => expect(probe!.state.selectedRows).toEqual(first(10)));
		expect(onSelectionChange).toHaveBeenLastCalledWith(false, first(10));
		expect(selectAll).toBeChecked();
	});

	it("[ISSUE-3492-ITEM-37] limitSelectAll removed after 'First 60' selected its rows: 'All' is indeterminate over the 60, and a click selects all", async () => {
		const onSelectionChange = vi.fn();
		const setLimit = await selectLimited(60, "First 60", onSelectionChange);
		setLimit(undefined);
		const selectAll = screen.getByRole("checkbox", { name: "All" });
		expect(selectAll).not.toBeChecked();
		expect(selectAll).toHaveAttribute("data-indeterminate", "true");
		expect(onSelectionChange).not.toHaveBeenCalled();

		fireEvent.click(selectAll);
		expect(probe!.state.selectAll).toBe(true);
		expect(probe!.state.selectedRows).toEqual([]);
		expect(onSelectionChange).toHaveBeenLastCalledWith(true, []);
		expect(selectAll).toBeChecked();
	});

	it.each([
		[61, "First 61"],
		[100, "All"],
	])(
		"[ISSUE-3492-ITEM-37] limitSelectAll raised to %s after 'First 60' selected 60 of the 75 rows: '%s' is indeterminate, the 60 are not the first rows by it",
		async (limit, label) => {
			const setLimit = await selectLimited(60, "First 60");
			setLimit(limit);
			const selectAll = screen.getByRole("checkbox", { name: label });
			expect(selectAll).not.toBeChecked();
			expect(selectAll).toHaveAttribute("data-indeterminate", "true");
		},
	);

	it("[ISSUE-3492-ITEM-37] limitSelectAll changed and changed back after 'First 60' selected its rows: the checkbox is checked again, they are still the first 60", async () => {
		const setLimit = await selectLimited(60, "First 60");
		setLimit(10);
		expect(
			screen.getByRole("checkbox", { name: "First 10" }),
		).not.toBeChecked();
		setLimit(60);
		expect(screen.getByRole("checkbox", { name: "First 60" })).toBeChecked();
	});

	it.each([
		[75, "All", true],
		[80, "All", true],
		[74, "First 74", false],
	])(
		"[ISSUE-3492-ITEM-37] 'All' under limitSelectAll 100 selected all 75 rows: under a limit of %s, '%s' is checked: %s",
		async (limit, label, checked) => {
			const setLimit = await selectLimited(100, "All");
			expect(probe!.state.selectedRows).toEqual(first(75));
			setLimit(limit);
			const selectAll = screen.getByRole("checkbox", { name: label });
			if (checked) expect(selectAll).toBeChecked();
			else {
				expect(selectAll).not.toBeChecked();
				expect(selectAll).toHaveAttribute("data-indeterminate", "true");
			}
		},
	);
});

describe("limited select all: repeated rows", () => {
	it("[ISSUE-3492-ITEM-33] a record added after the grid loaded page 1 makes page 2 repeat a row, which select all selects once, and it still selects the limit", async () => {
		const onSelectionChange = vi.fn();
		const before = Array.from({ length: 75 }, (_, i) => ({ id: String(i) }));
		// added in front once the grid has page 1: page 2 starts with its last row
		const after = [{ id: "new" }, ...before];
		const loadData = vi.fn((p: IDataGridLoadDataParameters): DataGridData => {
			const source = p.page === 1 ? before : after;
			return {
				rowsTotal: source.length,
				rows: source.slice((p.page - 1) * p.rows, p.page * p.rows),
			};
		});
		render(
			<Grid
				loadData={loadData}
				rowsPerPage={25}
				enableSelectAll
				limitSelectAll={50}
				onSelectionChange={onSelectionChange}
			/>,
		);
		await idle();
		const selectAll = screen.getByRole("checkbox", { name: "First 50" });
		fireEvent.click(selectAll);
		await waitFor(() => expect(probe!.state.selectedRows).toHaveLength(50));
		const first50 = before.slice(0, 50).map((row) => row.id);
		expect(probe!.state.selectedRows).toEqual(first50);
		expect(onSelectionChange).toHaveBeenLastCalledWith(false, first50);
		expect(selectAll).toBeChecked();
	});
});
