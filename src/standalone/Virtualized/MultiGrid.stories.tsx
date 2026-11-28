/* eslint-disable react/no-children-prop */
import React, { useCallback, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
// eslint-disable-next-line import/no-unresolved
import { expect, userEvent, waitFor, within } from "storybook/test";
import { Box, Dialog, DialogContent } from "@mui/material";
import MultiGrid, { MultiGridProps } from "./MultiGrid";
import type { CellComponentProps } from "react-window";
import { DataGrid, DataGridNoPersist } from "../DataGrid";
import type {
	DataGridData,
	IDataGridColumnDef,
	IDataGridLoadDataParameters,
} from "../DataGrid/DataGrid";

// ─── Meta ─────────────────────────────────────────────────────────────────────

const meta: Meta<typeof MultiGrid> = {
	title: "standalone/Virtualized/MultiGrid",
	component: MultiGrid,
	parameters: { layout: "centered" },
};

export default meta;

// ─── Sample data ──────────────────────────────────────────────────────────────

const GRID_LABEL = "Demo grid contents";

const COLUMN_COUNT = 20;
const ROW_COUNT = 100;
const FIXED_COLUMNS = 1;
const FIXED_ROWS = 1;

const colLabel = (col: number) => (col === 0 ? "#" : `Col ${col}`);
const rowLabel = (row: number, col: number) =>
	row === 0 ? colLabel(col) : col === 0 ? `Row ${row}` : `R${row}C${col}`;

const columnWidth = (col: number) => (col === 0 ? 60 : 100);
const rowHeight = () => 35;

const CELL_STYLE: React.CSSProperties = {
	boxSizing: "border-box",
	border: "1px solid #e0e0e0",
	padding: "0 8px",
	display: "flex",
	alignItems: "center",
	overflow: "hidden",
	whiteSpace: "nowrap",
	fontSize: 13,
	background: "white",
};

const HEADER_STYLE: React.CSSProperties = {
	...CELL_STYLE,
	background: "#f5f5f5",
	fontWeight: "bold",
};

// the pane styles are module constants: a new object on every render would
// defeat MultiGrid's memoization
const NO_STYLE: React.CSSProperties = {};

const NoContent = () => (
	<Box
		sx={{
			display: "flex",
			alignItems: "center",
			justifyContent: "center",
			height: "100%",
			color: "text.secondary",
		}}
	>
		No content
	</Box>
);

// ─── Stories ──────────────────────────────────────────────────────────────────

/**
 * Spreads `ariaAttributes`, so every cell is a `gridcell` inside its row, and
 * applies `style`, which positions the cell.
 */
const CellRenderer = ({
	columnIndex,
	rowIndex,
	style,
	ariaAttributes,
}: CellComponentProps) => {
	const isHeader = rowIndex === 0 || columnIndex === 0;
	return (
		<div
			{...ariaAttributes}
			style={{ ...style, ...(isHeader ? HEADER_STYLE : CELL_STYLE) }}
		>
			{rowLabel(rowIndex, columnIndex)}
		</div>
	);
};

/** like DataGrid's Cell: drops `ariaAttributes` */
const PlainCellRenderer = ({
	columnIndex,
	rowIndex,
	style,
}: CellComponentProps) => (
	<div style={{ ...style, ...CELL_STYLE }}>
		{rowLabel(rowIndex, columnIndex)}
	</div>
);

/** header cells hold a button, as DataGrid's column headers do (filter) */
const HeaderButtonCellRenderer = (props: CellComponentProps) => {
	const { columnIndex, rowIndex, style, ariaAttributes } = props;
	if (rowIndex !== 0 || columnIndex === 0) return CellRenderer(props);
	return (
		<div {...ariaAttributes} style={{ ...style, ...HEADER_STYLE }}>
			<button type={"button"}>{colLabel(columnIndex)}</button>
		</div>
	);
};

/** pinned cells hold a button, as DataGrid's row selection checkboxes do */
const RowButtonCellRenderer = (props: CellComponentProps) => {
	const { columnIndex, rowIndex, style, ariaAttributes } = props;
	if (rowIndex === 0 || columnIndex !== 0) return CellRenderer(props);
	return (
		<div {...ariaAttributes} style={{ ...style, ...HEADER_STYLE }}>
			<button type={"button"}>{`Select row ${rowIndex}`}</button>
		</div>
	);
};

/** MultiGrid's root is absolutely positioned: give it a positioned, sized parent */
const GridBox = (props: MultiGridProps) => (
	<Box
		data-testid={"grid-box"}
		sx={{ position: "relative", width: props.width, height: props.height }}
	>
		<MultiGrid {...props} />
	</Box>
);

/**
 * The four panes in DOM order: top left, top right (pinned rows), bottom left
 * (pinned columns), bottom right (the scrolling pane, or the no-content
 * placeholder while there are no data rows).
 */
const getPanes = (container: HTMLElement) => {
	const root = within(container).getByTestId("grid-box")
		.firstElementChild as HTMLElement;
	const [topLeft, topRight, bottomLeft, bottomRight] = Array.from(
		root.children,
	) as HTMLElement[];
	return { root, topLeft, topRight, bottomLeft, bottomRight };
};

export const Default: StoryObj<typeof MultiGrid> = {
	render: () => (
		<Box sx={{ position: "relative", width: 600, height: 400 }}>
			<MultiGrid
				width={600}
				height={400}
				columnCount={COLUMN_COUNT}
				columnWidth={columnWidth}
				rowCount={ROW_COUNT}
				rowHeight={rowHeight}
				fixedColumnCount={FIXED_COLUMNS}
				fixedRowCount={FIXED_ROWS}
				styleTopLeftGrid={{}}
				styleTopRightGrid={{}}
				styleBottomLeftGrid={{}}
				styleBottomRightGrid={{}}
				children={CellRenderer}
				noContentRenderer={NoContent}
				label={GRID_LABEL}
			/>
		</Box>
	),
};

/**
 * Headers without rows: the bottom right pane isn't rendered at all, so the header
 * row is what scrolls horizontally and it takes over as the tab stop.
 */
export const NoData: StoryObj<typeof MultiGrid> = {
	render: () => (
		<Box sx={{ position: "relative", width: 600, height: 200 }}>
			<MultiGrid
				width={600}
				height={200}
				columnCount={COLUMN_COUNT}
				columnWidth={columnWidth}
				rowCount={FIXED_ROWS}
				rowHeight={rowHeight}
				fixedColumnCount={FIXED_COLUMNS}
				fixedRowCount={FIXED_ROWS}
				styleTopLeftGrid={{}}
				styleTopRightGrid={{}}
				styleBottomLeftGrid={{}}
				styleBottomRightGrid={{}}
				children={CellRenderer}
				noContentRenderer={NoContent}
				label={GRID_LABEL}
			/>
		</Box>
	),
	play: async ({ canvas }) => {
		await expect(await canvas.findByText("No content")).toBeVisible();

		const pane = canvas.getByRole("grid", { name: GRID_LABEL });
		await expect(pane).toHaveAttribute("tabindex", "0");
		await expect(within(pane).getByText("Col 1")).toBeVisible();
		await expect(
			canvas.getAllByRole("grid").filter((grid) => grid.tabIndex === 0),
		).toHaveLength(1);
	},
};

/**
 * Page up/down scrolls this grid from anywhere on the page, without focusing it
 * first — for routes where the grid is the whole page and there is nothing else
 * those keys could sensibly page.
 */
export const WithGlobalScrollListener: StoryObj<typeof MultiGrid> = {
	render: () => (
		<Box sx={{ position: "relative", width: 600, height: 400 }}>
			<MultiGrid
				width={600}
				height={400}
				columnCount={COLUMN_COUNT}
				columnWidth={columnWidth}
				rowCount={ROW_COUNT}
				rowHeight={rowHeight}
				fixedColumnCount={FIXED_COLUMNS}
				fixedRowCount={FIXED_ROWS}
				styleTopLeftGrid={{}}
				styleTopRightGrid={{}}
				styleBottomLeftGrid={{}}
				styleBottomRightGrid={{}}
				children={CellRenderer}
				noContentRenderer={NoContent}
				label={GRID_LABEL}
				globalScrollListener
			/>
		</Box>
	),
};

/**
 * Inside a dialog the scrolling pane is the only thing keeping the grid reachable
 * without a pointer: the dialog paper holds focus from the moment it opens, and a
 * click on a cell used to resolve to the paper as the nearest focusable ancestor,
 * so arrow keys scrolled the paper's (unscrollable) ancestors instead of the grid.
 */
export const InDialog: StoryObj<typeof MultiGrid> = {
	render: () => (
		<Dialog open fullWidth maxWidth={"sm"}>
			<DialogContent>
				<Box sx={{ position: "relative", width: 400, height: 300 }}>
					<MultiGrid
						width={400}
						height={300}
						columnCount={COLUMN_COUNT}
						columnWidth={columnWidth}
						rowCount={ROW_COUNT}
						rowHeight={rowHeight}
						fixedColumnCount={FIXED_COLUMNS}
						fixedRowCount={FIXED_ROWS}
						styleTopLeftGrid={{}}
						styleTopRightGrid={{}}
						styleBottomLeftGrid={{}}
						styleBottomRightGrid={{}}
						children={CellRenderer}
						noContentRenderer={NoContent}
						label={GRID_LABEL}
					/>
				</Box>
			</DialogContent>
		</Dialog>
	),
	play: async () => {
		// the dialog renders into a portal, so it is outside the story canvas
		const body = within(document.body);
		const pane = await body.findByRole("grid", { name: GRID_LABEL });

		// the tab stop is what makes the browser aim arrow keys at this pane -
		// the scrolling itself is native, so there is nothing here to assert on
		await expect(pane).toHaveAttribute("tabindex", "0");

		// exactly one pane is a tab stop, the three pinned ones must not be
		await expect(
			body.getAllByRole("grid").filter((grid) => grid.tabIndex === 0),
		).toHaveLength(1);

		// clicking a cell has to land focus on the pane rather than on the paper
		await userEvent.click(within(pane).getByText("R1C1"));
		await waitFor(() => expect(pane).toHaveFocus());
	},
};

// the demo grid of the stories below, which change a few of its props
const GRID_PROPS: MultiGridProps = {
	width: 600,
	height: 400,
	columnCount: COLUMN_COUNT,
	columnWidth,
	rowCount: ROW_COUNT,
	rowHeight,
	fixedColumnCount: FIXED_COLUMNS,
	fixedRowCount: FIXED_ROWS,
	styleTopLeftGrid: NO_STYLE,
	styleTopRightGrid: NO_STYLE,
	styleBottomLeftGrid: NO_STYLE,
	styleBottomRightGrid: NO_STYLE,
	children: CellRenderer,
	noContentRenderer: NoContent,
	label: GRID_LABEL,
};

const GRID_A11Y = {
	test: "error",
	config: {
		// the pinned column pane scrolls (overflow: scroll) but is not focusable
		// and holds nothing focusable (ISSUE-3472-ITEM-17)
		rules: [{ id: "scrollable-region-focusable", enabled: false }],
	},
};

// Story tests run in headless Chromium, which hides scrollbars. A 15px border
// on the right and bottom of the scrolling pane takes the room that classic
// scrollbars (Windows, Linux desktops, macOS set to always show them) take
// from its viewport, and nothing from the header's or the pinned column's.
const BODY_WITH_SCROLLBAR_ROOM: React.CSSProperties = {
	boxSizing: "border-box",
	borderRight: "15px solid #bdbdbd",
	borderBottom: "15px solid #bdbdbd",
};

const SCROLLBAR_ROOM_PROPS: MultiGridProps = {
	...GRID_PROPS,
	styleBottomRightGrid: BODY_WITH_SCROLLBAR_ROOM,
};

/**
 * Where scrollbars take room, the header and the pinned column leave out the
 * scrolling pane's scrollbars: scrolled to the end, the last column's header
 * still sits over that column and the last row's pinned cell next to that row.
 */
export const Issue3472Item2HeaderAndPinnedColumnFollowToTheEnd: StoryObj<
	typeof MultiGrid
> = {
	render: () => <GridBox {...SCROLLBAR_ROOM_PROPS} />,
	parameters: { a11y: GRID_A11Y },
	play: async ({ canvasElement }) => {
		const { topRight, bottomLeft, bottomRight } = getPanes(canvasElement);
		// the scrollbar room: less than 600 - 60 pinned and 400 - 35 header
		await expect(bottomRight.clientWidth).toBeLessThan(540);
		await expect(bottomRight.clientHeight).toBeLessThan(365);
		await expect(topRight.clientWidth).toBe(bottomRight.clientWidth);
		await expect(bottomLeft.clientHeight).toBe(bottomRight.clientHeight);

		bottomRight.scrollTo({ left: 100000, top: 100000 });
		const endLeft = bottomRight.scrollWidth - bottomRight.clientWidth;
		const endTop = bottomRight.scrollHeight - bottomRight.clientHeight;
		await waitFor(() => expect(bottomRight.scrollLeft).toBe(endLeft));
		await waitFor(() => expect(topRight.scrollLeft).toBe(endLeft));
		await waitFor(() => expect(bottomRight.scrollTop).toBe(endTop));
		await waitFor(() => expect(bottomLeft.scrollTop).toBe(endTop));

		const lastHeader = await within(topRight).findByText("Col 19");
		const lastRowPinned = await within(bottomLeft).findByText("Row 99");
		const lastCell = await within(bottomRight).findByText("R99C19");
		await expect(lastHeader.getBoundingClientRect().right).toBe(
			lastCell.getBoundingClientRect().right,
		);
		await expect(lastRowPinned.getBoundingClientRect().bottom).toBe(
			lastCell.getBoundingClientRect().bottom,
		);
	},
};

/**
 * With `globalScrollListener`, PageDown scrolls by the height the scrolling
 * pane shows, so no row is skipped where a scrollbar takes room.
 */
export const Issue3472Item2PageDownScrollsOneVisiblePage: StoryObj<
	typeof MultiGrid
> = {
	render: () => <GridBox {...SCROLLBAR_ROOM_PROPS} globalScrollListener />,
	parameters: { a11y: GRID_A11Y },
	play: async ({ canvasElement }) => {
		const { bottomLeft, bottomRight } = getPanes(canvasElement);
		const page = bottomRight.clientHeight;
		// the scrollbar room: less than 400 - 35 header
		await expect(page).toBeLessThan(365);

		await userEvent.keyboard("{PageDown}");
		await waitFor(() => expect(bottomRight.scrollTop).toBe(page));
		await waitFor(() => expect(bottomLeft.scrollTop).toBe(page));

		await userEvent.keyboard("{PageDown}");
		await waitFor(() => expect(bottomRight.scrollTop).toBe(2 * page));

		await userEvent.keyboard("{PageUp}");
		await waitFor(() => expect(bottomRight.scrollTop).toBe(page));
	},
};

const HEADER_BUTTONS_PROPS: MultiGridProps = {
	...GRID_PROPS,
	children: HeaderButtonCellRenderer,
};

/**
 * The header cells hold buttons, as DataGrid's do. Focusing the button of a
 * column right of the visible area scrolls the header pane to it, and the body
 * pane follows, so every header label stays over its column.
 */
export const Issue3472Item1HeaderFocusKeepsColumnsAligned: StoryObj<
	typeof MultiGrid
> = {
	render: () => <GridBox {...HEADER_BUTTONS_PROPS} />,
	parameters: { a11y: GRID_A11Y },
	play: async ({ canvas, canvasElement }) => {
		const { topRight, bottomRight } = getPanes(canvasElement);
		canvas.getByRole("button", { name: "Col 8" }).focus();
		// precondition: the browser scrolled the header to the focused button
		await waitFor(() => expect(topRight.scrollLeft).toBeGreaterThan(0));
		await waitFor(() =>
			expect(bottomRight.scrollLeft).toBe(topRight.scrollLeft),
		);
	},
};

/**
 * The elements in the grid that are shown with an outline: the focus ring of
 * the tab stop while it has keyboard focus, nothing otherwise
 */
const findFocusRings = (root: HTMLElement) =>
	[root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))].filter(
		(element) => {
			const style = getComputedStyle(element);
			return (
				element.checkVisibility({
					opacityProperty: true,
					visibilityProperty: true,
				}) &&
				style.outlineStyle !== "none" &&
				parseFloat(style.outlineWidth) > 0
			);
		},
	);

