import fs from "node:fs";
import path from "node:path";
import React, { useCallback, useContext, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import { createTheme, Menu, MenuItem, ThemeProvider } from "@mui/material";
import {
	computeAccessibleDescription,
	computeAccessibleName,
} from "dom-accessibility-api";
import ccI18n from "../../src/i18n";
import isTouchDevice from "../../src/utils/isTouchDevice";
import DataGrid, {
	DataGridData,
	DataGridProps,
	DataGridRowData,
	DataGridUpdateRowContext,
	IDataGridColumnDef,
	IDataGridColumnsState,
	IDataGridLoadDataParameters,
	IDataGridState,
	useDataGridColumnState,
	useDataGridColumnsWidthState,
	useDataGridState,
} from "../../src/standalone/DataGrid/DataGrid";
import type { IDataGridFilterBarProps } from "../../src/standalone/DataGrid/Header/FilterBar";
import type { IDataGridContentSelectRowViewProps } from "../../src/standalone/DataGrid/Content/SelectRowView";

// The content of the grid (Content/: cells, column headers, rows). Unlike
// DataGridCore.test.tsx, MultiGrid is real here. AutoSizer measures nothing in
// jsdom (offsetWidth 0), so it is given a size: the real MultiGrid then renders
// the cells, react-window computes the visible range, and Content's first
// resize runs.
const SIZE = { width: 1000, height: 500 };
vi.mock("react-virtualized-auto-sizer", () => ({
	AutoSizer: (props: {
		onResize?: (s: { width: number; height: number }) => void;
		renderProp: (s: { width: number; height: number }) => React.ReactNode;
	}) => {
		const { onResize, renderProp } = props;
		useEffect(() => onResize?.(SIZE), [onResize]);
		return <>{renderProp(SIZE)}</>;
	},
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
	// MultiGrid syncs the panes with scrollTo, which jsdom lacks. Writable, so
	// that a test can replace it on one pane.
	if (!("scrollTo" in Element.prototype))
		Object.defineProperty(Element.prototype, "scrollTo", {
			configurable: true,
			writable: true,
			value: () => {},
		});
});
afterEach(() => {
	cleanup();
	vi.useRealTimers();
	vi.restoreAllMocks();
	probe = null;
});

const theme = createTheme();
const COLUMNS: IDataGridColumnDef[] = [
	{
		field: "name",
		headerName: "Name",
		type: "string",
		sortable: true,
		filterable: true,
	},
	{ field: "role", headerName: "Role", type: "string", sortable: true },
	{ field: "note", headerName: "Note", type: "string" },
];
const ROWS: DataGridRowData[] = [
	{ id: "1", name: "Alice", role: "admin", note: "n1" },
	{ id: "2", name: "Bob", role: "user", note: "n2" },
	{ id: "3", name: "Carol", role: "user", note: "n3" },
];
const ok = (): DataGridData => ({ rowsTotal: ROWS.length, rows: ROWS });
const loadSpy = (impl: (p: IDataGridLoadDataParameters) => DataGridData = ok) =>
	vi.fn<(p: IDataGridLoadDataParameters) => DataGridData>(impl);

type Probe = {
	state: IDataGridState;
	setState: React.Dispatch<React.SetStateAction<IDataGridState>>;
	columnState: IDataGridColumnsState;
	widths: Record<string, number>;
};
let probe: Probe | null = null;
/**
 * A filter bar renders inside all of the grid's providers, so it can read the
 * grid's state through the exported hooks, as app filter bars do
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const ProbeBar = React.memo(function ProbeBar(_p: IDataGridFilterBarProps) {
	const [state, setState] = useDataGridState();
	const [columnState] = useDataGridColumnState();
	const [widths] = useDataGridColumnsWidthState();
	probe = { state, setState, columnState, widths };
	return null;
});

const Grid = (props: Partial<DataGridProps>) => (
	<ThemeProvider theme={theme}>
		<DataGrid
			columns={COLUMNS}
			loadData={ok}
			filterBar={ProbeBar}
			// the bar has no width in jsdom: 0 keeps it in the header
			enableFilterDialogWidth={0}
			classes={{ columnHeaderResizer: "probe-resizer", cell: "probe-cell" }}
			{...props}
		/>
	</ThemeProvider>
);
/** no load running or queued */
const idle = () => waitFor(() => expect(probe?.state.refreshData).toBe(0));
/** the first render's width distribution has run */
const sized = () =>
	waitFor(() => expect(probe?.state.initialResize).toBe(true));
/** past the 500ms debounce of the reload after a query change */
const passDebounce = () => act(() => void vi.advanceTimersByTime(700));

// DOM helpers. Data cells are found by class; the header content carries
// `column-header-<field>`, the data cells `column-<field>`. `[class~=…]`
// also works for a field with a dot. A row's cells are found by position
// (react-window's rows and offsets), not by class, so that they include the
// filler column whatever classes it gets.
const cellOf = (c: HTMLElement, text: string) =>
	within(c).getByText(text).closest<HTMLElement>(".CcDataGrid-dataCell")!;
const topOffset = (cell: HTMLElement) =>
	cell.style.transform.match(/,\s*([\d.]+)px/)?.[1];
/**
 * the cells of the row that holds `text` (both body panes, the checkbox and
 * the filler included), by their shared top offset
 */
const rowCells = (c: HTMLElement, text: string) => {
	const top = topOffset(cellOf(c, text));
	return Array.from(
		c.querySelectorAll<HTMLElement>(
			'[class*="CcMultiGrid-bottom"] [role="row"] > *',
		),
	).filter((other) => topOffset(other) === top);
};
const rowCheckbox = (c: HTMLElement, text: string) =>
	rowCells(c, text)
		.map((cell) => cell.querySelector<HTMLInputElement>("input[type=checkbox]"))
		.find(Boolean);
const headerWrapper = (c: HTMLElement, field: string) =>
	c.querySelector<HTMLElement>(`[class~="column-header-${field}"]`)!;
const resizer = (c: HTMLElement, field: string) =>
	headerWrapper(c, field).querySelector<HTMLElement>(".probe-resizer")!;
/** a header's filter button */
const filterButton = (c: HTMLElement, field: string) =>
	within(headerWrapper(c, field)).getByRole("button", { name: /filter/i });
/**
 * The pointer's x position: a press on a resize handle sets it, every move
 * advances it. The moves carry both clientX and movementX, so the tests hold
 * for a resize computed from either.
 */
let pointerX = 0;
/** a mouse down on a column's resize handle */
const pressResizer = (
	c: HTMLElement,
	field: string,
	init: MouseEventInit = {},
) => {
	pointerX = 500;
	fireEvent.mouseDown(resizer(c, field), { clientX: pointerX, ...init });
};
/** a mouse move on the document, where the resize listens */
const mouseMove = (movementX: number, buttons = 1) => {
	pointerX += movementX;
	const evt = new MouseEvent("mousemove", {
		bubbles: true,
		cancelable: true,
		buttons,
		clientX: pointerX,
	});
	// jsdom's MouseEventInit has no movementX
	Object.defineProperty(evt, "movementX", { value: movementX });
	act(() => void document.dispatchEvent(evt));
};
const mouseUp = () =>
	act(() => void document.dispatchEvent(new MouseEvent("mouseup")));
/**
 * a column's resize handle, by the header's label: the header's
 * `column-header-<field>` class splits in two when the field has a space
 */
const resizerOfLabel = (c: HTMLElement, label: string) =>
	Array.from(c.querySelectorAll<HTMLElement>(".CcDataGrid-headerCell"))
		.find((cell) => within(cell).queryByText(label))!
		.querySelector<HTMLElement>(".probe-resizer")!;
/**
 * jsdom has no layout (every box is 0px): let auto-fit's measurement report a
 * data cell's width as 20px per character plus its 2 x 16px padding. A header
 * cell stays 0px, or with `headers` measures as a data cell with its text does.
 */
const mockMeasureWidth = (headers = false) =>
	vi
		.spyOn(Element.prototype, "getBoundingClientRect")
		.mockImplementation(function (this: Element) {
			return this.matches(".CcDataGrid-dataCell") ||
				(headers && this.matches(".CcDataGrid-headerCell"))
				? new DOMRect(0, 0, (this.textContent ?? "").length * 20 + 32, 0)
				: new DOMRect();
		});

describe("Cell / SelectRow: selection", () => {
	it("[ISSUE-3493-ITEM-13] every row checkbox has a name, and the rows' checkboxes can be told apart", async () => {
		const { container } = render(<Grid />);
		await screen.findByText("Alice");
		const boxes = ["Alice", "Bob", "Carol"].map((name) =>
			rowCheckbox(container, name)!,
		);
		const names = boxes.map((box) => computeAccessibleName(box));
		expect(
			names.filter((name) => name === ""),
			"unnamed checkboxes",
		).toEqual([]);
		const labels = boxes.map(
			(box, i) => `${names[i]} ${computeAccessibleDescription(box)}`,
		);
		expect(new Set(labels).size).toBe(boxes.length);
	});

	it("[ISSUE-3493-ITEM-13] a row checkbox is named after the first visible column that shows text, rendered values included", async () => {
		const cols: IDataGridColumnDef[] = [
			{ field: "picture", headerName: "Picture", type: null },
			{ field: "count", headerName: "Count", type: "number" },
			{ field: "title", headerName: "Title", type: "string" },
		];
		const rows: DataGridRowData[] = [
			// a rendered value, as BackendDataGrid's rows hold them
			{
				id: "1",
				picture: <img alt="" />,
				count: 7,
				title: (
					<span>
						{false}
						<b>Infusion</b> pump{"  "}
					</span>
				),
			},
			// a text column without text: the first column that shows text
			{ id: "2", picture: null, count: 42, title: "" },
		];
		const { container } = render(
			<Grid
				columns={cols}
				loadData={() => ({ rowsTotal: rows.length, rows })}
			/>,
		);
		await screen.findByText("Infusion");
		expect(rowCheckbox(container, "Infusion")).toHaveAccessibleName(
			"Select Infusion pump",
		);
		expect(rowCheckbox(container, "42")).toHaveAccessibleName("Select 42");
	});

	it("[ISSUE-3493-ITEM-13] the label follows the columns as the user shows, hides and pins them", async () => {
		const { container } = render(<Grid />);
		await screen.findByText("Alice");
		await idle();
		expect(rowCheckbox(container, "Alice")).toHaveAccessibleName(
			"Select Alice",
		);
		act(() =>
			probe!.setState((prev) => ({
				...prev,
				columnHidden: { ...prev.columnHidden, name: true },
			})),
		);
		expect(rowCheckbox(container, "admin")).toHaveAccessibleName(
			"Select admin",
		);
		act(() =>
			probe!.setState((prev) => ({
				...prev,
				columnHidden: { ...prev.columnHidden, name: false },
				columnPinned: { ...prev.columnPinned, role: true },
			})),
		);
		expect(rowCheckbox(container, "Alice")).toHaveAccessibleName(
			"Select admin",
		);
	});

	it("[ISSUE-3493-ITEM-13] getRowLabel names the rows; a row without a label is still a named checkbox", async () => {
		const getRowLabel = vi.fn((row: DataGridRowData) =>
			row.id === "2" ? "" : `${row.name as string} (${row.role as string})`,
		);
		const { container } = render(<Grid getRowLabel={getRowLabel} />);
		await screen.findByText("Alice");
		expect(rowCheckbox(container, "Alice")).toHaveAccessibleName(
			"Select Alice (admin)",
		);
		expect(rowCheckbox(container, "Bob")).toHaveAccessibleName("Select row");
		expect(getRowLabel).toHaveBeenCalledWith(
			expect.objectContaining({ id: "3", name: "Carol" }),
		);
	});

	it("[ISSUE-3493-ITEM-13] a row refused by canSelectRow keeps its name", async () => {
		const { container } = render(<Grid canSelectRow={(r) => r.id !== "1"} />);
		await screen.findByText("Alice");
		const box = rowCheckbox(container, "Alice");
		expect(box).toBeDisabled();
		expect(box).toHaveAccessibleName("Select Alice");
	});

	it("[ISSUE-3493-ITEM-13] customSelectionControl gets the row label", async () => {
		const seen: IDataGridContentSelectRowViewProps[] = [];
		const Control = (p: IDataGridContentSelectRowViewProps) => {
			seen.push(p);
			return <button aria-label={`Open ${p.rowLabel}`} />;
		};
		render(<Grid customSelectionControl={Control} />);
		await screen.findByText("Alice");
		expect(
			screen.getByRole("button", { name: "Open Carol" }),
		).toBeInTheDocument();
		expect(seen).toContainEqual(
			expect.objectContaining({ id: "2", rowLabel: "Bob" }),
		);
	});

	it("[ISSUE-3493-ITEM-18] with prohibitMultiSelect the row controls say that only one row can be selected", async () => {
		const { container } = render(<Grid prohibitMultiSelect />);
		await screen.findByText("Alice");
		const radios = screen.queryAllByRole("radio");
		const box = rowCheckbox(container, "Alice");
		const singleChoice =
			radios.length === ROWS.length ||
			(!!box && computeAccessibleDescription(box) !== "");
		expect(
			singleChoice,
			"checkboxes that replace each other, with nothing to say so",
		).toBe(true);
	});

	it("[ISSUE-3493-ITEM-18] with prohibitMultiSelect every row checkbox says that only one row can be selected", async () => {
		const { container } = render(<Grid prohibitMultiSelect />);
		await screen.findByText("Alice");
		expect(screen.queryAllByRole("radio")).toEqual([]);
		for (const name of ["Alice", "Bob", "Carol"]) {
			const box = rowCheckbox(container, name)!;
			expect(box).toHaveAccessibleName(`Select ${name}`);
			expect(box).toHaveAccessibleDescription("Only one row can be selected");
		}
	});

	it("[ISSUE-3493-ITEM-18] the row checkboxes of a grid that selects several rows have no description", async () => {
		const { container } = render(<Grid />);
		await screen.findByText("Alice");
		expect(rowCheckbox(container, "Alice")).toHaveAccessibleDescription("");
	});

	it("[ISSUE-3493-ITEM-18] the description follows prohibitMultiSelect when it changes after mount", async () => {
		const { container, rerender } = render(<Grid />);
		await screen.findByText("Alice");
		rerender(<Grid prohibitMultiSelect />);
		expect(rowCheckbox(container, "Alice")).toHaveAccessibleDescription(
			"Only one row can be selected",
		);
		rerender(<Grid />);
		expect(rowCheckbox(container, "Alice")).toHaveAccessibleDescription("");
	});

	it("[ISSUE-3493-ITEM-18] with prohibitMultiSelect ticking a row replaces the selection, as the description says", async () => {
		const { container } = render(<Grid prohibitMultiSelect />);
		await screen.findByText("Alice");
		fireEvent.click(rowCheckbox(container, "Alice")!);
		expect(rowCheckbox(container, "Alice")).toBeChecked();
		fireEvent.click(rowCheckbox(container, "Bob")!);
		expect(rowCheckbox(container, "Bob")).toBeChecked();
		expect(rowCheckbox(container, "Alice")).not.toBeChecked();
		expect(probe!.state.selectedRows).toEqual(["2"]);
	});

	it("[ISSUE-3493-ITEM-18] every locale has the description of a single-select row checkbox", () => {
		const i18nDir = path.resolve(__dirname, "../../src/assets/i18n");
		const missing = fs
			.readdirSync(i18nDir, { withFileTypes: true })
			.filter((entry) => entry.isDirectory())
			.filter((entry) => {
				const translation = JSON.parse(
					fs.readFileSync(
						path.join(i18nDir, entry.name, "translation.json"),
						"utf8",
					),
				) as {
					standalone: { "data-grid": { content: Record<string, unknown> } };
				};
				const text =
					translation.standalone["data-grid"].content["select-row-only-one"];
				return typeof text !== "string" || !text.trim();
			})
			.map((entry) => entry.name);
		expect(missing).toEqual([]);
	});
});

describe("ColumnHeader: labels", () => {
	it("[ISSUE-3493-ITEM-10] a header with two identical lines renders both without a duplicate key", async () => {
		const error = vi.spyOn(console, "error").mockImplementation(() => {});
		const cols: IDataGridColumnDef[] = [
			{ field: "a", headerName: "Total\nTotal", type: "string" },
		];
		const { container } = render(
			<Grid
				columns={cols}
				loadData={() => ({ rowsTotal: 1, rows: [{ id: "1", a: "x" }] })}
			/>,
		);
		await screen.findByText("x");
		expect(headerWrapper(container, "a")).toHaveTextContent("TotalTotal");
		expect(
			error.mock.calls.filter((c) => String(c[0]).includes("same key")),
		).toEqual([]);
	});

	it("[ISSUE-3493-ITEM-10] a header whose lines change after mount shows exactly its new lines", async () => {
		const cols = (headerName: string): IDataGridColumnDef[] => [
			{ field: "a", headerName, type: "string" },
		];
		const loadData = () => ({ rowsTotal: 1, rows: [{ id: "1", a: "x" }] });
		const { container, rerender } = render(
			<Grid columns={cols("Total\nTotal")} loadData={loadData} />,
		);
		await screen.findByText("x");
		// e.g. a language switch that gives the header another line
		rerender(<Grid columns={cols("Sum\nTotal\nTotal")} loadData={loadData} />);
		const header = headerWrapper(container, "a");
		expect(header).toHaveTextContent(/^SumTotalTotal$/);
		expect(header.querySelectorAll("br")).toHaveLength(2);
	});
});

describe("ColumnHeader: sorting", () => {
	it("[ISSUE-3493-ITEM-1] with sortLimit 0 a plain header click replaces the sort", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const loadData = loadSpy();
		const { container } = render(
			<Grid
				loadData={loadData}
				sortLimit={0}
				defaultSort={[{ field: "role", direction: 1 }]}
			/>,
		);
		await idle();
		loadData.mockClear();
		fireEvent.click(headerWrapper(container, "name"));
		passDebounce();
		await idle();
		// "max 1 sorts means pass 0": a plain click leaves one sort
		expect(
			loadData.mock.calls.at(-1)?.[0].sort,
			"the click was refused: no reload",
		).toEqual([{ field: "name", direction: 1 }]);
		expect(
			headerWrapper(container, "name").querySelector(
				'[data-testid="ArrowUpwardIcon"]',
			),
		).not.toBeNull();
	});

	it("[ISSUE-3493-ITEM-1] a refused sort click leaves the sort that loadData gets unchanged", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const loadData = loadSpy();
		const { container } = render(
			<Grid
				loadData={loadData}
				sortLimit={0}
				defaultSort={[{ field: "role", direction: 1 }]}
			/>,
		);
		await idle();
		fireEvent.click(headerWrapper(container, "name"));
		passDebounce();
		await idle();
		const shown = loadData.mock.calls.at(-1)![0].sort;
		// the next reload (a search) sends the sort the header shows
		loadData.mockClear();
		act(() => probe!.setState((p) => ({ ...p, search: "a" })));
		passDebounce();
		await idle();
		expect(loadData.mock.calls.at(-1)![0].sort).toEqual(shown);
	});

	it("[ISSUE-3493-ITEM-1] with sortLimit 0 a Shift+click that would add a second sort is refused and changes nothing", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const loadData = loadSpy();
		const { container } = render(
			<Grid
				loadData={loadData}
				sortLimit={0}
				defaultSort={[{ field: "role", direction: 1 }]}
			/>,
		);
		await idle();
		fireEvent.click(headerWrapper(container, "name"));
		passDebounce();
		await idle();
		const columnState = probe!.columnState;
		loadData.mockClear();
		fireEvent.click(headerWrapper(container, "role"), { shiftKey: true });
		passDebounce();
		await idle();
		expect(loadData).not.toHaveBeenCalled();
		expect(probe!.columnState).toBe(columnState);
		expect(
			headerWrapper(container, "role").querySelector("svg[data-testid^=Arrow]"),
		).toBeNull();
		// the next reload (a search) still sends the one sort
		act(() => probe!.setState((p) => ({ ...p, search: "a" })));
		passDebounce();
		await idle();
		expect(loadData.mock.calls.at(-1)![0].sort).toEqual([
			{ field: "name", direction: 1 },
		]);
	});

	it("[ISSUE-3493-ITEM-1] a plain header click leaves the column state it replaces as it was", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const { container } = render(
			<Grid defaultSort={[{ field: "role", direction: 1 }]} />,
		);
		await idle();
		// the state an app's filter bar got from useDataGridColumnState
		const before = probe!.columnState;
		fireEvent.click(headerWrapper(container, "name"));
		passDebounce();
		await idle();
		expect(before.role).toEqual({ sort: 1, sortOrder: 1, filter: undefined });
		expect(before.name).toMatchObject({ sort: 0 });
		expect(probe!.columnState.role).toMatchObject({ sort: 0 });
		expect(probe!.columnState.role.sortOrder).toBeUndefined();
		expect(probe!.columnState.name).toMatchObject({ sort: 1, sortOrder: 1 });
	});

	it("[ISSUE-3493-ITEM-22] a context menu on a sortable header (right-click, long press, menu key) neither sorts nor blocks the browser's menu, on a touch screen too; Shift+click adds a sort", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const loadData = loadSpy();
		const { container } = render(
			<Grid
				loadData={loadData}
				defaultSort={[{ field: "name", direction: 1 }]}
			/>,
		);
		await idle();
		// jsdom has "ontouchstart" on window: a device with a touch screen,
		// where the header's context menu used to step the sort
		expect(isTouchDevice()).toBe(true);
		const columnState = probe!.columnState;
		loadData.mockClear();
		// true: the default is not prevented, so the browser shows its menu
		// (or, on a touch screen, what a long press shows)
		expect(fireEvent.contextMenu(headerWrapper(container, "role"))).toBe(true);
		expect(
			fireEvent.contextMenu(screen.getByRole("button", { name: "Name" })),
		).toBe(true);
		passDebounce();
		await idle();
		expect(loadData).not.toHaveBeenCalled();
		expect(probe!.columnState).toBe(columnState);
		// a further sort is added with Shift+click (and Shift+Enter)
		fireEvent.click(headerWrapper(container, "role"), { shiftKey: true });
		passDebounce();
		await idle();
		expect(loadData.mock.calls.at(-1)?.[0].sort).toEqual([
			{ field: "name", direction: 1 },
			{ field: "role", direction: 1 },
		]);
	});
});

