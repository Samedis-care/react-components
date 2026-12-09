import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import React from "react";
import fs from "node:fs";
import path from "node:path";
import {
	act,
	cleanup,
	fireEvent,
	render,
	renderHook,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import { createTheme, MenuItem, Select, ThemeProvider } from "@mui/material";
import {
	computeAccessibleDescription,
	computeAccessibleName,
} from "dom-accessibility-api";
import MatrixGrid from "../../src/standalone/Matrix/MatrixGrid";
import MatrixCellTile from "../../src/standalone/Matrix/MatrixCellTile";
import buildDateColumns from "../../src/standalone/Matrix/buildDateColumns";
import { labelFontSize } from "../../src/standalone/Matrix/MatrixTileItem";
import useMatrixActivation from "../../src/standalone/Matrix/useMatrixActivation";
import {
	matrixClasses,
	matrixVars,
} from "../../src/standalone/Matrix/matrixClasses";
import {
	dimColor,
	MATRIX_TILE_DIM_OPACITY,
} from "../../src/standalone/Matrix/matrixTileDim";
import type { MatrixGridProps } from "../../src/standalone/Matrix/MatrixGridContext";
import {
	MatrixCellContext,
	MatrixColumn,
	MatrixExtraRow,
	MatrixRangeSelection,
	MatrixRow,
	MatrixRowHeaderContext,
	MatrixTileItem,
} from "../../src/standalone/Matrix/types";
import { decomposeColor, getContrastRatio } from "@mui/material/styles";
import type { MatrixCellTileProps } from "../../src/standalone/Matrix/MatrixCellTileContext";
import ccI18n from "../../src/i18n";

afterEach(() => {
	cleanup();
});

const theme = createTheme();

const wrap = (ui: React.ReactNode) =>
	render(<ThemeProvider theme={theme}>{ui}</ThemeProvider>);

describe("buildDateColumns", () => {
	it("builds one inclusive column per day", () => {
		const columns = buildDateColumns({
			from: "2026-03-02",
			to: "2026-03-08",
			locale: "en-US",
			today: null,
		});
		expect(columns).toHaveLength(7);
		expect(columns[0].key).toBe("2026-03-02");
		expect(columns[6].key).toBe("2026-03-08");
		expect(columns[1].label).toBe(3);
	});
	it("mutes the weekend, marks today, and lets accent win", () => {
		const columns = buildDateColumns({
			from: "2026-03-02", // Monday
			to: "2026-03-08", // Sunday
			locale: "en-US",
			today: "2026-03-04",
			accent: "2026-03-07", // Saturday: accent over muted
		});
		const variantOf = (key: string) =>
			columns.find((column) => column.key === key)?.variant;
		expect(variantOf("2026-03-02")).toBe("normal");
		expect(variantOf("2026-03-04")).toBe("current");
		expect(variantOf("2026-03-07")).toBe("accent");
		expect(variantOf("2026-03-08")).toBe("muted");
	});
	it("normalizes today and accent, so a timestamp marks its day", () => {
		const columns = buildDateColumns({
			from: "2026-03-02",
			to: "2026-03-08",
			today: "2026-03-04T23:30:00",
			accent: ["2026-03-06T00:00:00"],
		});
		const variantOf = (key: string) =>
			columns.find((column) => column.key === key)?.variant;
		expect(variantOf("2026-03-04")).toBe("current");
		expect(variantOf("2026-03-06")).toBe("accent");
	});
	it("localizes the weekday sub label without moment locales", () => {
		const [monday] = buildDateColumns({
			from: "2026-03-02",
			to: "2026-03-02",
			locale: "de-DE",
			today: null,
		});
		expect(monday.subLabel as string).toMatch(/^Mo/);
	});
	it("[ISSUE-3481-ITEM-15] names each day with its full localized date, in every timezone", () => {
		const nameOf = (locale: string) =>
			buildDateColumns({
				from: "2026-03-05",
				to: "2026-03-05",
				locale,
				today: null,
			})[0].name;
		try {
			for (const tz of ["Pacific/Kiritimati", "UTC", "Etc/GMT+12"]) {
				vi.stubEnv("TZ", tz);
				expect(nameOf("en-US"), tz).toBe("Thursday, March 5, 2026");
				expect(nameOf("de-DE"), tz).toBe("Donnerstag, 5. März 2026");
			}
		} finally {
			vi.unstubAllEnvs();
		}
	});
	it("[ISSUE-3480-ITEM-31] shows the month on the first column and on the first day of every month", () => {
		const columnsIn = (locale: string) =>
			buildDateColumns({
				from: "2026-02-26",
				to: "2026-03-03",
				locale,
				today: null,
			});
		const labelsIn = (locale: string) =>
			columnsIn(locale).map((column) => column.label);
		expect(labelsIn("en-GB")).toEqual(["26 Feb", 27, 28, "1 Mar", 2, 3]);
		expect(labelsIn("en-US")).toEqual(["Feb 26", 27, 28, "Mar 1", 2, 3]);
		expect(labelsIn("de-DE")).toEqual(["26. Feb.", 27, 28, "1. März", 2, 3]);
		// the weekday stays on every column
		expect(columnsIn("en-GB").map((column) => column.subLabel)).toEqual([
			"Thu",
			"Fri",
			"Sat",
			"Sun",
			"Mon",
			"Tue",
		]);
	});
	it("[ISSUE-3480-ITEM-31] keeps the plain day numbers with showMonths false", () => {
		expect(
			buildDateColumns({
				from: "2026-02-26",
				to: "2026-03-03",
				locale: "en-GB",
				today: null,
				showMonths: false,
			}).map((column) => column.label),
		).toEqual([26, 27, 28, 1, 2, 3]);
	});
	it("says so when the range is reversed or unparseable", () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
		expect(
			buildDateColumns({ from: "2026-03-08", to: "2026-03-02", today: null }),
		).toEqual([]);
		expect(warn).toHaveBeenCalledWith(expect.stringContaining("no columns"));
		warn.mockRestore();
	});
	it("caps the range at maxColumns and says so", () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
		const columns = buildDateColumns({
			from: "2026-01-01",
			to: "2027-01-01",
			today: null,
			maxColumns: 10,
		});
		expect(columns).toHaveLength(10);
		expect(warn).toHaveBeenCalledWith(expect.stringContaining("truncated"));
		warn.mockRestore();
	});
	describe("across timezones", () => {
		const ZONES = [
			"Pacific/Kiritimati", // UTC+14
			"Pacific/Auckland", // UTC+13 in March
			"Europe/Berlin",
			"UTC",
			"America/New_York",
			"America/Santiago", // skips local midnight on 2026-09-06
			"Etc/GMT+12", // UTC-12
		];
		afterEach(() => {
			vi.unstubAllEnvs();
		});

		it("[ISSUE-3480-ITEM-1] marks the day of a date-only today and accent (noon UTC) in every timezone", () => {
			const marked: Record<string, string[]> = {};
			for (const tz of ZONES) {
				vi.stubEnv("TZ", tz);
				marked[tz] = buildDateColumns({
					from: "2026-03-02",
					to: "2026-03-08",
					// what a date-only value serializes to (docs/DateOnlyValues.md)
					today: "2026-03-04T12:00:00.000Z",
					accent: new Date(Date.UTC(2026, 2, 6, 12)).toISOString(),
				})
					.filter(
						(column) =>
							column.variant === "current" || column.variant === "accent",
					)
					.map((column) => `${column.key}:${column.variant}`);
			}
			for (const tz of ZONES)
				expect(marked[tz], tz).toEqual([
					"2026-03-04:current",
					"2026-03-06:accent",
				]);
		});

		it("[ISSUE-3480-ITEM-1] still marks a YYYY-MM-DD day, and an instant on the viewer's day, in every timezone", () => {
			// midnight UTC is still the 6th behind UTC, the 7th from UTC on
			const viewersDay: Record<string, string> = {
				"Pacific/Kiritimati": "2026-03-07",
				"Pacific/Auckland": "2026-03-07",
				"Europe/Berlin": "2026-03-07",
				UTC: "2026-03-07",
				"America/New_York": "2026-03-06",
				"America/Santiago": "2026-03-06",
				"Etc/GMT+12": "2026-03-06",
			};
			for (const tz of ZONES) {
				vi.stubEnv("TZ", tz);
				expect(
					buildDateColumns({
						from: "2026-03-02",
						to: "2026-03-08",
						today: "2026-03-04",
						accent: ["2026-03-07T00:00:00Z"],
					})
						.filter(
							(column) =>
								column.variant === "current" || column.variant === "accent",
						)
						.map((column) => `${column.key}:${column.variant}`),
					tz,
				).toEqual(["2026-03-04:current", `${viewersDay[tz]}:accent`]);
			}
		});

		it("[ISSUE-3480-ITEM-31] shows each month on its first day in every timezone", () => {
			const labels: Record<string, React.ReactNode[]> = {};
			for (const tz of ZONES) {
				vi.stubEnv("TZ", tz);
				labels[tz] = buildDateColumns({
					// across a month start and Santiago's skipped midnight (Sept 6th)
					from: "2026-08-31",
					to: "2026-09-07",
					locale: "en-GB",
					today: null,
				}).map((column) => column.label);
			}
			for (const tz of ZONES)
				expect(labels[tz], tz).toEqual(["31 Aug", "1 Sept", 2, 3, 4, 5, 6, 7]);
		});

		it("[ISSUE-3480-ITEM-1] marks no day for an unparseable today or accent", () => {
			const columns = buildDateColumns({
				from: "2026-03-02",
				to: "2026-03-08",
				today: "not a date",
				accent: ["", "2026-13-45"],
			});
			expect(columns).toHaveLength(7);
			expect(
				columns.filter(
					(column) =>
						column.variant === "current" || column.variant === "accent",
				),
			).toEqual([]);
		});
	});
});
// ---- MatrixGrid -------------------------------------------------------------

interface TestCell {
	text: string;
}

const COLUMNS: MatrixColumn[] = [
	{ key: "c1", label: "1" },
	{ key: "c2", label: "2" },
	{ key: "c3", label: "3" },
	{ key: "c4", label: "4" },
];

const ROWS: MatrixRow<TestCell>[] = [
	{ key: "r1", label: "Row one", cells: { c2: { text: "busy" } } },
	{ key: "r2", label: "Row two", cells: {}, selectable: false },
];

const renderGrid = (
	props: Partial<React.ComponentProps<typeof MatrixGrid<TestCell>>> = {},
) =>
	wrap(
		<MatrixGrid<TestCell>
			columns={COLUMNS}
			rows={ROWS}
			corner={"corner"}
			renderRowHeader={(row) => <span>{`header-${row.key}`}</span>}
			renderCell={(cell, context) => (
				<span data-testid={`cell-${context.row.key}-${context.column.key}`}>
					{cell?.text ?? ""}
				</span>
			)}
			{...props}
		/>,
	);

const cellOf = (rowKey: string, columnKey: string) =>
	screen
		.getByTestId(`cell-${rowKey}-${columnKey}`)
		.closest("[class*=CcMatrixGrid-cell]") as HTMLElement;

/** the add hint showing `text`, which is in the hint's label */
const hintWith = (text: string) =>
	screen.getByText(text).parentElement as HTMLElement;

// Stable render props and classes, so a rerender changes only what a test
// passes; the classes give each slot a selector that does not depend on
// emotion's dev-only labels.
const renderRowHeaderByKey = (row: MatrixRow<TestCell>) => (
	<span>{`header-${row.key}`}</span>
);

const renderCellWithTestId = (
	cell: TestCell | undefined,
	context: MatrixCellContext<TestCell>,
) => (
	<span data-testid={`cell-${context.row.key}-${context.column.key}`}>
		{cell?.text ?? ""}
	</span>
);

const TEST_CLASSES = {
	root: "t-root",
	grid: "t-grid",
	corner: "t-corner",
	columnHeader: "t-ch",
	columnHeaderLabel: "t-chl",
	columnHeaderSubLabel: "t-chs",
	rowHeader: "t-rh",
	cell: "t-cell",
	extraRowHeader: "t-erh",
	extraCell: "t-ec",
	badge: "t-badge",
	extraCellAddHint: "t-hint",
};

/** The grid with a focusable "outside" button before it, for rerender() */
const gridElement = (props: Partial<MatrixGridProps<TestCell>> = {}) => (
	<ThemeProvider theme={theme}>
		<button>{"outside"}</button>
		<MatrixGrid<TestCell>
			columns={COLUMNS}
			rows={ROWS}
			corner={"corner"}
			classes={TEST_CLASSES}
			renderRowHeader={renderRowHeaderByKey}
			renderCell={renderCellWithTestId}
			{...props}
		/>
	</ThemeProvider>
);

/** Four columns keyed `${prefix}1` to `${prefix}4`: a fresh range per prefix */
const keysOf = (prefix: string): MatrixColumn[] =>
	[1, 2, 3, 4].map((n) => ({ key: `${prefix}${n}`, label: `${n}` }));