/**
 * Expects the focus ring of the keyboard-focused tab stop `pane`: one 2px
 * outline around the pane, drawn inside its edges, which is painted above the
 * pane's cells on all four sides and lets clicks through to them.
 */
const expectFocusRingAboveCells = async (
	root: HTMLElement,
	pane: HTMLElement,
) => {
	const rings = findFocusRings(root);
	await expect(rings).toHaveLength(1);
	const [ring] = rings;
	const style = getComputedStyle(ring);
	await expect(`${style.outlineStyle} ${style.outlineWidth}`).toBe("solid 2px");
	const box = pane.getBoundingClientRect();
	const ringBox = ring.getBoundingClientRect();
	await expect([
		ringBox.left,
		ringBox.top,
		ringBox.width,
		ringBox.height,
	]).toEqual([box.left, box.top, box.width, box.height]);
	// the middle of the ring's 2px band, from the edge of the box inwards: the
	// ring is inside the pane, where an ancestor cannot clip it
	const inset = -(
		parseFloat(style.outlineOffset) +
		parseFloat(style.outlineWidth) / 2
	);
	await expect(inset).toBeGreaterThan(0);
	const middleX = box.left + box.width / 2;
	const middleY = box.top + box.height / 2;
	const sides: Record<string, [number, number]> = {
		top: [middleX, box.top + inset],
		right: [box.right - inset, middleY],
		bottom: [middleX, box.bottom - inset],
		left: [box.left + inset, middleY],
	};
	// a click on the ring reaches the cell under it
	for (const [side, [x, y]] of Object.entries(sides))
		await expect(document.elementFromPoint(x, y), side).not.toBe(ring);
	// elementFromPoint returns the topmost element in paint order: once the
	// ring takes hits, it is the one painted above the cells on every side
	const pointerEvents = ring.style.pointerEvents;
	ring.style.pointerEvents = "auto";
	try {
		for (const [side, [x, y]] of Object.entries(sides))
			await expect(document.elementFromPoint(x, y), side).toBe(ring);
	} finally {
		ring.style.pointerEvents = pointerEvents;
	}
};