describe("ColumnHeader: keyboard", () => {
	it("[ISSUE-3493-ITEM-14] a sortable header's label is a sort button named with its text; a text label that does not sort is a tab stop", async () => {
		const cols: IDataGridColumnDef[] = [
			...COLUMNS,
			{
				field: "device",
				headerName: "Device",
				headerLabel: <a href="#device">Device A</a>,
				type: "string",
			},
		];
		const { container } = render(<Grid columns={cols} />);
		await screen.findByText("Alice");
		expect(screen.getByRole("button", { name: "Name" }).tagName).toBe("BUTTON");
		expect(screen.getByRole("button", { name: "Role" })).toHaveAttribute(
			"type",
			"button",
		);
		expect(screen.queryByRole("button", { name: "Note" })).toBeNull();
		expect(
			within(headerWrapper(container, "note")).getByText("Note"),
		).toHaveAttribute("tabindex", "0");
		// an element label is rendered as it is: its link is the tab stop
		const link = within(headerWrapper(container, "device")).getByRole("link");
		expect(link.parentElement).not.toHaveAttribute("tabindex");
	});

	it("[ISSUE-3493-ITEM-14] Enter and Space on a sort button sort the column, Shift adds it as a further sort", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const loadData = loadSpy();
		render(<Grid loadData={loadData} />);
		await idle();
		const name = screen.getByRole("button", { name: "Name" });
		const role = screen.getByRole("button", { name: "Role" });
		loadData.mockClear();
		// false: the default is prevented, so the button fires no click that
		// would reach the header's click handler and sort a second time
		expect(fireEvent.keyDown(name, { key: "Enter" })).toBe(false);
		passDebounce();
		await idle();
		expect(loadData.mock.calls.at(-1)?.[0].sort).toEqual([
			{ field: "name", direction: 1 },
		]);
		fireEvent.keyDown(role, { key: "Enter", shiftKey: true });
		passDebounce();
		await idle();
		expect(loadData.mock.calls.at(-1)?.[0].sort).toEqual([
			{ field: "name", direction: 1 },
			{ field: "role", direction: 1 },
		]);
		// a held Enter repeats its keydown: the sort steps once
		fireEvent.keyDown(role, { key: "Enter", repeat: true });
		expect(probe!.columnState.role.sort).toBe(1);
		// Space sorts when released
		fireEvent.keyDown(role, { key: " " });
		expect(probe!.columnState.role.sort).toBe(1);
		expect(fireEvent.keyUp(role, { key: " " })).toBe(false);
		passDebounce();
		await idle();
		expect(loadData.mock.calls.at(-1)?.[0].sort).toEqual([
			{ field: "name", direction: 1 },
			{ field: "role", direction: -1 },
		]);
	});
});