describe("MatrixGrid", () => {
	it("renders a corner, every column header and every row header", () => {
		renderGrid();
		expect(screen.getByText("corner")).toBeInTheDocument();
		expect(screen.getByText("header-r1")).toBeInTheDocument();
		expect(screen.getByText("header-r2")).toBeInTheDocument();
		// 4 columns x 2 rows
		expect(document.querySelectorAll("[data-testid^=cell-]")).toHaveLength(8);
		expect(cellOf("r1", "c2")).toHaveTextContent("busy");
	});
	it("is reachable by keyboard, and a named region when labelled", () => {
		const { container } = wrap(
			<MatrixGrid<TestCell>
				columns={COLUMNS}
				rows={ROWS}
				label={"Ward A roster"}
				renderRowHeader={(row) => <span>{row.key}</span>}
				renderCell={() => null}
			/>,
		);
		const scroller = container.firstElementChild as HTMLElement;
		expect(scroller).toHaveAttribute("tabindex", "0");
		expect(scroller).toHaveAttribute("role", "region");
		expect(scroller).toHaveAttribute("aria-label", "Ward A roster");
	});
	it("reports a single cell range on a plain click", () => {
		const onSelectRange = vi.fn();
		renderGrid({ selectable: true, onSelectRange });
		fireEvent.mouseDown(cellOf("r1", "c1"));
		fireEvent.mouseUp(window);
		expect(onSelectRange).toHaveBeenCalledWith({
			rowKey: "r1",
			fromColumnKey: "c1",
			toColumnKey: "c1",
			columnKeys: ["c1"],
		});
	});
	it("normalizes a range swept from right to left", () => {
		const onSelectRange = vi.fn();
		renderGrid({ selectable: true, onSelectRange });
		fireEvent.mouseDown(cellOf("r1", "c4"));
		// buttons: the left button is still held, as in any real sweep
		fireEvent.mouseOver(cellOf("r1", "c3"), { buttons: 1 });
		fireEvent.mouseUp(window);
		expect(onSelectRange).toHaveBeenCalledWith({
			rowKey: "r1",
			fromColumnKey: "c3",
			toColumnKey: "c4",
			columnKeys: ["c3", "c4"],
		});
	});
	it("ignores anything but the left button", () => {
		const onSelectRange = vi.fn();
		renderGrid({ selectable: true, onSelectRange });
		// right click: no range, and the native context menu stays alive
		const cell = cellOf("r1", "c1");
		const down = fireEvent.mouseDown(cell, { button: 2 });
		fireEvent.mouseUp(window, { button: 2 });
		expect(down).toBe(true); // not defaultPrevented
		expect(onSelectRange).not.toHaveBeenCalled();
		// middle click
		fireEvent.mouseDown(cell, { button: 1 });
		fireEvent.mouseUp(window, { button: 1 });
		expect(onSelectRange).not.toHaveBeenCalled();
		// and a left press released by the right button is not a range either
		fireEvent.mouseDown(cell, { button: 0 });
		fireEvent.mouseUp(window, { button: 2 });
		expect(onSelectRange).not.toHaveBeenCalled();
	});
	it("drops the press when it is released with another button", () => {
		const onSelectRange = vi.fn();
		renderGrid({
			selectable: true,
			onSelectRange,
			rows: [{ key: "r1", cells: {} }],
		});
		fireEvent.mouseDown(cellOf("r1", "c1"));
		fireEvent.mouseOver(cellOf("r1", "c2"), { buttons: 1 });
		fireEvent.mouseUp(window, { button: 2 });
		expect(onSelectRange).not.toHaveBeenCalled();
		expect(cellOf("r1", "c1").className).not.toContain(
			matrixClasses.cellSelected,
		);
		// and the next left release anywhere must not commit the dead range
		fireEvent.mouseUp(window);
		expect(onSelectRange).not.toHaveBeenCalled();
	});
	it("drops the press when the window loses focus or the menu opens", () => {
		const onSelectRange = vi.fn();
		renderGrid({
			selectable: true,
			onSelectRange,
			rows: [{ key: "r1", cells: {} }],
		});
		fireEvent.mouseDown(cellOf("r1", "c1"));
		fireEvent.blur(window);
		fireEvent.mouseUp(window);
		expect(onSelectRange).not.toHaveBeenCalled();
		fireEvent.mouseDown(cellOf("r1", "c1"));
		fireEvent.contextMenu(window);
		fireEvent.mouseUp(window);
		expect(onSelectRange).not.toHaveBeenCalled();
	});
	it("stops a sweep at the first cell isCellSelectable rejects", () => {
		const onSelectRange = vi.fn();
		// c2 holds a cell -> not selectable under the default predicate
		renderGrid({ selectable: true, onSelectRange });
		fireEvent.mouseDown(cellOf("r1", "c1"));
		fireEvent.mouseOver(cellOf("r1", "c3"), { buttons: 1 });
		// the swept-over c2 is neither reported nor painted
		expect(cellOf("r1", "c2").className).not.toContain(
			matrixClasses.cellSelected,
		);
		expect(cellOf("r1", "c3").className).not.toContain(
			matrixClasses.cellSelected,
		);
		expect(cellOf("r1", "c1").className).toContain(matrixClasses.cellSelected);
		fireEvent.mouseUp(window);
		expect(onSelectRange).toHaveBeenCalledWith({
			rowKey: "r1",
			fromColumnKey: "c1",
			toColumnKey: "c1",
			columnKeys: ["c1"],
		});
	});
	it("clamps a fast drag that skipped over the rejected cell", () => {
		const onSelectRange = vi.fn();
		renderGrid({ selectable: true, onSelectRange });
		// c2 is occupied: pressing c1 and landing on c4 without ever entering
		// c2 or c3 still stops the range in front of c2
		fireEvent.mouseDown(cellOf("r1", "c1"));
		fireEvent.mouseOver(cellOf("r1", "c4"), { buttons: 1 });
		fireEvent.mouseUp(window);
		expect(onSelectRange).toHaveBeenCalledWith({
			rowKey: "r1",
			fromColumnKey: "c1",
			toColumnKey: "c1",
			columnKeys: ["c1"],
		});
	});
	it("extends a range across cells that are free", () => {
		const onSelectRange = vi.fn();
		renderGrid({
			selectable: true,
			onSelectRange,
			rows: [{ key: "r1", cells: {} }],
		});
		fireEvent.mouseDown(cellOf("r1", "c1"));
		fireEvent.mouseOver(cellOf("r1", "c4"), { buttons: 1 }); // skips c2 and c3
		fireEvent.mouseUp(window);
		expect(onSelectRange).toHaveBeenCalledWith(
			expect.objectContaining({ columnKeys: ["c1", "c2", "c3", "c4"] }),
		);
	});
	it("shrinks the range when the pointer comes back to the press cell", () => {
		const onSelectRange = vi.fn();
		renderGrid({
			selectable: true,
			onSelectRange,
			rows: [{ key: "r1", cells: {} }],
		});
		fireEvent.mouseDown(cellOf("r1", "c1"));
		fireEvent.mouseOver(cellOf("r1", "c3"), { buttons: 1 });
		fireEvent.mouseOver(cellOf("r1", "c1"), { buttons: 1 }); // all the way back
		expect(cellOf("r1", "c2").className).not.toContain(
			matrixClasses.cellSelected,
		);
		expect(cellOf("r1", "c3").className).not.toContain(
			matrixClasses.cellSelected,
		);
		fireEvent.mouseUp(window);
		expect(onSelectRange).toHaveBeenCalledWith(
			expect.objectContaining({ columnKeys: ["c1"] }),
		);
	});
	it("paints exactly the cells of the range", () => {
		renderGrid({ selectable: true, onSelectRange: vi.fn() });
		fireEvent.mouseDown(cellOf("r1", "c3"));
		fireEvent.mouseOver(cellOf("r1", "c4"), { buttons: 1 });
		expect(cellOf("r1", "c3").className).toContain(matrixClasses.cellSelected);
		expect(cellOf("r1", "c4").className).toContain(matrixClasses.cellSelected);
		expect(cellOf("r1", "c1").className).not.toContain(
			matrixClasses.cellSelected,
		);
	});
	it("re-renders only the row that changed", () => {
		const renderCell = vi.fn(
			(cell: TestCell | undefined, context: { row: { key: string } }) => (
				<span>{context.row.key}</span>
			),
		);
		const rowOne: MatrixRow<TestCell> = { key: "r1", cells: {} };
		const grid = (rows: MatrixRow<TestCell>[]) => (
			<ThemeProvider theme={theme}>
				<MatrixGrid<TestCell>
					columns={COLUMNS}
					rows={rows}
					renderRowHeader={(row) => <span>{row.key}</span>}
					renderCell={renderCell}
				/>
			</ThemeProvider>
		);
		const { rerender } = render(grid([rowOne, { key: "r2", cells: {} }]));
		expect(renderCell).toHaveBeenCalledTimes(8);
		renderCell.mockClear();
		// r1 keeps its identity, r2 is a new object
		rerender(grid([rowOne, { key: "r2", cells: {} }]));
		const rowsRendered = renderCell.mock.calls.map((call) => call[1].row.key);
		expect(rowsRendered).toEqual(["r2", "r2", "r2", "r2"]);
	});
	it("leaves the cell contents alone while a range is swept", () => {
		// The point of the interaction store: a sweep repaints a handful of
		// cells and must not send renderCell over the whole grid again.
		const renderCell = vi.fn(() => <span>{"x"}</span>);
		wrap(
			<MatrixGrid<TestCell>
				columns={COLUMNS}
				rows={[{ key: "r1", cells: {} }]}
				selectable={true}
				onSelectRange={vi.fn()}
				renderRowHeader={(row) => <span>{row.key}</span>}
				renderCell={renderCell}
			/>,
		);
		const cells = Array.from(
			document.querySelectorAll<HTMLElement>("[class*=CcMatrixGrid-cell]"),
		);
		expect(renderCell).toHaveBeenCalledTimes(4);
		fireEvent.mouseDown(cells[0]);
		fireEvent.mouseOver(cells[1], { buttons: 1 });
		fireEvent.mouseOver(cells[2], { buttons: 1 });
		fireEvent.mouseOver(cells[3], { buttons: 1 });
		fireEvent.mouseUp(window);
		expect(renderCell).toHaveBeenCalledTimes(4);
		expect(cells[3].className).not.toContain(matrixClasses.cellSelected);
	});
	it("re-checks selectability at release, not only while moving", () => {
		const onSelectRange = vi.fn();
		const free: MatrixRow<TestCell>[] = [{ key: "r1", cells: {} }];
		const { rerender } = wrap(
			<MatrixGrid<TestCell>
				columns={COLUMNS}
				rows={free}
				selectable={true}
				onSelectRange={onSelectRange}
				renderRowHeader={(row) => <span>{row.key}</span>}
				renderCell={(cell, context) => (
					<span data-testid={`cell-${context.row.key}-${context.column.key}`} />
				)}
			/>,
		);
		fireEvent.mouseDown(cellOf("r1", "c1"));
		fireEvent.mouseOver(cellOf("r1", "c4"), { buttons: 1 });
		// a refetch fills c2 while the button is still down; the pointer does
		// not move again, so only the release can catch it
		rerender(
			<ThemeProvider theme={theme}>
				<MatrixGrid<TestCell>
					columns={COLUMNS}
					rows={[{ key: "r1", cells: { c2: { text: "busy" } } }]}
					selectable={true}
					onSelectRange={onSelectRange}
					renderRowHeader={(row) => <span>{row.key}</span>}
					renderCell={(cell, context) => (
						<span
							data-testid={`cell-${context.row.key}-${context.column.key}`}
						/>
					)}
				/>
			</ThemeProvider>,
		);
		fireEvent.mouseUp(window);
		expect(onSelectRange).toHaveBeenCalledWith(
			expect.objectContaining({ columnKeys: ["c1"] }),
		);
	});
	it("drops the range when the press cell itself filled up", () => {
		const onSelectRange = vi.fn();
		const cellRenderer = (
			cell: TestCell | undefined,
			context: MatrixCellContext<TestCell>,
		) => <span data-testid={`cell-${context.row.key}-${context.column.key}`} />;
		const grid = (rows: MatrixRow<TestCell>[]) => (
			<ThemeProvider theme={theme}>
				<MatrixGrid<TestCell>
					columns={COLUMNS}
					rows={rows}
					selectable={true}
					onSelectRange={onSelectRange}
					renderRowHeader={(row) => <span>{row.key}</span>}
					renderCell={cellRenderer}
				/>
			</ThemeProvider>
		);
		const { rerender } = render(grid([{ key: "r1", cells: {} }]));
		fireEvent.mouseDown(cellOf("r1", "c1"));
		// a refetch fills the very cell the press started on
		rerender(grid([{ key: "r1", cells: { c1: { text: "busy" } } }]));
		fireEvent.mouseUp(window);
		expect(onSelectRange).not.toHaveBeenCalled();
	});
	it("drops the range when the row was opted out mid-press", () => {
		const onSelectRange = vi.fn();
		const cellRenderer = (
			cell: TestCell | undefined,
			context: MatrixCellContext<TestCell>,
		) => <span data-testid={`cell-${context.row.key}-${context.column.key}`} />;
		const grid = (rows: MatrixRow<TestCell>[]) => (
			<ThemeProvider theme={theme}>
				<MatrixGrid<TestCell>
					columns={COLUMNS}
					rows={rows}
					selectable={true}
					onSelectRange={onSelectRange}
					renderRowHeader={(row) => <span>{row.key}</span>}
					renderCell={cellRenderer}
				/>
			</ThemeProvider>
		);
		const { rerender } = render(grid([{ key: "r1", cells: {} }]));
		fireEvent.mouseDown(cellOf("r1", "c1"));
		fireEvent.mouseOver(cellOf("r1", "c3"), { buttons: 1 });
		rerender(grid([{ key: "r1", cells: {}, selectable: false }]));
		fireEvent.mouseUp(window);
		expect(onSelectRange).not.toHaveBeenCalled();
	});
	it("drops the press when selection is switched off mid-drag", () => {
		const onSelectRange = vi.fn();
		const grid = (selectable: boolean) => (
			<ThemeProvider theme={theme}>
				<MatrixGrid<TestCell>
					columns={COLUMNS}
					rows={[{ key: "r1", cells: {} }]}
					selectable={selectable}
					onSelectRange={onSelectRange}
					renderRowHeader={(row) => <span>{row.key}</span>}
					renderCell={(cell, context) => (
						<span
							data-testid={`cell-${context.row.key}-${context.column.key}`}
						/>
					)}
				/>
			</ThemeProvider>
		);
		const { rerender } = render(grid(true));
		fireEvent.mouseDown(cellOf("r1", "c1"));
		expect(cellOf("r1", "c1").className).toContain(matrixClasses.cellSelected);
		rerender(grid(false));
		// the listeners are gone, so nothing could end or abort the range
		expect(cellOf("r1", "c1").className).not.toContain(
			matrixClasses.cellSelected,
		);
		rerender(grid(true));
		fireEvent.mouseUp(window);
		expect(onSelectRange).not.toHaveBeenCalled();
	});
	it("lays out an empty column set as empty, not as one column", () => {
		renderGrid({ columns: [] });
		const grid = document.querySelector(
			"[class*=CcMatrixGrid-grid]",
		) as HTMLElement;
		// repeat(0, …) would invalidate the whole declaration
		expect(grid.style.gridTemplateColumns).toBe("116px");
		expect(screen.getByText("header-r1")).toBeInTheDocument();
	});
	it("aborts the range on Escape", () => {
		const onSelectRange = vi.fn();
		renderGrid({ selectable: true, onSelectRange });
		fireEvent.mouseDown(cellOf("r1", "c1"));
		fireEvent.keyDown(window, { key: "Escape" });
		expect(cellOf("r1", "c1").className).not.toContain(
			matrixClasses.cellSelected,
		);
		fireEvent.mouseUp(window);
		expect(onSelectRange).not.toHaveBeenCalled();
	});
	it("does not select occupied cells, or rows opted out", () => {
		const onSelectRange = vi.fn();
		renderGrid({ selectable: true, onSelectRange });
		fireEvent.mouseDown(cellOf("r1", "c2"));
		fireEvent.mouseUp(window);
		fireEvent.mouseDown(cellOf("r2", "c1"));
		fireEvent.mouseUp(window);
		expect(onSelectRange).not.toHaveBeenCalled();
	});
	it("selects an occupied cell when isCellSelectable says so", () => {
		const onSelectRange = vi.fn();
		renderGrid({
			selectable: true,
			onSelectRange,
			isCellSelectable: () => true,
		});
		fireEvent.mouseDown(cellOf("r1", "c2"));
		fireEvent.mouseUp(window);
		expect(onSelectRange).toHaveBeenCalledWith(
			expect.objectContaining({ rowKey: "r1", fromColumnKey: "c2" }),
		);
	});
	it("offers a chip, not an overlay, on a cell that is not blank", () => {
		const onSelectRange = vi.fn();
		renderGrid({
			selectable: true,
			addLabel: "Add",
			isCellSelectable: () => true,
			onSelectRange,
		});
		fireEvent.mouseOver(cellOf("r1", "c1")); // blank: the whole-cell hint
		const hint = hintWith("Add");
		expect(getComputedStyle(hint).pointerEvents).toBe("none");
		fireEvent.mouseOut(cellOf("r1", "c1"));
		// holds an entry: a chip that is its own button, so what is drawn and
		// what can be clicked are the same thing
		fireEvent.mouseOver(cellOf("r1", "c2"));
		expect(screen.queryByText("Add")).not.toBeInTheDocument();
		const chip = screen.getByRole("button", { name: "Add, Row one, 2" });
		fireEvent.click(chip);
		expect(onSelectRange).toHaveBeenCalledWith({
			rowKey: "r1",
			fromColumnKey: "c2",
			toColumnKey: "c2",
			columnKeys: ["c2"],
		});
	});
	it("reports the chip's cell once, not twice", () => {
		const onSelectRange = vi.fn();
		renderGrid({
			selectable: true,
			addLabel: "Add",
			isCellSelectable: () => true,
			onSelectRange,
		});
		fireEvent.mouseOver(cellOf("r1", "c2"));
		const chip = screen.getByRole("button", { name: "Add, Row one, 2" });
		// a real click is mousedown + mouseup + click; the press must not also
		// begin a range on the cell underneath
		fireEvent.mouseDown(chip);
		fireEvent.mouseUp(window);
		fireEvent.click(chip);
		expect(onSelectRange).toHaveBeenCalledTimes(1);
	});
	it("activates the chip by keyboard", () => {
		const onSelectRange = vi.fn();
		renderGrid({
			selectable: true,
			addLabel: "Add",
			isCellSelectable: () => true,
			onSelectRange,
		});
		fireEvent.mouseOver(cellOf("r1", "c2"));
		const chip = screen.getByRole("button", { name: "Add, Row one, 2" });
		expect(chip).toHaveAttribute("tabindex", "0");
		fireEvent.keyDown(chip, { key: "Enter" });
		expect(onSelectRange).toHaveBeenCalledWith(
			expect.objectContaining({ columnKeys: ["c2"] }),
		);
	});
	it("offers the same hint over the lower half when asked to", () => {
		const onSelectRange = vi.fn();
		renderGrid({
			selectable: true,
			addLabel: "Add",
			isCellSelectable: () => true,
			occupiedAddAffordance: "overlay",
			onSelectRange,
		});
		fireEvent.mouseOver(cellOf("r1", "c2")); // holds an entry
		// same look as on a blank cell, and no chip
		const hint = hintWith("Add");
		expect(hint.className).toContain(matrixClasses.addHintHalf);
		expect(
			screen.queryByRole("button", { name: "Add, Row one, 2" }),
		).not.toBeInTheDocument();
		// half the cell, and it catches the pointer so a press starts a range
		expect(getComputedStyle(hint).pointerEvents).toBe("auto");
		fireEvent.mouseDown(hint);
		fireEvent.mouseUp(window);
		expect(onSelectRange).toHaveBeenCalledWith(
			expect.objectContaining({ columnKeys: ["c2"] }),
		);
	});
	it("keeps the blank-cell hint pointer-transparent in overlay mode", () => {
		renderGrid({
			selectable: true,
			addLabel: "Add",
			isCellSelectable: () => true,
			occupiedAddAffordance: "overlay",
		});
		fireEvent.mouseOver(cellOf("r1", "c1")); // blank
		const hint = hintWith("Add");
		expect(hint.className).not.toContain(matrixClasses.addHintHalf);
		expect(getComputedStyle(hint).pointerEvents).toBe("none");
	});
	it("draws no affordance at all where a range may not start", () => {
		renderGrid({ selectable: true, addLabel: "Add" }); // default predicate
		// c2 holds an entry, so the default predicate rejects it
		expect(
			cellOf("r1", "c2").querySelector("[data-cc-matrix-add-chip]"),
		).toBeNull();
		fireEvent.mouseOver(cellOf("r1", "c2"));
		expect(screen.queryByText("Add")).not.toBeInTheDocument();
		expect(
			cellOf("r1", "c2").querySelector("[data-cc-matrix-add-chip]"),
		).toBeNull();
		// and a whole row that opted out gets neither hint nor chip
		fireEvent.mouseOver(cellOf("r2", "c1"));
		expect(screen.queryByText("Add")).not.toBeInTheDocument();
	});
	it("draws no pointer-catching overlay where a range may not start", () => {
		renderGrid({
			selectable: true,
			addLabel: "Add",
			occupiedAddAffordance: "overlay",
		});
		// c2 is occupied and rejected by the default predicate: an overlay here
		// would read as a target, eat the press and do nothing
		fireEvent.mouseOver(cellOf("r1", "c2"));
		expect(screen.queryByText("Add")).not.toBeInTheDocument();
	});
	it("keeps the chip in the DOM, so a keyboard can reach it", () => {
		const onSelectRange = vi.fn();
		renderGrid({
			selectable: true,
			addLabel: "Add",
			isCellSelectable: () => true,
			onSelectRange,
		});
		// no pointer has been anywhere near the grid
		const chip = screen.getByRole("button", { name: "Add, Row one, 2" });
		expect(chip).toHaveAttribute("tabindex", "0");
		expect(cellOf("r1", "c2")).toContainElement(chip);
		chip.focus();
		expect(document.activeElement).toBe(chip);
		fireEvent.keyDown(chip, { key: "Enter" });
		expect(onSelectRange).toHaveBeenCalledWith(
			expect.objectContaining({ columnKeys: ["c2"] }),
		);
	});
	it("keeps the add hint after a click finished a range", () => {
		renderGrid({ selectable: true, addLabel: "Add", onSelectRange: vi.fn() });
		fireEvent.mouseOver(cellOf("r1", "c1"));
		fireEvent.mouseDown(cellOf("r1", "c1"));
		fireEvent.mouseUp(window);
		// the pointer never left the cell, so the hint is still there
		expect(screen.getByText("Add")).toBeInTheDocument();
	});
	it("does not swallow the default on a drag handle inside a cell", () => {
		renderGrid({
			selectable: true,
			isCellSelectable: () => true,
			renderCellWrapper: (node) => <div draggable={true}>{node}</div>,
		});
		const handle = cellOf("r1", "c1").querySelector(
			"[draggable=true]",
		) as HTMLElement;
		const notPrevented = fireEvent.mouseDown(handle);
		expect(notPrevented).toBe(true);
	});
	it("wraps cell contents with renderCellWrapper", () => {
		renderGrid({
			renderCellWrapper: (node, context) => (
				<div data-testid={`wrapper-${context.row.key}-${context.column.key}`}>
					{node}
				</div>
			),
		});
		expect(screen.getByTestId("wrapper-r1-c1")).toBeInTheDocument();
	});

	describe("structure", () => {
		it("[ISSUE-3480-ITEM-8] treats column keys named like Object.prototype members as plain keys", () => {
			const error = vi
				.spyOn(console, "error")
				.mockImplementation(() => undefined);
			try {
				const onSelectRange = vi.fn();
				const renderCell = vi.fn(renderCellWithTestId);
				render(
					gridElement({
						columns: [
							{ key: "toString", label: "a" },
							{ key: "constructor", label: "b" },
						],
						rows: [{ key: "r1", cells: {} }],
						selectable: true,
						onSelectRange,
						renderCell,
						extraRows: [{ key: "x", header: "x", label: "X", badges: {} }],
					}),
				);
				// both cells are blank: the row has no entry for either key
				expect(renderCell.mock.calls.map(([cell]) => cell)).toEqual([
					undefined,
					undefined,
				]);
				fireEvent.mouseDown(cellOf("r1", "constructor"));
				fireEvent.mouseUp(window);
				expect(onSelectRange).toHaveBeenCalledWith(
					expect.objectContaining({ columnKeys: ["constructor"] }),
				);
				// no inherited function rendered as a badge
				expect(error).not.toHaveBeenCalled();
			} finally {
				error.mockRestore();
			}
		});
	});

	describe("accessibility", () => {
		it("[ISSUE-3480-ITEM-9] exposes table semantics: rows, column headers and row headers", () => {
			render(
				gridElement({
					label: "Roster",
					extraRows: [{ key: "x", header: "Total", badges: { c1: 1 } }],
				}),
			);
			expect(
				screen.queryByRole("grid") ?? screen.queryByRole("table"),
			).not.toBeNull();
			// the header row, two people, the aggregate row
			expect(screen.getAllByRole("row")).toHaveLength(4);
			expect(
				screen.getAllByRole("columnheader").map((header) => header.textContent),
			).toEqual(expect.arrayContaining(["1", "2", "3", "4"]));
			expect(
				screen.getAllByRole("rowheader").map((header) => header.textContent),
			).toEqual(["header-r1", "header-r2", "Total"]);
		});

		/** The roles an element owns: its nearest descendants that have one */
		const ownedRoles = (element: Element): string[] =>
			Array.from(element.children).flatMap((child) => {
				const role = child.getAttribute("role");
				return role ? [role] : ownedRoles(child);
			});

		it("[ISSUE-3480-ITEM-9] names the grid, and puts only header cells and cells into its rows", () => {
			render(
				gridElement({
					label: "Roster",
					extraRows: [
						{
							key: "x",
							header: "Total",
							label: "Open",
							badges: { c1: 1 },
							onCellClick: vi.fn(),
						},
					],
				}),
			);
			expect(screen.getByRole("grid", { name: "Roster" })).toBeInTheDocument();
			// every aggregate cell is a button, but inside its grid cell
			expect(screen.getAllByRole("button", { name: /Open, / })).toHaveLength(4);
			const header = Array<string>(5).fill("columnheader");
			const body = ["rowheader", ...Array<string>(4).fill("gridcell")];
			expect(screen.getAllByRole("row").map(ownedRoles)).toEqual([
				header,
				body,
				body,
				body,
			]);
		});

		it("[ISSUE-3480-ITEM-9] makes an empty corner a cell, not an empty column header", () => {
			const { rerender } = render(gridElement({ corner: undefined }));
			const roles = () => ownedRoles(screen.getAllByRole("row")[0]);
			const columns = Array<string>(4).fill("columnheader");
			expect(roles()).toEqual(["gridcell", ...columns]);
			for (const corner of [null, false, ""]) {
				rerender(gridElement({ corner }));
				expect(roles(), String(corner)).toEqual(["gridcell", ...columns]);
			}
			rerender(gridElement({ corner: "Ward A" }));
			expect(roles()).toEqual(["columnheader", ...columns]);
		});
	});

	describe("extra rows", () => {
		const extraRows = [
			{
				key: "demand",
				header: <span>{"demand"}</span>,
				label: "Open demand",
				getCellLabel: (columnKey: string) => `Open demand on ${columnKey}`,
				badges: { c2: 9, c3: 0 },
				onCellClick: vi.fn(),
			},
		];
		it("renders below the data rows by default", () => {
			renderGrid({ extraRows });
			const cells = Array.from(
				document.querySelectorAll<HTMLElement>(
					`[class*=CcMatrixGrid-rowHeader], [class*=CcMatrixGrid-extraRowHeader]`,
				),
			);
			const kinds = cells.map((cell) =>
				cell.className.includes("extraRowHeader") ? "extra" : "data",
			);
			expect(kinds).toEqual(["data", "data", "extra"]);
		});
		it("renders above the data rows when asked to", () => {
			renderGrid({ extraRows, extraRowsPosition: "top" });
			const cells = Array.from(
				document.querySelectorAll<HTMLElement>(
					`[class*=CcMatrixGrid-rowHeader], [class*=CcMatrixGrid-extraRowHeader]`,
				),
			);
			const kinds = cells.map((cell) =>
				cell.className.includes("extraRowHeader") ? "extra" : "data",
			);
			expect(kinds).toEqual(["extra", "data", "data"]);
		});
		it("renders a badge of zero, and reports clicks", () => {
			renderGrid({ extraRows });
			expect(screen.getByText("9")).toBeInTheDocument();
			// zero is a value, not a blank
			expect(screen.getByText("0")).toBeInTheDocument();
			fireEvent.click(screen.getByText("9"));
			expect(extraRows[0].onCellClick).toHaveBeenCalledWith("c2");
		});
		it("is one tab stop with arrow keys, not one stop per column", () => {
			renderGrid({ extraRows });
			const cells = screen.getAllByRole("button");
			const stops = cells.filter(
				(cell) => cell.getAttribute("tabindex") === "0",
			);
			expect(cells).toHaveLength(4); // one per column
			expect(stops).toHaveLength(1); // but one way in
			fireEvent.keyDown(stops[0], { key: "ArrowRight" });
			expect(document.activeElement).toBe(cells[1]);
			fireEvent.keyDown(cells[1], { key: "End" });
			expect(document.activeElement).toBe(cells[3]);
			fireEvent.keyDown(cells[3], { key: "Home" });
			expect(document.activeElement).toBe(cells[0]);
		});
		it("labels its cells and answers the keyboard", () => {
			renderGrid({ extraRows });
			const cell = screen.getByLabelText("Open demand on c1");
			expect(cell).toHaveAttribute("role", "button");
			fireEvent.keyDown(cell, { key: "Enter" });
			expect(extraRows[0].onCellClick).toHaveBeenCalledWith("c1");
		});

		const demandRow = (
			more: Partial<MatrixExtraRow> = {},
		): MatrixExtraRow[] => [
			{
				key: "demand",
				header: <span>{"demand-header"}</span>,
				label: "Open demand",
				getCellLabel: (columnKey: string) => `Open demand on ${columnKey}`,
				badges: { c2: 9 },
				onCellClick: vi.fn(),
				...more,
			},
		];
		const demandCells = () =>
			screen.getAllByRole("button", { name: /^Open demand/ });
		const tabStops = () =>
			demandCells().filter((cell) => cell.getAttribute("tabindex") === "0");
		it("[ISSUE-3480-ITEM-12] keeps one tab stop when the columns change under the remembered cell", () => {
			const extra = demandRow();
			const { rerender } = render(
				gridElement({ columns: keysOf("c"), extraRows: extra }),
			);
			act(() =>
				screen.getByRole("button", { name: "Open demand on c3" }).focus(),
			);
			// the consumer pages to the next range
			rerender(gridElement({ columns: keysOf("d"), extraRows: extra }));
			expect(tabStops()).toHaveLength(1);
		});
		it("[ISSUE-3480-ITEM-12] falls back to the first column without taking the focus", () => {
			const extra = demandRow();
			const { rerender } = render(
				gridElement({ columns: keysOf("c"), extraRows: extra }),
			);
			// ArrowRight on the last cell: the row asks for the focus, which it
			// already has, and the new range's cells must not answer that ask
			const last = screen.getByRole("button", { name: "Open demand on c4" });
			act(() => last.focus());
			fireEvent.keyDown(last, { key: "ArrowRight" });
			const outside = screen.getByRole("button", { name: "outside" });
			act(() => outside.focus());
			rerender(gridElement({ columns: keysOf("d"), extraRows: extra }));
			expect(tabStops()).toEqual([
				screen.getByRole("button", { name: "Open demand on d1" }),
			]);
			expect(document.activeElement).toBe(outside);
		});
		it("[ISSUE-3480-ITEM-13] does not take the focus later after an arrow key at the end of the row", () => {
			const extra = demandRow();
			const { rerender } = render(
				gridElement({ columns: keysOf("c"), extraRows: extra }),
			);
			const last = screen.getByRole("button", { name: "Open demand on c4" });
			act(() => last.focus());
			fireEvent.keyDown(last, { key: "ArrowRight" }); // already the last one
			expect(document.activeElement).toBe(last);
			act(() => screen.getByRole("button", { name: "outside" }).focus());
			// page away and back (or a refetch rendering no columns for a moment)
			rerender(gridElement({ columns: keysOf("d"), extraRows: extra }));
			rerender(gridElement({ columns: keysOf("c"), extraRows: extra }));
			expect(document.activeElement).toBe(
				screen.getByRole("button", { name: "outside" }),
			);
		});
		it.each([
			["End", "c4"],
			["ArrowLeft", "c1"],
			["Home", "c1"],
		] as const)(
			"[ISSUE-3480-ITEM-13] does not take the focus later after %s on %s, which has it already",
			(key, columnKey) => {
				const extra = demandRow();
				const { rerender } = render(
					gridElement({ columns: keysOf("c"), extraRows: extra }),
				);
				const cell = screen.getByRole("button", {
					name: `Open demand on ${columnKey}`,
				});
				act(() => cell.focus());
				fireEvent.keyDown(cell, { key });
				expect(document.activeElement).toBe(cell);
				const outside = screen.getByRole("button", { name: "outside" });
				act(() => outside.focus());
				rerender(gridElement({ columns: [], extraRows: extra }));
				rerender(gridElement({ columns: keysOf("c"), extraRows: extra }));
				expect(document.activeElement).toBe(outside);
			},
		);

		it("[ISSUE-3480-ITEM-11] puts a cell's badge into what the cell is announced as", () => {
			render(gridElement({ extraRows: demandRow() }));
			// the c2 cell shows 9; its aria-label must not hide that
			const c2 = screen.getByRole("button", { name: /c2/ });
			expect(c2).toHaveTextContent("9");
			// in its name or its description, on that cell only
			const withNine = new Set([
				...screen.queryAllByRole("button", { name: /\b9\b/ }),
				...screen.queryAllByRole("button", { description: /\b9\b/ }),
			]);
			expect(Array.from(withNine)).toEqual([c2]);
		});

		it("[ISSUE-3480-ITEM-11] names every clickable cell, even without label or getCellLabel", () => {
			render(
				gridElement({
					extraRows: [
						{
							key: "demand",
							header: <span>{"demand-header"}</span>,
							badges: { c2: 9 },
							onCellClick: vi.fn(),
						},
					],
				}),
			);
			const cells = screen
				.getAllByRole("button")
				.filter((cell) => cell.textContent !== "outside");
			expect(cells).toHaveLength(4);
			for (const cell of cells) expect(cell).toHaveAccessibleName();
		});

		const extraCellNames = () =>
			screen
				.getAllByRole("button")
				.filter((cell) => cell.textContent !== "outside")
				.map((cell) => computeAccessibleName(cell));

		it("[ISSUE-3480-ITEM-11] names a cell by its badge, then by getCellLabel", () => {
			render(gridElement({ extraRows: demandRow({ badges: { c2: 9 } }) }));
			expect(extraCellNames()).toEqual([
				"Open demand on c1",
				"9 Open demand on c2",
				"Open demand on c3",
				"Open demand on c4",
			]);
		});

		it("[ISSUE-3480-ITEM-11] names a cell after its row and its column without getCellLabel", () => {
			render(
				gridElement({
					extraRows: demandRow({
						getCellLabel: undefined,
						badges: { c2: 9, c3: 0 },
					}),
				}),
			);
			expect(extraCellNames()).toEqual([
				"Open demand, 1",
				"9 Open demand, 2",
				"0 Open demand, 3",
				"Open demand, 4",
			]);
		});

		it("[ISSUE-3480-ITEM-11] takes a text header as the row's name without label", () => {
			render(
				gridElement({
					extraRows: demandRow({
						header: "Open",
						label: undefined,
						getCellLabel: undefined,
					}),
				}),
			);
			expect(extraCellNames()).toEqual([
				"Open, 1",
				"9 Open, 2",
				"Open, 3",
				"Open, 4",
			]);
		});

		it("[ISSUE-3480-ITEM-11] names a cell by its badge or as Add when its row and column have no text", () => {
			render(
				gridElement({
					// node labels and no name: the column says nothing
					columns: COLUMNS.map((column) => ({
						key: column.key,
						label: <b>{column.label}</b>,
					})),
					extraRows: demandRow({
						label: undefined,
						getCellLabel: undefined,
					}),
				}),
			);
			expect(extraCellNames()).toEqual(["Add", "9", "Add", "Add"]);
		});

		it("[ISSUE-3480-ITEM-7] renders no badge for false or an empty string", () => {
			const count = 0 as number;
			render(
				gridElement({
					extraRows: [
						...demandRow({
							// the usual JSX idiom gives false for a day without demand
							badges: { c1: count > 0 && count, c2: "", c3: 0 },
						}),
						{ key: "total", header: "Total", badges: { c1: false, c2: "" } },
					],
				}),
			);
			// zero stays a badge, the only one of both rows
			expect(
				Array.from(document.querySelectorAll(".t-badge"), (badge) => [
					badge.closest("[role=button]")?.getAttribute("aria-label"),
					badge.textContent,
				]),
			).toEqual([["Open demand on c3", "0"]]);
			// the clickable row shows its "add" hint there, as for a missing entry
			for (const columnKey of ["c1", "c2"]) {
				const cell = screen.getByRole("button", {
					name: `Open demand on ${columnKey}`,
				});
				expect(cell.querySelector(".t-hint"), columnKey).not.toBeNull();
			}
		});

		it("[ISSUE-3480-ITEM-7] renders no badge for true either, as React renders nothing for it", () => {
			render(
				gridElement({
					extraRows: [{ key: "total", header: "Total", badges: { c1: true } }],
				}),
			);
			expect(document.querySelectorAll(".t-badge")).toHaveLength(0);
		});

		it("[ISSUE-3480-ITEM-7] names a cell with a badge of false or an empty string as Add when its row and column have no text", () => {
			render(
				gridElement({
					// node labels and no name: the column says nothing
					columns: COLUMNS.map((column) => ({
						key: column.key,
						label: <b>{column.label}</b>,
					})),
					extraRows: demandRow({
						label: undefined,
						getCellLabel: undefined,
						badges: { c1: false, c2: "", c3: 0 },
					}),
				}),
			);
			expect(extraCellNames()).toEqual(["Add", "Add", "0", "Add"]);
		});
	});
	it('[ISSUE-3481-ITEM-25] shows no "+" on a free cell at rest on a device that hovers: the add hint shows on hover there', () => {
		renderGrid({
			selectable: true,
			addLabel: "Add",
			classes: { touchAddHint: "t-touch-hint" },
		});
		expect(document.querySelector(".t-touch-hint")).toBeNull();
	});
	describe("touch mode", () => {
		beforeEach(() => {
			window.matchMedia = vi.fn().mockImplementation((query: string) => ({
				matches: query.includes("pointer: coarse"),
				media: query,
				addEventListener: () => undefined,
				removeEventListener: () => undefined,
				addListener: () => undefined,
				removeListener: () => undefined,
				onchange: null,
				dispatchEvent: () => false,
			}));
		});
		afterEach(() => {
			// @ts-expect-error jsdom has no matchMedia to restore to
			delete window.matchMedia;
		});
		it("turns the row header into one labelled, keyboard-reachable button", () => {
			const onRowHeaderActions = vi.fn();
			renderGrid({ onRowHeaderActions });
			const header = screen.getByLabelText("Row one");
			expect(header).toHaveAttribute("role", "button");
			expect(header).toHaveAttribute("tabindex", "0");
			fireEvent.keyDown(header, { key: " " });
			expect(onRowHeaderActions).toHaveBeenCalledWith("r1");
			fireEvent.click(header);
			expect(onRowHeaderActions).toHaveBeenCalledTimes(2);
		});
		it("[ISSUE-3480-ITEM-9] keeps the row header a header cell while it is a button", () => {
			renderGrid({ onRowHeaderActions: vi.fn() });
			const headers = screen.getAllByRole("rowheader");
			expect(headers).toHaveLength(2);
			expect(headers[0]).toContainElement(
				screen.getByRole("button", { name: "Row one" }),
			);
		});
		it("shows the aggregate row's add hint outright", () => {
			renderGrid({
				extraRows: [
					{
						key: "demand",
						header: <span>{"demand"}</span>,
						label: "Open demand",
						onCellClick: vi.fn(),
					},
				],
			});
			// the first column's cell: the row's name and the column's
			const cell = screen.getByLabelText("Open demand, 1");
			expect(cell.className).toContain(matrixClasses.touch);
		});
		it("fires the row action once, not once per auto-repeat tick", () => {
			const onRowHeaderActions = vi.fn();
			renderGrid({ onRowHeaderActions });
			const header = screen.getByLabelText("Row one");
			fireEvent.keyDown(header, { key: " " });
			fireEvent.keyDown(header, { key: " ", repeat: true });
			fireEvent.keyDown(header, { key: " ", repeat: true });
			expect(onRowHeaderActions).toHaveBeenCalledTimes(1);
		});
		it("shows no add hint, because there is no hover", () => {
			renderGrid({ selectable: true, addLabel: "Add" });
			fireEvent.mouseOver(cellOf("r1", "c1"));
			expect(screen.queryByText("Add")).not.toBeInTheDocument();
		});
		describe("a free cell that accepts an entry", () => {
			const marked = (rowKey: string) =>
				COLUMNS.map(
					(column) =>
						!!cellOf(rowKey, column.key).querySelector(".t-touch-hint"),
				);
			it('[ISSUE-3481-ITEM-25] shows a "+" at rest, as the aggregate row does on its empty days', () => {
				renderGrid({
					selectable: true,
					addLabel: "Add",
					classes: { touchAddHint: "t-touch-hint" },
				});
				// r1: c2 holds an entry, which the default isCellSelectable
				// rejects; r2 is a row that takes no entries
				expect(marked("r1")).toEqual([true, false, true, true]);
				expect(marked("r2")).toEqual([false, false, false, false]);
			});
			it('[ISSUE-3481-ITEM-25] shows no "+" on an occupied cell, which has the add chip, nor in a grid that takes no entries', () => {
				const { rerender } = render(
					gridElement({
						selectable: true,
						addLabel: "Add",
						isCellSelectable: () => true,
						classes: { touchAddHint: "t-touch-hint" },
					}),
				);
				// c2 takes one more entry: the chip offers it, not the "+"
				expect(
					screen.getByRole("button", { name: "Add, Row one, 2" }),
				).toBeInTheDocument();
				expect(marked("r1")).toEqual([true, false, true, true]);
				rerender(
					gridElement({
						addLabel: "Add",
						isCellSelectable: () => true,
						classes: { touchAddHint: "t-touch-hint" },
					}),
				);
				expect(document.querySelector(".t-touch-hint")).toBeNull();
			});
			it('[ISSUE-3481-ITEM-25] keeps the "+" a mark: hidden from assistive technology, and a tap on it reports its cell', () => {
				const onSelectRange = vi.fn();
				renderGrid({
					selectable: true,
					addLabel: "Add",
					onSelectRange,
					classes: { touchAddHint: "t-touch-hint" },
				});
				const plus = cellOf("r1", "c3").querySelector(".t-touch-hint");
				if (!plus) throw new Error('the free cell shows no "+"');
				expect(plus).toHaveAttribute("aria-hidden", "true");
				fireEvent.mouseDown(plus);
				fireEvent.mouseUp(window);
				expect(onSelectRange).toHaveBeenCalledWith({
					rowKey: "r1",
					fromColumnKey: "c3",
					toColumnKey: "c3",
					columnKeys: ["c3"],
				});
			});
		});
		it("falls back to a visible chip on an occupied cell, in either mode", () => {
			const onSelectRange = vi.fn();
			const { rerender } = wrap(
				<MatrixGrid<TestCell>
					columns={COLUMNS}
					rows={ROWS}
					selectable={true}
					addLabel={"Add"}
					isCellSelectable={() => true}
					occupiedAddAffordance={"overlay"}
					onSelectRange={onSelectRange}
					renderRowHeader={(row) => <span>{`header-${row.key}`}</span>}
					renderCell={(cell, context) => (
						<span
							data-testid={`cell-${context.row.key}-${context.column.key}`}
						/>
					)}
				/>,
			);
			// overlay mode, but a tablet has no hover to reveal it with
			const chip = screen.getByRole("button", { name: "Add, Row one, 2" });
			expect(getComputedStyle(chip).opacity).toBe("1");
			fireEvent.click(chip);
			expect(onSelectRange).toHaveBeenCalledWith(
				expect.objectContaining({ columnKeys: ["c2"] }),
			);
			rerender(
				<ThemeProvider theme={theme}>
					<MatrixGrid<TestCell>
						columns={COLUMNS}
						rows={ROWS}
						selectable={true}
						addLabel={"Add"}
						isCellSelectable={() => true}
						onSelectRange={onSelectRange}
						renderRowHeader={(row) => <span>{`header-${row.key}`}</span>}
						renderCell={() => null}
					/>
				</ThemeProvider>,
			);
			expect(
				getComputedStyle(
					screen.getByRole("button", { name: "Add, Row one, 2" }),
				).opacity,
			).toBe("1");
		});
		it("[ISSUE-3480-ITEM-2] does not tell renderRowHeader the header is the tap target when it is not", () => {
			// A renderer that follows MatrixRowHeaderContext.touch: it drops its
			// own buttons when the header takes over. Without onRowHeaderActions
			// nothing takes over, so the buttons have to stay.
			const seen: MatrixRowHeaderContext[] = [];
			render(
				gridElement({
					renderRowHeader: (row, context) => {
						seen.push(context);
						return context.touch ? (
							<span>{row.key}</span>
						) : (
							<button>{`edit ${row.key}`}</button>
						);
					},
				}),
			);
			expect(seen.map((context) => context.touch)).not.toContain(true);
			expect(screen.getByRole("button", { name: "edit r1" })).toBeVisible();
		});
		it("[ISSUE-3480-ITEM-2] tells renderRowHeader the header is the tap target while it is one", () => {
			const touchOf: Record<string, boolean> = {};
			const renderRowHeader = (
				row: MatrixRow<TestCell>,
				context: MatrixRowHeaderContext,
			) => {
				touchOf[row.key] = context.touch;
				return <span>{row.key}</span>;
			};
			const { rerender } = render(
				gridElement({ renderRowHeader, onRowHeaderActions: vi.fn() }),
			);
			expect(screen.getByRole("button", { name: "Row one" })).toHaveClass(
				matrixClasses.rowHeaderButton,
			);
			expect(touchOf).toEqual({ r1: true, r2: true });
			// onRowHeaderActions taken away after mount: the header is a plain
			// container again, and the renderer is told so
			rerender(gridElement({ renderRowHeader }));
			expect(
				screen.queryByRole("button", { name: "Row one" }),
			).not.toBeInTheDocument();
			expect(touchOf).toEqual({ r1: false, r2: false });
		});
		describe("what the row header button says", () => {
			const ACTIONS_HINT = "Opens the actions for this row.";
			// More than the row's name: who it is and what they are
			const renderNameAndRole = (row: MatrixRow<TestCell>) => (
				<>
					<div>{row.label ?? "Eva Sommer"}</div>
					<div>{"guest"}</div>
				</>
			);
			it("[ISSUE-3480-ITEM-20] keeps the rest of a touch row header's content for assistive technology", () => {
				render(
					gridElement({
						renderRowHeader: renderNameAndRole,
						onRowHeaderActions: vi.fn(),
					}),
				);
				// named after the row, described by what it does and by
				// everything the header shows
				const header = screen.getByRole("button", { name: "Row one" });
				expect(computeAccessibleDescription(header)).toBe(
					`${ACTIONS_HINT} Row one guest`,
				);
			});
			it("[ISSUE-3480-ITEM-20] names a touch row header without a label by its content and says what it does", () => {
				render(
					gridElement({
						rows: [{ key: "r1", cells: {} }],
						renderRowHeader: renderNameAndRole,
						onRowHeaderActions: vi.fn(),
					}),
				);
				const header = screen.getByRole("button", {
					name: "Eva Sommer guest",
				});
				expect(computeAccessibleDescription(header)).toBe(ACTIONS_HINT);
			});
			it("[ISSUE-3480-ITEM-20] describes the row header only while it is a button", () => {
				const { rerender } = render(
					gridElement({
						renderRowHeader: renderNameAndRole,
						onRowHeaderActions: vi.fn(),
					}),
				);
				const rowHeader = screen.getAllByRole("rowheader")[0];
				expect(
					computeAccessibleDescription(
						screen.getByRole("button", { name: "Row one" }),
					),
				).toBe(`${ACTIONS_HINT} Row one guest`);
				// onRowHeaderActions taken away after mount: a plain header again
				rerender(gridElement({ renderRowHeader: renderNameAndRole }));
				expect(screen.queryByRole("button", { name: "Row one" })).toBeNull();
				expect(screen.queryByText(ACTIONS_HINT)).toBeNull();
				expect(rowHeader.querySelector("[aria-describedby]")).toBeNull();
				expect(computeAccessibleName(rowHeader)).toBe("Row one guest");
			});
			it("[ISSUE-3480-ITEM-20] says what the row header button does in the language of the page", async () => {
				await act(() => ccI18n.changeLanguage("de"));
				try {
					render(
						gridElement({
							renderRowHeader: renderNameAndRole,
							onRowHeaderActions: vi.fn(),
						}),
					);
					expect(
						computeAccessibleDescription(
							screen.getByRole("button", { name: "Row one" }),
						),
					).toBe("Öffnet die Aktionen für diese Zeile. Row one guest");
				} finally {
					await act(() => ccI18n.changeLanguage("en"));
				}
			});
			it("[ISSUE-3480-ITEM-20] has what the row header button does in every locale", () => {
				const i18nDir = path.resolve(__dirname, "../../src/assets/i18n");
				const missing = fs
					.readdirSync(i18nDir, { withFileTypes: true })
					.filter((locale) => locale.isDirectory())
					.filter((locale) => {
						const translation = JSON.parse(
							fs.readFileSync(
								path.join(i18nDir, locale.name, "translation.json"),
								"utf8",
							),
						) as { standalone?: { matrix?: Record<string, string> } };
						return !translation.standalone?.matrix?.["row-header-actions"];
					})
					.map((locale) => locale.name);
				expect(missing).toEqual([]);
			});
		});
	});
	describe("scrolling to a column", () => {
		let writes: number[] = [];
		let offsetDescriptor: PropertyDescriptor | undefined;
		let offsetParentDescriptor: PropertyDescriptor | undefined;
		/** display: none on the grid or a container */
		let hidden = false;
		beforeEach(() => {
			writes = [];
			hidden = false;
			// keep jsdom's own accessors, so later tests are not left with
			// offsetLeft === undefined
			offsetDescriptor = Object.getOwnPropertyDescriptor(
				HTMLElement.prototype,
				"offsetLeft",
			);
			offsetParentDescriptor = Object.getOwnPropertyDescriptor(
				HTMLElement.prototype,
				"offsetParent",
			);
			// Stand in for layout: every cell sits at its position in the grid,
			// so moving a column really does move its offset.
			Object.defineProperty(HTMLElement.prototype, "offsetLeft", {
				configurable: true,
				get(this: HTMLElement) {
					const siblings = Array.from(this.parentElement?.children ?? []);
					return siblings.indexOf(this) * 200;
				},
			});
			// laid out, unless hidden: then no element has an offset parent
			Object.defineProperty(HTMLElement.prototype, "offsetParent", {
				configurable: true,
				get(this: HTMLElement) {
					return hidden ? null : this.parentElement;
				},
			});
			Object.defineProperty(HTMLElement.prototype, "scrollLeft", {
				configurable: true,
				get() {
					return 0;
				},
				set(value: number) {
					writes.push(value);
				},
			});
		});
		afterEach(() => {
			if (offsetDescriptor)
				Object.defineProperty(
					HTMLElement.prototype,
					"offsetLeft",
					offsetDescriptor,
				);
			if (offsetParentDescriptor)
				Object.defineProperty(
					HTMLElement.prototype,
					"offsetParent",
					offsetParentDescriptor,
				);
			// the stub above is an own property of HTMLElement.prototype; jsdom's
			// accessor lives on Element.prototype and shows through once it is gone
			delete (HTMLElement.prototype as unknown as Record<string, unknown>)
				.scrollLeft;
		});

		const current = (key: string) => (column: MatrixColumn) =>
			column.key === key ? { ...column, variant: "current" as const } : column;
		const grid = (
			columns: MatrixColumn[],
			props: Partial<MatrixGridProps<TestCell>> = {},
		) => (
			<ThemeProvider theme={theme}>
				<MatrixGrid<TestCell>
					columns={columns}
					rows={ROWS}
					columnWidth={50}
					rowHeaderWidth={100}
					renderRowHeader={renderRowHeaderByKey}
					renderCell={renderCellWithTestId}
					{...props}
				/>
			</ThemeProvider>
		);

		it("leaves the scroll alone when a column is appended behind the target", () => {
			const { rerender } = render(grid(COLUMNS.map(current("c3"))));
			// the effect runs again (the column count changed), the target did not move
			rerender(
				grid([...COLUMNS, { key: "c5", label: "5" }].map(current("c3"))),
			);
			expect(writes).toEqual([450]);
		});

		it("[ISSUE-3480-ITEM-3] scrolls to the current column again when its range comes back", () => {
			const march = keysOf("c").map(current("c3"));
			const april = keysOf("d"); // no current column, no target
			const { rerender } = render(grid(march));
			rerender(grid(april));
			const beforeReturn = writes.length;
			rerender(grid(march));
			// the user may have scrolled April anywhere; March opens at today again
			expect(writes.slice(beforeReturn)).toEqual([450]);
		});

		it("[ISSUE-3480-ITEM-3] scrolls to a new scrollToColumn that sits where the last target did", () => {
			const { rerender } = render(grid(keysOf("a"), { scrollToColumn: "a3" }));
			// the next page, asked to open at its third column
			rerender(grid(keysOf("b"), { scrollToColumn: "b3" }));
			expect(writes).toEqual([450, 450]);
		});

		it("scrolls the current column just past the row header", () => {
			// corner is child 0, so c3 is child 3 -> 600 - 100 - 50
			render(grid(COLUMNS.map(current("c3"))));
			expect(writes).toEqual([450]);
		});

		it("scrolls again when the window rolls on and the target moves", () => {
			const { rerender } = render(grid(COLUMNS.map(current("c3"))));
			expect(writes).toEqual([450]);
			// the range advanced by one day: same column count, c3 moved left
			rerender(
				grid(
					[
						{ key: "c2", label: "2" },
						{ key: "c3", label: "3" },
						{ key: "c4", label: "4" },
						{ key: "c5", label: "5" },
					].map(current("c3")),
				),
			);
			expect(writes).toEqual([450, 250]);
		});

		it("falls back to the current column when scrollToColumn is gone", () => {
			// a consumer holding a key in state while the window rolled past it
			render(
				<ThemeProvider theme={theme}>
					<MatrixGrid<TestCell>
						columns={COLUMNS.map(current("c3"))}
						rows={ROWS}
						columnWidth={50}
						rowHeaderWidth={100}
						scrollToColumn={"c9"}
						renderRowHeader={(row) => <span>{row.key}</span>}
						renderCell={() => null}
					/>
				</ThemeProvider>,
			);
			expect(writes).toEqual([450]); // c3, not "no target at all"
		});

		it("leaves the scroll alone when the columns are rebuilt in place", () => {
			// a fresh array on every render, as a consumer that builds its
			// columns inline would produce
			const { rerender } = render(grid(COLUMNS.map(current("c3"))));
			rerender(grid(COLUMNS.map(current("c3"))));
			rerender(grid(COLUMNS.map(current("c3"))));
			// the target never moved, so the user's scroll position stands
			expect(writes).toEqual([450]);
		});

		describe("in a hidden container", () => {
			/** the observers the grid started and has not disconnected */
			let observing: FakeResizeObserver[] = [];
			class FakeResizeObserver {
				private readonly callback: ResizeObserverCallback;
				constructor(callback: ResizeObserverCallback) {
					this.callback = callback;
				}
				observe() {
					observing.push(this);
				}
				unobserve() {}
				disconnect() {
					observing = observing.filter((observer) => observer !== this);
				}
				report() {
					this.callback([], this);
				}
			}
			/** the browser reports a new size to every observer */
			const resize = () => {
				[...observing].forEach((observer) => observer.report());
			};
			beforeEach(() => {
				observing = [];
				vi.stubGlobal("ResizeObserver", FakeResizeObserver);
			});
			afterEach(() => {
				vi.unstubAllGlobals();
			});

			it("[ISSUE-3480-ITEM-4] scrolls to the target once the grid is shown", () => {
				hidden = true;
				render(grid(COLUMNS.map(current("c3"))));
				// the observer reports the hidden target's empty box at once
				resize();
				expect(writes).toEqual([]);
				hidden = false;
				resize();
				expect(writes).toEqual([450]);
			});

			it("[ISSUE-3480-ITEM-4] stops observing once it has scrolled", () => {
				hidden = true;
				render(grid(COLUMNS.map(current("c3"))));
				expect(observing).toHaveLength(1);
				hidden = false;
				resize();
				expect(observing).toEqual([]);
			});

			it("[ISSUE-3480-ITEM-4] scrolls to the target it has when shown, not the one it was mounted with", () => {
				hidden = true;
				const { rerender } = render(grid(COLUMNS.map(current("c3"))));
				rerender(grid(COLUMNS.map(current("c3")), { scrollToColumn: "c1" }));
				// the first target's observer is gone
				expect(observing).toHaveLength(1);
				hidden = false;
				resize();
				// c1 is child 1 -> 200 - 100 - 50
				expect(writes).toEqual([50]);
			});

			it("[ISSUE-3480-ITEM-4] stops observing when it unmounts while hidden", () => {
				hidden = true;
				const { unmount } = render(grid(COLUMNS.map(current("c3"))));
				expect(observing).toHaveLength(1);
				unmount();
				expect(observing).toEqual([]);
			});

			it("[ISSUE-3480-ITEM-4] leaves the scroll alone when a grid that was shown is hidden and shown again", () => {
				const { rerender } = render(grid(COLUMNS.map(current("c3"))));
				expect(writes).toEqual([450]);
				// the browser keeps the scroll of a hidden scroller; a column is
				// appended behind the target meanwhile
				hidden = true;
				rerender(
					grid([...COLUMNS, { key: "c5", label: "5" }].map(current("c3"))),
				);
				hidden = false;
				resize();
				expect(writes).toEqual([450]);
			});
		});
	});
});
// ---- MatrixCellTile ---------------------------------------------------------