/**
 * Tab enters the grid on the scrolling pane. Its focus ring is drawn above the
 * pane's cells, which are opaque (white here, colored in samedis.care's
 * DataGrid), so it shows on all four sides; it goes when Tab leaves the grid.
 */
export const Issue3472Item10FocusRingAboveTheCells: StoryObj<typeof MultiGrid> =
	{
		render: () => (
			<Box>
				<button type={"button"}>Before the grid</button>
				<GridBox {...GRID_PROPS} />
				<button type={"button"}>After the grid</button>
			</Box>
		),
		parameters: { a11y: GRID_A11Y },
		play: async ({ canvas, canvasElement }) => {
			const { root, bottomRight } = getPanes(canvasElement);
			const pane = canvas.getByRole("grid", { name: GRID_LABEL });
			// precondition: with data rows the scrolling pane is the tab stop
			await expect(pane).toBe(bottomRight);

			canvas.getByRole("button", { name: "Before the grid" }).focus();
			await expect(findFocusRings(root)).toHaveLength(0);

			await userEvent.tab();
			await expect(pane).toHaveFocus();
			await waitFor(() => expect(pane.matches(":focus-visible")).toBe(true));
			await expectFocusRingAboveCells(root, pane);

			await userEvent.tab();
			await expect(
				canvas.getByRole("button", { name: "After the grid" }),
			).toHaveFocus();
			await expect(findFocusRings(root)).toHaveLength(0);
		},
	};