describe("ColumnHeaderContent: filter popup", () => {
	it("[ISSUE-3493-ITEM-11] the filter popup of an id column gets classes.columnHeaderFilterPopupId", async () => {
		const cols: IDataGridColumnDef[] = [
			{ field: "owner", headerName: "Owner", type: "id", filterable: true },
		];
		const { container } = render(
			<Grid
				columns={cols}
				loadData={() => ({ rowsTotal: 1, rows: [{ id: "1", owner: "o1" }] })}
				classes={{
					columnHeaderFilterPopup: "pop-generic",
					columnHeaderFilterPopupId: "pop-id",
				}}
			/>,
		);
		await screen.findByText("o1");
		fireEvent.click(filterButton(container, "owner"));
		// wait until the popup is open, whichever class it got
		await waitFor(() =>
			expect(document.querySelector(".pop-id, .pop-generic")).not.toBeNull(),
		);
		expect(document.querySelector(".pop-generic")).toBeNull();
		expect(document.querySelector(".pop-id")).not.toBeNull();
	});

	it("[ISSUE-3493-ITEM-11] the filter popup of a string column keeps classes.columnHeaderFilterPopup", async () => {
		const cols: IDataGridColumnDef[] = [
			{ field: "name", headerName: "Name", type: "string", filterable: true },
			{ field: "owner", headerName: "Owner", type: "id", filterable: true },
		];
		const { container } = render(
			<Grid
				columns={cols}
				loadData={() => ({
					rowsTotal: 1,
					rows: [{ id: "1", name: "Alice", owner: "o1" }],
				})}
				classes={{
					columnHeaderFilterPopup: "pop-generic",
					columnHeaderFilterPopupId: "pop-id",
				}}
			/>,
		);
		await screen.findByText("Alice");
		fireEvent.click(filterButton(container, "name"));
		await waitFor(() =>
			expect(document.querySelector(".pop-id, .pop-generic")).not.toBeNull(),
		);
		expect(document.querySelector(".pop-id")).toBeNull();
		expect(document.querySelector(".pop-generic")).not.toBeNull();
	});

	it("[ISSUE-3493-ITEM-16] the header filter button exposes its popup, and the popup is a named dialog", async () => {
		const { container } = render(<Grid />);
		await screen.findByText("Alice");
		const button = within(headerWrapper(container, "name")).getByRole(
			"button",
			{ name: /filter/i },
		);
		expect(button).toHaveAttribute("aria-haspopup");
		expect(button).toHaveAttribute("aria-expanded", "false");
		fireEvent.click(button);
		expect(button).toHaveAttribute("aria-expanded", "true");
		expect(
			await screen.findByRole("dialog", { name: /Name/ }),
		).toBeInTheDocument();
	});

	it("[ISSUE-3493-ITEM-16] the filter popup is a modal dialog named after the column's name, which the button controls while it is open", async () => {
		const cols: IDataGridColumnDef[] = [
			{
				field: "device",
				headerName: "Device\ntype",
				headerLabel: <span>DT</span>,
				type: "string",
				filterable: true,
			},
		];
		const { container } = render(
			<Grid
				columns={cols}
				loadData={() => ({ rowsTotal: 1, rows: [{ id: "1", device: "d1" }] })}
			/>,
		);
		await screen.findByText("d1");
		const button = filterButton(container, "device");
		expect(button).toHaveAttribute("aria-haspopup", "dialog");
		expect(button).not.toHaveAttribute("aria-controls");
		fireEvent.click(button);
		// the column's name with its lines joined, not its label
		const dialog = await screen.findByRole("dialog", {
			name: "Filter Device type",
		});
		expect(dialog).toHaveAttribute("aria-modal", "true");
		expect(button).toHaveAttribute("aria-controls", dialog.id);
		fireEvent.keyDown(dialog, { key: "Escape" });
		expect(button).toHaveAttribute("aria-expanded", "false");
		expect(button).not.toHaveAttribute("aria-controls");
	});
});