const item = (
	key: string,
	overrides: Partial<MatrixTileItem> = {},
): MatrixTileItem => ({
	key,
	label: key.toUpperCase(),
	backgroundColor: "#123456",
	...overrides,
});

// ---- Body cells, tiles and interaction --------------------------------------
// These blocks run before describe("MatrixCellTile") on purpose: MUI's Tooltip
// keeps a module-level "a tooltip was just open" flag for 800ms of real time
// after a close, and while it is set the next tooltip skips its enter delay.
// The real-timer tooltip test in that block would leave it set for the
// fake-timer tooltip tests here.

/**
 * WCAG contrast of a label color on a fill, either of them possibly
 * translucent, with the fill drawn over white paper (the grid's background)
 */
const labelContrastOnPaper = (label: string, fill: string): number => {
	const rgba = (color: string) => {
		const { values } = decomposeColor(color);
		return [values[0], values[1], values[2], values[3] ?? 1];
	};
	const over = (fg: number[], bg: number[]) =>
		[0, 1, 2].map((i) => fg[i] * fg[3] + bg[i] * (1 - fg[3])).concat(1);
	const css = (color: number[]) =>
		`rgb(${color.slice(0, 3).map(Math.round).join(", ")})`;
	const paper = over(rgba(fill), [255, 255, 255, 1]);
	return getContrastRatio(css(over(rgba(label), paper)), css(paper));
};