const NO_ROWS_PROPS: MultiGridProps = {
	...GRID_PROPS,
	height: 200,
	rowCount: FIXED_ROWS,
};

/**
 * Without data rows the header pane is the tab stop. Its focus ring is drawn
 * above the header cells, which are opaque (as DataGrid's are), on all four
 * sides.
 */
export const Issue3472Item10HeaderFocusRingAboveTheCells: StoryObj<
	typeof MultiGrid
> = {
	render: () => (
		<Box>
			<button type={"button"}>Before the grid</button>
			<GridBox {...NO_ROWS_PROPS} />
		</Box>
	),
	parameters: { a11y: GRID_A11Y },
	play: async ({ canvas, canvasElement }) => {
		const { root, topRight } = getPanes(canvasElement);
		await canvas.findByText("No content");
		const pane = canvas.getByRole("grid", { name: GRID_LABEL });
		// precondition: without data rows the header pane is the tab stop
		await expect(pane).toBe(topRight);

		canvas.getByRole("button", { name: "Before the grid" }).focus();
		await userEvent.tab();
		await expect(pane).toHaveFocus();
		await waitFor(() => expect(pane.matches(":focus-visible")).toBe(true));
		await expectFocusRingAboveCells(root, pane);
	},
};

const PLAIN_CELLS_PROPS: MultiGridProps = {
	...GRID_PROPS,
	children: PlainCellRenderer,
};