describe("Content / ColumnHeader: widths", () => {
	it("[ISSUE-3493-ITEM-2] a resize that ends over the column's own header does not sort it", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const loadData = loadSpy();
		const { container } = render(<Grid loadData={loadData} />);
		await idle();
		await sized();
		loadData.mockClear();
		const wrapper = headerWrapper(container, "name");
		// shrink past the minimum: the edge stops at 96px, the pointer moves on
		// and is released over the column's label
		pressResizer(container, "name");
		mouseMove(-1000);
		fireEvent.mouseUp(within(wrapper).getByText("Name"));
		// the browser then fires click on the nearest common ancestor of the
		// press and the release target: the header content wrapper (measured
		// with real input in Chromium). A fix that captures the pointer on the
		// handle sends that click to the handle instead: update this line with it.
		fireEvent.click(wrapper);
		passDebounce();
		await idle();
		expect(probe!.widths.name).toBe(96);
		expect(probe!.columnState.name.sort).toBe(0);
		expect(loadData).not.toHaveBeenCalled();
	});

	it("[ISSUE-3493-ITEM-2] after a resize, a click on the header sorts again", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const loadData = loadSpy();
		const { container } = render(<Grid loadData={loadData} />);
		await idle();
		await sized();
		const wrapper = headerWrapper(container, "name");
		const label = within(wrapper).getByText("Name");
		// a resize released outside the header: no click reaches the header
		pressResizer(container, "name");
		mouseMove(-50);
		mouseUp();
		// a plain click on the label: press, release, click
		loadData.mockClear();
		fireEvent.mouseDown(label);
		fireEvent.mouseUp(label);
		fireEvent.click(label);
		passDebounce();
		await idle();
		expect(probe!.columnState.name.sort).toBe(1);
		expect(loadData).toHaveBeenLastCalledWith(
			expect.objectContaining({ sort: [{ field: "name", direction: 1 }] }),
		);
	});

	it("[ISSUE-3493-ITEM-2] the edge follows the pointer: past a limit and back, the width is the start width plus the pointer's distance", async () => {
		const { container } = render(<Grid />);
		await sized();
		const start = probe!.widths.role;
		expect(start).toBeGreaterThan(200);
		pressResizer(container, "role");
		mouseMove(-1000);
		// role is not filterable: 64px at least
		expect(probe!.widths.role).toBe(64);
		mouseMove(1000);
		expect(probe!.widths.role).toBe(start);
		mouseMove(30);
		expect(probe!.widths.role).toBe(start + 30);
		mouseUp();
		// a move after the release changes nothing
		mouseMove(30);
		expect(probe!.widths.role).toBe(start + 30);
	});

	it("[ISSUE-3493-ITEM-2] the width follows the pointer in CSS pixels, not the screen pixels of movementX", async () => {
		const { container } = render(<Grid />);
		await sized();
		const start = probe!.widths.role;
		pressResizer(container, "role");
		// a page shown at 80%: 100 CSS px of pointer travel are 80 screen px
		const evt = new MouseEvent("mousemove", {
			bubbles: true,
			cancelable: true,
			buttons: 1,
			clientX: 600,
		});
		Object.defineProperty(evt, "movementX", { value: 80 });
		act(() => void document.dispatchEvent(evt));
		mouseUp();
		expect(probe!.widths.role).toBe(start + 100);
	});

	it("[ISSUE-3493-ITEM-3] a double click on the resizer fits a column whose field contains a dot", async () => {
		mockMeasureWidth();
		// the same values under a dotted and a plain field
		const cols: IDataGridColumnDef[] = [
			{
				field: "target.title",
				headerName: "Target",
				type: "string",
				width: [0, 9999, 300],
			},
			{
				field: "plain",
				headerName: "Plain",
				type: "string",
				width: [0, 9999, 300],
			},
		];
		const { container } = render(
			<Grid
				columns={cols}
				loadData={() => ({
					rowsTotal: 2,
					rows: [
						{ id: "1", "target.title": "Alice", plain: "Alice" },
						{ id: "2", "target.title": "Bob", plain: "Bob" },
					],
				})}
			/>,
		);
		await screen.findAllByText("Alice");
		await sized();
		fireEvent.doubleClick(resizer(container, "plain"));
		fireEvent.doubleClick(resizer(container, "target.title"));
		// the plain column fits "Alice" (5 * 20 + 32 = 132 today)
		expect(probe!.widths.plain).toBeLessThan(300);
		expect(probe!.widths["target.title"]).toBe(probe!.widths.plain);
	});

	it("[ISSUE-3493-ITEM-3] a double click on the resizer fits a column whose field contains any other character", async () => {
		mockMeasureWidth();
		// characters that end a class selector, make it invalid or split the
		// class attribute
		const fields = ["a:b", "fn(x)", "a/b", "a*b", 'say "hi"', "a b", "#id"];
		const cols: IDataGridColumnDef[] = ["plain", ...fields].map((field) => ({
			field,
			headerName: "H" + field,
			type: "string",
			width: [0, 9999, 300],
		}));
		const row = (id: string, value: string) =>
			Object.fromEntries([
				["id", id],
				...["plain", ...fields].map((field) => [field, value]),
			]) as DataGridRowData;
		const { container } = render(
			<Grid
				columns={cols}
				loadData={() => ({
					rowsTotal: 2,
					rows: [row("1", "Alice"), row("2", "Bob")],
				})}
				// all columns side by side, none left unrendered
				disableSelection
			/>,
		);
		await screen.findAllByText("Alice");
		await sized();
		fireEvent.doubleClick(resizer(container, "plain"));
		expect(probe!.widths.plain).toBeLessThan(300);
		for (const field of fields) {
			fireEvent.doubleClick(resizerOfLabel(container, "H" + field));
			expect({ field, width: probe!.widths[field] }).toEqual({
				field,
				width: probe!.widths.plain,
			});
		}
	});

	it("[ISSUE-3493-ITEM-3] a double click on the resizer measures only the column's own cells, not those of a field that starts the same up to a space", async () => {
		mockMeasureWidth();
		const cols: IDataGridColumnDef[] = [
			{
				field: "first",
				headerName: "First",
				type: "string",
				width: [0, 9999, 300],
			},
			{
				field: "first name",
				headerName: "First name",
				type: "string",
				width: [0, 9999, 300],
			},
		];
		const { container } = render(
			<Grid
				columns={cols}
				loadData={() => ({
					rowsTotal: 1,
					rows: [{ id: "1", first: "Al", "first name": "Alexandra" }],
				})}
			/>,
		);
		await screen.findByText("Alexandra");
		await sized();
		fireEvent.doubleClick(resizerOfLabel(container, "First"));
		fireEvent.doubleClick(resizerOfLabel(container, "First name"));
		// "Al": 2 * 20 + 32; "Alexandra": 9 * 20 + 32
		expect(probe!.widths.first).toBe(72);
		expect(probe!.widths["first name"]).toBe(212);
	});

	it("[ISSUE-3493-ITEM-5] a double click on the resizer of an empty grid keeps the column's width", async () => {
		mockMeasureWidth();
		const cols: IDataGridColumnDef[] = [
			{
				field: "name",
				headerName: "Name",
				type: "string",
				filterable: true,
				width: [0, 9999, 300],
			},
			{ field: "role", headerName: "Role", type: "string" },
		];
		const { container } = render(
			<Grid columns={cols} loadData={() => ({ rowsTotal: 0, rows: [] })} />,
		);
		await screen.findByText("The list does not contain any data.");
		await sized();
		fireEvent.doubleClick(resizer(container, "name"));
		// nothing to measure: no reason to collapse the column to its minimum
		expect(probe!.widths.name).toBe(300);
	});

	it("[ISSUE-3493-ITEM-5] a double click on the resizer fits the column to its header where that is wider than the values", async () => {
		mockMeasureWidth(true);
		const cols: IDataGridColumnDef[] = [
			{
				field: "short",
				headerName: "A long header",
				type: "string",
				width: [0, 9999, 400],
			},
			{
				field: "long",
				headerName: "Head",
				type: "string",
				width: [0, 9999, 400],
			},
		];
		const { container } = render(
			<Grid
				columns={cols}
				loadData={() => ({
					rowsTotal: 2,
					rows: [
						{ id: "1", short: "x1", long: "A long value" },
						{ id: "2", short: "x2", long: "Value" },
					],
				})}
			/>,
		);
		await screen.findByText("A long value");
		await sized();
		fireEvent.doubleClick(resizer(container, "short"));
		fireEvent.doubleClick(resizer(container, "long"));
		// "A long header": 13 * 20 + 32, wider than "x1"
		expect(probe!.widths.short).toBe(292);
		// "A long value": 12 * 20 + 32, wider than "Head"
		expect(probe!.widths.long).toBe(272);
	});

	it("[ISSUE-3493-ITEM-5] a double click on the resizer rounds the measured width up to the next pixel", async () => {
		vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
			function (this: Element) {
				return new DOMRect(
					0,
					0,
					this.matches(".CcDataGrid-dataCell") ? 133.25 : 0,
					0,
				);
			},
		);
		const { container } = render(<Grid />);
		await screen.findByText("Alice");
		await sized();
		fireEvent.doubleClick(resizer(container, "role"));
		// 133px would cut the value's last quarter pixel off
		expect(probe!.widths.role).toBe(134);
	});

	it("[ISSUE-3493-ITEM-5] a double click on the resizer while the rendered rows are still loading keeps the column's width", async () => {
		mockMeasureWidth(true);
		const cols: IDataGridColumnDef[] = [
			{
				field: "name",
				headerName: "Name",
				type: "string",
				width: [0, 9999, 300],
			},
		];
		// 40 rows, none of them loaded yet: every rendered row is a skeleton
		const { container } = render(
			<Grid columns={cols} loadData={() => ({ rowsTotal: 40, rows: [] })} />,
		);
		await sized();
		await waitFor(() =>
			expect(
				container.querySelector(".CcDataGrid-dataCell .MuiSkeleton-root"),
			).not.toBeNull(),
		);
		fireEvent.doubleClick(resizer(container, "name"));
		// the header alone is no reason to change the width
		expect(probe!.widths.name).toBe(300);
	});

	it("[ISSUE-3493-ITEM-7] a right-button press on the resizer does not start a resize, and a move without a pressed button ends one", async () => {
		const cols: IDataGridColumnDef[] = [
			{
				field: "name",
				headerName: "Name",
				type: "string",
				width: [0, 9999, 200],
			},
			{ field: "role", headerName: "Role", type: "string" },
		];
		const { container } = render(<Grid columns={cols} />);
		await screen.findByText("Alice");
		await sized();
		const start = probe!.widths.name;
		// the context menu opens on the press and takes the release
		pressResizer(container, "name", { button: 2, buttons: 2 });
		mouseMove(20, 0);
		expect(probe!.widths.name, "a right-button press resizes").toBe(start);
		mouseUp();
		// a left-button drag whose release the page never sees
		pressResizer(container, "name", { button: 0, buttons: 1 });
		mouseMove(20, 1);
		expect(probe!.widths.name).toBe(start + 20);
		mouseMove(20, 0);
		expect(probe!.widths.name, "a move without a pressed button resizes").toBe(
			start + 20,
		);
		mouseUp();
	});

	it("[ISSUE-3493-ITEM-7] a middle- or right-button press on the resizer does not start a resize that a later left-button drag continues", async () => {
		const { container } = render(<Grid />);
		await screen.findByText("Alice");
		await sized();
		const start = probe!.widths.role;
		for (const [button, buttons] of [
			[1, 4],
			[2, 2],
		]) {
			// the release does not reach the page (a context menu takes it); a
			// left-button drag that starts on a data cell then moves with the left
			// button pressed
			pressResizer(container, "role", { button, buttons });
			fireEvent.mouseDown(cellOf(container, "Alice"), {
				button: 0,
				buttons: 1,
			});
			mouseMove(20, 1);
			expect(probe!.widths.role, `button ${button}`).toBe(start);
			mouseUp();
		}
	});

	it("[ISSUE-3493-ITEM-7] the headers listen to the page's mouse moves and releases only while a resize runs", async () => {
		const add = vi.spyOn(document, "addEventListener");
		const remove = vi.spyOn(document, "removeEventListener");
		// the drag listeners on the document: added minus removed
		const dragListeners = () => {
			const isDrag = ([type]: Parameters<Document["addEventListener"]>) =>
				type === "mousemove" || type === "mouseup";
			const added = add.mock.calls.filter(isDrag);
			const addedFns = new Set(added.map((call) => call[1]));
			return (
				added.length -
				remove.mock.calls.filter(isDrag).filter((call) => addedFns.has(call[1]))
					.length
			);
		};
		const { container, unmount } = render(<Grid />);
		await screen.findByText("Alice");
		await sized();
		expect(dragListeners(), "listening without a resize").toBe(0);
		pressResizer(container, "name");
		expect(dragListeners()).toBe(2);
		mouseMove(10);
		mouseUp();
		expect(dragListeners(), "listening after the release").toBe(0);
		// a resize that runs when the grid goes away ends with it
		pressResizer(container, "role");
		expect(dragListeners()).toBe(2);
		unmount();
		expect(dragListeners(), "listening after the unmount").toBe(0);
	});

	/**
	 * the click the browser fires after a release: on the innermost element
	 * that holds both the press and the release target
	 */
	const clickAfterRelease = (press: Element, release: Element) => {
		let target: Element | null = press;
		while (target && !target.contains(release)) target = target.parentElement;
		if (target) fireEvent.click(target);
	};
	// The header takes the click that ends a resize released over its label
	// (see ITEM-2). From a release anywhere else that click does not reach the
	// header, so the next click on it is a click on the header again, also one
	// without a mouse press, as assistive technology may send it.
	it.each<{ where: string; release: (c: HTMLElement) => Element | null }>([
		{ where: "over the rows", release: (c) => cellOf(c, "Alice") },
		{
			// the edge follows the pointer, so the handle stays under it
			where: "over the column's own resize handle",
			release: (c) => resizer(c, "name"),
		},
		{
			where: "over another column's header",
			release: (c) => within(headerWrapper(c, "role")).getByText("Role"),
		},
		{ where: "outside the grid", release: () => document.body },
		{ where: "where the page does not see it", release: () => null },
	])(
		"[ISSUE-3493-ITEM-32] after a resize released $where, a click on the header label without a mouse press sorts",
		async ({ release }) => {
			const { container } = render(<Grid />);
			await screen.findByText("Alice");
			await sized();
			const handle = resizer(container, "name");
			pressResizer(container, "name");
			mouseMove(-20);
			const target = release(container);
			if (target) {
				fireEvent.mouseUp(target);
				clickAfterRelease(handle, target);
			} else {
				// released outside the window: the next move has no button pressed
				mouseMove(10, 0);
			}
			expect(probe!.columnState.name.sort).toBe(0);
			fireEvent.click(screen.getByRole("button", { name: "Name" }));
			expect(probe!.columnState.name.sort).toBe(1);
		},
	);
});