describe("MatrixGrid body cells", () => {
	/** stable selectors that do not depend on emotion's dev-only labels */
	const CELL_CLASSES = { cell: "u-cell", addHint: "u-hint", addChip: "u-chip" };
	const FREE: MatrixRow<TestCell>[] = [
		{ key: "r1", label: "Row one", cells: {} },
		{ key: "r2", label: "Row two", cells: {} },
	];
	/** c2 holds an entry: the default predicate rejects it, acceptAll takes it */
	const BUSY_C2: MatrixRow<TestCell>[] = [
		{ key: "r1", label: "Row one", cells: { c2: { text: "busy" } } },
	];
	const acceptAll = () => true;
	const renderText = (cell: TestCell | undefined) => (
		<span>{cell?.text ?? ""}</span>
	);
	const grid = (props: Partial<MatrixGridProps<TestCell>> = {}) => (
		<ThemeProvider theme={theme}>
			<button>{"outside"}</button>
			<MatrixGrid<TestCell>
				columns={COLUMNS}
				rows={FREE}
				classes={CELL_CLASSES}
				renderRowHeader={renderRowHeaderByKey}
				renderCell={renderText}
				{...props}
			/>
		</ThemeProvider>
	);
	/** the body cell at (row, column), in DOM order */
	const cellAt = (row: number, column: number, columns = 4) =>
		Array.from(document.querySelectorAll<HTMLElement>(`.${CELL_CLASSES.cell}`))[
			row * columns + column
		];
	const chipIn = (cell: HTMLElement) =>
		cell.querySelector<HTMLElement>(`.${CELL_CLASSES.addChip}`);
	const outside = () => screen.getByText("outside");
	describe("the add chip", () => {
		it("[ISSUE-3481-ITEM-15] has a name when addLabel is not a string", () => {
			render(
				grid({
					selectable: true,
					isCellSelectable: acceptAll,
					addLabel: <span>{"Add"}</span>, // e.g. a <Trans> element
					rows: BUSY_C2,
				}),
			);
			expect(
				computeAccessibleName(chipIn(cellAt(0, 1)) as HTMLElement),
			).not.toBe("");
		});

		it("[ISSUE-3481-ITEM-15] names each chip after its row and column, and shows that name as its tooltip", () => {
			const rows: MatrixRow<TestCell>[] = [
				{ key: "r1", label: "Row one", cells: { c2: { text: "busy" } } },
				{ key: "r2", label: "Row two", cells: { c3: { text: "busy" } } },
			];
			const props = { selectable: true, isCellSelectable: acceptAll };
			const nameIn = (row: number, column: number) =>
				computeAccessibleName(chipIn(cellAt(row, column)) as HTMLElement);
			const { rerender } = render(grid({ ...props, addLabel: "Add", rows }));
			expect(nameIn(0, 1)).toBe("Add, Row one, 2");
			expect(nameIn(1, 2)).toBe("Add, Row two, 3");
			expect(chipIn(cellAt(1, 2))).toHaveAttribute("title", "Add, Row two, 3");
			// a column's name wins over its label, and every part follows a change
			rerender(
				grid({
					...props,
					addLabel: "New shift",
					columns: COLUMNS.map((column) => ({
						...column,
						name: `Day ${column.key}`,
					})),
					rows: [{ ...rows[0], label: "Alice" }, rows[1]],
				}),
			);
			expect(nameIn(0, 1)).toBe("New shift, Alice, Day c2");
			expect(chipIn(cellAt(0, 1))).toHaveAttribute(
				"title",
				"New shift, Alice, Day c2",
			);
		});

		it("[ISSUE-3481-ITEM-15] says a node addLabel in its hidden name, and has no tooltip then", () => {
			render(
				grid({
					selectable: true,
					isCellSelectable: acceptAll,
					addLabel: <span>{"Add"}</span>,
					rows: BUSY_C2,
					classes: { ...CELL_CLASSES, addChipLabel: "u-chip-label" },
				}),
			);
			const chip = chipIn(cellAt(0, 1)) as HTMLElement;
			expect(computeAccessibleName(chip)).toBe("Add, Row one, 2");
			expect(chip).not.toHaveAttribute("title");
			expect(chip.querySelector(".u-chip-label")).toHaveTextContent(
				"Add, Row one, 2",
			);
		});

		it("[ISSUE-3481-ITEM-15] leaves out what the row and column do not say", () => {
			render(
				grid({
					selectable: true,
					isCellSelectable: acceptAll,
					columns: [
						{ key: "c1", label: <b>{"1"}</b> },
						{ key: "c2", label: 2 },
					],
					rows: [
						{ key: "r1", label: "Row one", cells: { c1: { text: "busy" } } },
						{ key: "r2", cells: { c2: { text: "busy" } } },
					],
				}),
			);
			// no addLabel either: what is left is the cell
			expect(
				computeAccessibleName(chipIn(cellAt(0, 0, 2)) as HTMLElement),
			).toBe("Row one");
			expect(
				computeAccessibleName(chipIn(cellAt(1, 1, 2)) as HTMLElement),
			).toBe("2");
		});
	});
	describe("the add hint", () => {
		const hints = () => document.querySelectorAll(`.${CELL_CLASSES.addHint}`);
		const hintIn = (cell: HTMLElement) =>
			cell.querySelector<HTMLElement>(`.${CELL_CLASSES.addHint}`);
		const busy = {
			selectable: true,
			addLabel: "Add",
			isCellSelectable: acceptAll,
			rows: BUSY_C2,
			occupiedAddAffordance: "overlay" as const,
		};

		it("[ISSUE-3481-ITEM-17] hides the hover hint on Escape, until the pointer comes back", () => {
			render(grid(busy));
			for (const column of [1, 0]) {
				// the hint over the entry (overlay mode), and on a blank cell
				const cell = cellAt(0, column);
				fireEvent.mouseOver(cell);
				expect(hintIn(cell)).toBeInTheDocument();
				fireEvent.keyDown(window, { key: "Escape" });
				expect(hintIn(cell)).not.toBeInTheDocument();
				// moving on and coming back shows it again
				fireEvent.mouseOver(cellAt(0, 2));
				expect(hintIn(cellAt(0, 2))).toBeInTheDocument();
				fireEvent.mouseOver(cell);
				expect(hintIn(cell)).toBeInTheDocument();
				// other keys leave it alone
				fireEvent.keyDown(window, { key: "Enter" });
				expect(hintIn(cell)).toBeInTheDocument();
			}
		});

		it("[ISSUE-3481-ITEM-17] shows the hint again once the pointer left the cell and returned", () => {
			render(grid(busy));
			const cell = cellAt(0, 1);
			fireEvent.mouseOver(cell);
			fireEvent.keyDown(window, { key: "Escape" });
			expect(hintIn(cell)).not.toBeInTheDocument();
			fireEvent.mouseOut(cell, { relatedTarget: document.body });
			fireEvent.mouseOver(cell, { relatedTarget: document.body });
			expect(hintIn(cell)).toBeInTheDocument();
		});

		it('[ISSUE-3481-ITEM-23] holds the label and the "+" in elements of their own that take classes.addHintLabel and classes.addHintIcon', () => {
			render(
				grid({
					...busy,
					addLabel: <span>{"Add"}</span>, // e.g. a <Trans> element
					classes: {
						...CELL_CLASSES,
						addHintLabel: "u-hint-label",
						addHintIcon: "u-hint-icon",
					},
				}),
			);
			for (const column of [1, 0]) {
				// the overlay hint and the blank-cell hint
				const cell = cellAt(0, column);
				fireEvent.mouseOver(cell);
				const hint = hintIn(cell) as HTMLElement;
				const label = hint.querySelector(".u-hint-label");
				expect(label).toHaveTextContent("Add");
				// the label is all the text the hint has, and the "+" is hidden
				// from assistive technology
				expect(hint).toHaveTextContent(/^Add$/);
				const plus = hint.querySelector(".u-hint-icon");
				expect(plus).toHaveAttribute("aria-hidden", "true");
				expect(plus?.querySelector("svg")).toBeInTheDocument();
			}
		});

		it('[ISSUE-3481-ITEM-23] starts a range on the cell when the hint\'s "+" is pressed', () => {
			const onSelectRange = vi.fn();
			render(
				grid({
					...busy,
					onSelectRange,
					classes: { ...CELL_CLASSES, addHintIcon: "u-hint-icon" },
				}),
			);
			for (const column of [1, 0]) {
				// the overlay hint and the blank-cell hint
				const cell = cellAt(0, column);
				fireEvent.mouseOver(cell);
				const plus = hintIn(cell)?.querySelector(".u-hint-icon") as Element;
				fireEvent.mouseDown(plus);
				fireEvent.mouseUp(window);
				expect(onSelectRange).toHaveBeenLastCalledWith(
					expect.objectContaining({ columnKeys: [`c${column + 1}`] }),
				);
			}
			expect(onSelectRange).toHaveBeenCalledTimes(2);
		});

		it("[ISSUE-3481-ITEM-5] does not come back on a cell the pointer left while selection was off", () => {
			const props = { addLabel: "Add", onSelectRange: vi.fn() };
			const { rerender } = render(grid({ ...props, selectable: true }));
			fireEvent.mouseOver(cellAt(0, 0));
			rerender(grid({ ...props, selectable: false })); // e.g. a dialog opened
			fireEvent.mouseOut(cellAt(0, 0), { relatedTarget: outside() });
			rerender(grid({ ...props, selectable: true })); // the dialog closed
			// a refetch re-renders the row; the pointer is still elsewhere
			rerender(
				grid({
					...props,
					selectable: true,
					rows: [{ key: "r1", cells: {} }, FREE[1]],
				}),
			);
			expect(hints()).toHaveLength(0);
		});

		it("[ISSUE-3481-ITEM-5] shows the hint on the cell the pointer moved to while selection was off, once it is back", () => {
			const props = { addLabel: "Add", onSelectRange: vi.fn() };
			const { rerender } = render(grid({ ...props, selectable: true }));
			fireEvent.mouseOver(cellAt(0, 0));
			rerender(grid({ ...props, selectable: false }));
			fireEvent.mouseOut(cellAt(0, 0), { relatedTarget: cellAt(0, 2) });
			// no hint while selection is off
			expect(hints()).toHaveLength(0);
			rerender(grid({ ...props, selectable: true }));
			rerender(
				grid({
					...props,
					selectable: true,
					rows: [{ key: "r1", cells: {} }, FREE[1]],
				}),
			);
			expect(hints()).toHaveLength(1);
			expect(hintIn(cellAt(0, 2))).not.toBeNull();
		});
	});
	const painted = (row: number, columns = 4) =>
		Array.from({ length: columns }, (_, i) => i).filter((i) =>
			cellAt(row, i, columns).classList.contains(matrixClasses.cellSelected),
		);
	describe("a press", () => {
		it("leaves a press on interactive cell contents alone: default kept, no range", () => {
			const onSelectRange = vi.fn();
			const contents: Record<string, Record<string, React.ReactNode>> = {
				r1: {
					c1: <button>{"btn"}</button>,
					c2: <a href={"#x"}>{"link"}</a>,
					c3: <input aria-label={"field"} />,
					c4: (
						<span role={"button"} tabIndex={0}>
							{"role"}
						</span>
					),
				},
				r2: {
					c1: (
						<select aria-label={"pick"}>
							<option>{"o"}</option>
						</select>
					),
					c2: <textarea aria-label={"area"} />,
					c3: (
						<div contentEditable suppressContentEditableWarning>
							{"edit"}
						</div>
					),
					c4: <span draggable>{"drag"}</span>,
				},
			};
			render(
				grid({
					selectable: true,
					onSelectRange,
					renderCell: (_cell, context) =>
						contents[context.row.key][context.column.key],
				}),
			);
			const targets = [
				screen.getByText("btn"),
				screen.getByText("link"),
				screen.getByLabelText("field"),
				screen.getByText("role"),
				screen.getByLabelText("pick"),
				screen.getByLabelText("area"),
				screen.getByText("edit"),
				screen.getByText("drag"),
			];
			for (const target of targets) {
				// focus-on-click and a native drag need the default
				expect(
					fireEvent.mouseDown(target, { button: 0 }),
					target.outerHTML,
				).toBe(true);
				expect(painted(0).concat(painted(1)), target.outerHTML).toEqual([]);
				fireEvent.mouseUp(window, { button: 0 });
			}
			expect(onSelectRange).not.toHaveBeenCalled();
		});

		it("[ISSUE-3481-ITEM-4] lets only interactive contents inside the cell keep the press, ARIA widgets included", () => {
			const onSelectRange = vi.fn<(selection: MatrixRangeSelection) => void>();
			// the grid inside a draggable card: the card is no content of a cell
			render(
				<ThemeProvider theme={theme}>
					<div draggable>
						<MatrixGrid<TestCell>
							columns={COLUMNS}
							rows={FREE}
							classes={CELL_CLASSES}
							renderRowHeader={renderRowHeaderByKey}
							renderCell={renderText}
							selectable
							onSelectRange={onSelectRange}
						/>
					</div>
				</ThemeProvider>,
			);
			fireEvent.mouseDown(cellAt(0, 0), { button: 0 });
			fireEvent.mouseUp(window, { button: 0 });
			expect(onSelectRange).toHaveBeenCalledTimes(1);
			cleanup();
			// an ARIA link inside a free cell keeps its press like an <a> does
			const onLink = vi.fn();
			render(
				grid({
					selectable: true,
					onSelectRange,
					renderCell: () => (
						<span role={"link"} tabIndex={0} onClick={onLink}>
							{"open"}
						</span>
					),
				}),
			);
			const link = screen.getAllByRole("link")[0];
			expect(fireEvent.mouseDown(link, { button: 0 })).toBe(true);
			fireEvent.mouseUp(link, { button: 0 });
			expect(onSelectRange).toHaveBeenCalledTimes(1);
		});

		it("[ISSUE-3481-ITEM-4] leaves a press on any ARIA widget, focusable element, label or editable text in the cell to it, and starts a range on the rest of the cell", () => {
			const onSelectRange = vi.fn<(selection: MatrixRangeSelection) => void>();
			const roles = [
				"checkbox",
				"combobox",
				"menuitem",
				"menuitemcheckbox",
				"menuitemradio",
				"option",
				"radio",
				"scrollbar",
				"searchbox",
				"slider",
				"spinbutton",
				"switch",
				"tab",
				"textbox",
				"treeitem",
			];
			// none of them has a tabindex: the role alone makes them a widget
			const contents = (
				<span>
					{roles.map((role) => (
						<span key={role} role={role}>
							<b>{role}</b>
						</span>
					))}
					<span tabIndex={-1}>
						<b>{"focusable"}</b>
					</span>
					<label>
						<b>{"label"}</b>
						<input type={"checkbox"} />
					</label>
					<details>
						<summary>
							<b>{"summary"}</b>
						</summary>
					</details>
					<span
						contentEditable={"plaintext-only"}
						suppressContentEditableWarning
					>
						<b>{"plain text"}</b>
					</span>
					<b>{"plain"}</b>
				</span>
			);
			render(
				grid({
					selectable: true,
					onSelectRange,
					renderCell: (cell, context) =>
						context.row.key === "r1" && context.column.key === "c1"
							? contents
							: renderText(cell),
				}),
			);
			for (const name of [
				...roles,
				"focusable",
				"label",
				"summary",
				"plain text",
			]) {
				const target = screen.getByText(name);
				expect(fireEvent.mouseDown(target, { button: 0 }), name).toBe(true);
				expect(painted(0), name).toEqual([]);
				fireEvent.mouseUp(target, { button: 0 });
			}
			expect(onSelectRange).not.toHaveBeenCalled();
			// the same cell outside its widgets is the cell's
			expect(
				fireEvent.mouseDown(screen.getByText("plain"), { button: 0 }),
			).toBe(false);
			expect(painted(0)).toEqual([0]);
			fireEvent.mouseUp(window, { button: 0 });
			expect(onSelectRange).toHaveBeenCalledTimes(1);
		});

		it("[ISSUE-3481-ITEM-4] lets a MUI Select in a cell open and pick an option without starting a range", () => {
			const onSelectRange = vi.fn<(selection: MatrixRangeSelection) => void>();
			const onChange = vi.fn();
			render(
				grid({
					selectable: true,
					onSelectRange,
					renderCell: (_cell, context) =>
						context.row.key === "r1" && context.column.key === "c1" ? (
							<Select
								value={"early"}
								onChange={onChange}
								inputProps={{ "aria-label": "shift" }}
							>
								<MenuItem value={"early"}>{"Early"}</MenuItem>
								<MenuItem value={"late"}>{"Late"}</MenuItem>
							</Select>
						) : null,
				}),
			);
			const display = screen.getByRole("combobox");
			fireEvent.mouseDown(display, { button: 0 });
			expect(painted(0)).toEqual([]);
			fireEvent.mouseUp(display, { button: 0 });
			expect(onSelectRange).not.toHaveBeenCalled();
			// the menu is in a portal, outside the cell, and still the Select's
			const late = within(screen.getByRole("listbox")).getByRole("option", {
				name: "Late",
			});
			expect(fireEvent.mouseDown(late, { button: 0 })).toBe(true);
			expect(painted(0)).toEqual([]);
			fireEvent.mouseUp(late, { button: 0 });
			fireEvent.click(late);
			expect(onChange).toHaveBeenCalledTimes(1);
			expect(onSelectRange).not.toHaveBeenCalled();
		});

		it("[ISSUE-3481-ITEM-4] starts a range in a grid that sits in a button, an editing host or a focusable container", () => {
			const onSelectRange = vi.fn<(selection: MatrixRangeSelection) => void>();
			const containers: React.HTMLAttributes<HTMLDivElement>[] = [
				{ role: "button", tabIndex: 0 },
				{ contentEditable: true, suppressContentEditableWarning: true },
				{ tabIndex: -1 }, // as the container of a MUI Dialog
			];
			for (const [index, attributes] of containers.entries()) {
				render(
					<div {...attributes}>
						{grid({ selectable: true, onSelectRange })}
					</div>,
				);
				fireEvent.mouseDown(cellAt(0, 0), { button: 0 });
				fireEvent.mouseUp(window, { button: 0 });
				expect(onSelectRange, JSON.stringify(attributes)).toHaveBeenCalledTimes(
					index + 1,
				);
				cleanup();
			}
		});
	});
	describe("a range", () => {
		it("[ISSUE-3481-ITEM-2] paints what it will report when a cell fills up under a held button", () => {
			const onSelectRange = vi.fn<(selection: MatrixRangeSelection) => void>();
			const props = { selectable: true, onSelectRange };
			const { rerender } = render(grid(props));
			fireEvent.mouseDown(cellAt(0, 0), { button: 0 });
			fireEvent.mouseOver(cellAt(0, 2), { buttons: 1 });
			// a refetch fills c2 while the button is held
			rerender(
				grid({
					...props,
					rows: [{ key: "r1", cells: { c2: { text: "busy" } } }, FREE[1]],
				}),
			);
			fireEvent.mouseOver(cellAt(1, 3), { buttons: 1 }); // a notification that moves nothing
			expect(painted(0)).toEqual([0]);
			fireEvent.mouseUp(window, { button: 0 });
			expect(onSelectRange.mock.calls[0][0].columnKeys).toEqual(["c1"]);
		});

		it("[ISSUE-3481-ITEM-2] paints nothing once the press cell fills up under a held button", () => {
			const onSelectRange = vi.fn();
			const props = { selectable: true, onSelectRange };
			const { rerender } = render(grid(props));
			fireEvent.mouseDown(cellAt(0, 0), { button: 0 });
			fireEvent.mouseOver(cellAt(0, 1), { buttons: 1 });
			// a refetch fills the press cell while the button is held
			rerender(
				grid({
					...props,
					rows: [{ key: "r1", cells: { c1: { text: "busy" } } }, FREE[1]],
				}),
			);
			fireEvent.mouseOver(cellAt(0, 2), { buttons: 1 }); // the sweep moves on
			expect(painted(0)).toEqual([]);
			fireEvent.mouseUp(window, { button: 0 });
			expect(onSelectRange).not.toHaveBeenCalled();
		});

		it("[ISSUE-3481-ITEM-3] drops a press whose release it did not hear once the pointer moves without a button", () => {
			const onSelectRange = vi.fn<(selection: MatrixRangeSelection) => void>();
			render(
				grid({
					selectable: true,
					onSelectRange,
					renderCell: () => (
						<span onMouseUp={(event) => event.stopPropagation()}>{"x"}</span>
					),
				}),
			);
			const content = cellAt(0, 0).firstElementChild as HTMLElement;
			fireEvent.mouseDown(content, { button: 0 });
			// the cell's content swallows the release: the window never hears it
			fireEvent.mouseUp(content, { button: 0 });
			fireEvent.mouseOver(cellAt(0, 2), { buttons: 0 });
			expect(painted(0)).toEqual([]);
			fireEvent.mouseUp(outside(), { button: 0 }); // a click on the toolbar
			expect(
				onSelectRange.mock.calls.map(([selection]) => selection.columnKeys),
			).not.toContainEqual(["c1", "c2", "c3"]);
		});

		it("[ISSUE-3481-ITEM-3] reports a press on content that keeps its release to itself when it is let go of", () => {
			const onSelectRange = vi.fn<(selection: MatrixRangeSelection) => void>();
			render(
				grid({
					selectable: true,
					onSelectRange,
					renderCell: () => (
						<span onMouseUp={(event) => event.stopPropagation()}>{"x"}</span>
					),
				}),
			);
			const content = cellAt(0, 1).firstElementChild as HTMLElement;
			fireEvent.mouseDown(content, { button: 0 });
			fireEvent.mouseUp(content, { button: 0 });
			expect(
				onSelectRange.mock.calls.map(([selection]) => selection.columnKeys),
			).toEqual([["c2"]]);
			expect(painted(0)).toEqual([]);
		});

		it("[ISSUE-3481-ITEM-3] drops a press whose release never reached the page once the pointer is on a cell without a button", () => {
			const onSelectRange = vi.fn();
			render(grid({ selectable: true, onSelectRange }));
			fireEvent.mouseDown(cellAt(0, 0), { button: 0 });
			fireEvent.mouseOver(cellAt(0, 1), { buttons: 1 });
			expect(painted(0)).toEqual([0, 1]);
			// let go of where no mouseup reaches the page, then on to the next
			// cell, without leaving the grid
			fireEvent.mouseOut(cellAt(0, 1), {
				relatedTarget: cellAt(0, 2),
				buttons: 0,
			});
			fireEvent.mouseOver(cellAt(0, 2), {
				relatedTarget: cellAt(0, 1),
				buttons: 0,
			});
			expect(painted(0)).toEqual([]);
			// a hover again: the cell under the pointer offers to add
			expect(
				cellAt(0, 2).querySelector(`.${CELL_CLASSES.addHint}`),
			).toBeInTheDocument();
			fireEvent.mouseUp(outside(), { button: 0 }); // a click on the toolbar
			expect(onSelectRange).not.toHaveBeenCalled();
		});

		it("[ISSUE-3481-ITEM-3] drops such a press when the pointer comes back onto the grid outside a cell, rather than painting it again", () => {
			const onSelectRange = vi.fn();
			render(grid({ selectable: true, onSelectRange }));
			fireEvent.mouseDown(cellAt(0, 0), { button: 0 });
			fireEvent.mouseOver(cellAt(0, 1), { buttons: 1 });
			fireEvent.mouseOut(cellAt(0, 1), {
				relatedTarget: outside(),
				buttons: 1,
			});
			// let go of off the grid where no mouseup reaches the page, then
			// back over a column header
			const header = screen.getByRole("columnheader", { name: "4" });
			fireEvent.mouseOut(outside(), { relatedTarget: header, buttons: 0 });
			fireEvent.mouseOver(header, { relatedTarget: outside(), buttons: 0 });
			expect(painted(0)).toEqual([]);
			fireEvent.mouseUp(header, { button: 0 }); // a click on the header
			expect(onSelectRange).not.toHaveBeenCalled();
		});

		it("[ISSUE-3481-ITEM-7] lets mousedown reach the wrappers of a clickable entry, whose press still starts no range", () => {
			const onSelectRange = vi.fn();
			const onItemClick = vi.fn<(item: MatrixTileItem) => void>();
			const onItemMouseDown = vi.fn();
			const onCellMouseDown = vi.fn();
			const items: MatrixTileItem[] = [
				{ key: "a", label: "F", backgroundColor: "#2e7d32" },
				{ key: "b", label: "S", backgroundColor: "#1565c0" },
			];
			for (const pairLayout of ["split", "diagonal"] as const) {
				render(
					grid({
						selectable: true,
						onSelectRange,
						isCellSelectable: acceptAll,
						rows: BUSY_C2,
						renderCell: (cell) => (
							<MatrixCellTile
								items={cell ? items : []}
								pairLayout={pairLayout}
								onItemClick={onItemClick}
								// e.g. a drag handle or a long-press timer
								renderItem={(_item, node) => (
									<div onMouseDown={onItemMouseDown}>{node}</div>
								)}
							/>
						),
						// e.g. a drop target that listens for mouse events
						renderCellWrapper: (node) => (
							<div onMouseDown={onCellMouseDown}>{node}</div>
						),
					}),
				);
				const target = screen.getAllByRole("button", { name: /F/ })[0];
				// not prevented: the entry keeps focus-on-click
				expect(fireEvent.mouseDown(target, { button: 0 }), pairLayout).toBe(
					true,
				);
				expect(onItemMouseDown, pairLayout).toHaveBeenCalledTimes(1);
				expect(onCellMouseDown, pairLayout).toHaveBeenCalledTimes(1);
				// the press is the entry's: no range starts, and sweeping on from
				// the entry extends none
				expect(painted(0), pairLayout).toEqual([]);
				fireEvent.mouseOver(cellAt(0, 2), { buttons: 1 });
				expect(painted(0), pairLayout).toEqual([]);
				fireEvent.mouseUp(window, { button: 0 });
				fireEvent.click(target);
				expect(onSelectRange, pairLayout).not.toHaveBeenCalled();
				expect(onItemClick, pairLayout).toHaveBeenCalledTimes(1);
				expect(onItemClick.mock.calls[0][0].key, pairLayout).toBe("a");
				cleanup();
				onItemClick.mockClear();
				onItemMouseDown.mockClear();
				onCellMouseDown.mockClear();
			}
		});

		it("[ISSUE-3481-ITEM-21] adds nothing when the button is let go away from the grid", () => {
			const onSelectRange = vi.fn();
			render(grid({ selectable: true, onSelectRange }));
			fireEvent.mouseOver(cellAt(0, 0));
			fireEvent.mouseDown(cellAt(0, 0), { button: 0 });
			// the user changes their mind: slides off the grid and lets go there
			fireEvent.mouseOut(cellAt(0, 0), { relatedTarget: outside() });
			fireEvent.mouseUp(outside(), { button: 0 });
			expect(onSelectRange).not.toHaveBeenCalled();
		});

		it("[ISSUE-3481-ITEM-21] paints nothing while the pointer is off the grid, and the sweep again once it is back", () => {
			const onSelectRange = vi.fn<(selection: MatrixRangeSelection) => void>();
			render(grid({ selectable: true, onSelectRange }));
			fireEvent.mouseDown(cellAt(0, 0), { button: 0 });
			fireEvent.mouseOver(cellAt(0, 2), { buttons: 1 });
			expect(painted(0)).toEqual([0, 1, 2]);
			fireEvent.mouseOut(cellAt(0, 2), { relatedTarget: outside() });
			expect(painted(0)).toEqual([]);
			// back onto the grid, the button still held: the sweep goes on
			fireEvent.mouseOut(outside(), {
				relatedTarget: cellAt(0, 3),
				buttons: 1,
			});
			fireEvent.mouseOver(cellAt(0, 3), {
				relatedTarget: outside(),
				buttons: 1,
			});
			expect(painted(0)).toEqual([0, 1, 2, 3]);
			fireEvent.mouseUp(cellAt(0, 3), { button: 0 });
			expect(
				onSelectRange.mock.calls.map(([selection]) => selection.columnKeys),
			).toEqual([["c1", "c2", "c3", "c4"]]);
		});

		it("[ISSUE-3481-ITEM-21] reports nothing for a sweep that overshoots the grid and is let go of past it, and the next press reports again", () => {
			const onSelectRange = vi.fn<(selection: MatrixRangeSelection) => void>();
			render(grid({ selectable: true, onSelectRange }));
			fireEvent.mouseDown(cellAt(0, 0), { button: 0 });
			fireEvent.mouseOver(cellAt(0, 3), { buttons: 1 });
			fireEvent.mouseOut(cellAt(0, 3), { relatedTarget: document.body });
			fireEvent.mouseUp(document.body, { button: 0 });
			expect(onSelectRange).not.toHaveBeenCalled();
			// nothing of the aborted press is left over for the next one
			fireEvent.mouseDown(cellAt(1, 1), { button: 0 });
			fireEvent.mouseUp(cellAt(1, 1), { button: 0 });
			expect(
				onSelectRange.mock.calls.map(([selection]) => [
					selection.rowKey,
					selection.columnKeys,
				]),
			).toEqual([["r2", ["c2"]]]);
		});

		it("[ISSUE-3481-ITEM-21] still reports a press let go of over the grid outside its row", () => {
			const onSelectRange = vi.fn<(selection: MatrixRangeSelection) => void>();
			render(grid({ selectable: true, onSelectRange }));
			fireEvent.mouseDown(cellAt(0, 0), { button: 0 });
			fireEvent.mouseOver(cellAt(0, 1), { buttons: 1 });
			// a sweep that drifts into the next row is still on the grid
			fireEvent.mouseOut(cellAt(0, 1), {
				relatedTarget: cellAt(1, 2),
				buttons: 1,
			});
			fireEvent.mouseOver(cellAt(1, 2), {
				relatedTarget: cellAt(0, 1),
				buttons: 1,
			});
			expect(painted(0)).toEqual([0, 1]);
			fireEvent.mouseUp(cellAt(1, 2), { button: 0 });
			expect(
				onSelectRange.mock.calls.map(([selection]) => selection.columnKeys),
			).toEqual([["c1", "c2"]]);
		});

		it("[ISSUE-3481-ITEM-20] marks the first and the last cell of the range, which carry the ends of its frame", () => {
			/** the columns of row 0 that start, and that end, the range */
			const ends = () =>
				[matrixClasses.cellRangeStart, matrixClasses.cellRangeEnd].map((end) =>
					[0, 1, 2, 3].filter((i) => cellAt(0, i).classList.contains(end)),
				);
			const { rerender } = render(
				grid({ selectable: true, onSelectRange: vi.fn() }),
			);
			// a press is a range of one cell, both of its ends
			fireEvent.mouseDown(cellAt(0, 1), { button: 0 });
			expect(ends()).toEqual([[1], [1]]);
			fireEvent.mouseOver(cellAt(0, 3), { buttons: 1 });
			expect(ends()).toEqual([[1], [3]]);
			// swept back past the press cell, which now ends the range
			fireEvent.mouseOver(cellAt(0, 0), { buttons: 1 });
			expect(ends()).toEqual([[0], [1]]);
			fireEvent.mouseUp(cellAt(0, 0), { button: 0 });
			expect(ends()).toEqual([[], []]);
			// a sweep clamped at a cell it may not run through ends before it
			rerender(
				grid({ selectable: true, onSelectRange: vi.fn(), rows: BUSY_C2 }),
			);
			fireEvent.mouseDown(cellAt(0, 0), { button: 0 });
			fireEvent.mouseOver(cellAt(0, 3), { buttons: 1 });
			expect(ends()).toEqual([[0], [0]]);
			fireEvent.mouseUp(cellAt(0, 3), { button: 0 });
		});
	});
});