/**
 * The cell renderer ignores `ariaAttributes`, as DataGrid's `Cell` does. MultiGrid
 * gives the cells their role itself, so every `role="row"` of every pane has its
 * cells (axe `aria-required-children`).
 */
export const Issue3472Item11RowsHaveCells: StoryObj<typeof MultiGrid> = {
	render: () => <GridBox {...PLAIN_CELLS_PROPS} />,
	parameters: {
		a11y: {
			test: "error",
			options: {
				runOnly: { type: "rule", values: ["aria-required-children"] },
			},
		},
	},
	play: async ({ canvasElement }) => {
		const { topLeft, topRight, bottomLeft, bottomRight } =
			getPanes(canvasElement);
		for (const pane of [topLeft, topRight, bottomLeft, bottomRight]) {
			const rows = within(pane).getAllByRole("row");
			for (const row of rows) {
				// every element react-window put into the row is one of its cells
				await expect(row.children.length).toBeGreaterThan(0);
				await expect(within(row).getAllByRole("gridcell")).toHaveLength(
					row.children.length,
				);
			}
		}
	},
};

const PAGE_TEST_COLUMNS: IDataGridColumnDef[] = [
	{ field: "name", headerName: "Name", type: "string" },
];

/**
 * A DataGrid (MultiGrid's consumer) over `rowsTotal` rows, `rowsPerPage` rows
 * per page (default: DataGrid's 25) and `height` px tall (default: tall enough
 * to show 25 rows). The pages it requested are listed in a test id, in request
 * order.
 */