describe("Cell: ARIA structure", () => {
	it("[ISSUE-3472-ITEM-11] every row of the grid has its cells: headers, row checkboxes and values sit in gridcells", async () => {
		const { container } = render(<Grid />);
		await screen.findByText("Alice");
		const rows = Array.from(container.querySelectorAll("[role='row']"));
		// the header row and three data rows, each split over two panes
		expect(rows.length).toBeGreaterThanOrEqual(8);
		for (const row of rows) {
			// what react-window put into the row: its cells
			const cells = Array.from(row.children);
			expect(cells.length).toBeGreaterThan(0);
			for (const cell of cells)
				expect(cell).toHaveAttribute("role", "gridcell");
		}
		expect(cellOf(container, "Alice")).toHaveAttribute("role", "gridcell");
		expect(
			rowCheckbox(container, "Alice")!.closest("[role='gridcell']"),
		).not.toBeNull();
		expect(
			headerWrapper(container, "name").closest("[role='gridcell']"),
		).not.toBeNull();
	});
});

describe("Cell: the filler column", () => {
	/** the classes a theme styles a row's cells by */
	const rowClasses = (cell: HTMLElement) =>
		[
			"probe-cell",
			"CcDataGrid-dataCell",
			"CcDataGrid-headerCell",
			"CcDataGrid-rowEven",
			"CcDataGrid-rowOdd",
			"CcDataGrid-dataCellSelected",
		].filter((name) => cell.classList.contains(name));

	it("[ISSUE-3493-ITEM-4] the empty column after the last one is marked as the filler and styled as its row, so a theme's row styles reach the grid's edge", async () => {
		const { container } = render(<Grid />);
		await screen.findByText("Alice");
		await sized();
		const fillers = Array.from(
			container.querySelectorAll<HTMLElement>(".CcDataGrid-fillerCell"),
		);
		// one in the header row and one in each of the three data rows
		expect(fillers).toHaveLength(4);
		for (const filler of fillers) {
			expect(filler).toBeEmptyDOMElement();
			expect(filler).not.toHaveAttribute("data-field");
		}
		const headerFiller = fillers.find((filler) =>
			filler.classList.contains("CcDataGrid-headerCell"),
		)!;
		expect(rowClasses(headerFiller)).toEqual([
			"probe-cell",
			"CcDataGrid-headerCell",
		]);

		fireEvent.click(rowCheckbox(container, "Bob")!);
		for (const name of ["Alice", "Bob"]) {
			const cells = rowCells(container, name);
			const filler = cells[cells.length - 1];
			expect(filler).toHaveClass("CcDataGrid-fillerCell");
			expect(rowClasses(filler)).toEqual(rowClasses(cellOf(container, name)));
		}
		expect(rowClasses(rowCells(container, "Bob").at(-1)!)).toContain(
			"CcDataGrid-dataCellSelected",
		);
	});
});