describe("MatrixCellTile entries", () => {
	afterEach(() => {
		vi.useRealTimers();
	});

	/** stable selectors that do not depend on emotion's dev-only labels */
	const TILE_CLASSES = {
		root: "x-root",
		item: "x-item",
		itemContent: "x-content",
		highlight: "x-ring",
		diagonal: "x-diagonal",
		diagonalLabel: "x-dlabel",
		placeholder: "x-placeholder",
		corner: "x-corner",
		overflow: "x-overflow",
	};
	const entry = (overrides: Partial<MatrixTileItem> = {}): MatrixTileItem => ({
		key: "a",
		label: "F",
		backgroundColor: "#2e7d32",
		...overrides,
	});
	const second = (overrides: Partial<MatrixTileItem> = {}): MatrixTileItem =>
		entry({ key: "b", label: "S", backgroundColor: "#1565c0", ...overrides });
	const tile = (
		props: Partial<MatrixCellTileProps> & { items: MatrixTileItem[] },
	) => (
		<ThemeProvider theme={theme}>
			<MatrixCellTile classes={TILE_CLASSES} {...props} />
		</ThemeProvider>
	);
	const slotsOf = (container: HTMLElement, slot: keyof typeof TILE_CLASSES) =>
		Array.from(
			container.querySelectorAll<HTMLElement>(`.${TILE_CLASSES[slot]}`),
		);
	/** what a screen reader gets: the name, then the description */
	const announced = (element: HTMLElement) =>
		[computeAccessibleName(element), computeAccessibleDescription(element)]
			.filter(Boolean)
			.join(" ");

	describe("layout options", () => {
		it("[ISSUE-3481-ITEM-1] passes a diagonal pair through renderItem, as its first entry", () => {
			const renderItem = vi.fn(
				(_tileItem: MatrixTileItem, node: React.ReactNode) => (
					<div draggable>{node}</div>
				),
			);
			const items = [entry(), second()];
			const { container } = render(
				tile({ pairLayout: "diagonal", items, renderItem }),
			);
			// one drag handle for the pair, reporting the first entry
			expect(container.querySelectorAll("[draggable=true]")).toHaveLength(1);
			expect(renderItem).toHaveBeenCalledTimes(1);
			expect(renderItem.mock.calls[0][0]).toBe(items[0]);
		});

		it("[ISSUE-3481-ITEM-1] wraps a highlighted pair with its ring, as it wraps a highlighted entry", () => {
			const renderItem = (_tileItem: MatrixTileItem, node: React.ReactNode) => (
				<div className={"x-drag"}>{node}</div>
			);
			const { container } = render(
				tile({
					pairLayout: "diagonal",
					items: [entry(), second({ highlighted: true })],
					renderItem,
				}),
			);
			const [pair] = slotsOf(container, "diagonal");
			expect(pair.parentElement).toHaveClass(TILE_CLASSES.highlight);
			expect(pair.parentElement?.parentElement).toHaveClass("x-drag");
		});
	});

	describe("what an entry draws", () => {
		it("[ISSUE-3481-ITEM-9] sizes a numeric label like its digits, and draws a corner of zero", () => {
			expect(labelFontSize(1234)).toBe(labelFontSize("1234"));
			render(
				tile({ items: [entry({ corners: { topRight: 0, bottomLeft: "x" } })] }),
			);
			expect(screen.getByText("x")).toBeInTheDocument();
			// like placeholder and secondaryLabel, which render 0
			expect(screen.getByText("0")).toBeInTheDocument();
		});

		it("[ISSUE-3481-ITEM-9] draws a numeric label and secondary label at the size of their digits", () => {
			expect(labelFontSize(BigInt(1234))).toBe(labelFontSize("1234"));
			const { container, rerender } = render(
				tile({ items: [entry({ label: 1234 })] }),
			);
			const [item] = slotsOf(container, "item");
			expect(item.style.getPropertyValue(matrixVars.tileFontSize)).toBe("10px");
			rerender(tile({ items: [entry({ secondaryLabel: 1234 })] }));
			// "F" keeps 14px, the four digits after the arrow get 10px
			expect(item.style.getPropertyValue(matrixVars.tileFontSize)).toBe("14px");
			expect(
				item.style.getPropertyValue(matrixVars.tileSecondaryFontSize),
			).toBe("10px");
		});

		it("[ISSUE-3481-ITEM-9] draws no corner for a boolean or an empty string", () => {
			const { container } = render(
				tile({
					items: [
						entry({
							// flag && <Icon />, the usual JSX idiom, gives false
							corners: {
								topLeft: false,
								topRight: true,
								bottomLeft: "",
								bottomRight: null,
							},
						}),
					],
				}),
			);
			expect(slotsOf(container, "corner")).toHaveLength(0);
		});

		it("[ISSUE-3481-ITEM-31] draws no arrow for a secondary label of a boolean or an empty string", () => {
			// isAssigned && target, the usual JSX idiom, gives false
			for (const secondaryLabel of [false, true, ""]) {
				const { container } = render(
					tile({ items: [entry({ secondaryLabel })], onItemClick: vi.fn() }),
				);
				const what = JSON.stringify(secondaryLabel);
				const [content] = slotsOf(container, "itemContent");
				expect(content.querySelector("svg"), what).toBeNull();
				// nor the arrow in words: "F to" points at nothing
				expect(computeAccessibleName(screen.getByRole("button")), what).toBe(
					"F",
				);
				cleanup();
			}
		});

		it("[ISSUE-3481-ITEM-31] draws the arrow for a secondary label of zero", () => {
			const { container } = render(
				tile({ items: [entry({ secondaryLabel: 0 })], onItemClick: vi.fn() }),
			);
			const [content] = slotsOf(container, "itemContent");
			expect(content.querySelector("svg")).not.toBeNull();
			expect(computeAccessibleName(screen.getByRole("button"))).toBe("F to 0");
		});

		it("[ISSUE-3481-ITEM-31] draws no placeholder panel for a boolean or an empty string, and one for zero", () => {
			// absent && <Icon />, the usual JSX idiom, gives false
			for (const placeholder of [false, true, ""]) {
				const { container } = render(tile({ items: [], placeholder }));
				expect(
					slotsOf(container, "placeholder"),
					JSON.stringify(placeholder),
				).toHaveLength(0);
				cleanup();
			}
			const { container } = render(tile({ items: [], placeholder: 0 }));
			const [panel] = slotsOf(container, "placeholder");
			expect(panel).toHaveTextContent("0");
		});
	});

	describe("colors and dimming", () => {
		it("[ISSUE-3481-ITEM-10] picks a label color with 4.5:1 on common opaque fills", () => {
			// warning.main, info.main, teal, red, pink and blue grey 500
			for (const fill of [
				"#ed6c02",
				"#0288d1",
				"#009688",
				"#f44336",
				"#e91e63",
				"#607d8b",
			]) {
				const { container } = render(
					tile({ items: [entry({ label: "RD", backgroundColor: fill })] }),
				);
				const label = slotsOf(container, "item")[0].style.getPropertyValue(
					matrixVars.tileForeground,
				);
				expect(labelContrastOnPaper(label, fill), fill).toBeGreaterThanOrEqual(
					4.5,
				);
				cleanup();
			}
		});

		it("[ISSUE-3481-ITEM-10] picks a readable label color for keyword and translucent fills", () => {
			// [the fill as passed, the same color as decomposeColor reads it]
			for (const [fill, resolved] of [
				["navy", "#000080"],
				["darkgreen", "#006400"],
				["rgba(21, 101, 192, 0.15)", "rgba(21, 101, 192, 0.15)"],
				["#1565c026", "#1565c026"],
			]) {
				const { container } = render(
					tile({ items: [entry({ backgroundColor: fill })] }),
				);
				// unset, the label inherits the theme's text color
				const label =
					slotsOf(container, "item")[0].style.getPropertyValue(
						matrixVars.tileForeground,
					) || theme.palette.text.primary;
				expect(
					labelContrastOnPaper(label, resolved),
					fill,
				).toBeGreaterThanOrEqual(4.5);
				cleanup();
			}
		});

		it("[ISSUE-3481-ITEM-10] picks the label colors of a diagonal pair the same way", () => {
			const { container } = render(
				tile({
					pairLayout: "diagonal",
					items: [
						entry({ label: "RD", backgroundColor: "#ed6c02" }),
						entry({ key: "b", label: "N", backgroundColor: "navy" }),
					],
				}),
			);
			const [pair] = slotsOf(container, "diagonal");
			// unset, a label inherits the theme's text color
			const label = (name: string) =>
				pair.style.getPropertyValue(name) || theme.palette.text.primary;
			expect(
				labelContrastOnPaper(label(matrixVars.tileForegroundA), "#ed6c02"),
			).toBeGreaterThanOrEqual(4.5);
			expect(
				labelContrastOnPaper(label(matrixVars.tileForegroundB), "#000080"),
			).toBeGreaterThanOrEqual(4.5);
		});

		it("[ISSUE-3481-ITEM-10] measures a translucent fill over the paper of a dark theme", () => {
			const dark = createTheme({ palette: { mode: "dark" } });
			const { container } = render(
				<ThemeProvider theme={dark}>
					<MatrixCellTile
						classes={TILE_CLASSES}
						items={[entry({ backgroundColor: "rgba(255, 235, 59, 0.2)" })]}
					/>
				</ThemeProvider>,
			);
			const label = slotsOf(container, "item")[0].style.getPropertyValue(
				matrixVars.tileForeground,
			);
			// yellow at 20% over the dark paper (#121212)
			expect(dark.palette.background.paper).toBe("#121212");
			expect(getContrastRatio(label, "rgb(65, 61, 26)")).toBeGreaterThanOrEqual(
				4.5,
			);
		});

		it("[ISSUE-3481-ITEM-13] fades only the fill of a dimmed entry and gives its label 4.5:1 on it, the same in a split and a diagonal pair", () => {
			// white labels as a record brings them, and a light fill without one
			for (const colors of [
				{ backgroundColor: "#1565c0", textColor: "#ffffff" },
				{ backgroundColor: "#2e7d32", textColor: "#ffffff" },
				{ backgroundColor: "#4527a0", textColor: "#ffffff" },
				{ backgroundColor: "#fdd835" },
			]) {
				const name = colors.backgroundColor;
				const dimmed = entry({ ...colors, dimmed: true });
				const split = render(tile({ items: [dimmed, second()] }));
				const [item] = slotsOf(split.container, "item");
				const fill = item.style.getPropertyValue(matrixVars.tileBackground);
				const label = item.style.getPropertyValue(matrixVars.tileForeground);
				expect(fill, name).toBe(dimColor(name));
				expect(labelContrastOnPaper(label, fill), name).toBeGreaterThanOrEqual(
					4.5,
				);
				// the entry is not faded on top of its fill
				expect(["", "1"], name).toContain(getComputedStyle(item).opacity);
				cleanup();
				// the same colors as either half of a diagonal pair
				for (const [index, background, foreground] of [
					[0, matrixVars.tileBackgroundA, matrixVars.tileForegroundA],
					[1, matrixVars.tileBackgroundB, matrixVars.tileForegroundB],
				] as const) {
					const items = [second(), second()];
					items[index] = dimmed;
					const pair = render(tile({ pairLayout: "diagonal", items }));
					const [box] = slotsOf(pair.container, "diagonal");
					expect(
						[
							box.style.getPropertyValue(background),
							box.style.getPropertyValue(foreground),
						],
						`${name}, half ${index}`,
					).toEqual([fill, label]);
					// and the label is not faded on top of it
					const halfLabel = slotsOf(pair.container, "diagonalLabel")[index];
					expect(["", "1"], `${name}, half ${index}`).toContain(
						getComputedStyle(halfLabel).opacity,
					);
					cleanup();
				}
			}
		});

		it("[ISSUE-3481-ITEM-13] keeps textColor on a dimmed fill it cannot fade", () => {
			const { container } = render(
				tile({
					items: [
						entry({
							dimmed: true,
							backgroundColor: "var(--brand)",
							textColor: "#123456",
						}),
					],
				}),
			);
			const [item] = slotsOf(container, "item");
			expect(item.style.getPropertyValue(matrixVars.tileBackground)).toBe(
				"var(--brand)",
			);
			expect(item.style.getPropertyValue(matrixVars.tileForeground)).toBe(
				"#123456",
			);
		});
	});

	describe("accessibility", () => {
		it("[ISSUE-3481-ITEM-12] passes an entry's tooltip to assistive technology, and keeps the label in its name", () => {
			render(
				tile({
					items: [entry({ tooltip: "Early shift, Alice Weber" })],
					onItemClick: vi.fn(),
				}),
			);
			const button = screen.getByRole("button");
			expect(computeAccessibleName(button)).toContain("F");
			expect(announced(button)).toContain("Early shift, Alice Weber");
			cleanup();
			// read-only: no aria-label on an element that has no role to carry it
			const { container } = render(
				tile({ items: [entry({ tooltip: "Early shift" })] }),
			);
			expect(container.querySelector("[aria-label]:not([role])")).toBeNull();
		});

		it("[ISSUE-3481-ITEM-12] describes a diagonal pair with both tooltips, after both labels", () => {
			const items = [
				entry({ tooltip: "Early, Alice" }),
				second({ tooltip: "Late, Bruno" }),
			];
			render(tile({ items, pairLayout: "diagonal", onItemClick: vi.fn() }));
			const button = screen.getByRole("button");
			expect(computeAccessibleName(button)).toBe("F S");
			expect(computeAccessibleDescription(button)).toBe(
				"Early, Alice / Late, Bruno",
			);
			cleanup();
			const { container } = render(tile({ items, pairLayout: "diagonal" }));
			expect(container.querySelector("[aria-label]:not([role])")).toBeNull();
		});

		it("[ISSUE-3481-ITEM-12] keeps the tooltip as the entry's description while it is open", () => {
			vi.useFakeTimers();
			render(
				tile({
					items: [entry({ tooltip: "Early shift, Alice Weber" })],
					onItemClick: vi.fn(),
				}),
			);
			const button = screen.getByRole("button");
			fireEvent.mouseOver(button);
			act(() => {
				vi.advanceTimersByTime(500);
			});
			expect(screen.getByRole("tooltip")).toHaveTextContent(
				"Early shift, Alice Weber",
			);
			expect(computeAccessibleName(button)).toBe("F");
			expect(computeAccessibleDescription(button)).toBe(
				"Early shift, Alice Weber",
			);
			// close it and let MUI's "a tooltip was just open" window (800ms)
			// run out, or the next tooltip opens without its delay
			fireEvent.mouseOut(button);
			act(() => {
				vi.advanceTimersByTime(2000);
			});
		});

		it("[ISSUE-3481-ITEM-19] tells assistive technology what the ring, the fade and the arrow mean", () => {
			const onItemClick = vi.fn();
			const spoken = (overrides: Partial<MatrixTileItem>) => {
				render(tile({ items: [entry(overrides)], onItemClick }));
				const text = announced(screen.getByRole("button"));
				cleanup();
				return text;
			};
			const plain = spoken({});
			expect(spoken({ highlighted: true }), "highlighted").not.toBe(plain);
			expect(spoken({ dimmed: true }), "dimmed").not.toBe(plain);
			// "F ICU" loses the direction: assigned to, handed over to, ...
			expect(spoken({ secondaryLabel: "ICU" }), "arrow").not.toBe("F ICU");
		});

		it("[ISSUE-3481-ITEM-19] says a highlighted and a dimmed entry's state after its label, and its arrow in a word", () => {
			const name = (overrides: Partial<MatrixTileItem>) => {
				render(tile({ items: [entry(overrides)], onItemClick: vi.fn() }));
				const text = computeAccessibleName(screen.getByRole("button"));
				cleanup();
				return text;
			};
			expect(name({})).toBe("F");
			expect(name({ highlighted: true })).toBe("F, highlighted");
			expect(name({ dimmed: true })).toBe("F, dimmed");
			expect(name({ highlighted: true, dimmed: true })).toBe(
				"F, highlighted, dimmed",
			);
			expect(name({ secondaryLabel: "ICU" })).toBe("F to ICU");
			expect(name({ secondaryLabel: "ICU", flow: "horizontal" })).toBe(
				"F to ICU",
			);
		});

		it("[ISSUE-3481-ITEM-19] says the state of each half of a diagonal pair after its label", () => {
			render(
				tile({
					items: [entry({ highlighted: true }), second({ dimmed: true })],
					pairLayout: "diagonal",
					onItemClick: vi.fn(),
				}),
			);
			expect(computeAccessibleName(screen.getByRole("button"))).toBe(
				"F, highlighted S, dimmed",
			);
		});

		it("[ISSUE-3481-ITEM-19] reads the state and the arrow of a read-only entry with its label", () => {
			// a grid cell is named by what it contains, as a screen reader reads it
			render(
				<div role={"gridcell"}>
					{tile({
						items: [
							entry({ highlighted: true, secondaryLabel: "ICU" }),
							second({ dimmed: true }),
						],
					})}
				</div>,
			);
			expect(computeAccessibleName(screen.getByRole("gridcell"))).toBe(
				"F to ICU, highlighted S, dimmed",
			);
		});

		it("[ISSUE-3481-ITEM-19] says the state and the arrow in the language of the page", async () => {
			await act(() => ccI18n.changeLanguage("de"));
			try {
				render(
					tile({
						items: [
							entry({ highlighted: true, dimmed: true, secondaryLabel: "ICU" }),
						],
						onItemClick: vi.fn(),
					}),
				);
				expect(computeAccessibleName(screen.getByRole("button"))).toBe(
					"F nach ICU, hervorgehoben, abgeschwächt",
				);
			} finally {
				await act(() => ccI18n.changeLanguage("en"));
			}
		});

		it("[ISSUE-3481-ITEM-19] has the words for the arrow and the states in every locale", () => {
			const i18nDir = path.resolve(__dirname, "../../src/assets/i18n");
			const keys = ["tile-arrow", "tile-highlighted", "tile-dimmed"];
			const missing = fs
				.readdirSync(i18nDir, { withFileTypes: true })
				.filter((locale) => locale.isDirectory())
				.flatMap((locale) => {
					const translation = JSON.parse(
						fs.readFileSync(
							path.join(i18nDir, locale.name, "translation.json"),
							"utf8",
						),
					) as { standalone?: { matrix?: Record<string, string> } };
					return keys
						.filter((key) => !translation.standalone?.matrix?.[key]?.trim())
						.map((key) => `${locale.name}: ${key}`);
				});
			expect(missing).toEqual([]);
		});

		it("[ISSUE-3481-ITEM-7] lets mousedown reach a renderItem wrapper of a clickable entry", () => {
			const onMouseDown = vi.fn();
			render(
				tile({
					items: [entry()],
					onItemClick: vi.fn(),
					// e.g. a drag handle that listens for mouse events
					renderItem: (_tileItem, node) => (
						<div onMouseDown={onMouseDown}>{node}</div>
					),
				}),
			);
			fireEvent.mouseDown(screen.getByRole("button"), { button: 0 });
			expect(onMouseDown).toHaveBeenCalledTimes(1);
		});
	});

	describe("more entries than a tile draws", () => {
		const third = (overrides: Partial<MatrixTileItem> = {}) =>
			entry({ key: "c", label: "N", backgroundColor: "#4527a0", ...overrides });
		const fourth = (overrides: Partial<MatrixTileItem> = {}) =>
			entry({
				key: "d",
				label: "RD",
				backgroundColor: "#ef6c00",
				...overrides,
			});
		/** the tile in a grid cell, which is named by what it contains */
		const inCell = (
			props: Partial<MatrixCellTileProps> & { items: MatrixTileItem[] },
		) => render(<div role={"gridcell"}>{tile(props)}</div>);
		/** what the marker draws, as opposed to what it says */
		const drawnText = (marker: HTMLElement) =>
			Array.from(marker.querySelectorAll("[aria-hidden=true]"))
				.map((part) => part.textContent)
				.join("");

		it("[ISSUE-3481-ITEM-26] marks the entries it leaves out with their count", () => {
			const { container } = render(
				tile({ items: [entry(), second(), third(), fourth()] }),
			);
			expect(slotsOf(container, "item")).toHaveLength(2);
			const markers = slotsOf(container, "overflow");
			expect(markers).toHaveLength(1);
			expect(drawnText(markers[0])).toBe("+2");
			cleanup();
			const { container: pair } = render(tile({ items: [entry(), second()] }));
			expect(slotsOf(pair, "overflow")).toHaveLength(0);
		});

		it("[ISSUE-3481-ITEM-26] marks the entries a diagonal pair leaves out", () => {
			const { container } = render(
				tile({ items: [entry(), second(), third()], pairLayout: "diagonal" }),
			);
			expect(slotsOf(container, "diagonal")).toHaveLength(1);
			const markers = slotsOf(container, "overflow");
			expect(markers).toHaveLength(1);
			expect(drawnText(markers[0])).toBe("+1");
		});

		it("[ISSUE-3481-ITEM-26] names the entries it leaves out with the cell, each by its label and tooltip", () => {
			inCell({
				items: [
					entry(),
					second(),
					third({ tooltip: "Night shift, Alice Weber" }),
					fourth(),
				],
			});
			expect(computeAccessibleName(screen.getByRole("gridcell"))).toBe(
				"F S 2 more: N (Night shift, Alice Weber), RD",
			);
		});

		it("[ISSUE-3481-ITEM-19] says the state of each entry it leaves out", () => {
			inCell({
				items: [
					entry(),
					second(),
					third({ highlighted: true, tooltip: "Night shift" }),
					fourth({ dimmed: true }),
				],
			});
			expect(computeAccessibleName(screen.getByRole("gridcell"))).toBe(
				"F S 2 more: N, highlighted (Night shift), RD, dimmed",
			);
		});

		it("[ISSUE-3481-ITEM-26] shows the entries it leaves out in the marker's tooltip", () => {
			vi.useFakeTimers();
			const { container } = render(
				tile({
					items: [
						entry(),
						second(),
						third({ tooltip: "Night shift" }),
						fourth(),
					],
				}),
			);
			const [marker] = slotsOf(container, "overflow");
			fireEvent.mouseOver(marker);
			act(() => {
				vi.advanceTimersByTime(500);
			});
			const tooltip = screen.getByRole("tooltip");
			expect(within(tooltip).getByText("N")).toBeInTheDocument();
			expect(within(tooltip).getByText("Night shift")).toBeInTheDocument();
			expect(within(tooltip).getByText("RD")).toBeInTheDocument();
			// only the ones left out: the drawn entries speak for themselves
			expect(within(tooltip).queryByText("F")).toBeNull();
			expect(within(tooltip).queryByText("S")).toBeNull();
			// close it and let MUI's "a tooltip was just open" window (800ms)
			// run out, or the next tooltip opens without its delay
			fireEvent.mouseOut(marker);
			act(() => {
				vi.advanceTimersByTime(2000);
			});
		});

		it("[ISSUE-3481-ITEM-26] rings the marker when an entry it leaves out is highlighted", () => {
			// a highlighted entry that is drawn rings itself, not the marker
			const { container: drawn } = render(
				tile({ items: [entry({ highlighted: true }), second(), third()] }),
			);
			const ring = getComputedStyle(slotsOf(drawn, "highlight")[0]).boxShadow;
			expect(ring).not.toBe("");
			const [plain] = slotsOf(drawn, "overflow");
			expect(getComputedStyle(plain).boxShadow).not.toBe(ring);
			cleanup();
			const { container } = render(
				tile({ items: [entry(), second(), third({ highlighted: true })] }),
			);
			const [ringed] = slotsOf(container, "overflow");
			expect(getComputedStyle(ringed).boxShadow).toBe(ring);
		});

		it("[ISSUE-3481-ITEM-26] says how many are left out in the language of the page", async () => {
			await act(() => ccI18n.changeLanguage("de"));
			try {
				inCell({ items: [entry(), second(), third()] });
				expect(computeAccessibleName(screen.getByRole("gridcell"))).toBe(
					"F S noch 1: N",
				);
			} finally {
				await act(() => ccI18n.changeLanguage("en"));
			}
		});

		it("[ISSUE-3481-ITEM-26] has the count of the entries left out in every locale", () => {
			const i18nDir = path.resolve(__dirname, "../../src/assets/i18n");
			const missing = fs
				.readdirSync(i18nDir, { withFileTypes: true })
				.filter((locale) => locale.isDirectory())
				.filter((locale) => {
					const translation = JSON.parse(
						fs.readFileSync(
							path.join(i18nDir, locale.name, "translation.json"),
							"utf8",
						),
					) as { standalone?: { matrix?: Record<string, string> } };
					return !translation.standalone?.matrix?.["tile-more"]?.includes(
						"{{count}}",
					);
				})
				.map((locale) => locale.name);
			expect(missing).toEqual([]);
		});
	});
});