const DataGridPageRequests = ({
	rowsTotal,
	rowsPerPage,
	height = 1800,
}: {
	rowsTotal: number;
	rowsPerPage?: number;
	height?: number;
}) => {
	const [requested, setRequested] = useState<number[]>([]);
	const loadData = useCallback(
		({ page, rows }: IDataGridLoadDataParameters): Promise<DataGridData> => {
			setRequested((prev) => [...prev, page]);
			const first = (page - 1) * rows;
			const count = Math.max(0, Math.min(rows, rowsTotal - first));
			return Promise.resolve({
				rowsTotal,
				rowsFiltered: rowsTotal,
				rows: Array.from({ length: count }, (_, i) => ({
					id: String(first + i + 1),
					name: `Person ${first + i + 1}`,
				})),
			});
		},
		[rowsTotal],
	);
	return (
		<Box>
			<div data-testid={"requested-pages"}>{requested.join(",")}</div>
			<Box sx={{ width: 600, height }}>
				<DataGridNoPersist>
					<DataGrid
						columns={PAGE_TEST_COLUMNS}
						loadData={loadData}
						rowsPerPage={rowsPerPage}
					/>
				</DataGridNoPersist>
			</Box>
		</Box>
	);
};

export const Issue3472Item7DataGridRequestsNoPagePastTheEnd: StoryObj<
	typeof MultiGrid
> = {
	render: () => <DataGridPageRequests rowsTotal={25} />,
	parameters: {
		// DataGrid's own axe findings are not this story's subject
		a11y: { test: "off" },
		docs: {
			description: {
				story:
					"A DataGrid with exactly 25 rows (one page) shows all of them. MultiGrid reports the last visible row as grid row 25 (the header is row 0); DataGrid turns it into data row 24 before it divides by its 25 rows per page, so it requests page 1 only, not page 2, which lies past the end.",
			},
		},
	},
	play: async ({ canvas }) => {
		await canvas.findByText("Person 25");
		// give DataGrid time for the requests that follow the first page
		await new Promise((resolve) => setTimeout(resolve, 500));
		await expect(canvas.getByTestId("requested-pages")).toHaveTextContent(
			/^1$/,
		);
	},
};