describe("Cell: what a hover or a state change re-renders", () => {
	it("[ISSUE-3493-ITEM-12] hovering a row re-renders only the cells of that row", async () => {
		const rows = Array.from({ length: 8 }, (_, i) => ({
			id: String(i + 1),
			name: `Row ${i + 1}`,
			role: "r",
			note: "n",
		}));
		// called once by every rendered cell of a loaded row
		const hook = vi.fn((selected: boolean) => selected);
		const { container } = render(
			<Grid
				isSelected={hook}
				loadData={() => ({ rowsTotal: rows.length, rows })}
			/>,
		);
		await screen.findByText("Row 8");
		await idle();
		hook.mockClear();
		fireEvent.mouseEnter(cellOf(container, "Row 4"));
		// a row is 5 cells (checkbox, 3 columns, filler) and its checkbox
		expect(hook.mock.calls.length).toBeLessThanOrEqual(6);
	});

	const EIGHT_ROWS = Array.from({ length: 8 }, (_, i) => ({
		id: String(i + 1),
		name: `Row ${i + 1}`,
		role: `r${i + 1}`,
		note: `n${i + 1}`,
	}));
	/**
	 * The mouse moves from one element to another, as a browser reports it: a
	 * mouseout on the element it leaves and a mouseover on the one it enters,
	 * each with the other as relatedTarget (null: outside the window)
	 */
	const moveMouse = (from: Element | null, to: Element | null) => {
		if (from) fireEvent.mouseOut(from, { relatedTarget: to });
		if (to) fireEvent.mouseOver(to, { relatedTarget: from });
	};
	/** the names of the rows whose cells are all marked as hovered or selected */
	const markedRows = (c: HTMLElement) =>
		EIGHT_ROWS.map((row) => row.name).filter((name) => {
			const cells = rowCells(c, name);
			const marked = cells.filter((cell) =>
				cell.classList.contains("CcDataGrid-dataCellSelected"),
			);
			// a row is marked as a whole or not at all
			expect(marked.length, name).toBe(marked.length && cells.length);
			return marked.length > 0;
		});

	it("[ISSUE-3493-ITEM-12] the mouse marks the row it is over: a move along the row re-renders no cell, a move to the next row only the two rows' cells", async () => {
		const hook = vi.fn<NonNullable<DataGridProps["isSelected"]>>(
			(selected) => selected,
		);
		const { container } = render(
			<Grid
				isSelected={hook}
				loadData={() => ({ rowsTotal: EIGHT_ROWS.length, rows: EIGHT_ROWS })}
			/>,
		);
		await screen.findByText("Row 8");
		await idle();
		expect(markedRows(container)).toEqual([]);

		// the checkbox cell, in the pane of the pinned columns
		const checkboxCell = rowCells(container, "Row 4")[0];
		expect(checkboxCell).toContainElement(rowCheckbox(container, "Row 4")!);
		moveMouse(null, checkboxCell);
		expect(markedRows(container)).toEqual(["Row 4"]);

		hook.mockClear();
		moveMouse(checkboxCell, cellOf(container, "Row 4"));
		moveMouse(cellOf(container, "Row 4"), cellOf(container, "r4"));
		moveMouse(cellOf(container, "r4"), cellOf(container, "n4"));
		expect(markedRows(container)).toEqual(["Row 4"]);
		expect(hook, "calls along the row").not.toHaveBeenCalled();

		hook.mockClear();
		moveMouse(cellOf(container, "n4"), cellOf(container, "n5"));
		expect(markedRows(container)).toEqual(["Row 5"]);
		const ids = hook.mock.calls.map((call) => call[1].id);
		expect(new Set(ids), "the rows that re-rendered").toEqual(
			new Set(["4", "5"]),
		);
		// the 5 cells of the row left and the 5 of the row entered
		expect(ids.length).toBeLessThanOrEqual(10);
	});

	it("[ISSUE-3493-ITEM-12] the mark goes when the mouse leaves the grid or moves onto the header", async () => {
		const hook = vi.fn((selected: boolean) => selected);
		const { container } = render(
			<Grid
				isSelected={hook}
				loadData={() => ({ rowsTotal: EIGHT_ROWS.length, rows: EIGHT_ROWS })}
			/>,
		);
		await screen.findByText("Row 8");
		await idle();

		moveMouse(null, cellOf(container, "r2"));
		expect(markedRows(container)).toEqual(["Row 2"]);
		hook.mockClear();
		moveMouse(cellOf(container, "r2"), document.body);
		expect(markedRows(container)).toEqual([]);
		expect(hook.mock.calls.length, "only row 2's cells").toBeLessThanOrEqual(5);

		moveMouse(document.body, cellOf(container, "r3"));
		expect(markedRows(container)).toEqual(["Row 3"]);
		const header = headerWrapper(container, "role").closest(
			".CcDataGrid-headerCell",
		)!;
		moveMouse(cellOf(container, "r3"), header);
		expect(markedRows(container)).toEqual([]);

		// onto a part of the grid that is no cell
		const search = screen.getByRole("textbox");
		moveMouse(header, cellOf(container, "r6"));
		expect(markedRows(container)).toEqual(["Row 6"]);
		moveMouse(cellOf(container, "r6"), search);
		expect(markedRows(container)).toEqual([]);

		// out of the window
		moveMouse(search, cellOf(container, "r7"));
		moveMouse(cellOf(container, "r7"), null);
		expect(markedRows(container)).toEqual([]);
	});

	it("[ISSUE-3493-ITEM-12] the mouse moving from one grid's cell to another grid's cell marks the row of the second grid only", async () => {
		const { container } = render(
			<>
				<div data-testid={"first"}>
					<Grid
						loadData={() => ({
							rowsTotal: EIGHT_ROWS.length,
							rows: EIGHT_ROWS,
						})}
					/>
				</div>
				<div data-testid={"second"}>
					<Grid
						loadData={() => ({
							rowsTotal: EIGHT_ROWS.length,
							rows: EIGHT_ROWS,
						})}
					/>
				</div>
			</>,
		);
		await waitFor(() => expect(screen.getAllByText("Row 8")).toHaveLength(2));
		const first = within(container).getByTestId("first");
		const second = within(container).getByTestId("second");
		moveMouse(null, cellOf(first, "r2"));
		expect(markedRows(first)).toEqual(["Row 2"]);
		moveMouse(cellOf(first, "r2"), cellOf(second, "r4"));
		expect(markedRows(first)).toEqual([]);
		expect(markedRows(second)).toEqual(["Row 4"]);
	});

	it("[ISSUE-3493-ITEM-12] a search keystroke re-renders no cell until the rows reload", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const hook = vi.fn((selected: boolean) => selected);
		render(
			<Grid
				isSelected={hook}
				loadData={() => ({ rowsTotal: EIGHT_ROWS.length, rows: EIGHT_ROWS })}
			/>,
		);
		await screen.findByText("Row 8");
		await idle();
		hook.mockClear();
		fireEvent.change(screen.getByRole("textbox"), { target: { value: "R" } });
		expect(probe!.state.search).toBe("R");
		expect(hook, "calls before the reload").not.toHaveBeenCalled();
		passDebounce();
		await idle();
		expect(hook, "the reloaded rows render").toHaveBeenCalled();
	});

	it("[ISSUE-3493-ITEM-12] a click on a cell selects its row and marks it, and the mark stays when the mouse leaves", async () => {
		const { container } = render(
			<Grid
				loadData={() => ({ rowsTotal: EIGHT_ROWS.length, rows: EIGHT_ROWS })}
			/>,
		);
		await screen.findByText("Row 8");
		await idle();
		moveMouse(null, cellOf(container, "r3"));
		fireEvent.click(cellOf(container, "r3"));
		expect(rowCheckbox(container, "Row 3")).toBeChecked();
		moveMouse(cellOf(container, "r3"), cellOf(container, "r5"));
		expect(markedRows(container)).toEqual(["Row 3", "Row 5"]);
		moveMouse(cellOf(container, "r5"), document.body);
		expect(markedRows(container)).toEqual(["Row 3"]);
		fireEvent.click(rowCheckbox(container, "Row 3")!);
		expect(rowCheckbox(container, "Row 3")).not.toBeChecked();
		expect(markedRows(container)).toEqual([]);
	});

	const stopPropagation = (evt: React.SyntheticEvent) => evt.stopPropagation();
	/**
	 * A control in a cell that opens a menu, as a files cell's "2 files" does:
	 * the menu is portaled out of the grid, and neither the button's clicks nor
	 * the menu's reach the cell (which would select the row)
	 */
	const MenuControl = (props: { label: string }) => {
		const [anchor, setAnchor] = useState<HTMLElement | null>(null);
		const open = useCallback((evt: React.MouseEvent<HTMLElement>) => {
			evt.stopPropagation();
			setAnchor(evt.currentTarget);
		}, []);
		const close = useCallback(() => setAnchor(null), []);
		return (
			<>
				<button type="button" onClick={open}>
					{props.label}
				</button>
				<Menu
					anchorEl={anchor}
					open={anchor != null}
					onClose={close}
					onClick={stopPropagation}
				>
					<MenuItem onClick={close}>Open file</MenuItem>
				</Menu>
			</>
		);
	};
	const MENU_ROWS = EIGHT_ROWS.map((row) => ({
		...row,
		note: <MenuControl label={`Menu ${row.id}`} />,
	}));
	/** the grid of MENU_ROWS, and an element of the page next to it */
	const renderMenuGrid = () =>
		render(
			<>
				<Grid
					loadData={() => ({ rowsTotal: MENU_ROWS.length, rows: MENU_ROWS })}
				/>
				<p>Page</p>
			</>,
		);
	/**
	 * the invisible backdrop of the open menu, which covers the page (not the
	 * first backdrop in the page: the grid keeps its own menus mounted)
	 */
	const backdrop = () =>
		screen
			.getByRole("menu")
			.closest(".MuiModal-root")!
			.querySelector<HTMLElement>(".MuiBackdrop-root")!;
	/** Escape in the open menu, until the menu and its backdrop are gone */
	const closeMenu = async () => {
		const gone = backdrop();
		fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
		await waitFor(() => expect(gone).not.toBeInTheDocument());
	};
	// What Chromium reports, measured with the real mouse: the menu's backdrop
	// appearing under the mouse is a move from the element under it onto the
	// backdrop (moveMouse). Once the menu has closed, the backdrop is gone, and
	// the element under the mouse gets a mouseover from the body.
	const backdropGone = (under: Element) =>
		fireEvent.mouseOver(under, { relatedTarget: document.body });

	it("[ISSUE-3493-ITEM-29] a menu that a cell's control opens by keyboard under the resting mouse marks no row, neither while open nor after Escape", async () => {
		const { container } = renderMenuGrid();
		await screen.findByText("Row 8");
		await idle();
		const page = screen.getByText("Page");
		moveMouse(null, page);

		// Enter on the focused button: a click without the mouse
		screen.getByRole("button", { name: "Menu 2" }).focus();
		fireEvent.click(screen.getByRole("button", { name: "Menu 2" }));
		await screen.findByRole("menu");
		moveMouse(page, backdrop());
		expect(markedRows(container), "while the menu is open").toEqual([]);

		await closeMenu();
		backdropGone(page);
		expect(markedRows(container), "after Escape").toEqual([]);
	});

	it("[ISSUE-3493-ITEM-29] with the mouse resting on another row, that row is marked again once the menu has closed, and the menu's row never is", async () => {
		const { container } = renderMenuGrid();
		await screen.findByText("Row 8");
		await idle();
		moveMouse(null, cellOf(container, "r5"));
		expect(markedRows(container)).toEqual(["Row 5"]);

		fireEvent.click(screen.getByRole("button", { name: "Menu 2" }));
		await screen.findByRole("menu");
		moveMouse(cellOf(container, "r5"), backdrop());
		expect(markedRows(container), "while the menu is open").toEqual([]);

		await closeMenu();
		backdropGone(cellOf(container, "r5"));
		expect(markedRows(container), "after Escape").toEqual(["Row 5"]);
	});

	it("[ISSUE-3493-ITEM-29] a menu opened by mouse unmarks its row once the mouse is over the menu, and the row stays unmarked when the menu closes with the mouse off the grid", async () => {
		const { container } = renderMenuGrid();
		await screen.findByText("Row 8");
		await idle();
		const button = screen.getByRole("button", { name: "Menu 2" });
		moveMouse(null, button);
		expect(markedRows(container)).toEqual(["Row 2"]);

		fireEvent.click(button);
		await screen.findByRole("menu");
		moveMouse(button, backdrop());
		expect(markedRows(container), "while the menu is open").toEqual([]);
		// over the menu, which sits on the rows below
		moveMouse(backdrop(), screen.getByRole("menuitem"));
		moveMouse(screen.getByRole("menuitem"), backdrop());
		expect(markedRows(container), "while the menu is open").toEqual([]);

		await closeMenu();
		backdropGone(screen.getByText("Page"));
		expect(markedRows(container), "after the menu closed").toEqual([]);
	});

	/**
	 * A control in a cell with a popup that the mouse can enter, as an
	 * interactive tooltip: portaled out of the grid, without a backdrop
	 */
	const TipControl = (props: { label: string }) => (
		<>
			<button type="button">{props.label}</button>
			{createPortal(<div>{`Tip of ${props.label}`}</div>, document.body)}
		</>
	);

	it("[ISSUE-3493-ITEM-29] the mouse on a popup that a cell's control portals out of the grid is on no row; back on the control, it marks the row again", async () => {
		const rows = EIGHT_ROWS.map((row) => ({
			...row,
			note: <TipControl label={`Control ${row.id}`} />,
		}));
		const { container } = render(
			<Grid loadData={() => ({ rowsTotal: rows.length, rows })} />,
		);
		await screen.findByText("Row 8");
		await idle();
		const control = screen.getByRole("button", { name: "Control 2" });
		const tip = screen.getByText("Tip of Control 2");

		moveMouse(null, control);
		expect(markedRows(container)).toEqual(["Row 2"]);
		moveMouse(control, tip);
		expect(markedRows(container), "from the control onto its tip").toEqual([]);
		moveMouse(tip, control);
		expect(markedRows(container), "back on the control").toEqual(["Row 2"]);
		moveMouse(control, tip);
		moveMouse(tip, cellOf(container, "r5"));
		expect(markedRows(container), "from the tip onto another row").toEqual([
			"Row 5",
		]);
		moveMouse(cellOf(container, "r5"), tip);
		expect(markedRows(container), "from another row onto the tip").toEqual([]);
		moveMouse(tip, null);
		expect(markedRows(container)).toEqual([]);
	});
});