describe("useMatrixActivation", () => {
	it("[ISSUE-3481-ITEM-12] adds no aria-label without a label, so it never clears a name set around it", () => {
		const { result } = renderHook(() => useMatrixActivation(vi.fn()));
		expect(result.current).not.toHaveProperty("aria-label");
	});
});

describe("dimColor", () => {
	/** the four channels of an rgba() string */
	const channels = (color: string) =>
		(/rgba?\(([^)]+)\)/.exec(color)?.[1] ?? "").split(",").map(Number);

	it("[ISSUE-3481-ITEM-8] fades percentage rgb() and color() values to the same color", () => {
		const expectFaded = (color: string, rgb: number[]) => {
			const dimmed = dimColor(color);
			const [r, g, b, a] = channels(dimmed);
			// rounding a channel either way is fine
			const off = Math.max(...[r, g, b].map((v, i) => Math.abs(v - rgb[i])));
			expect(off, `${color} -> ${dimmed}`).toBeLessThanOrEqual(1);
			expect(a, `${color} -> ${dimmed}`).toBeCloseTo(MATRIX_TILE_DIM_OPACITY);
		};
		expectFaded("rgb(50%, 20%, 10%)", [127.5, 51, 25.5]);
		expectFaded("color(srgb 1 0 0)", [255, 0, 0]);
	});
});