export const Issue3472Item7DataGridLoadsTheFirstVisibleRow: StoryObj<
	typeof MultiGrid
> = {
	render: () => (
		<DataGridPageRequests rowsTotal={100} rowsPerPage={10} height={500} />
	),
	parameters: {
		// DataGrid's own axe findings are not this story's subject
		a11y: { test: "off" },
		docs: {
			description: {
				story:
					"A DataGrid of 100 rows, 10 per page, that shows fewer than 10 rows at a time, so it loads page 1 only. A jump (a scrollbar drag, End, a restored scroll position) makes grid row 20 the first visible row: data row 19, the last row of page 2. DataGrid requests pages 2 and 3, so the top row shows its record instead of staying a skeleton.",
			},
		},
	},
	play: async ({ canvas }) => {
		await canvas.findByText("Person 1");
		// precondition: the rows it shows lie on page 1
		await expect(canvas.getByTestId("requested-pages")).toHaveTextContent(
			/^1$/,
		);

		const pane = canvas.getByRole("grid", { name: "Table contents" });
		// grid row 20 at the top: the header is row 0 and not part of this pane
		pane.scrollTop = 19 * 57;
		// page 3 starts with the second visible row
		await canvas.findByText("Person 21");
		await expect(canvas.getByText("Person 20")).toBeVisible();
	},
};

const ROW_BUTTONS_PROPS: MultiGridProps = {
	...GRID_PROPS,
	children: RowButtonCellRenderer,
};

/**
 * A row's button in the pinned column, as DataGrid's selection checkbox, has
 * keyboard focus when the grid scrolls (PageDown, the wheel). The row is
 * unrendered, and focus moves to the scrolling pane, the grid's tab stop,
 * instead of falling to the page. The pane stays where it was scrolled to.
 */
export const Issue3472Item15FocusStaysInGridWhenScrolledAway: StoryObj<
	typeof MultiGrid
> = {
	render: () => <GridBox {...ROW_BUTTONS_PROPS} />,
	parameters: { a11y: GRID_A11Y },
	play: async ({ canvas, canvasElement }) => {
		const { root, bottomRight } = getPanes(canvasElement);
		const rowButton = canvas.getByRole("button", { name: "Select row 2" });
		rowButton.focus();
		await expect(rowButton).toHaveFocus();
		bottomRight.scrollTop = 2000;
		// precondition: the focused row is no longer rendered
		await waitFor(() => expect(rowButton.isConnected).toBe(false));
		await expect(root).toContainElement(
			document.activeElement as HTMLElement | null,
		);
		await expect(canvas.getByRole("grid", { name: GRID_LABEL })).toHaveFocus();
		await expect(bottomRight.scrollTop).toBe(2000);
	},
};

/**
 * The header cells hold buttons, as DataGrid's do. One of them has keyboard
 * focus when the grid scrolls sideways and its column is unrendered: focus
 * moves to the scrolling pane.
 */
export const Issue3472Item15FocusStaysInGridWhenHeaderScrolledAway: StoryObj<
	typeof MultiGrid
> = {
	render: () => <GridBox {...HEADER_BUTTONS_PROPS} />,
	parameters: { a11y: GRID_A11Y },
	play: async ({ canvas, canvasElement }) => {
		const { bottomRight } = getPanes(canvasElement);
		const headerButton = canvas.getByRole("button", { name: "Col 1" });
		headerButton.focus();
		await expect(headerButton).toHaveFocus();
		bottomRight.scrollLeft = 100000;
		// precondition: the focused column is no longer rendered
		await waitFor(() => expect(headerButton.isConnected).toBe(false));
		await expect(canvas.getByRole("grid", { name: GRID_LABEL })).toHaveFocus();
	},
};

/**
 * With `globalScrollListener`, PageDown pages the grid while a row's button in
 * the pinned column has focus. The row is unrendered and focus moves to the
 * scrolling pane without scrolling the page, here with the grid reaching below
 * the bottom of the window.
 */
export const Issue3472Item15FocusStaysInGridOnGlobalPageDown: StoryObj<
	typeof MultiGrid