describe("Cell: content that updates its row (DataGridUpdateRowContext)", () => {
	/** A control in a cell that renames its row, as a saved inline edit does */
	const Rename = (props: { id: string }) => {
		const updateRow = useContext(DataGridUpdateRowContext);
		const rename = useCallback(
			() => updateRow?.(props.id, { name: "Alicia" }),
			[updateRow, props.id],
		);
		return (
			<button type="button" onClick={rename}>
				Rename
			</button>
		);
	};

	it("[ISSUE-3506-ITEM-10] the row changes in place: nothing reloads, the selection and the focused control stay", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const loadData = loadSpy(() => ({
			rowsTotal: ROWS.length,
			rows: [{ ...ROWS[0], note: <Rename id="1" /> }, ROWS[1], ROWS[2]],
		}));
		const { container } = render(<Grid loadData={loadData} />);
		await idle();
		fireEvent.click(rowCheckbox(container, "Bob")!);
		expect(rowCheckbox(container, "Bob")).toBeChecked();
		const button = screen.getByRole("button", { name: "Rename" });
		button.focus();

		fireEvent.click(button);

		expect(await within(container).findByText("Alicia")).toBeInTheDocument();
		passDebounce();
		await idle();
		expect({
			loads: loadData.mock.calls.length,
			bobSelected: rowCheckbox(container, "Bob")?.checked,
			sameButton: screen.getByRole("button", { name: "Rename" }) === button,
		}).toEqual({ loads: 1, bobSelected: true, sameButton: true });
		expect(button).toHaveFocus();
	});
});