describe("MatrixCellTile", () => {
	it("renders the placeholder when there are no items", () => {
		wrap(<MatrixCellTile items={[]} placeholder={<span>{"absent"}</span>} />);
		expect(screen.getByText("absent")).toBeInTheDocument();
	});
	it("renders both items of a split pair, and the corners of each", () => {
		wrap(
			<MatrixCellTile
				items={[
					item("a", { corners: { bottomLeft: <span>{"glyph"}</span> } }),
					item("b", { corners: { topRight: <span>{"flag"}</span> } }),
				]}
			/>,
		);
		expect(screen.getByText("A")).toBeInTheDocument();
		expect(screen.getByText("B")).toBeInTheDocument();
		expect(screen.getByText("glyph")).toBeInTheDocument();
		expect(screen.getByText("flag")).toBeInTheDocument();
	});
	it("renders at most two items", () => {
		wrap(<MatrixCellTile items={[item("a"), item("b"), item("c")]} />);
		expect(screen.queryByText("C")).not.toBeInTheDocument();
	});
	it("renders a diagonal pair as one click target", () => {
		const onItemClick = vi.fn();
		wrap(
			<MatrixCellTile
				items={[item("a"), item("b")]}
				pairLayout={"diagonal"}
				onItemClick={onItemClick}
			/>,
		);
		fireEvent.click(screen.getByText("B"));
		// the pair reports its first item, whichever half was clicked
		expect(onItemClick).toHaveBeenCalledWith(
			expect.objectContaining({ key: "a" }),
		);
	});
	it("drops all but the first item's bottom left corner in a diagonal pair", () => {
		wrap(
			<MatrixCellTile
				items={[
					item("a", {
						corners: {
							bottomLeft: <span>{"kept"}</span>,
							bottomRight: <span>{"dropped"}</span>,
						},
					}),
					item("b", { corners: { topRight: <span>{"also-dropped"}</span> } }),
				]}
				pairLayout={"diagonal"}
			/>,
		);
		expect(screen.getByText("kept")).toBeInTheDocument();
		expect(screen.queryByText("dropped")).not.toBeInTheDocument();
		expect(screen.queryByText("also-dropped")).not.toBeInTheDocument();
	});
	it("reports the clicked item of a split pair", () => {
		const onItemClick = vi.fn();
		wrap(
			<MatrixCellTile
				items={[item("a"), item("b")]}
				onItemClick={onItemClick}
			/>,
		);
		fireEvent.click(screen.getByText("B"));
		expect(onItemClick).toHaveBeenCalledWith(
			expect.objectContaining({ key: "b" }),
		);
	});
	it("makes a clickable entry reachable by keyboard", () => {
		const onItemClick = vi.fn();
		wrap(<MatrixCellTile items={[item("a")]} onItemClick={onItemClick} />);
		const entry = screen.getByRole("button");
		expect(entry).toHaveAttribute("tabindex", "0");
		fireEvent.keyDown(entry, { key: "Enter" });
		expect(onItemClick).toHaveBeenCalledWith(
			expect.objectContaining({ key: "a" }),
		);
		fireEvent.keyDown(entry, { key: " ", repeat: true });
		expect(onItemClick).toHaveBeenCalledTimes(1);
	});
	it("leaves a non-clickable entry out of the tab order", () => {
		wrap(<MatrixCellTile items={[item("a")]} />);
		expect(screen.queryByRole("button")).not.toBeInTheDocument();
	});
	it("derives a readable label color from the fill", () => {
		// black or white, whichever contrasts more with the fill
		const { container } = wrap(
			<MatrixCellTile items={[item("a", { backgroundColor: "#ffffff" })]} />,
		);
		const entry = container.querySelector("[class*=item]") as HTMLElement;
		expect(entry.style.getPropertyValue("--cc-matrix-tile-fg")).toBe("#000");
		cleanup();
		const dark = wrap(
			<MatrixCellTile items={[item("b", { backgroundColor: "#1a237e" })]} />,
		);
		const darkEntry = dark.container.querySelector(
			"[class*=item]",
		) as HTMLElement;
		expect(darkEntry.style.getPropertyValue("--cc-matrix-tile-fg")).toBe(
			"#fff",
		);
	});
	it("never draws the secondary label larger than the primary", () => {
		const { container } = wrap(
			<MatrixCellTile
				items={[item("a", { label: "ABCD", secondaryLabel: "X" })]}
			/>,
		);
		const entry = container.querySelector("[class*=item]") as HTMLElement;
		const primary = entry.style.getPropertyValue("--cc-matrix-tile-font-size");
		const secondary = entry.style.getPropertyValue(
			"--cc-matrix-tile-secondary-font-size",
		);
		expect(parseFloat(secondary)).toBeLessThanOrEqual(parseFloat(primary));
	});
	it("keeps an explicit text color", () => {
		const { container } = wrap(
			<MatrixCellTile
				items={[
					item("a", { backgroundColor: "#ffffff", textColor: "#ff0000" }),
				]}
			/>,
		);
		const entry = container.querySelector("[class*=item]") as HTMLElement;
		expect(entry.style.getPropertyValue("--cc-matrix-tile-fg")).toBe("#ff0000");
	});
	it("passes every rendered item through renderItem", () => {
		wrap(
			<MatrixCellTile
				items={[item("a"), item("b")]}
				renderItem={(tileItem, node) => (
					<div data-testid={`handle-${tileItem.key}`}>{node}</div>
				)}
			/>,
		);
		expect(screen.getByTestId("handle-a")).toBeInTheDocument();
		expect(screen.getByTestId("handle-b")).toBeInTheDocument();
	});
	it("mounts a tooltip only for an item that has one", async () => {
		wrap(
			<MatrixCellTile items={[item("a", { tooltip: "hello" }), item("b")]} />,
		);
		fireEvent.mouseOver(screen.getByText("A"));
		await waitFor(() =>
			expect(screen.getByRole("tooltip")).toHaveTextContent("hello"),
		);
		fireEvent.mouseOut(screen.getByText("A"));
		await waitFor(() =>
			expect(screen.queryByRole("tooltip")).not.toBeInTheDocument(),
		);
		fireEvent.mouseOver(screen.getByText("B"));
		await new Promise((resolve) => setTimeout(resolve, 600)); // past enterDelay
		expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
	});
	it("dims a diagonal half in any color format", () => {
		const { container } = wrap(
			<MatrixCellTile
				items={[
					item("a", { dimmed: true }),
					item("b", { dimmed: true, backgroundColor: "rgb(1, 2, 3)" }),
				]}
				pairLayout={"diagonal"}
			/>,
		);
		const pair = container.querySelector("[class*=diagonal]") as HTMLElement;
		expect(pair.style.getPropertyValue("--cc-matrix-tile-bg-a")).toBe(
			"rgba(18, 52, 86, 0.6)",
		);
		expect(pair.style.getPropertyValue("--cc-matrix-tile-bg-b")).toBe(
			"rgba(1, 2, 3, 0.6)",
		);
	});
	it("dims a CSS keyword too, and leaves the unresolvable alone", () => {
		const { container } = wrap(
			<MatrixCellTile
				items={[
					item("a", { dimmed: true, backgroundColor: "rebeccapurple" }),
					item("b", { dimmed: true, backgroundColor: "var(--brand)" }),
				]}
				pairLayout={"diagonal"}
			/>,
		);
		const pair = container.querySelector("[class*=diagonal]") as HTMLElement;
		// #663399 at 60%
		expect(pair.style.getPropertyValue("--cc-matrix-tile-bg-a")).toBe(
			"rgba(102, 51, 153, 0.6)",
		);
		// nothing can resolve this one, so it stays flat instead of throwing
		expect(pair.style.getPropertyValue("--cc-matrix-tile-bg-b")).toBe(
			"var(--brand)",
		);
	});
	it("renders the highlight ring with a palette color of any format", () => {
		// dark enough for 3:1 on today's column, so the ring takes it as it is
		const rgbTheme = createTheme({
			palette: { warning: { main: "rgb(200, 80, 0)" } },
		});
		const { container } = render(
			<ThemeProvider theme={rgbTheme}>
				<MatrixCellTile items={[item("a", { highlighted: true })]} />
			</ThemeProvider>,
		);
		const ring = container.querySelector("[class*=highlight]") as HTMLElement;
		const shadow = getComputedStyle(ring).boxShadow;
		expect(shadow).not.toBe("");
		expect(shadow).toContain("rgb(200, 80, 0)");
		expect(shadow).toContain("rgba(200, 80, 0, 0.5)");
	});
	it("renders a placeholder of zero", () => {
		wrap(<MatrixCellTile items={[]} placeholder={0} />);
		expect(screen.getByText("0")).toBeInTheDocument();
	});
});