> = {
	render: () => (
		<Box>
			<Box sx={{ height: 700 }} />
			<GridBox {...ROW_BUTTONS_PROPS} globalScrollListener />
		</Box>
	),
	parameters: { a11y: GRID_A11Y },
	play: async ({ canvas }) => {
		const pane = canvas.getByRole("grid", { name: GRID_LABEL });
		// precondition: the page can scroll to the rest of the grid
		await expect(pane.getBoundingClientRect().bottom).toBeGreaterThan(
			window.innerHeight,
		);
		const rowButton = canvas.getByRole("button", { name: "Select row 2" });
		rowButton.focus();
		await expect(rowButton).toHaveFocus();
		const page = document.scrollingElement as HTMLElement;
		const pageTop = page.scrollTop;
		await userEvent.keyboard("{PageDown}");
		// precondition: the focused row is no longer rendered
		await waitFor(() => expect(rowButton.isConnected).toBe(false));
		await expect(pane).toHaveFocus();
		await expect(page.scrollTop).toBe(pageTop);
	},
};

/**
 * Focus left the grid for the page (a click outside anything focusable) before
 * the row that had it is unrendered: the grid does not take focus back.
 */
export const Issue3472Item15GridTakesNoFocusOnceLeft: StoryObj<
	typeof MultiGrid
> = {
	render: () => <GridBox {...ROW_BUTTONS_PROPS} />,
	parameters: { a11y: GRID_A11Y },
	play: async ({ canvas, canvasElement }) => {
		const { bottomRight } = getPanes(canvasElement);
		const rowButton = canvas.getByRole("button", { name: "Select row 2" });
		rowButton.focus();
		await expect(rowButton).toHaveFocus();
		rowButton.blur();
		await expect(document.body).toHaveFocus();
		bottomRight.scrollTop = 2000;
		// precondition: the row that had focus is no longer rendered
		await waitFor(() => expect(rowButton.isConnected).toBe(false));
		await expect(document.body).toHaveFocus();
	},
};

/**
 * Without data rows the placeholder is a status message: it is rendered into a
 * status region, which screen readers announce when the placeholder appears in
 * it and when it changes.
 */
export const Issue3472Item18EmptyStateIsAnnounced: StoryObj<typeof MultiGrid> =
	{
		render: () => <GridBox {...NO_ROWS_PROPS} />,
		parameters: { a11y: GRID_A11Y },
		play: async ({ canvas }) => {
			await expect(canvas.getByRole("status")).toHaveTextContent("No content");
		},
	};

/** the demo grid, whose data rows a button removes as a filter does that matches nothing */
const GridWithRowsThatGo = () => {
	const [rowCount, setRowCount] = useState(ROW_COUNT);
	const removeRows = useCallback(() => setRowCount(FIXED_ROWS), []);
	return (
		<Box>
			<button type={"button"} onClick={removeRows}>
				Remove the rows
			</button>
			<GridBox {...GRID_PROPS} rowCount={rowCount} />
		</Box>
	);
};

/**
 * The status region is in the page before the placeholder: empty while there
 * are data rows, where it takes no room from the cells. When the last data row
 * goes, the placeholder appears in that region, so screen readers announce it.
 */
export const Issue3472Item18EmptyStateIsAnnouncedWhenTheRowsGo: StoryObj<
	typeof MultiGrid
> = {
	render: () => <GridWithRowsThatGo />,
	parameters: { a11y: GRID_A11Y },
	play: async ({ canvas }) => {
		const pane = canvas.getByRole("grid", { name: GRID_LABEL });
		const status = canvas.getByRole("status");
		await expect(status).toBeEmptyDOMElement();
		// a click in the middle of the scrolling pane reaches the pane's cells
		const box = pane.getBoundingClientRect();
		await expect(pane).toContainElement(
			document.elementFromPoint(
				box.left + box.width / 2,
				box.top + box.height / 2,
			) as HTMLElement | null,
		);

		await userEvent.click(
			canvas.getByRole("button", { name: "Remove the rows" }),
		);
		await waitFor(() => expect(status).toHaveTextContent(/^No content$/));
		await expect(canvas.getByRole("status")).toBe(status);
	},
};