describe("Content: no rows", () => {
	it("[ISSUE-3493-ITEM-17] Clear filters in the empty state keeps keyboard focus on the grid", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		render(
			<Grid
				loadData={(p) => {
					const rows = ROWS.filter((r) =>
						(r.name as string).toLowerCase().includes(p.quickFilter),
					);
					return { rowsTotal: ROWS.length, rowsFiltered: rows.length, rows };
				}}
			/>,
		);
		await screen.findByText("Alice");
		await idle();
		act(() => probe!.setState((p) => ({ ...p, search: "zzz" })));
		passDebounce();
		await idle();
		const clear = await screen.findByRole("button", { name: "Clear filters" });
		act(() => clear.focus());
		expect(clear).toHaveFocus();
		fireEvent.click(clear);
		expect(document.activeElement, "focus fell to the page").not.toBe(
			document.body,
		);
		passDebounce();
		await idle();
		await screen.findByText("Alice");
		expect(document.activeElement, "focus fell to the page").not.toBe(
			document.body,
		);
	});

	it("[ISSUE-3493-ITEM-17] Clear filters moves focus to the search field it has emptied", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		render(
			<Grid
				loadData={(p) => {
					const rows = ROWS.filter((r) =>
						(r.name as string).toLowerCase().includes(p.quickFilter),
					);
					return { rowsTotal: ROWS.length, rowsFiltered: rows.length, rows };
				}}
			/>,
		);
		await screen.findByText("Alice");
		await idle();
		const search = screen.getByRole("textbox");
		fireEvent.change(search, { target: { value: "zzz" } });
		passDebounce();
		await idle();
		const clear = await screen.findByRole("button", { name: "Clear filters" });
		act(() => clear.focus());
		fireEvent.click(clear);
		expect(search).toHaveFocus();
		expect(search).toHaveValue("");
		passDebounce();
		await idle();
		await screen.findByText("Alice");
		expect(search).toHaveFocus();
	});
});
