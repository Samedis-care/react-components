import React, { useCallback } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
// eslint-disable-next-line import/no-unresolved
import { expect, fn, spyOn, userEvent, waitFor, within } from "storybook/test";
import {
	Avatar,
	Box,
	Button,
	createTheme,
	hexToRgb,
	Menu,
	MenuItem,
	ThemeProvider,
	Typography,
} from "@mui/material";
import { BeachAccess, Group, PanTool } from "@mui/icons-material";
import MatrixGrid from "./MatrixGrid";
import { MatrixGridProps } from "./index";
import MatrixCellTile from "./MatrixCellTile";
import buildDateColumns from "./buildDateColumns";
import { matrixClasses, matrixVars } from "./matrixClasses";
import { MATRIX_TILE_DIM_OPACITY } from "./matrixTileDim";
import {
	edgesPast,
	pageScrollsSideways,
} from "../../stories/test-utils/hiddenTextLayout";
import {
	MatrixCellContext,
	MatrixColumn,
	MatrixExtraRow,
	MatrixRangeSelection,
	MatrixRow,
	MatrixTileItem,
} from "./types";

/**
 * The demo domain: a duty roster. Everything domain-shaped (the people, the
 * colors, the glyphs, what an entry means) is assembled here, in the consumer,
 * and handed to the grid as render props.
 */
interface DemoEntry {
	id: string;
	code: string;
	target?: string;
	color: string;
	textColor: string;
	external?: boolean;
	fresh?: boolean;
	note?: boolean;
}

interface DemoCell {
	entries: DemoEntry[];
	absent?: boolean;
}

interface DemoPerson {
	id: string;
	name: string;
	guest?: boolean;
}

const PEOPLE: DemoPerson[] = [
	{ id: "u1", name: "Alice Weber" },
	{ id: "u2", name: "Bruno Fischer" },
	{ id: "u3", name: "Chiara Neumann" },
	{ id: "u4", name: "Dimitri Klein" },
	{ id: "u5", name: "Eva Sommer", guest: true },
];

const FROM = "2026-03-02";

const TO = "2026-03-22";

const TODAY = "2026-03-10";

const SHIFTS: DemoEntry[] = [
	{ id: "early", code: "F", color: "#2e7d32", textColor: "#ffffff" },
	{ id: "late", code: "S", color: "#1565c0", textColor: "#ffffff" },
	{ id: "night", code: "N", color: "#4527a0", textColor: "#ffffff" },
	{ id: "onCall", code: "RD", color: "#ef6c00", textColor: "#000000" },
];

/**
 * Deterministic demo data — no randomness, so the interaction test below can
 * rely on which cells are free.
 */
const buildDemoRows = (columnKeys: string[]): MatrixRow<DemoCell>[] =>
	PEOPLE.map((person, personIndex) => {
		const cells: Record<string, DemoCell> = {};
		columnKeys.forEach((key, dayIndex) => {
			const slot = (dayIndex + personIndex * 2) % 7;
			if (slot === 3) {
				cells[key] = { entries: [], absent: true };
				return;
			}
			if (slot > 3) return; // free day: no cell at all
			const shift = SHIFTS[(dayIndex + personIndex) % SHIFTS.length];
			const entries: DemoEntry[] = [
				{
					...shift,
					id: `${person.id}-${key}-a`,
					fresh: dayIndex === 12 && personIndex === 1,
					note: slot === 1,
					target: slot === 2 ? "ICU" : undefined,
				},
			];
			if (slot === 0 && dayIndex % 5 === 0)
				entries.push({
					...SHIFTS[(dayIndex + personIndex + 2) % SHIFTS.length],
					id: `${person.id}-${key}-b`,
					external: personIndex === 3,
				});
			cells[key] = { entries };
		});
		return {
			key: person.id,
			label: person.name,
			cells,
			selectable: !person.guest,
		};
	});

const toTileItem = (entry: DemoEntry): MatrixTileItem => ({
	key: entry.id,
	label: entry.code,
	secondaryLabel: entry.target,
	flow: "vertical",
	backgroundColor: entry.color,
	textColor: entry.textColor,
	dimmed: entry.external,
	highlighted: entry.fresh,
	tooltip: entry.target
		? `${entry.code} assigned to ${entry.target}`
		: entry.code,
	corners: {
		...(entry.target === undefined &&
			entry.code === "RD" && { bottomLeft: <PanTool sx={{ fontSize: 12 }} /> }),
		...(entry.note && {
			topRight: (
				<Box
					sx={{
						width: 0,
						height: 0,
						borderStyle: "solid",
						borderWidth: "0 9px 9px 0",
						borderColor: "transparent #e5ff00 transparent transparent",
					}}
				/>
			),
		}),
	},
});

interface DemoArgs extends Omit<
	MatrixGridProps<DemoCell>,
	| "columns"
	| "rows"
	| "corner"
	| "renderRowHeader"
	| "renderCell"
	| "renderCellWrapper"
	| "isCellSelectable"
	| "isCellOccupied"
	| "extraRows"
> {
	/** How two entries share one cell */
	pairLayout: "split" | "diagonal";
	/** Called with the clicked entry */
	onItemClick: (item: MatrixTileItem) => void;
	/** Make the entries drag handles and the cells drop targets */
	dragAndDrop: boolean;
	/** Show an aggregate row below the people */
	showExtraRow: boolean;
	/** Called with the column key when a cell of the aggregate row is clicked */
	onExtraCellClick: (columnKey: string) => void;
}

const DemoMatrix = (args: DemoArgs) => {
	const {
		pairLayout,
		onItemClick,
		dragAndDrop,
		showExtraRow,
		onExtraCellClick,
		...gridProps
	} = args;
	const columns = React.useMemo(
		() =>
			buildDateColumns({ from: FROM, to: TO, locale: "en-GB", today: TODAY }),
		[],
	);
	const rows = React.useMemo(
		() => buildDemoRows(columns.map((column) => column.key)),
		[columns],
	);

	const renderRowHeader = useCallback((row: MatrixRow<DemoCell>) => {
		const person = PEOPLE.find((entry) => entry.id === row.key);
		const [first, ...rest] = (person?.name ?? "").split(" ");
		return (
			<Box
				sx={{
					height: "100%",
					display: "flex",
					flexDirection: "column",
					alignItems: "center",
					justifyContent: "center",
					px: 0.5,
					minWidth: 0,
				}}
				data-testid={`row-header-${row.key}`}
			>
				<Avatar sx={{ width: 30, height: 30, fontSize: 13, mb: 0.25 }}>
					{first[0]}
				</Avatar>
				<Typography
					noWrap
					sx={{ fontSize: "0.8rem", fontWeight: 700, color: "primary.main" }}
				>
					{first}
				</Typography>
				<Typography noWrap sx={{ fontSize: "0.6rem", color: "text.secondary" }}>
					{rest.join(" ")}
				</Typography>
				{person?.guest && (
					<Typography sx={{ fontSize: "0.55rem", color: "text.secondary" }}>
						{"guest"}
					</Typography>
				)}
			</Box>
		);
	}, []);

	const renderItem = useCallback(
		(item: MatrixTileItem, node: React.ReactNode) => (
			// A native drag handle stands in for whatever drag & drop library the
			// consumer uses — the grid and the tile know nothing about either.
			<Box
				draggable
				sx={{ width: "100%", height: "100%", cursor: "grab" }}
				data-testid={`drag-${item.key}`}
			>
				{node}
			</Box>
		),
		[],
	);

	const renderCell = useCallback(
		(cell: DemoCell | undefined, context: MatrixCellContext<DemoCell>) => (
			<Box
				sx={{ width: "100%", height: "100%" }}
				data-testid={`cell-${context.row.key}-${context.column.key}`}
			>
				<MatrixCellTile
					items={(cell?.entries ?? []).map(toTileItem)}
					pairLayout={pairLayout}
					placeholder={
						cell?.absent ? <BeachAccess sx={{ fontSize: 16 }} /> : undefined
					}
					onItemClick={onItemClick}
					renderItem={dragAndDrop ? renderItem : undefined}
				/>
			</Box>
		),
		[pairLayout, onItemClick, dragAndDrop, renderItem],
	);

	const renderCellWrapper = useCallback(
		(node: React.ReactNode) => (
			<Box
				sx={{
					width: "100%",
					height: "100%",
					"&:hover": { outline: "2px dashed", outlineOffset: -2 },
				}}
			>
				{node}
			</Box>
		),
		[],
	);

	// A cell holding only dimmed (someone else's) entries still takes a new one.
	const isCellSelectable = useCallback(
		(cell: DemoCell | undefined) =>
			!cell ||
			(!cell.absent && cell.entries.every((entry) => !!entry.external)),
		[],
	);
	const isCellOccupied = useCallback(
		(cell: DemoCell | undefined) => !!cell && cell.entries.length > 0,
		[],
	);

	return (
		<MatrixGrid<DemoCell>
			{...gridProps}
			columns={columns}
			rows={rows}
			corner={"Ward A"}
			label={"Ward A duty roster"}
			renderRowHeader={renderRowHeader}
			renderCell={renderCell}
			renderCellWrapper={dragAndDrop ? renderCellWrapper : undefined}
			isCellSelectable={isCellSelectable}
			isCellOccupied={isCellOccupied}
			extraRows={
				showExtraRow
					? [
							{
								key: "open-demand",
								header: (
									<>
										<Group sx={{ fontSize: 16 }} />
										<Typography sx={{ fontSize: 9, fontWeight: 700 }}>
											{"open"}
										</Typography>
									</>
								),
								label: "Open demand",
								getCellLabel: (columnKey) => `Open demand on ${columnKey}`,
								badges: {
									"2026-03-05": 2,
									"2026-03-11": 1,
									"2026-03-12": 0,
									"2026-03-19": 4,
								},
								onCellClick: onExtraCellClick,
							},
						]
					: undefined
			}
		/>
	);
};

// The story's component is the demo wrapper, not MatrixGrid itself: the grid is
// generic and takes its data plus five render props, none of which a Storybook
// control can produce. The wrapper turns the args below into those props.
const meta: Meta<DemoArgs> = {
	title: "Standalone/Matrix",
	component: DemoMatrix,
	parameters: { layout: "padded" },
	args: {
		pairLayout: "split",
		dragAndDrop: false,
		showExtraRow: true,
		selectable: true,
		addLabel: "Add",
		columnWidth: 56,
		rowHeight: 58,
		rowHeaderWidth: 116,
		headerHeight: 42,
		maxHeight: 420,
		onSelectRange: fn(),
		onItemClick: fn(),
		onExtraCellClick: fn(),
		onRowHeaderActions: fn(),
	},
	argTypes: {
		pairLayout: { control: "inline-radio", options: ["split", "diagonal"] },
		extraRowsPosition: { control: "inline-radio", options: ["bottom", "top"] },
		occupiedAddAffordance: {
			control: "inline-radio",
			options: ["chip", "overlay"],
		},
		scrollToColumn: {
			control: "select",
			options: [undefined, "2026-03-02", TODAY, "2026-03-22"],
		},
		columnWidth: { control: { type: "range", min: 30, max: 120, step: 2 } },
		rowHeight: { control: { type: "range", min: 30, max: 120, step: 2 } },
		rowHeaderWidth: { control: { type: "range", min: 60, max: 240, step: 4 } },
		headerHeight: { control: { type: "range", min: 24, max: 80, step: 2 } },
	},
	render: (args) => <DemoMatrix {...args} />,
};
export default meta;

type Story = StoryObj<DemoArgs>;

export const Default: Story = {};

export const AddOverlayOnOccupiedCells: Story = {
	args: { occupiedAddAffordance: "overlay" },
};

export const DiagonalPairs: Story = {
	args: { pairLayout: "diagonal" },
};

export const ReadOnly: Story = {
	args: {
		selectable: false,
		onRowHeaderActions: undefined,
		showExtraRow: false,
	},
};

export const DragAndDrop: Story = {
	args: { dragAndDrop: true },
};

/**
 * Sweeping a range: press on a free cell, drag across two more, release. The
 * grid reports the range in column order, whichever way it was drawn.
 */
export const SweepStopsAtAnOccupiedCell: Story = {
	play: async ({ canvasElement, args }) => {
		const canvas = within(canvasElement);
		// u1 is free on the 6th to the 8th and busy on the 9th
		const start = canvas.getByTestId("cell-u1-2026-03-06");
		const past = canvas.getByTestId("cell-u1-2026-03-10");
		await userEvent.pointer([
			{ target: start, keys: "[MouseLeft>]" },
			{ target: past },
			{ keys: "[/MouseLeft]" },
		]);
		await expect(args.onSelectRange).toHaveBeenCalledWith(
			expect.objectContaining({
				fromColumnKey: "2026-03-06",
				toColumnKey: "2026-03-08",
			}),
		);
	},
};

export const SweepARange: Story = {
	play: async ({ canvasElement, args }) => {
		const canvas = within(canvasElement);
		const start = canvas.getByTestId("cell-u1-2026-03-06");
		const end = canvas.getByTestId("cell-u1-2026-03-08");
		await userEvent.pointer([
			{ target: start, keys: "[MouseLeft>]" },
			{ target: end },
			{ keys: "[/MouseLeft]" },
		]);
		await expect(args.onSelectRange).toHaveBeenCalledWith(
			expect.objectContaining({
				rowKey: "u1",
				fromColumnKey: "2026-03-06",
				toColumnKey: "2026-03-08",
				columnKeys: ["2026-03-06", "2026-03-07", "2026-03-08"],
			}),
		);
	},
};

/**
 * ISSUE-3481-ITEM-21: sliding off the grid aborts a press. While the pointer
 * is away the sweep is not painted, and letting go there adds nothing.
 */
export const Issue3481Item21ReleaseAwayFromTheGridAddsNothing: Story = {
	play: async ({ canvasElement, args }) => {
		const canvas = within(canvasElement);
		const start = canvas.getByTestId("cell-u1-2026-03-06");
		const end = canvas.getByTestId("cell-u1-2026-03-08");
		const startCell = start.closest("[role=gridcell]");
		const away = canvasElement.ownerDocument.body;
		// one instance, so the button stays held from one call to the next
		const user = userEvent.setup();
		await user.pointer([
			{ target: start, keys: "[MouseLeft>]" },
			{ target: end },
		]);
		await expect(startCell).toHaveClass(matrixClasses.cellSelected);
		await user.pointer({ target: away });
		await expect(startCell).not.toHaveClass(matrixClasses.cellSelected);
		await user.pointer({ target: away, keys: "[/MouseLeft]" });
		await expect(args.onSelectRange).not.toHaveBeenCalled();
	},
};

// ---- Grid structure ---------------------------------------------------------
// The stories below render MatrixGrid directly, with plain text cells and no
// MatrixCellTile, so what they check is the grid itself: the scroll target,
// the sticky parts, the aggregate row and the layout.

interface PlainCell {
	text: string;
}

const PLAIN_LABEL = "Ward B roster";

/** 90 days, wider than any test viewport; today mid-range so it can be centred */
const PLAIN_COLUMNS = buildDateColumns({
	from: "2026-01-01",
	to: "2026-03-31",
	locale: "en-GB",
	today: "2026-02-10",
	accent: "2026-02-12",
});

const PLAIN_ROWS: MatrixRow<PlainCell>[] = Array.from(
	{ length: 30 },
	(_, rowIndex) => ({
		key: `p${rowIndex + 1}`,
		label: `Person ${rowIndex + 1}`,
		cells: Object.fromEntries(
			PLAIN_COLUMNS.filter((_, i) => (i + rowIndex) % 3 === 0).map((column) => [
				column.key,
				{ text: "F" },
			]),
		),
	}),
);

const PLAIN_DEMAND: MatrixExtraRow = {
	key: "demand",
	header: "Open",
	label: "Open demand",
	getCellLabel: (columnKey) => `Open demand on ${columnKey}`,
	badges: { "2026-02-05": 2, "2026-02-11": 1, "2026-02-12": 0 },
};

/** stable selectors for the slots the play functions measure */
const PLAIN_CLASSES = {
	corner: "plain-corner",
	columnHeader: "plain-column-header",
	columnHeaderLabel: "plain-column-header-label",
	rowHeader: "plain-row-header",
	extraRowHeader: "plain-extra-row-header",
	badge: "plain-badge",
	extraCellAddHint: "plain-extra-cell-add-hint",
};

const renderPlainRowHeader = (row: MatrixRow<PlainCell>) => (
	<Typography noWrap sx={{ p: 1, fontSize: "0.8rem" }}>
		{row.label}
	</Typography>
);

const renderPlainCell = (cell: PlainCell | undefined) => (
	<Typography sx={{ textAlign: "center", lineHeight: "58px" }}>
		{cell?.text ?? ""}
	</Typography>
);

interface PlainRosterProps {
	/** Reported by the aggregate row */
	onExtraCellClick?: (columnKey: string) => void;
	/** Replaces the aggregate row */
	extraRow?: MatrixExtraRow;
	/** Replaces the 90-day window */
	columns?: MatrixColumn[];
	/** Where the aggregate row goes */
	extraRowsPosition?: "top" | "bottom";
	/** Replaces the row header */
	renderRowHeader?: MatrixGridProps<PlainCell>["renderRowHeader"];
}

const PlainRoster = (props: PlainRosterProps) => {
	const { onExtraCellClick, extraRow = PLAIN_DEMAND } = props;
	const extraRows = React.useMemo(
		() => [{ ...extraRow, onCellClick: onExtraCellClick }],
		[extraRow, onExtraCellClick],
	);
	return (
		<MatrixGrid<PlainCell>
			columns={props.columns ?? PLAIN_COLUMNS}
			rows={PLAIN_ROWS}
			extraRows={extraRows}
			extraRowsPosition={props.extraRowsPosition}
			label={PLAIN_LABEL}
			corner={"Ward B"}
			maxHeight={420}
			classes={PLAIN_CLASSES}
			renderRowHeader={props.renderRowHeader ?? renderPlainRowHeader}
			renderCell={renderPlainCell}
		/>
	);
};

const plainScroller = (canvasElement: HTMLElement) =>
	within(canvasElement).getByRole("region", { name: PLAIN_LABEL });

const plainSlot = (
	canvasElement: HTMLElement,
	slot: keyof typeof PLAIN_CLASSES,
) =>
	Array.from(
		canvasElement.querySelectorAll<HTMLElement>(`.${PLAIN_CLASSES[slot]}`),
	);

// ---- Bug stories ------------------------------------------------------------
// Each one asserts the correct behavior and fails until the BUGS.md entry it
// is named after is fixed.

// ---- Cells and tiles --------------------------------------------------------
// The stories below render a small roster whose cells are MatrixCellTile and
// all accept one more entry, so the add chip (and in overlay mode the half
// hint) appears on every occupied cell: what they check is the body cells, the
// tiles and the pointer and keyboard interaction.

interface TileCell {
	items: MatrixTileItem[];
	/** draw two entries as a diagonal pair */
	diagonal?: boolean;
	/** stack a split pair */
	column?: boolean;
}

const TILE_LABEL = "Ward C roster";

/** 30 days: wider than the test viewport, so the grid scrolls both ways */
const TILE_COLUMNS: MatrixColumn[] = Array.from({ length: 30 }, (_, i) => ({
	key: `t${i + 1}`,
	label: i + 1,
}));

const EARLY: MatrixTileItem = {
	key: "early",
	label: "F",
	backgroundColor: "#2e7d32",
	textColor: "#ffffff",
};

const LATE: MatrixTileItem = {
	key: "late",
	label: "S",
	backgroundColor: "#1565c0",
	textColor: "#ffffff",
};

const TILE_ROWS: MatrixRow<TileCell>[] = [
	{
		key: "a",
		label: "Alice Weber",
		cells: {
			t2: {
				items: [
					{
						...EARLY,
						corners: {
							bottomRight: <span data-testid={"corner-br"}>{"!"}</span>,
						},
					},
				],
			},
			t3: { items: [EARLY, LATE] },
			t4: { items: [EARLY, LATE], diagonal: true },
			t5: { items: [{ ...EARLY, secondaryLabel: "ICU" }] },
		},
	},
	...[
		"Bruno Fischer",
		"Chiara Neumann",
		"Dimitri Klein",
		"Eva Sommer",
		"Frank Ludwig",
		"Greta Hahn",
		"Hanna Roth",
	].map((label, index) => ({ key: `p${index}`, label, cells: {} })),
];

/** stable selectors for the slots the play functions measure */
const TILE_CLASSES = {
	cell: "tile-cell",
	addHint: "tile-add-hint",
	addChip: "tile-add-chip",
	columnHeader: "tile-column-header",
	rowHeader: "tile-row-header",
};

const acceptEveryCell = () => true;

const renderTileRowHeader = (row: MatrixRow<TileCell>) => (
	<Typography noWrap sx={{ p: 1, fontSize: "0.8rem" }}>
		{row.label}
	</Typography>
);

interface TileRosterProps {
	/** Reported by a sweep, a click on a free cell and the add chip */
	onSelectRange?: (selection: MatrixRangeSelection) => void;
	/** Reported by a click on an entry */
	onItemClick?: (item: MatrixTileItem) => void;
	/** How an occupied cell offers "add" */
	occupiedAddAffordance?: "chip" | "overlay";
	/** Text of the hint, name of the chip */
	addLabel?: React.ReactNode;
	/** No range selection, so no chip and no hint */
	readOnly?: boolean;
	/** Replaces the roster's rows */
	rows?: MatrixRow<TileCell>[];
	/** Makes each row header one button on a touch device */
	onRowHeaderActions?: (rowKey: string) => void;
}

const TileRoster = (props: TileRosterProps) => {
	const { onItemClick } = props;
	const renderCell = useCallback(
		(cell: TileCell | undefined) => (
			<MatrixCellTile
				items={cell?.items ?? []}
				pairLayout={cell?.diagonal ? "diagonal" : "split"}
				splitDirection={cell?.column ? "column" : "row"}
				onItemClick={onItemClick}
			/>
		),
		[onItemClick],
	);
	return (
		<MatrixGrid<TileCell>
			columns={TILE_COLUMNS}
			rows={props.rows ?? TILE_ROWS}
			label={TILE_LABEL}
			corner={"Ward C"}
			maxHeight={300}
			classes={TILE_CLASSES}
			selectable={!props.readOnly}
			addLabel={props.addLabel ?? "Add"}
			occupiedAddAffordance={props.occupiedAddAffordance}
			isCellSelectable={acceptEveryCell}
			onSelectRange={props.onSelectRange}
			onRowHeaderActions={props.onRowHeaderActions}
			renderRowHeader={renderTileRowHeader}
			renderCell={renderCell}
		/>
	);
};

const tileScroller = (canvasElement: HTMLElement) =>
	within(canvasElement).getByRole("region", { name: TILE_LABEL });

/** the body cell at (row, column), in DOM order */
const tileCell = (canvasElement: HTMLElement, row: number, column: number) =>
	Array.from(
		canvasElement.querySelectorAll<HTMLElement>(`.${TILE_CLASSES.cell}`),
	)[row * TILE_COLUMNS.length + column];

const tileSlotIn = (element: HTMLElement, slot: keyof typeof TILE_CLASSES) => {
	const found = element.querySelector<HTMLElement>(`.${TILE_CLASSES[slot]}`);
	if (!found) throw new Error(`no ${slot} in the cell`);
	return found;
};

// ---- Bug stories ------------------------------------------------------------
// Each one asserts the correct behavior and fails until the BUGS.md entry it
// is named after is fixed.

// WCAG contrast; fg may be translucent over an opaque bg
type Rgba = { r: number; g: number; b: number; a: number };

const parseColor = (color: string): Rgba => {
	const m = /rgba?\(([^)]+)\)/.exec(color);
	if (!m) throw new Error(`cannot parse color ${color}`);
	const [r, g, b, a = 1] = m[1]
		.split(/[\s,/]+/)
		.filter(Boolean)
		.map(Number);
	return { r, g, b, a };
};

const over = (fg: Rgba, bg: Rgba): Rgba => ({
	r: fg.r * fg.a + bg.r * (1 - fg.a),
	g: fg.g * fg.a + bg.g * (1 - fg.a),
	b: fg.b * fg.a + bg.b * (1 - fg.a),
	a: 1,
});

const luminance = ({ r, g, b }: Rgba) => {
	const channel = (v: number) => {
		const c = v / 255;
		return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
	};
	return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
};

const contrast = (fg: Rgba, bg: Rgba) => {
	const [hi, lo] = [luminance(over(fg, bg)), luminance(bg)].sort(
		(x, y) => y - x,
	);
	return (hi + 0.05) / (lo + 0.05);
};

/** an element's background: its color with a one-color gradient layered over it */
const backgroundOf = (element: Element): Rgba => {
	const style = getComputedStyle(element);
	const base = parseColor(style.backgroundColor);
	const layer = /linear-gradient\((rgba?\([^)]+\))/.exec(
		style.backgroundImage,
	)?.[1];
	return layer ? over(parseColor(layer), base) : base;
};

/** an aggregate row that reports clicks but names none of its cells */
const UNNAMED_DEMAND: MatrixExtraRow = {
	key: "demand",
	header: "Open",
	badges: { "2026-02-05": 2 },
};

/** ISSUE-3480-ITEM-11: aggregate cells without label or getCellLabel are nameless buttons (axe aria-command-name). */
export const Issue3480Item11AggregateCellsHaveNames: Story = {
	// no exception: axe fails "aria-command-name" on every cell without a badge
	parameters: { a11y: { test: "error" } },
	render: (args) => (
		<PlainRoster
			onExtraCellClick={args.onExtraCellClick}
			extraRow={UNNAMED_DEMAND}
		/>
	),
	play: async ({ canvasElement }) => {
		await expect(plainScroller(canvasElement)).toBeVisible();
	},
};

/**
 * ISSUE-3480-ITEM-14: an arrow key in the aggregate row can move the focus onto a cell
 * that the sticky row header covers completely.
 */
export const Issue3480Item14FocusNotHiddenUnderStickyHeader: Story = {
	parameters: { a11y: { test: "error" } },
	render: (args) => <PlainRoster onExtraCellClick={args.onExtraCellClick} />,
	play: async ({ canvas, canvasElement }) => {
		const scroller = plainScroller(canvasElement);
		// the aggregate row in view, and column 50 starting exactly at the
		// right edge of the 116px row header column
		scroller.scrollTop = scroller.scrollHeight;
		scroller.scrollLeft = 50 * 56;
		const start = canvas.getByRole("button", {
			name: `Open demand on ${PLAIN_COLUMNS[50].key}`,
		});
		start.focus({ preventScroll: true });
		await userEvent.keyboard("{ArrowLeft}");
		const focused = canvas.getByRole("button", {
			name: `Open demand on ${PLAIN_COLUMNS[49].key}`,
		});
		await expect(focused).toHaveFocus();
		const [header] = plainSlot(canvasElement, "extraRowHeader");
		// the focused cell is not hidden under the sticky row header
		await expect(focused.getBoundingClientRect().left).toBeGreaterThanOrEqual(
			header.getBoundingClientRect().right - 1,
		);
	},
};

/** ISSUE-3480-ITEM-14: Shift+Tab moves the focus onto an entry under the sticky row header. */
export const Issue3480Item14EntryNotHiddenUnderRowHeader: Story = {
	parameters: { a11y: { test: "error" } },
	// no add chips: the last stop in a cell is its last entry
	render: (args) => <TileRoster onItemClick={args.onItemClick} readOnly />,
	play: async ({ canvasElement }) => {
		const scroller = tileScroller(canvasElement);
		// the third column completely under the 116px row header column, the
		// fourth starting at its edge
		scroller.scrollLeft = 3 * 56;
		const covered = tileCell(canvasElement, 0, 2);
		const next = tileCell(canvasElement, 0, 3);
		within(next).getAllByRole("button")[0].focus({ preventScroll: true });
		await userEvent.tab({ shift: true });
		const focused = document.activeElement as HTMLElement;
		await expect(covered).toContainElement(focused);
		const [header] = canvasElement.querySelectorAll(
			`.${TILE_CLASSES.rowHeader}`,
		);
		// the entry and the focus ring around it
		const { outlineWidth, outlineOffset } = getComputedStyle(focused);
		const ring = Math.max(
			0,
			parseFloat(outlineWidth) + parseFloat(outlineOffset),
		);
		await expect(ring, "width of the ring outside the entry").toBeGreaterThan(
			0,
		);
		await expect(
			focused.getBoundingClientRect().left - ring,
		).toBeGreaterThanOrEqual(header.getBoundingClientRect().right - 1);
	},
};

/**
 * ISSUE-3480-ITEM-14: with the aggregate row on top, Tab moves the focus onto a cell
 * under the sticky column header.
 */
export const Issue3480Item14FocusNotHiddenUnderColumnHeader: Story = {
	parameters: { a11y: { test: "error" } },
	render: (args) => (
		<PlainRoster
			onExtraCellClick={args.onExtraCellClick}
			extraRowsPosition={"top"}
		/>
	),
	play: async ({ canvasElement }) => {
		const scroller = plainScroller(canvasElement);
		scroller.focus();
		// the aggregate row, right below the 42px column header row, scrolled
		// up under it but for its last 8px
		scroller.scrollTop = 40;
		await userEvent.tab();
		const focused = document.activeElement as HTMLElement;
		await expect(focused).toHaveAccessibleName(/^Open demand on /);
		const [header] = plainSlot(canvasElement, "columnHeader");
		await expect(focused.getBoundingClientRect().top).toBeGreaterThanOrEqual(
			header.getBoundingClientRect().bottom - 1,
		);
	},
};

/** a row header with an action of its own, as an app renders one */
const renderEditableRowHeader = (row: MatrixRow<PlainCell>) => (
	<Box sx={{ display: "flex", alignItems: "center", height: "100%" }}>
		<Typography noWrap sx={{ p: 1, fontSize: "0.8rem", flex: 1 }}>
			{row.label}
		</Typography>
		<Button
			size={"small"}
			aria-label={`Edit ${row.label}`}
			sx={{ minWidth: 0 }}
		>
			{"Edit"}
		</Button>
	</Box>
);

/**
 * ISSUE-3480-ITEM-14: a button in a row header under the sticky column header is
 * scrolled clear of it, and the grid does not scroll sideways for it: the row
 * header sticks to the left edge, so that would move the grid and not the button.
 */
export const Issue3480Item14RowHeaderFocusScrollsOnlyDown: Story = {
	parameters: { a11y: { test: "error" } },
	render: (args) => (
		<PlainRoster
			onExtraCellClick={args.onExtraCellClick}
			renderRowHeader={renderEditableRowHeader}
		/>
	),
	play: async ({ canvas, canvasElement }) => {
		const scroller = plainScroller(canvasElement);
		canvas.getByRole("button", { name: "Edit Person 7" }).focus();
		// row 8 at the top edge, so the 42px column header row covers its button
		scroller.scrollLeft = 1000;
		scroller.scrollTop = 42 + 7 * 58;
		await userEvent.tab();
		const focused = canvas.getByRole("button", { name: "Edit Person 8" });
		await expect(focused).toHaveFocus();
		const [header] = plainSlot(canvasElement, "columnHeader");
		await expect(focused.getBoundingClientRect().top).toBeGreaterThanOrEqual(
			header.getBoundingClientRect().bottom - 1,
		);
		await expect(scroller.scrollLeft).toBe(1000);
	},
};

/** a row header whose action opens a menu, as an app renders one */
const MenuRowHeader = (props: { row: MatrixRow<PlainCell> }) => {
	const [anchor, setAnchor] = React.useState<HTMLElement | null>(null);
	const open = useCallback((event: React.MouseEvent<HTMLElement>) => {
		setAnchor(event.currentTarget);
	}, []);
	const close = useCallback(() => {
		setAnchor(null);
	}, []);
	return (
		<Box sx={{ display: "flex", alignItems: "center", height: "100%" }}>
			<Typography noWrap sx={{ p: 1, fontSize: "0.8rem", flex: 1 }}>
				{props.row.label}
			</Typography>
			<Button
				size={"small"}
				aria-label={`Actions for ${props.row.label}`}
				aria-haspopup={"menu"}
				aria-expanded={!!anchor}
				onClick={open}
				sx={{ minWidth: 0 }}
			>
				{"Actions"}
			</Button>
			<Menu anchorEl={anchor} open={!!anchor} onClose={close}>
				<MenuItem onClick={close}>{"Edit"}</MenuItem>
			</Menu>
		</Box>
	);
};

const renderMenuRowHeader = (row: MatrixRow<PlainCell>) => (
	<MenuRowHeader row={row} />
);

/**
 * ISSUE-3480-ITEM-14: the focus in a menu opened from a row header is outside the
 * grid, though its focus events reach the grid through React: the grid stays where it is.
 */
export const Issue3480Item14MenuFromRowHeaderKeepsTheGridStill: Story = {
	parameters: { a11y: { test: "error" } },
	render: (args) => (
		<PlainRoster
			onExtraCellClick={args.onExtraCellClick}
			renderRowHeader={renderMenuRowHeader}
		/>
	),
	play: async ({ canvas, canvasElement }) => {
		const scroller = plainScroller(canvasElement);
		const button = canvas.getByRole("button", {
			name: "Actions for Person 1",
		});
		button.focus();
		scroller.scrollLeft = 1000;
		await userEvent.keyboard("{Enter}");
		const item = await within(document.body).findByRole("menuitem", {
			name: "Edit",
		});
		await waitFor(() => expect(item).toHaveFocus());
		await expect(scroller.scrollLeft).toBe(1000);
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(button).toHaveFocus());
		await expect(scroller.scrollLeft).toBe(1000);
	},
};

/** ISSUE-3480-ITEM-15: the labels of the "current" and "accent" column headers are below 4.5:1. */
export const Issue3480Item15HeaderLabelsHaveContrast: Story = {
	render: (args) => <PlainRoster onExtraCellClick={args.onExtraCellClick} />,
	play: async ({ canvasElement }) => {
		const headers = plainSlot(canvasElement, "columnHeader");
		for (const variant of [
			matrixClasses.columnCurrent,
			matrixClasses.columnAccent,
		]) {
			const header = headers.find((candidate) =>
				candidate.classList.contains(variant),
			);
			if (!header) throw new Error(`no ${variant} column header`);
			const label = header.querySelector(`.${PLAIN_CLASSES.columnHeaderLabel}`);
			if (!label) throw new Error(`the ${variant} column header has no label`);
			const ratio = contrast(
				parseColor(getComputedStyle(label).color),
				backgroundOf(header),
			);
			// 0.8rem bold is normal-size text: 4.5:1
			await expect(ratio, variant).toBeGreaterThanOrEqual(4.5);
		}
	},
};

const ITEM_15_THEMES = [
	// samedis.care's warning color: its warning.dark has 2.9:1 on the tint
	createTheme({ palette: { warning: { main: "#FFCF00" } } }),
	createTheme({ palette: { mode: "dark" } }),
];

const ITEM_15_COLUMNS = buildDateColumns({
	from: "2026-02-08",
	to: "2026-02-14",
	locale: "en-GB",
	today: "2026-02-10",
	accent: "2026-02-12",
});

/** ISSUE-3480-ITEM-15: the same 4.5:1 with another warning color, and in dark mode. */
export const Issue3480Item15HeaderLabelsHaveContrastInOtherPalettes: Story = {
	render: (args) => (
		<>
			{ITEM_15_THEMES.map((theme, index) => (
				<ThemeProvider key={index} theme={theme}>
					<Box data-palette={index} sx={{ mb: 2 }}>
						<PlainRoster
							onExtraCellClick={args.onExtraCellClick}
							columns={ITEM_15_COLUMNS}
						/>
					</Box>
				</ThemeProvider>
			))}
		</>
	),
	play: async (context) => {
		const palettes = Array.from(
			context.canvasElement.querySelectorAll<HTMLElement>("[data-palette]"),
		);
		await expect(palettes).toHaveLength(ITEM_15_THEMES.length);
		for (const canvasElement of palettes)
			await Issue3480Item15HeaderLabelsHaveContrast.play?.({
				...context,
				canvasElement,
			});
	},
};

/** ISSUE-3480-ITEM-16: the aggregate badge is small white text on warning orange, 3.11:1. */
export const Issue3480Item16BadgeHasContrast: Story = {
	render: (args) => <PlainRoster onExtraCellClick={args.onExtraCellClick} />,
	play: async ({ canvasElement }) => {
		const [badge] = plainSlot(canvasElement, "badge");
		const style = getComputedStyle(badge);
		await expect(
			contrast(parseColor(style.color), parseColor(style.backgroundColor)),
		).toBeGreaterThanOrEqual(4.5);
	},
};

/** warning colors whose text already has 4.5:1 on them */
const ITEM_16_THEMES = [
	// a yellow warning color, with dark text
	createTheme({ palette: { warning: { main: "#FFCF00" } } }),
	createTheme({ palette: { mode: "dark" } }),
];

/** ISSUE-3480-ITEM-16: a warning color its text reads on already stays the badge's fill. */
export const Issue3480Item16BadgeKeepsAReadableWarningColor: Story = {
	render: (args) => (
		<>
			{ITEM_16_THEMES.map((theme, index) => (
				<ThemeProvider key={index} theme={theme}>
					<Box data-palette={index} sx={{ mb: 2 }}>
						<PlainRoster onExtraCellClick={args.onExtraCellClick} />
					</Box>
				</ThemeProvider>
			))}
		</>
	),
	play: async (context) => {
		const palettes = Array.from(
			context.canvasElement.querySelectorAll<HTMLElement>("[data-palette]"),
		);
		await expect(palettes).toHaveLength(ITEM_16_THEMES.length);
		for (const [index, canvasElement] of palettes.entries()) {
			await Issue3480Item16BadgeHasContrast.play?.({
				...context,
				canvasElement,
			});
			const [badge] = plainSlot(canvasElement, "badge");
			await expect(
				parseColor(getComputedStyle(badge).backgroundColor),
				`fill in palette ${index}`,
			).toEqual(
				parseColor(hexToRgb(ITEM_16_THEMES[index].palette.warning.main)),
			);
		}
	},
};

/**
 * ISSUE-3480-ITEM-23: the "+" of a clickable aggregate cell without a badge shows on
 * hover only, not on keyboard focus, and has less than 3:1 when it shows.
 */
export const Issue3480Item23AddHintShowsOnFocus: Story = {
	render: (args) => <PlainRoster onExtraCellClick={args.onExtraCellClick} />,
	play: async ({ canvasElement }) => {
		const scroller = plainScroller(canvasElement);
		scroller.focus();
		await userEvent.tab();
		const cell = document.activeElement as HTMLElement;
		await expect(cell).toHaveAccessibleName(/^Open demand on /);
		await expect(cell.matches(":focus-visible")).toBe(true);
		// the row's tab stop has no badge, so the cell offers "add"
		await expect(cell.querySelector(`.${PLAIN_CLASSES.badge}`)).toBeNull();
		const hint = cell.querySelector(`.${PLAIN_CLASSES.extraCellAddHint}`);
		await expect(hint).not.toBeNull();
		if (!hint) throw new Error("the focused cell has no add hint");
		const style = getComputedStyle(hint);
		// a keyboard user sees what Enter does, as a mouse user does on hover
		await expect(style.opacity, "opacity of the focused cell's hint").toBe("1");
		const cellBackground = over(
			parseColor(getComputedStyle(cell).backgroundColor),
			backgroundOf(scroller),
		);
		// the only sign of the action: WCAG 1.4.11 asks for 3:1
		await expect(
			contrast(parseColor(style.color), cellBackground),
		).toBeGreaterThanOrEqual(3);
	},
};

/** [ISSUE-3480-ITEM-23] a week with a weekend ("muted"), today ("current") and an "accent" day */
const ITEM_23_COLUMNS = buildDateColumns({
	from: "2026-02-08",
	to: "2026-02-14",
	locale: "en-GB",
	today: "2026-02-10",
	accent: "2026-02-12",
});

/** [ISSUE-3480-ITEM-23] an aggregate row without badges: every cell offers "add" */
const ITEM_23_DEMAND: MatrixExtraRow = {
	...PLAIN_DEMAND,
	badges: {},
};

const ITEM_23_THEMES = [
	createTheme(),
	createTheme({ palette: { mode: "dark" } }),
];

/** [ISSUE-3480-ITEM-23] the focused "+" has 3:1 on every column tint, in the light and the dark palette. */
export const Issue3480Item23AddHintHasContrastOnEveryColumn: Story = {
	render: (args) => (
		<>
			{ITEM_23_THEMES.map((theme, index) => (
				<ThemeProvider key={index} theme={theme}>
					<Box data-palette={index} sx={{ mb: 2 }}>
						<PlainRoster
							onExtraCellClick={args.onExtraCellClick}
							extraRow={ITEM_23_DEMAND}
							columns={ITEM_23_COLUMNS}
						/>
					</Box>
				</ThemeProvider>
			))}
		</>
	),
	play: async ({ canvasElement }) => {
		const palettes = Array.from(
			canvasElement.querySelectorAll<HTMLElement>("[data-palette]"),
		);
		await expect(palettes).toHaveLength(ITEM_23_THEMES.length);
		for (const [index, palette] of palettes.entries()) {
			const scroller = plainScroller(palette);
			scroller.focus();
			await userEvent.tab();
			for (const column of ITEM_23_COLUMNS) {
				const cell = document.activeElement as HTMLElement;
				const what = `${column.key} in palette ${index}`;
				await expect(cell, what).toHaveAccessibleName(
					`Open demand on ${column.key}`,
				);
				const hint = cell.querySelector(`.${PLAIN_CLASSES.extraCellAddHint}`);
				if (!hint) throw new Error(`${what} has no add hint`);
				const style = getComputedStyle(hint);
				await expect(style.opacity, what).toBe("1");
				const cellBackground = over(
					parseColor(getComputedStyle(cell).backgroundColor),
					backgroundOf(scroller),
				);
				await expect(
					contrast(parseColor(style.color), cellBackground),
					what,
				).toBeGreaterThanOrEqual(3);
				await userEvent.keyboard("{ArrowRight}");
			}
		}
	},
};

/** ISSUE-3480-ITEM-9: the grid exposes its rows, header cells and cells, and axe checks how they nest. */
export const Issue3480Item9GridHasRowsAndHeaderCells: Story = {
	args: { extraRowsPosition: "top" },
	parameters: { a11y: { test: "error" } },
	play: async ({ canvasElement }) => {
		const grid = within(canvasElement).getByRole("grid", {
			name: "Ward A duty roster",
		});
		const rows = within(grid).getAllByRole("row");
		// the header row, the aggregate row, one row per person
		await expect(rows).toHaveLength(2 + PEOPLE.length);
		const headers = within(rows[0]).getAllByRole("columnheader");
		await expect(headers[0]).toHaveTextContent("Ward A");
		for (const row of rows.slice(1)) {
			await expect(within(row).getAllByRole("rowheader")).toHaveLength(1);
			await expect(within(row).getAllByRole("gridcell")).toHaveLength(
				headers.length - 1,
			);
		}
		// the aggregate cells are buttons, each inside its grid cell
		const demand = within(rows[1]).getAllByRole("button", {
			name: /Open demand on/,
		});
		await expect(demand).toHaveLength(headers.length - 1);
		for (const button of demand)
			await expect(button.closest("[role=gridcell]")).not.toBeNull();
	},
};

/**
 * [ISSUE-3480-ITEM-39] a phone or a tablet: a coarse pointer that cannot hover
 * (see useIsTouchOnly), as a story's beforeEach
 */
const stubTouchOnly = () => {
	const matchMedia = window.matchMedia.bind(window);
	const stub = spyOn(window, "matchMedia").mockImplementation((query) =>
		query.includes("pointer: coarse")
			? ({
					matches: true,
					media: query,
					onchange: null,
					addEventListener: () => undefined,
					removeEventListener: () => undefined,
					addListener: () => undefined,
					removeListener: () => undefined,
					dispatchEvent: () => false,
				} as MediaQueryList)
			: matchMedia(query),
	);
	return () => {
		stub.mockRestore();
	};
};

/**
 * ISSUE-3480-ITEM-39: on a touch device every row header is one button and the
 * add chips show at rest, and axe checks both. The button is named by the
 * row's label, says what it does in its description, and shows a focus ring
 * on keyboard focus.
 */
export const Issue3480Item39TouchRowHeaderIsNamedAndShowsItsFocus: Story = {
	parameters: { a11y: { test: "error" } },
	beforeEach: stubTouchOnly,
	render: (args) => (
		<TileRoster
			onSelectRange={args.onSelectRange}
			onItemClick={args.onItemClick}
			onRowHeaderActions={args.onRowHeaderActions}
		/>
	),
	play: async ({ canvasElement, args }) => {
		const scroller = tileScroller(canvasElement);
		const grid = within(scroller).getByRole("grid");
		// touch mode is on: every occupied cell shows its add chip at rest
		const chips = Array.from(
			grid.querySelectorAll<HTMLElement>(`.${TILE_CLASSES.addChip}`),
		);
		await expect(chips).toHaveLength(
			TILE_ROWS.flatMap((row) => Object.keys(row.cells)).length,
		);
		for (const chip of chips)
			await expect(getComputedStyle(chip).opacity).toBe("1");
		const headers = within(grid).getAllByRole("rowheader");
		await expect(headers).toHaveLength(TILE_ROWS.length);
		// the first tab stop after the scroller
		scroller.focus();
		await userEvent.tab();
		await expect(document.activeElement).toBe(
			within(headers[0]).getByRole("button"),
		);
		for (const [index, row] of TILE_ROWS.entries()) {
			const what = row.label;
			const button = within(headers[index]).getByRole("button");
			// the name is the header cell's name too: the row's label alone
			await expect(button, what).toHaveAccessibleName(row.label);
			await expect(button, what).toHaveAccessibleDescription(
				/^Opens the actions for this row\. /,
			);
			button.focus();
			await expect(button.matches(":focus-visible"), what).toBe(true);
			const style = getComputedStyle(button);
			await expect(style.outlineStyle, what).toBe("solid");
			await expect(parseFloat(style.outlineWidth), what).toBeGreaterThanOrEqual(
				2,
			);
			// drawn inside the header: outside it, the scroller's edge would
			// clip the ring and the next row's header would cover it. On the
			// header's background, WCAG 1.4.11 asks for 3:1
			await expect(parseFloat(style.outlineOffset), what).toBeLessThanOrEqual(
				-parseFloat(style.outlineWidth),
			);
			await expect(
				contrast(parseColor(style.outlineColor), backgroundOf(button)),
				what,
			).toBeGreaterThanOrEqual(3);
			await userEvent.keyboard("{Enter}");
			await expect(args.onRowHeaderActions, what).toHaveBeenLastCalledWith(
				row.key,
			);
		}
	},
};

// ---- Bug stories: cells and tiles -------------------------------------------

/** ISSUE-3480-ITEM-31: 46px columns in German, a range from September 27th, so its first label is long */
const ITEM_31_COLUMNS = buildDateColumns({
	from: "2026-09-27",
	to: "2026-10-10",
	locale: "de-DE",
	today: null,
});

/** ISSUE-3480-ITEM-31: the first column and the first day of a month show the month, inside their column. */
export const Issue3480Item31DayColumnsShowTheMonth: Story = {
	parameters: { a11y: { test: "error" } },
	render: () => (
		<MatrixGrid<PlainCell>
			columns={ITEM_31_COLUMNS}
			rows={PLAIN_ROWS.slice(0, 3)}
			label={PLAIN_LABEL}
			corner={"Ward B"}
			columnWidth={46}
			maxHeight={420}
			classes={PLAIN_CLASSES}
			renderRowHeader={renderPlainRowHeader}
			renderCell={renderPlainCell}
		/>
	),
	play: async ({ canvas, canvasElement }) => {
		await expect(canvas.getByText("27. Sept.")).toBeVisible();
		await expect(canvas.getByText("1. Okt.")).toBeVisible();
		const headers = plainSlot(canvasElement, "columnHeader");
		await expect(headers).toHaveLength(ITEM_31_COLUMNS.length);
		for (const header of headers) {
			const box = header.getBoundingClientRect();
			for (const line of Array.from(header.children)) {
				const rect = line.getBoundingClientRect();
				const what = `"${line.textContent}" in its column header`;
				await expect(rect.left, what).toBeGreaterThanOrEqual(box.left);
				await expect(rect.right, what).toBeLessThanOrEqual(box.right);
				await expect(rect.top, what).toBeGreaterThanOrEqual(box.top);
				await expect(rect.bottom, what).toBeLessThanOrEqual(box.bottom);
			}
		}
	},
};

// ---- Bug stories: cells and tiles -------------------------------------------

const WHITE: Rgba = { r: 255, g: 255, b: 255, a: 1 };

/** ISSUE-3481-ITEM-6: the corner of a diagonal pair takes the page's text color, not its entry's. */
const DIAGONAL_CORNER_ROWS: MatrixRow<TileCell>[] = [
	{
		key: "a",
		label: "Alice Weber",
		cells: {
			t2: {
				items: [
					{
						...EARLY,
						corners: {
							bottomLeft: <span data-testid={"corner-bl"}>{"●"}</span>,
						},
					},
					LATE,
				],
				diagonal: true,
			},
		},
	},
];

export const Issue3481Item6DiagonalCornerTakesItsEntryColor: Story = {
	parameters: { a11y: { test: "error" } },
	render: (args) => (
		<TileRoster onItemClick={args.onItemClick} rows={DIAGONAL_CORNER_ROWS} />
	),
	play: async ({ canvas }) => {
		// in a split entry the corner takes the entry's textColor; here too
		await expect(getComputedStyle(canvas.getByTestId("corner-bl")).color).toBe(
			"rgb(255, 255, 255)",
		);
	},
};

/** ISSUE-3481-ITEM-6: in a dark theme the corner is near-white on a light fill whose label is dark. */
const DARK_THEME = createTheme({ palette: { mode: "dark" } });

const LIGHT_FILL_CORNERS: [
	name: string,
	first: MatrixTileItem,
	shown: string,
][] = [
	[
		"textColor",
		{
			key: "light",
			label: "N",
			backgroundColor: "#fff59d",
			textColor: "#3e2723",
		},
		"rgb(62, 39, 35)",
	],
	[
		"derived",
		{ key: "light", label: "N", backgroundColor: "#ffcc80" },
		"rgb(0, 0, 0)",
	],
	[
		"dimmed",
		{ key: "light", label: "N", backgroundColor: "#ffcc80", dimmed: true },
		"rgb(0, 0, 0)",
	],
];

const LIGHT_FILL_CORNER_ROWS: MatrixRow<TileCell>[] = [
	{
		key: "a",
		label: "Alice Weber",
		cells: Object.fromEntries(
			LIGHT_FILL_CORNERS.map(([, first], index): [string, TileCell] => [
				`t${index + 2}`,
				{
					items: [
						{ ...first, corners: { bottomLeft: <span>{"●"}</span> } },
						LATE,
					],
					diagonal: true,
				},
			]),
		),
	},
];

export const Issue3481Item6DiagonalCornerTakesItsEntryColorInDarkMode: Story = {
	parameters: { a11y: { test: "error" } },
	render: (args) => (
		<ThemeProvider theme={DARK_THEME}>
			<Box sx={{ bgcolor: "background.default", color: "text.primary", p: 1 }}>
				<TileRoster
					onItemClick={args.onItemClick}
					rows={LIGHT_FILL_CORNER_ROWS}
				/>
			</Box>
		</ThemeProvider>
	),
	play: async ({ canvasElement }) => {
		for (const [index, [name, , shown]] of LIGHT_FILL_CORNERS.entries()) {
			const pair = tileCell(
				canvasElement,
				0,
				index + 1,
			).querySelector<HTMLElement>("[role=button]");
			const corner = pair?.querySelector<HTMLElement>(
				`.${matrixClasses.cornerBottomLeft}`,
			);
			const start = pair?.querySelector<HTMLElement>(
				`.${matrixClasses.diagonalLabelStart}`,
			);
			if (!corner || !start) throw new Error(`no cornered pair for ${name}`);
			// the corner and the label of the first entry share its text color
			await expect(getComputedStyle(start).color, name).toBe(shown);
			await expect(getComputedStyle(corner).color, name).toBe(shown);
		}
	},
};

/** ISSUE-3481-ITEM-6: an entry with a var() fill and no textColor keeps the surrounding text color in a diagonal pair, whatever the other entry's color. */
const SURROUNDING_COLOR = "rgb(10, 20, 30)";

const UNRESOLVED_FILL: MatrixTileItem = {
	key: "unresolved",
	label: "N",
	backgroundColor: "var(--story-fill)",
};

const FALLBACK_CORNER_ROWS: MatrixRow<TileCell>[] = [
	{
		key: "a",
		label: "Alice Weber",
		cells: {
			// the first entry has a label color, the second one has none
			t2: {
				items: [
					{ ...EARLY, corners: { bottomLeft: <span>{"●"}</span> } },
					UNRESOLVED_FILL,
				],
				diagonal: true,
			},
			// the first entry, whose corner it is, has none
			t3: {
				items: [
					{ ...UNRESOLVED_FILL, corners: { bottomLeft: <span>{"●"}</span> } },
					LATE,
				],
				diagonal: true,
			},
		},
	},
];

const FALLBACK_SURROUNDINGS = {
	color: SURROUNDING_COLOR,
	"--story-fill": "#fff59d",
};

export const Issue3481Item6DiagonalPairFallsBackToTheSurroundingColor: Story = {
	parameters: { a11y: { test: "error" } },
	render: (args) => (
		<Box sx={FALLBACK_SURROUNDINGS}>
			<TileRoster onItemClick={args.onItemClick} rows={FALLBACK_CORNER_ROWS} />
		</Box>
	),
	play: async ({ canvasElement }) => {
		const colorsIn = (column: number) => {
			const pair = tileCell(
				canvasElement,
				0,
				column,
			).querySelector<HTMLElement>("[role=button]");
			const colorOf = (className: string) => {
				const element = pair?.querySelector<HTMLElement>(`.${className}`);
				if (!element) throw new Error(`no ${className} in column ${column}`);
				return getComputedStyle(element).color;
			};
			return {
				start: colorOf(matrixClasses.diagonalLabelStart),
				corner: colorOf(matrixClasses.cornerBottomLeft),
				end: colorOf(matrixClasses.diagonalLabelEnd),
			};
		};
		// the first entry's color stays on its label and its corner
		await expect(colorsIn(1)).toEqual({
			start: "rgb(255, 255, 255)",
			corner: "rgb(255, 255, 255)",
			end: SURROUNDING_COLOR,
		});
		// a corner whose entry has no label color inherits, as the label does
		await expect(colorsIn(2)).toEqual({
			start: SURROUNDING_COLOR,
			corner: SURROUNDING_COLOR,
			end: "rgb(255, 255, 255)",
		});
	},
};

/** ISSUE-3481-ITEM-8: a dimmed entry with a percentage rgb() or a color() fill turns darker, and a modern color is not faded. */
const DIMMED_FILLS: [fill: string, shown: Rgba][] = [
	["rgb(50%, 20%, 10%)", { r: 128, g: 51, b: 26, a: 1 }],
	["color(srgb 1 0 0)", { r: 255, g: 0, b: 0, a: 1 }],
	["rgb(46 125 50)", { r: 46, g: 125, b: 50, a: 1 }],
	["hsl(260 60% 40%)", { r: 82, g: 41, b: 163, a: 1 }],
	// these the browser resolves
	["oklch(0.628 0.2577 29.23)", { r: 255, g: 0, b: 0, a: 1 }],
	["lab(50% 0 0)", { r: 119, g: 119, b: 119, a: 1 }],
	["color(display-p3 0.5 0.5 0.5)", { r: 128, g: 128, b: 128, a: 1 }],
	["color-mix(in srgb, #1565c0 50%, white)", { r: 138, g: 178, b: 224, a: 1 }],
];

const DIMMED_FILL_ROWS: MatrixRow<TileCell>[] = [
	{
		key: "a",
		label: "Alice Weber",
		cells: {
			...Object.fromEntries(
				DIMMED_FILLS.map(([backgroundColor], index): [string, TileCell] => [
					`t${index + 2}`,
					{ items: [{ ...LATE, backgroundColor, dimmed: true }] },
				]),
			),
			// the oklch() entry as the dimmed half of a diagonal pair
			[`t${DIMMED_FILLS.length + 2}`]: {
				items: [
					{ ...LATE, backgroundColor: DIMMED_FILLS[4][0], dimmed: true },
					EARLY,
				],
				diagonal: true,
			},
		},
	},
];

export const Issue3481Item8DimmedFillsKeepTheirColor: Story = {
	parameters: { a11y: { test: "error" } },
	render: (args) => (
		<TileRoster
			onItemClick={args.onItemClick}
			rows={DIMMED_FILL_ROWS}
			readOnly
		/>
	),
	play: async ({ canvasElement }) => {
		const expectShown = async (name: string, fill: Rgba, shown: Rgba) => {
			const off = Math.max(
				...(["r", "g", "b"] as const).map((channel) =>
					Math.abs(fill[channel] - shown[channel]),
				),
			);
			// the browser may round a channel either way
			await expect(off, name).toBeLessThanOrEqual(2);
			await expect(fill.a, name).toBeCloseTo(MATRIX_TILE_DIM_OPACITY, 2);
		};
		for (const [index, [name, shown]] of DIMMED_FILLS.entries()) {
			const entry = tileCell(
				canvasElement,
				0,
				index + 1,
			).querySelector<HTMLElement>("[role=button]");
			if (!entry) throw new Error(`no entry for ${name}`);
			const style = getComputedStyle(entry);
			const fill = parseColor(style.backgroundColor);
			await expectShown(name, fill, shown);
			// and the label reads on the faded fill
			await expect(
				contrast(parseColor(style.color), over(fill, WHITE)),
				name,
			).toBeGreaterThanOrEqual(4.5);
		}
		// the dimmed half of a diagonal pair is faded the same way
		const pair = tileCell(
			canvasElement,
			0,
			DIMMED_FILLS.length + 1,
		).querySelector<HTMLElement>("[role=button]");
		if (!pair) throw new Error("no diagonal pair");
		await expectShown(
			"diagonal",
			parseColor(
				getComputedStyle(pair).getPropertyValue(matrixVars.tileBackgroundA),
			),
			DIMMED_FILLS[4][1],
		);
	},
};

/** ISSUE-3481-ITEM-11: the focus ring of an entry is drawn inside its fill, in primary.main. */
export const Issue3481Item11EntryFocusRingStandsOut: Story = {
	parameters: { a11y: { test: "error" } },
	render: (args) => (
		<TileRoster
			onSelectRange={args.onSelectRange}
			onItemClick={args.onItemClick}
		/>
	),
	play: async ({ canvasElement }) => {
		const entry = tileCell(canvasElement, 0, 2).querySelector<HTMLElement>(
			"[role=button]",
		);
		if (!entry) throw new Error("no entry in the cell");
		entry.focus();
		await expect(entry.matches(":focus-visible")).toBe(true);
		const style = getComputedStyle(entry);
		await expect(style.outlineStyle).not.toBe("none");
		// a ring inside the entry has to stand out from the fill, one outside
		// from the grid behind it (WCAG 1.4.11: 3:1)
		const behind =
			parseFloat(style.outlineOffset) < 0
				? parseColor(style.backgroundColor)
				: backgroundOf(tileScroller(canvasElement));
		await expect(
			contrast(parseColor(style.outlineColor), behind),
		).toBeGreaterThanOrEqual(3);
	},
};

/** ISSUE-3481-ITEM-11: every ring keeps its contrast, whatever surrounds or fades the entry. */
const RING_ROWS: MatrixRow<TileCell>[] = [
	{
		key: "a",
		label: "Alice Weber",
		cells: {
			t2: { items: [{ ...LATE, highlighted: true }] },
			t3: { items: [{ ...EARLY, dimmed: true }] },
			t4: { items: [EARLY, LATE], diagonal: true },
			// the add chip on an entry filled with primary.main, the ring's color
			t5: { items: [{ ...LATE, backgroundColor: "#1976d2" }] },
		},
	},
];

export const Issue3481Item11EveryRingKeepsItsContrast: Story = {
	parameters: { a11y: { test: "error" } },
	render: (args) => (
		<TileRoster
			onSelectRange={args.onSelectRange}
			onItemClick={args.onItemClick}
			rows={RING_ROWS}
		/>
	),
	play: async ({ canvasElement }) => {
		const grid = backgroundOf(tileScroller(canvasElement));
		const checkRing = async (element: HTMLElement, name: string) => {
			element.focus();
			await expect(element.matches(":focus-visible"), name).toBe(true);
			const style = getComputedStyle(element);
			const outline = parseColor(style.outlineColor);
			// an element's opacity fades its outline too
			const ring = { ...outline, a: outline.a * Number(style.opacity) };
			const offset = parseFloat(style.outlineOffset);
			// outside the element, on the grid's background
			await expect(offset, name).toBeGreaterThanOrEqual(0);
			await expect(contrast(ring, grid), name).toBeGreaterThanOrEqual(3);
			// and a line of contrasting color between the ring and the element,
			// for whatever lies under the ring (a highlight, the entry under the
			// chip)
			const line =
				/(rgba?\([^)]+\)) [\d.]+px [\d.]+px [\d.]+px ([\d.]+)px( inset)?/.exec(
					style.boxShadow,
				);
			await expect(line, name).not.toBeNull();
			if (!line) throw new Error(`${name}: no contrast line in the box shadow`);
			const [, color, spread, inset] = line;
			await expect(
				inset ? offset === 0 : parseFloat(spread) >= offset,
				name,
			).toBe(true);
			await expect(
				contrast(ring, over(parseColor(color), grid)),
				name,
			).toBeGreaterThanOrEqual(3);
		};
		const entryIn = (column: number) => {
			const found = tileCell(
				canvasElement,
				0,
				column,
			).querySelector<HTMLElement>("[role=button]");
			if (!found) throw new Error(`no entry in column ${column}`);
			return found;
		};
		await checkRing(entryIn(1), "highlighted");
		await checkRing(entryIn(2), "dimmed");
		await checkRing(entryIn(3), "diagonal");
		const chip = tileCell(canvasElement, 0, 4).querySelector<HTMLElement>(
			`.${TILE_CLASSES.addChip}`,
		);
		if (!chip) throw new Error("no add chip in column 4");
		await checkRing(chip, "chip");
	},
};

/** ISSUE-3481-ITEM-13: a dimmed entry's label drops below 4.5:1, twice over in a diagonal pair. */
const DIMMED_ROWS: MatrixRow<TileCell>[] = [
	{
		key: "a",
		label: "Alice Weber",
		cells: {
			t2: { items: [{ ...LATE, dimmed: true }] },
			t3: { items: [{ ...LATE, dimmed: true }, EARLY], diagonal: true },
		},
	},
];

export const Issue3481Item13DimmedLabelsKeepTheirContrast: Story = {
	parameters: { a11y: { test: "error" } },
	render: (args) => (
		<TileRoster onItemClick={args.onItemClick} rows={DIMMED_ROWS} readOnly />
	),
	play: async ({ canvasElement }) => {
		// split: the whole entry is faded, label and fill together, over the
		// white grid
		const entry = tileCell(canvasElement, 0, 1).querySelector<HTMLElement>(
			"[role=button]",
		);
		const span = entry?.querySelector("span");
		if (!entry || !span) throw new Error("no labelled entry in column 1");
		const opacity = Number(getComputedStyle(entry).opacity);
		const fill = parseColor(getComputedStyle(entry).backgroundColor);
		const text = parseColor(getComputedStyle(span).color);
		const fillSeen = over({ ...fill, a: fill.a * opacity }, WHITE);
		const textSeen = over({ ...over(text, fill), a: opacity }, WHITE);
		await expect(contrast(textSeen, fillSeen), "split").toBeGreaterThanOrEqual(
			4.5,
		);
		// diagonal: the half's fill is faded, and its label once more on top
		const pair = tileCell(canvasElement, 0, 2).querySelector<HTMLElement>(
			"[role=button]",
		);
		const start = pair?.querySelector<HTMLElement>(
			`.${matrixClasses.diagonalLabelStart}`,
		);
		if (!pair || !start) throw new Error("no diagonal pair in column 2");
		const halfSeen = over(
			parseColor(
				getComputedStyle(pair).getPropertyValue(matrixVars.tileBackgroundA),
			),
			WHITE,
		);
		const label = parseColor(getComputedStyle(start).color);
		const labelSeen = over(
			{ ...label, a: label.a * Number(getComputedStyle(start).opacity) },
			halfSeen,
		);
		await expect(
			contrast(labelSeen, halfSeen),
			"diagonal",
		).toBeGreaterThanOrEqual(4.5);
	},
};

/** ISSUE-3481-ITEM-15: with a non-string addLabel every add chip is a nameless button (axe aria-command-name). */
export const Issue3481Item15ChipIsNamedWithANodeLabel: Story = {
	parameters: {
		a11y: {
			test: "error",
			options: { runOnly: { type: "rule", values: ["aria-command-name"] } },
		},
	},
	render: (args) => (
		<TileRoster
			onSelectRange={args.onSelectRange}
			onItemClick={args.onItemClick}
			addLabel={<span>{"Add"}</span>}
		/>
	),
	play: async ({ canvasElement }) => {
		const chip = tileSlotIn(tileCell(canvasElement, 0, 1), "addChip");
		await expect(chip).toHaveAttribute("role", "button");
		chip.focus(); // shown, for a checker that skips what is not
	},
};

/** ISSUE-3481-ITEM-16: split-pair entries (19.5px wide) and the add chip (20px high) are below 24px (axe target-size). */
export const Issue3481Item16TargetsMeetTheMinimumSize: Story = {
	parameters: {
		a11y: {
			test: "error",
			options: { runOnly: { type: "rule", values: ["target-size"] } },
		},
	},
	render: (args) => (
		<TileRoster
			onSelectRange={args.onSelectRange}
			onItemClick={args.onItemClick}
		/>
	),
	play: async ({ canvasElement }) => {
		// the chip of the split pair, shown
		const chip = tileSlotIn(tileCell(canvasElement, 0, 2), "addChip");
		chip.focus();
		await expect(getComputedStyle(chip).opacity).toBe("1");
	},
};

/** ISSUE-3481-ITEM-16: the same for a stacked pair, with the chip on its lower entry. */
const STACKED_ROWS: MatrixRow<TileCell>[] = [
	{
		key: "a",
		label: "Alice Weber",
		cells: { t3: { items: [EARLY, LATE], column: true } },
	},
];

export const Issue3481Item16StackedTargetsMeetTheMinimumSize: Story = {
	parameters: Issue3481Item16TargetsMeetTheMinimumSize.parameters,
	render: (args) => (
		<TileRoster
			onSelectRange={args.onSelectRange}
			onItemClick={args.onItemClick}
			rows={STACKED_ROWS}
		/>
	),
	play: Issue3481Item16TargetsMeetTheMinimumSize.play,
};

/** ISSUE-3481-ITEM-17: the overlay hint over an entry is unreadable, and Escape does not dismiss it. */
export const Issue3481Item17OverlayHintLeavesTheEntryReadable: Story = {
	args: { occupiedAddAffordance: "overlay" },
	render: (args) => (
		<TileRoster
			onSelectRange={args.onSelectRange}
			onItemClick={args.onItemClick}
			occupiedAddAffordance={args.occupiedAddAffordance}
		/>
	),
	play: async ({ canvasElement }) => {
		const cell = tileCell(canvasElement, 0, 1);
		await userEvent.hover(cell);
		const hint = tileSlotIn(cell, "addHint");
		await expect(hint).not.toBeNull();
		const entry = cell.querySelector<HTMLElement>("[role=button]");
		if (!entry) throw new Error("no entry in the cell");
		const style = getComputedStyle(hint);
		const behind = over(
			parseColor(style.backgroundColor),
			parseColor(getComputedStyle(entry).backgroundColor),
		);
		// 0.8rem text: 4.5:1 against what is under it
		await expect(
			contrast(parseColor(style.color), behind),
		).toBeGreaterThanOrEqual(4.5);
		// content that hover adds over other content can be dismissed (1.4.13)
		await userEvent.keyboard("{Escape}");
		await expect(
			cell.querySelector(`.${TILE_CLASSES.addHint}`),
		).not.toBeInTheDocument();
	},
};

const ITEM_17_THEMES = [
	createTheme(),
	createTheme({ palette: { mode: "dark" } }),
];

/** what an element's background shows over an opaque color: its color, then a one-color gradient layered on it */
const backgroundOver = (element: Element, under: Rgba): Rgba => {
	const style = getComputedStyle(element);
	const base = over(parseColor(style.backgroundColor), under);
	const layer = /linear-gradient\((rgba?\([^)]+\))/.exec(
		style.backgroundImage,
	)?.[1];
	return layer ? over(parseColor(layer), base) : base;
};

/** ISSUE-3481-ITEM-17: the overlay hint's text has 4.5:1 on what the hint shows, in a light and a dark theme. */
export const Issue3481Item17OverlayHintIsReadableInBothThemes: Story = {
	args: { occupiedAddAffordance: "overlay" },
	render: (args) => (
		<>
			{ITEM_17_THEMES.map((theme, index) => (
				<ThemeProvider key={index} theme={theme}>
					<Box data-palette={index} sx={{ mb: 2 }}>
						<TileRoster
							onSelectRange={args.onSelectRange}
							onItemClick={args.onItemClick}
							occupiedAddAffordance={args.occupiedAddAffordance}
						/>
					</Box>
				</ThemeProvider>
			))}
		</>
	),
	play: async ({ canvasElement }) => {
		const palettes = Array.from(
			canvasElement.querySelectorAll<HTMLElement>("[data-palette]"),
		);
		await expect(palettes).toHaveLength(ITEM_17_THEMES.length);
		for (const palette of palettes) {
			const cell = tileCell(palette, 0, 1);
			await userEvent.hover(cell);
			const hint = tileSlotIn(cell, "addHint");
			// what shows behind the text: the entry through whatever of the
			// hint's background is clear, and the hint's tint layered over it
			const entry = cell.querySelector<HTMLElement>("[role=button]");
			if (!entry) throw new Error("no entry in the cell");
			const behind = backgroundOver(
				hint,
				parseColor(getComputedStyle(entry).backgroundColor),
			);
			await expect(
				contrast(parseColor(getComputedStyle(hint).color), behind),
			).toBeGreaterThanOrEqual(4.5);
			await userEvent.unhover(cell);
		}
	},
};

/** ISSUE-3481-ITEM-19: an orange entry in each column variant, highlighted */
const HIGHLIGHT_COLUMNS: MatrixColumn[] = [
	{ key: "h1", label: 1 },
	{ key: "h2", label: 2, variant: "current" },
	{ key: "h3", label: 3, variant: "accent" },
	{ key: "h4", label: 4, variant: "muted" },
];

const HIGHLIGHTED_ON_CALL: MatrixTileItem = {
	key: "onCall",
	label: "RD",
	backgroundColor: "#ef6c00",
	textColor: "#000000",
	highlighted: true,
};

const HIGHLIGHT_ROWS: MatrixRow<TileCell>[] = [
	{
		key: "a",
		label: "Alice Weber",
		cells: Object.fromEntries(
			HIGHLIGHT_COLUMNS.map((column) => [
				column.key,
				{ items: [HIGHLIGHTED_ON_CALL] },
			]),
		),
	},
];

/** a stable selector for the ring around an entry */
const HIGHLIGHT_TILE_CLASSES = { highlight: "tile-highlight" };

const renderHighlightCell = (cell: TileCell | undefined) => (
	<MatrixCellTile items={cell?.items ?? []} classes={HIGHLIGHT_TILE_CLASSES} />
);

const ITEM_19_THEMES = [createTheme(), DARK_THEME];

/** ISSUE-3481-ITEM-19: the highlight ring stands out from the cell it lies on, 1.01:1 from an orange entry and 2.67:1 in today's column before. */
export const Issue3481Item19HighlightRingStandsOut: Story = {
	parameters: { a11y: { test: "error" } },
	render: () => (
		<>
			{ITEM_19_THEMES.map((theme, index) => (
				<ThemeProvider key={index} theme={theme}>
					<Box
						data-palette={index}
						sx={{
							bgcolor: "background.default",
							color: "text.primary",
							p: 1,
						}}
					>
						<MatrixGrid<TileCell>
							columns={HIGHLIGHT_COLUMNS}
							rows={HIGHLIGHT_ROWS}
							label={`${TILE_LABEL} ${theme.palette.mode}`}
							corner={"Ward C"}
							classes={TILE_CLASSES}
							selectable={false}
							renderRowHeader={renderTileRowHeader}
							renderCell={renderHighlightCell}
						/>
					</Box>
				</ThemeProvider>
			))}
		</>
	),
	play: async ({ canvasElement }) => {
		const palettes = Array.from(
			canvasElement.querySelectorAll<HTMLElement>("[data-palette]"),
		);
		await expect(palettes).toHaveLength(ITEM_19_THEMES.length);
		for (const palette of palettes) {
			const grid = backgroundOf(within(palette).getByRole("region"));
			const cells = Array.from(
				palette.querySelectorAll<HTMLElement>(`.${TILE_CLASSES.cell}`),
			);
			await expect(cells).toHaveLength(HIGHLIGHT_COLUMNS.length);
			for (const [index, cell] of cells.entries()) {
				const name = `palette ${palette.dataset.palette}, column ${index + 1}`;
				const ring = cell.querySelector<HTMLElement>(
					`.${HIGHLIGHT_TILE_CLASSES.highlight}`,
				);
				if (!ring) throw new Error(`${name}: no ring`);
				// the solid lines of the box shadow, from the inside out
				const lines = Array.from(
					getComputedStyle(ring).boxShadow.matchAll(
						/(rgba?\([^)]+\)) -?[\d.]+px -?[\d.]+px ([\d.]+)px (-?[\d.]+)px/g,
					),
				)
					.filter(([, , blur]) => parseFloat(blur) === 0)
					.map(([, color, , spread]) => ({
						color: parseColor(color),
						spread: parseFloat(spread),
					}))
					.sort((a, b) => a.spread - b.spread);
				await expect(lines.length, name).toBeGreaterThanOrEqual(2);
				const behind = backgroundOver(cell, grid);
				const outer = lines[lines.length - 1];
				// the ring on the cell it lies on
				await expect(
					contrast(outer.color, behind),
					name,
				).toBeGreaterThanOrEqual(3);
				// and a line between the ring and the entry that sets the
				// ring apart from the entry's fill, whatever its color
				const inner = lines[0];
				await expect(inner.spread, name).toBeLessThan(outer.spread);
				await expect(
					contrast(outer.color, over(inner.color, behind)),
					name,
				).toBeGreaterThanOrEqual(3);
			}
		}
	},
};

/** true when the element or one of its pseudo elements draws an outline or a top border */
const hasFrame = (element: Element) =>
	[null, "::before", "::after"].some((pseudo) => {
		const style = getComputedStyle(element, pseudo);
		return style.outlineStyle !== "none" || style.borderTopStyle !== "none";
	});

/** ISSUE-3481-ITEM-20: the cells of a held sweep differ from their neighbors by a 1.4:1 tint alone. */
export const Issue3481Item20SelectionStandsOutFromItsNeighbors: Story = {
	render: (args) => (
		<TileRoster
			onSelectRange={args.onSelectRange}
			onItemClick={args.onItemClick}
		/>
	),
	play: async ({ canvasElement, args }) => {
		const cells = [1, 2, 3, 4].map((column) =>
			tileCell(canvasElement, 1, column),
		);
		await userEvent.pointer([
			{ target: cells[0], keys: "[MouseLeft>]" },
			{ target: cells[2] },
		]);
		const [, selected, , neighbor] = cells;
		const paper = backgroundOf(tileScroller(canvasElement));
		const seen = (cell: HTMLElement) =>
			over(parseColor(getComputedStyle(cell).backgroundColor), paper);
		const isSelected = selected.classList.contains(matrixClasses.cellSelected);
		const ratio = contrast(seen(selected), seen(neighbor));
		const framed = hasFrame(selected);
		// let go where the pointer is (a pointer() call of its own would not
		// know the button is down)
		cells[2].dispatchEvent(
			new MouseEvent("mouseup", { bubbles: true, button: 0 }),
		);
		await expect(isSelected).toBe(true);
		await expect(args.onSelectRange).toHaveBeenCalledTimes(1);
		// WCAG 1.4.11: what shows the range needs 3:1 against the cells beside it
		await expect(
			ratio >= 3 || framed,
			`selected vs neighbor ${ratio.toFixed(2)}:1, no outline`,
		).toBe(true);
	},
};

/** ISSUE-3481-ITEM-20: a range across every column variant, through a highlighted entry, between two rows */
const RANGE_COLUMNS: MatrixColumn[] = [
	{ key: "r1", label: 1 },
	{ key: "r2", label: 2, variant: "current" },
	{ key: "r3", label: 3, variant: "accent" },
	{ key: "r4", label: 4, variant: "muted" },
	{ key: "r5", label: 5 },
	{ key: "r6", label: 6 },
];

const RANGE_ROWS: MatrixRow<TileCell>[] = [
	{ key: "above", label: "Alice Weber", cells: {} },
	{
		key: "swept",
		label: "Bruno Fischer",
		cells: { r3: { items: [HIGHLIGHTED_ON_CALL] } },
	},
	{ key: "below", label: "Chiara Neumann", cells: {} },
];

/** the columns the range covers, in the middle row */
const RANGE_FROM = 1;

const RANGE_TO = 4;

/** the column of the highlighted entry the range runs through */
const RANGE_ENTRY = 2;

const ITEM_20_THEMES = [
	createTheme(),
	DARK_THEME,
	// an info color darker than MUI's: a darker tint inside the range, on
	// which the highlight ring keeps its contrast too
	createTheme({ palette: { info: { main: "#6a1b9a" } } }),
];

/** the color of the 3px line of an element's box shadow: the highlight ring */
const ringColorOf = (element: Element) => {
	const ring = getComputedStyle(element)
		.boxShadow.split(/,(?![^(]*\))/)
		.find((shadow) => shadow.endsWith(" 0px 0px 0px 3px"));
	if (!ring) throw new Error("no ring");
	return parseColor(ring);
};

/** ISSUE-3481-ITEM-20: the frame around a held range, in every column variant and in a light and a dark theme. */
export const Issue3481Item20RangeIsFramedOverItsContents: Story = {
	parameters: { a11y: { test: "error" } },
	render: (args) => (
		<>
			{ITEM_20_THEMES.map((theme, index) => (
				<ThemeProvider key={index} theme={theme}>
					<Box
						data-palette={index}
						sx={{
							bgcolor: "background.default",
							color: "text.primary",
							p: 1,
						}}
					>
						<MatrixGrid<TileCell>
							columns={RANGE_COLUMNS}
							rows={RANGE_ROWS}
							label={`${TILE_LABEL} ${index + 1}`}
							corner={"Ward C"}
							classes={TILE_CLASSES}
							selectable
							isCellSelectable={acceptEveryCell}
							onSelectRange={args.onSelectRange}
							renderRowHeader={renderTileRowHeader}
							renderCell={renderHighlightCell}
						/>
					</Box>
				</ThemeProvider>
			))}
		</>
	),
	play: async ({ canvasElement, args }) => {
		const palettes = Array.from(
			canvasElement.querySelectorAll<HTMLElement>("[data-palette]"),
		);
		await expect(palettes).toHaveLength(ITEM_20_THEMES.length);
		for (const palette of palettes) {
			const name = `palette ${palette.dataset.palette}`;
			const paper = backgroundOf(within(palette).getByRole("region"));
			const cellAt = (row: number, column: number) =>
				palette.querySelectorAll<HTMLElement>(`.${TILE_CLASSES.cell}`)[
					row * RANGE_COLUMNS.length + column
				];
			const seen = (cell: HTMLElement) =>
				over(parseColor(getComputedStyle(cell).backgroundColor), paper);
			const frameOf = (cell: HTMLElement) => getComputedStyle(cell, "::after");
			const range = RANGE_COLUMNS.slice(RANGE_FROM, RANGE_TO + 1).map((_, i) =>
				cellAt(1, RANGE_FROM + i),
			);
			const around = [
				cellAt(1, RANGE_FROM - 1),
				cellAt(1, RANGE_TO + 1),
				...range.map((_, i) => cellAt(0, RANGE_FROM + i)),
				...range.map((_, i) => cellAt(2, RANGE_FROM + i)),
			];
			const user = userEvent.setup();
			await user.pointer([
				{ target: range[0], keys: "[MouseLeft>]" },
				{ target: range[range.length - 1] },
			]);
			const line = parseColor(frameOf(range[0]).borderTopColor);
			// the lines between the cells, next to which the frame runs
			const divider = over(
				parseColor(getComputedStyle(range[0]).borderBottomColor),
				paper,
			);
			for (const [index, cell] of range.entries()) {
				const where = `${name}, cell ${index + 1} of the range`;
				const frame = frameOf(cell);
				// a line along the top and the bottom of every cell
				await expect(frame.borderTopStyle, where).toBe("solid");
				await expect(frame.borderBottomStyle, where).toBe("solid");
				await expect(frame.borderTopWidth, where).toBe("2px");
				// and one on each end of the range, none in between
				await expect(frame.borderLeftStyle, where).toBe(
					index === 0 ? "solid" : "none",
				);
				await expect(frame.borderRightStyle, where).toBe(
					index === range.length - 1 ? "solid" : "none",
				);
				// a layer over the contents, which lets the pointer through
				await expect(frame.position, where).toBe("absolute");
				await expect(Number(frame.zIndex), where).toBeGreaterThan(0);
				await expect(frame.pointerEvents, where).toBe("none");
				// WCAG 1.4.11: 3:1 on the range's own tint
				await expect(contrast(line, seen(cell)), where).toBeGreaterThanOrEqual(
					3,
				);
			}
			// 3:1 on every cell around the range, and on the lines between
			await expect(contrast(line, divider), name).toBeGreaterThanOrEqual(3);
			for (const [index, cell] of around.entries()) {
				const where = `${name}, cell ${index + 1} around the range`;
				await expect(frameOf(cell).content, where).toBe("none");
				await expect(contrast(line, seen(cell)), where).toBeGreaterThanOrEqual(
					3,
				);
			}
			// the entry under the frame is still the one the pointer reaches
			const ringed = cellAt(1, RANGE_ENTRY).querySelector<HTMLElement>(
				`.${HIGHLIGHT_TILE_CLASSES.highlight}`,
			);
			if (!ringed) throw new Error(`${name}: no highlighted entry`);
			const box = ringed.getBoundingClientRect();
			await expect(
				ringed.contains(document.elementFromPoint(box.left + 4, box.top + 4)),
				name,
			).toBe(true);
			// the highlight ring keeps 3:1 on the tint of the range
			await expect(
				contrast(ringColorOf(ringed), seen(cellAt(1, RANGE_ENTRY))),
				name,
			).toBeGreaterThanOrEqual(3);
			await user.pointer({ keys: "[/MouseLeft]" });
			// let go: no frame left
			for (const cell of range)
				await expect(frameOf(cell).content, name).toBe("none");
		}
		await expect(args.onSelectRange).toHaveBeenCalledTimes(
			ITEM_20_THEMES.length,
		);
	},
};

/** ISSUE-3481-ITEM-22: labels sized by their length alone are cut off in split and stacked pairs, and in the horizontal flow. */
const TIGHT_ROWS: MatrixRow<TileCell>[] = [
	{
		key: "a",
		label: "Alice Weber",
		cells: {
			t2: {
				items: [
					{ ...EARLY, label: "MW" },
					{ ...LATE, label: "RD" },
				],
			},
			t3: {
				items: [
					{ ...EARLY, secondaryLabel: "ICU" },
					{ ...LATE, secondaryLabel: "OP" },
				],
				column: true,
			},
			t4: { items: [{ ...EARLY, secondaryLabel: "ICU", flow: "horizontal" }] },
		},
	},
];

export const Issue3481Item22LabelsFitTheirEntries: Story = {
	render: (args) => (
		<TileRoster onItemClick={args.onItemClick} rows={TIGHT_ROWS} readOnly />
	),
	play: async ({ canvasElement }) => {
		for (const column of [1, 2, 3]) {
			for (const entry of Array.from(
				tileCell(canvasElement, 0, column).querySelectorAll<HTMLElement>(
					"[role=button]",
				),
			)) {
				const box = entry.getBoundingClientRect();
				const walker = document.createTreeWalker(entry, NodeFilter.SHOW_TEXT);
				for (let text = walker.nextNode(); text; text = walker.nextNode()) {
					// what is drawn: not the spaces between the flex items, which
					// are not rendered, nor the visually hidden words for the
					// arrow and the state
					if (
						!text.textContent?.trim() ||
						getComputedStyle(text.parentElement ?? entry).clipPath !== "none"
					)
						continue;
					const range = document.createRange();
					range.selectNodeContents(text);
					const extent = range.getBoundingClientRect();
					const where = `t${column + 1} "${text.textContent}"`;
					await expect(extent.left, where).toBeGreaterThanOrEqual(
						box.left - 0.5,
					);
					await expect(extent.right, where).toBeLessThanOrEqual(
						box.right + 0.5,
					);
					await expect(extent.top, where).toBeGreaterThanOrEqual(box.top - 0.5);
					await expect(extent.bottom, where).toBeLessThanOrEqual(
						box.bottom + 0.5,
					);
				}
			}
		}
	},
};

/** WCAG 1.4.12 text spacing, as a user's stylesheet or bookmarklet sets it */
const TEXT_SPACING =
	"letter-spacing: 0.12em !important; word-spacing: 0.16em !important; line-height: 1.5 !important;";

/** the text an entry draws outside itself, each as `"text"` */
const textOutside = (entry: HTMLElement): string[] => {
	const box = entry.getBoundingClientRect();
	const outside: string[] = [];
	const walker = document.createTreeWalker(entry, NodeFilter.SHOW_TEXT);
	for (let text = walker.nextNode(); text; text = walker.nextNode()) {
		// what is drawn: not the spaces between the flex items, which are not
		// rendered, nor the visually hidden words for the arrow and the state
		if (
			!text.textContent?.trim() ||
			getComputedStyle(text.parentElement ?? entry).clipPath !== "none"
		)
			continue;
		const range = document.createRange();
		range.selectNodeContents(text);
		const extent = range.getBoundingClientRect();
		if (
			extent.left < box.left - 0.5 ||
			extent.right > box.right + 0.5 ||
			extent.top < box.top - 0.5 ||
			extent.bottom > box.bottom + 0.5
		)
			outside.push(`"${text.textContent}"`);
	}
	return outside;
};

/** the entries of row 0 in the given columns */
const entriesIn = (canvasElement: HTMLElement, columns: number[]) =>
	columns.flatMap((column) =>
		Array.from(
			tileCell(canvasElement, 0, column).querySelectorAll<HTMLElement>(
				"[role=button]",
			),
		),
	);

/** the scale an entry draws its label, arrow and secondary label at */
const drawnScale = (entry: HTMLElement) => {
	const scale = getComputedStyle(entry.firstElementChild ?? entry).scale;
	return scale === "none" ? 1 : parseFloat(scale);
};

export const Issue3481Item22LabelsFitWithTextSpacing: Story = {
	parameters: { a11y: { test: "error" } },
	render: (args) => (
		<TileRoster onItemClick={args.onItemClick} rows={TIGHT_ROWS} readOnly />
	),
	play: async ({ canvasElement }) => {
		const entries = entriesIn(canvasElement, [1, 2, 3]);
		await expect(entries).toHaveLength(5);
		// what fits is drawn at its own size
		for (const entry of entries) await expect(drawnScale(entry)).toBe(1);
		const spacing = document.createElement("style");
		spacing.textContent = `[data-text-spacing] * { ${TEXT_SPACING} }`;
		document.head.append(spacing);
		canvasElement.setAttribute("data-text-spacing", "");
		try {
			// the spaced text is wider and taller than the entries ...
			const outsideAtOnce = entries.flatMap(textOutside);
			await expect(outsideAtOnce).not.toEqual([]);
			// ... until they have measured it and drawn it smaller
			await waitFor(() => expect(entries.flatMap(textOutside)).toEqual([]));
		} finally {
			canvasElement.removeAttribute("data-text-spacing");
			spacing.remove();
		}
	},
};

/** ten characters: too wide for a whole tile even at the smallest size */
const TOO_LONG_CODE = "WWWWWWWWWW";

const SHORT_CODE_ROWS: MatrixRow<TileCell>[] = [
	{
		key: "a",
		label: "Alice Weber",
		cells: { t2: { items: [EARLY, LATE] }, t3: { items: [EARLY] } },
	},
];

const LONG_CODE_ROWS: MatrixRow<TileCell>[] = [
	{
		key: "a",
		label: "Alice Weber",
		cells: {
			t2: {
				items: [
					{ ...EARLY, label: "WWW" },
					{ ...LATE, label: "MW" },
				],
			},
			t3: { items: [{ ...EARLY, label: TOO_LONG_CODE }] },
		},
	},
];

/** the roster with the short codes, and a button that makes them longer */
const LengtheningRoster = (props: {
	onItemClick?: (item: MatrixTileItem) => void;
}) => {
	const [long, setLong] = React.useState(false);
	const lengthen = useCallback(() => setLong(true), []);
	return (
		<>
			<Button onClick={lengthen}>{"Longer codes"}</Button>
			<TileRoster
				onItemClick={props.onItemClick}
				rows={long ? LONG_CODE_ROWS : SHORT_CODE_ROWS}
				readOnly
			/>
		</>
	);
};

export const Issue3481Item22LongerCodesAreDrawnSmaller: Story = {
	parameters: { a11y: { test: "error" } },
	render: (args) => <LengtheningRoster onItemClick={args.onItemClick} />,
	play: async ({ canvasElement }) => {
		for (const entry of entriesIn(canvasElement, [1, 2]))
			await expect(drawnScale(entry)).toBe(1);
		await userEvent.click(
			within(canvasElement).getByRole("button", { name: "Longer codes" }),
		);
		await waitFor(() =>
			expect(
				within(tileCell(canvasElement, 0, 1)).getByText("WWW"),
			).toBeInTheDocument(),
		);
		// the codes of the split pair are drawn smaller, as far as they need
		const pair = entriesIn(canvasElement, [1]);
		await waitFor(() => expect(pair.flatMap(textOutside)).toEqual([]));
		await expect(drawnScale(pair[0])).toBeLessThan(1);
		// a code too long for its entry is drawn at 8px, and no smaller
		const [single] = entriesIn(canvasElement, [2]);
		const code = within(single).getByText(TOO_LONG_CODE);
		await waitFor(() =>
			expect(
				drawnScale(single) * parseFloat(getComputedStyle(code).fontSize),
			).toBeCloseTo(8),
		);
	},
};

/** ISSUE-3481-ITEM-23: a long addLabel is cut on both sides of the hint ("zufüg"). */
export const Issue3481Item23HintKeepsTheStartOfItsLabel: Story = {
	render: (args) => (
		<TileRoster
			onSelectRange={args.onSelectRange}
			onItemClick={args.onItemClick}
			addLabel={"Hinzufügen"}
		/>
	),
	play: async ({ canvasElement }) => {
		const blank = tileCell(canvasElement, 1, 3);
		await userEvent.hover(blank);
		const hint = tileSlotIn(blank, "addHint");
		await expect(hint).toHaveTextContent("Hinzufügen");
		const range = document.createRange();
		range.selectNodeContents(hint);
		await expect(range.getBoundingClientRect().left).toBeGreaterThanOrEqual(
			hint.getBoundingClientRect().left,
		);
	},
};

/** an entry in the first column (the overlay hint), the second one blank */
const HINT_COLUMNS: MatrixColumn[] = [
	{ key: "h1", label: 1 },
	{ key: "h2", label: 2 },
];

const HINT_ROWS: MatrixRow<TileCell>[] = [
	{ key: "a", label: "Alice Weber", cells: { h1: { items: [EARLY] } } },
];

const HINT_CLASSES = {
	...TILE_CLASSES,
	addHintLabel: "tile-add-hint-label",
	addHintIcon: "tile-add-hint-icon",
};

const renderHintCell = (cell: TileCell | undefined) => (
	<MatrixCellTile items={cell?.items ?? []} />
);

interface HintRosterProps {
	/** Text of the hint */
	addLabel: string;
	/** Width of the columns in px */
	columnWidth: number;
	/** Reported by a press on a hint */
	onSelectRange?: (selection: MatrixRangeSelection) => void;
}

/** A grid of two columns, the hint over an entry in the first, on a blank cell in the second */
const HintRoster = (props: HintRosterProps) => (
	<Box data-hint={`${props.addLabel} ${props.columnWidth}`} sx={{ mb: 2 }}>
		<MatrixGrid<TileCell>
			columns={HINT_COLUMNS}
			rows={HINT_ROWS}
			label={`${props.addLabel}, ${props.columnWidth}px`}
			columnWidth={props.columnWidth}
			classes={HINT_CLASSES}
			selectable
			addLabel={props.addLabel}
			occupiedAddAffordance={"overlay"}
			isCellSelectable={acceptEveryCell}
			onSelectRange={props.onSelectRange}
			renderRowHeader={renderTileRowHeader}
			renderCell={renderHintCell}
		/>
	</Box>
);

/** the hint of a HintRoster's cell, hovered, and what it is made of */
const hoverHint = async (
	canvasElement: HTMLElement,
	addLabel: string,
	columnWidth: number,
	column: number,
) => {
	const roster = canvasElement.querySelector<HTMLElement>(
		`[data-hint="${addLabel} ${columnWidth}"]`,
	);
	if (!roster) throw new Error(`no roster for ${addLabel} ${columnWidth}`);
	const cell = tileCell(roster, 0, column);
	await userEvent.hover(cell);
	const hint = tileSlotIn(cell, "addHint");
	const part = (slot: "addHintLabel" | "addHintIcon") => {
		const found = hint.querySelector<HTMLElement>(`.${HINT_CLASSES[slot]}`);
		if (!found) throw new Error(`no ${slot} in the hint`);
		return found;
	};
	const label = part("addHintLabel");
	const plus = part("addHintIcon");
	const text = document.createRange();
	text.selectNodeContents(label);
	const box = hint.getBoundingClientRect();
	// what the hint shows: inside its dashed border, which is 2px wide
	const shown = {
		left: box.left + 2,
		right: box.right - 2,
		top: box.top + 2,
		bottom: box.bottom - 2,
	};
	const middle = {
		x: (box.left + box.right) / 2,
		y: (box.top + box.bottom) / 2,
	};
	return { cell, hint, label, plus, text, shown, middle };
};

const centerOf = (rect: DOMRect) => ({
	x: (rect.left + rect.right) / 2,
	y: (rect.top + rect.bottom) / 2,
});

/** ISSUE-3481-ITEM-23: the hint shows its label where the label fits whole, and only a "+" where it does not; nothing is cut. */
export const Issue3481Item23HintShowsTheLabelOnlyWhereItFits: Story = {
	parameters: { a11y: { test: "error" } },
	render: (args) => (
		<>
			<HintRoster
				addLabel={"Add"}
				columnWidth={56}
				onSelectRange={args.onSelectRange}
			/>
			<HintRoster
				addLabel={"Hinzufügen"}
				columnWidth={56}
				onSelectRange={args.onSelectRange}
			/>
			<HintRoster
				addLabel={"Hinzufügen"}
				columnWidth={128}
				onSelectRange={args.onSelectRange}
			/>
		</>
	),
	play: async ({ canvasElement }) => {
		const cases: [string, number, boolean][] = [
			["Add", 56, true],
			["Hinzufügen", 56, false],
			["Hinzufügen", 128, true],
		];
		for (const [addLabel, columnWidth, fits] of cases)
			for (const column of [0, 1]) {
				// the overlay hint over an entry, and the blank-cell hint
				const where = `${addLabel} at ${columnWidth}px, column ${column}`;
				const { cell, hint, plus, text, shown, middle } = await hoverHint(
					canvasElement,
					addLabel,
					columnWidth,
					column,
				);
				// the label stays the hint's text either way
				await expect(hint, where).toHaveTextContent(addLabel);
				const line = text.getBoundingClientRect();
				const hit = document.elementFromPoint(middle.x, middle.y);
				if (fits) {
					// whole, inside the border, in the middle
					await expect(line.left, where).toBeGreaterThanOrEqual(shown.left);
					await expect(line.right, where).toBeLessThanOrEqual(shown.right);
					await expect(line.top, where).toBeGreaterThanOrEqual(shown.top);
					await expect(line.bottom, where).toBeLessThanOrEqual(shown.bottom);
					await expect(
						Math.abs(centerOf(line).x - middle.x),
						where,
					).toBeLessThan(1);
					await expect(
						Math.abs(centerOf(line).y - middle.y),
						where,
					).toBeLessThan(2);
					// no "+" beside it, and nothing there for a pointer to find
					await expect(plus.getBoundingClientRect().width, where).toBeLessThan(
						0.01,
					);
					await expect(plus.contains(hit), where).toBe(false);
				} else {
					// none of the label shows: it lies above what the hint shows
					await expect(line.bottom, where).toBeLessThanOrEqual(shown.top);
					// the "+", whole and in the middle
					const glyph = plus.querySelector("svg") as SVGElement;
					const drawn = glyph.getBoundingClientRect();
					await expect(drawn.left, where).toBeGreaterThanOrEqual(shown.left);
					await expect(drawn.right, where).toBeLessThanOrEqual(shown.right);
					// it may fill the height of the overlay hint of a low row
					await expect(drawn.top, where).toBeGreaterThanOrEqual(
						shown.top - 0.1,
					);
					await expect(drawn.bottom, where).toBeLessThanOrEqual(
						shown.bottom + 0.1,
					);
					await expect(
						Math.abs(centerOf(drawn).x - middle.x),
						where,
					).toBeLessThan(1);
					await expect(
						Math.abs(centerOf(drawn).y - middle.y),
						where,
					).toBeLessThan(1);
					// it catches the pointer anywhere inside the border, for its tooltip
					const area = plus.getBoundingClientRect();
					await expect(area.top, where).toBeCloseTo(shown.top, 0);
					await expect(area.bottom, where).toBeCloseTo(shown.bottom, 0);
					await expect(plus.contains(hit), where).toBe(true);
				}
				await userEvent.unhover(cell);
			}
	},
};

/** ISSUE-3481-ITEM-23: the "+" of a label that does not fit shows the label as its tooltip on hover. */
export const Issue3481Item23PlusShowsTheLabelAsItsTooltip: Story = {
	parameters: { a11y: { test: "error" } },
	render: (args) => (
		<HintRoster
			addLabel={"Hinzufügen"}
			columnWidth={56}
			onSelectRange={args.onSelectRange}
		/>
	),
	play: async ({ canvasElement, args }) => {
		const body = within(canvasElement.ownerDocument.body);
		for (const column of [1, 0]) {
			// the blank-cell hint, and the overlay hint over an entry
			const { cell, hint, plus } = await hoverHint(
				canvasElement,
				"Hinzufügen",
				56,
				column,
			);
			await userEvent.hover(plus);
			const tooltip = await body.findByRole("tooltip");
			await expect(tooltip).toHaveTextContent("Hinzufügen");
			// the pointer can move onto the tooltip: both stay
			await userEvent.hover(tooltip);
			await expect(body.getByRole("tooltip")).toBe(tooltip);
			await expect(hint).toBeInTheDocument();
			// Escape hides the hint, and with it its tooltip
			await userEvent.keyboard("{Escape}");
			await expect(hint).not.toBeInTheDocument();
			await waitFor(() =>
				expect(body.queryByRole("tooltip")).not.toBeInTheDocument(),
			);
			await userEvent.unhover(cell);
		}
		// a press on the "+" adds to its cell, as one on the hint does (the
		// hint is gone once the press begins, so the release is on the cell)
		const { cell, plus } = await hoverHint(canvasElement, "Hinzufügen", 56, 1);
		await userEvent.setup().pointer([
			{ target: plus, keys: "[MouseLeft>]" },
			{ target: cell, keys: "[/MouseLeft]" },
		]);
		await expect(args.onSelectRange).toHaveBeenCalledTimes(1);
		await expect(args.onSelectRange).toHaveBeenCalledWith(
			expect.objectContaining({ rowKey: "a", columnKeys: ["h2"] }),
		);
	},
};

/** one name per palette: two regions of one name are one landmark twice */
const TOUCH_LABELS = ["Ward D roster", "Ward D roster, dark"];

/** stable selectors for the slots the play function measures */
const TOUCH_CLASSES = {
	cell: "touch-cell",
	touchAddHint: "touch-add-hint",
	addChip: "touch-add-chip",
};

/**
 * [ISSUE-3481-ITEM-25] Alice takes entries: her second day holds someone
 * else's entry and takes one more, the rest are free. Eva's row takes none.
 */
const TOUCH_ROWS: MatrixRow<TileCell>[] = [
	{
		key: "a",
		label: "Alice Weber",
		cells: {
			[ITEM_23_COLUMNS[1].key]: { items: [{ ...EARLY, dimmed: true }] },
		},
	},
	{ key: "e", label: "Eva Sommer", selectable: false, cells: {} },
];

const acceptFreeOrDimmed = (cell: TileCell | undefined) =>
	!cell || cell.items.every((item) => !!item.dimmed);

const renderTouchCell = (cell: TileCell | undefined) => (
	<MatrixCellTile items={cell?.items ?? []} />
);

const TouchRoster = (props: {
	label: string;
	onSelectRange?: (selection: MatrixRangeSelection) => void;
}) => (
	<MatrixGrid<TileCell>
		columns={ITEM_23_COLUMNS}
		rows={TOUCH_ROWS}
		label={props.label}
		corner={"Ward D"}
		classes={TOUCH_CLASSES}
		selectable
		addLabel={"Add"}
		isCellSelectable={acceptFreeOrDimmed}
		onSelectRange={props.onSelectRange}
		renderRowHeader={renderTileRowHeader}
		renderCell={renderTouchCell}
	/>
);

/**
 * ISSUE-3481-ITEM-25: on a touch device a free cell that accepts an entry
 * shows a "+" at rest, as the aggregate row does on its empty days, with 3:1
 * on every column tint in the light and the dark palette; a press on it
 * reaches the cell.
 */
export const Issue3481Item25FreeCellsShowAPlusOnTouch: Story = {
	parameters: { a11y: { test: "error" } },
	beforeEach: stubTouchOnly,
	render: (args) => (
		<>
			{ITEM_23_THEMES.map((theme, index) => (
				<ThemeProvider key={index} theme={theme}>
					{/* the theme's text color, as an app's CssBaseline sets it on
					the body: axe checks the dark palette too */}
					<Box data-palette={index} sx={{ mb: 2, color: "text.primary" }}>
						<TouchRoster
							label={TOUCH_LABELS[index]}
							onSelectRange={args.onSelectRange}
						/>
					</Box>
				</ThemeProvider>
			))}
		</>
	),
	play: async ({ canvasElement }) => {
		const palettes = Array.from(
			canvasElement.querySelectorAll<HTMLElement>("[data-palette]"),
		);
		await expect(palettes).toHaveLength(ITEM_23_THEMES.length);
		for (const [index, palette] of palettes.entries()) {
			const scroller = within(palette).getByRole("region", {
				name: TOUCH_LABELS[index],
			});
			const cells = Array.from(
				palette.querySelectorAll<HTMLElement>(`.${TOUCH_CLASSES.cell}`),
			);
			await expect(cells).toHaveLength(
				TOUCH_ROWS.length * ITEM_23_COLUMNS.length,
			);
			// touch mode is on: the occupied cell's chip shows at rest
			const chip = palette.querySelector(`.${TOUCH_CLASSES.addChip}`);
			if (!chip) throw new Error(`palette ${index} has no add chip`);
			await expect(getComputedStyle(chip).opacity).toBe("1");
			for (const [cellIndex, cell] of cells.entries()) {
				const row = TOUCH_ROWS[Math.floor(cellIndex / ITEM_23_COLUMNS.length)];
				const column = ITEM_23_COLUMNS[cellIndex % ITEM_23_COLUMNS.length];
				const what = `${row.label}, ${column.key} in palette ${index}`;
				const plus = cell.querySelector<HTMLElement>(
					`.${TOUCH_CLASSES.touchAddHint}`,
				);
				// Eva's row takes nothing; Alice's busy day has the chip
				if (row.selectable === false || column === ITEM_23_COLUMNS[1]) {
					await expect(plus, what).toBeNull();
					continue;
				}
				if (!plus) throw new Error(`${what} shows no "+"`);
				const style = getComputedStyle(plus);
				await expect(style.opacity, what).toBe("1");
				await expect(plus, what).toBeVisible();
				// in the middle of the cell, as the aggregate row's "+" is
				const cellBox = cell.getBoundingClientRect();
				const plusBox = plus.getBoundingClientRect();
				const middle = {
					x: cellBox.left + cellBox.width / 2,
					y: cellBox.top + cellBox.height / 2,
				};
				await expect(
					Math.abs(plusBox.left + plusBox.width / 2 - middle.x),
					what,
				).toBeLessThanOrEqual(1);
				await expect(
					Math.abs(plusBox.top + plusBox.height / 2 - middle.y),
					what,
				).toBeLessThanOrEqual(1);
				// the only sign that the cell takes an entry: WCAG 1.4.11 asks
				// for 3:1
				const cellBackground = over(
					parseColor(getComputedStyle(cell).backgroundColor),
					backgroundOf(scroller),
				);
				await expect(
					contrast(parseColor(style.color), cellBackground),
					what,
				).toBeGreaterThanOrEqual(3);
				// a press on the "+" is the cell's
				const hit = document.elementFromPoint(middle.x, middle.y);
				await expect(hit && cell.contains(hit), what).toBe(true);
				await expect(hit && plus.contains(hit), what).toBe(false);
			}
		}
	},
};

/** ISSUE-3481-ITEM-26: a third entry in a cell disappears without a trace. */
const NIGHT: MatrixTileItem = {
	key: "night",
	label: "N",
	backgroundColor: "#4527a0",
	textColor: "#ffffff",
	tooltip: "Night shift",
};

const ON_CALL: MatrixTileItem = {
	key: "onCall",
	label: "RD",
	backgroundColor: "#ef6c00",
	textColor: "#000000",
	tooltip: "On call",
	highlighted: true,
};

const LEFT_OUT_ROWS: MatrixRow<TileCell>[] = [
	{
		key: "a",
		label: "Alice Weber",
		cells: {
			t2: { items: [EARLY, LATE, NIGHT] },
			t3: { items: [EARLY, LATE, NIGHT], column: true },
			t4: { items: [EARLY, LATE, NIGHT, ON_CALL], diagonal: true },
		},
	},
];

export const Issue3481Item26LeftOutEntriesAreMarked: Story = {
	parameters: { a11y: { test: "error" } },
	render: (args) => (
		<TileRoster
			onSelectRange={args.onSelectRange}
			onItemClick={args.onItemClick}
			rows={LEFT_OUT_ROWS}
		/>
	),
	play: async ({ canvasElement }) => {
		const markerIn = (column: number, count: string) => {
			const cell = tileCell(canvasElement, 0, column);
			const marker = within(cell).getByText(count).parentElement;
			if (!marker) throw new Error(`no marker in column ${column}`);
			return { cell, marker };
		};
		const inside = (inner: DOMRect, outer: DOMRect) =>
			inner.left >= outer.left &&
			inner.right <= outer.right &&
			inner.top >= outer.top &&
			inner.bottom <= outer.bottom;
		const overlaps = (a: DOMRect, b: DOMRect) =>
			a.left < b.right &&
			b.left < a.right &&
			a.top < b.bottom &&
			b.top < a.bottom;
		const fills = [EARLY, LATE].map((entry) =>
			parseColor(
				`rgb(${[1, 3, 5]
					.map((at) => parseInt(entry.backgroundColor.slice(at, at + 2), 16))
					.join(", ")})`,
			),
		);
		for (const [column, count, name] of [
			[1, "+1", "split"],
			[2, "+1", "stacked"],
			[3, "+2", "diagonal"],
		] as const) {
			const { cell, marker } = markerIn(column, count);
			const box = marker.getBoundingClientRect();
			await expect(box.width, name).toBeGreaterThan(0);
			// within its cell, and on none of the labels the cell draws
			await expect(inside(box, cell.getBoundingClientRect()), name).toBe(true);
			for (const label of ["F", "S"]) {
				const drawn = within(cell).getByText(label).getBoundingClientRect();
				await expect(overlaps(box, drawn), `${name}: ${label}`).toBe(false);
			}
			// its count readable on it, and the marker apart from any fill it
			// lies on: its border or its body (WCAG 1.4.3, 1.4.11)
			const style = getComputedStyle(marker);
			const body = parseColor(style.backgroundColor);
			const border = parseColor(style.borderTopColor);
			await expect(
				contrast(parseColor(style.color), body),
				name,
			).toBeGreaterThanOrEqual(4.5);
			for (const fill of fills)
				await expect(
					Math.max(contrast(border, fill), contrast(body, fill)),
					name,
				).toBeGreaterThanOrEqual(3);
		}
		// the highlighted entry is one of those left out: the marker is ringed
		await expect(getComputedStyle(markerIn(3, "+2").marker).boxShadow).not.toBe(
			"none",
		);
		await expect(getComputedStyle(markerIn(1, "+1").marker).boxShadow).toBe(
			"none",
		);
		// and pointing at it shows what it stands for
		await userEvent.hover(markerIn(3, "+2").marker);
		const tooltip = await within(document.body).findByRole("tooltip");
		await expect(within(tooltip).getByText("RD")).toBeInTheDocument();
		await expect(within(tooltip).getByText("On call")).toBeInTheDocument();
	},
};

/** ISSUE-3481-ITEM-30: a corner adornment, or the "+N" marker, lies on the label of a small entry. */
const CORNER_ICON = <PanTool sx={{ fontSize: 12 }} />;

const ITEM_30_ROWS: MatrixRow<TileCell>[] = [
	{
		key: "a",
		label: "Alice Weber",
		cells: {
			// a split pair, each entry with a bottom corner
			t2: {
				items: [
					{ ...EARLY, corners: { bottomRight: CORNER_ICON } },
					{ ...LATE, corners: { bottomLeft: CORNER_ICON } },
				],
			},
			// a stacked pair whose entries point somewhere, beside their labels
			t3: {
				items: [
					{
						...EARLY,
						secondaryLabel: "ICU",
						corners: { bottomRight: CORNER_ICON },
					},
					{ ...LATE, secondaryLabel: "OP", corners: { topLeft: CORNER_ICON } },
				],
				column: true,
			},
			// a split pair whose entries point somewhere, below their labels
			t4: {
				items: [
					{
						...EARLY,
						secondaryLabel: "ICU",
						corners: { topLeft: CORNER_ICON, bottomRight: CORNER_ICON },
					},
					{
						...LATE,
						secondaryLabel: "OP",
						corners: { topRight: CORNER_ICON, bottomLeft: CORNER_ICON },
					},
				],
			},
			// three-letter codes under the "+N" marker, stacked and split
			t5: {
				items: [{ ...EARLY, label: "ICU" }, { ...LATE, label: "OPS" }, NIGHT],
				column: true,
			},
			t6: {
				items: [{ ...EARLY, label: "ICU" }, { ...LATE, label: "OPS" }, NIGHT],
			},
		},
	},
];

/**
 * The parts an entry lays out and draws, as drawn (scaled and moved): the
 * label, the arrow and the secondary label, not the visually hidden words.
 * Their boxes, not those of their text: a text's box is as high as the
 * font's ascent and descent, more than the line its letters are drawn in.
 */
const drawnParts = (entry: HTMLElement) =>
	Array.from(entry.firstElementChild?.children ?? [])
		.filter((part) => getComputedStyle(part).clipPath === "none")
		.map((part) => ({
			name: part.textContent || part.tagName,
			box: part.getBoundingClientRect(),
		}));

/** a and b share more than half a pixel each way */
const intersect = (a: DOMRect, b: DOMRect) =>
	Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 &&
	Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5;

const CORNER_SELECTOR = [
	matrixClasses.cornerTopLeft,
	matrixClasses.cornerTopRight,
	matrixClasses.cornerBottomLeft,
	matrixClasses.cornerBottomRight,
]
	.map((name) => `.${name}`)
	.join(", ");

export const Issue3481Item30LabelsKeepClearOfTheCorners: Story = {
	parameters: { a11y: { test: "error" } },
	render: (args) => (
		<TileRoster onItemClick={args.onItemClick} rows={ITEM_30_ROWS} readOnly />
	),
	play: async ({ canvasElement }) => {
		for (const column of [1, 2, 3, 4, 5]) {
			const cell = tileCell(canvasElement, 0, column);
			const entries = Array.from(
				cell.querySelectorAll<HTMLElement>("[role=button]"),
			);
			await expect(entries, `t${column + 1}`).toHaveLength(2);
			const marker = within(cell).queryByText(/^\+\d+$/)?.parentElement;
			const obstacles = [
				...Array.from(cell.querySelectorAll<HTMLElement>(CORNER_SELECTOR)),
				...(marker ? [marker] : []),
			];
			await expect(obstacles.length, `t${column + 1}`).toBeGreaterThan(0);
			for (const entry of entries) {
				// the label, the arrow and the secondary label: on no corner and
				// not under the marker ...
				const parts = drawnParts(entry);
				await expect(parts.length).toBeGreaterThan(0);
				for (const { name, box } of parts)
					for (const obstacle of obstacles)
						await expect(
							intersect(box, obstacle.getBoundingClientRect()),
							`t${column + 1} "${name}" and ${obstacle.className}`,
						).toBe(false);
				// ... and still inside their entry
				await expect(textOutside(entry), `t${column + 1}`).toEqual([]);
			}
		}
		// where the label is clear of the corners anyway, it keeps its size and
		// its place, in the middle of its entry
		for (const entry of entriesIn(canvasElement, [1])) {
			await expect(drawnScale(entry)).toBe(1);
			const label = within(entry)
				.getByText(/^[FS]$/)
				.getBoundingClientRect();
			const box = entry.getBoundingClientRect();
			await expect(
				Math.abs(label.left + label.width / 2 - (box.left + box.width / 2)),
			).toBeLessThan(0.5);
			await expect(
				Math.abs(label.top + label.height / 2 - (box.top + box.height / 2)),
			).toBeLessThan(0.5);
		}
	},
};

export const Issue3473Item16HiddenNamesStayInside: Story = {
	globals: { viewport: { value: "mobile1", isRotated: false } },
	parameters: {
		layout: "fullscreen",
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3473-ITEM-16: at 320px in a right-to-left part of a left-to-right page, the visually hidden names of the add chips and of the markers of left-out entries lie inside the box they are placed in (the nearest positioned ancestor), so they never make the page scroll sideways. With MUI's visually hidden style, their -1px margin put them 1px past the top and start edges of their container wherever they began the container.",
			},
		},
	},
	render: (args) => (
		<Box dir={"rtl"}>
			<TileRoster
				onSelectRange={args.onSelectRange}
				onItemClick={args.onItemClick}
				rows={LEFT_OUT_ROWS}
			/>
		</Box>
	),
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const chipNames = canvas.getAllByText(/^Add, /);
		const markerNames = canvas.getAllByText(/ more: /);
		await expect(chipNames.length).toBeGreaterThan(0);
		await expect(markerNames.length).toBeGreaterThan(0);
		for (const name of [...chipNames, ...markerNames])
			await expect(edgesPast(name), name.textContent ?? "").toEqual([]);
		await expect(pageScrollsSideways()).toBe(false);
	},
};

// ---- ISSUE-3480-ITEM-22: today and the accent day are marked by more than color

/** a week: a weekend day at each end, today on the Tuesday, the accent day on the Thursday */
const ITEM_22_COLUMNS = buildDateColumns({
	from: "2026-02-08",
	to: "2026-02-14",
	locale: "en-GB",
	today: "2026-02-10",
	accent: "2026-02-12",
});

const ITEM_22_ROWS = PLAIN_ROWS.slice(0, 2);

const ITEM_22_THEMES = [
	createTheme(),
	DARK_THEME,
	// a light warning color, whose bar has to be darkened to stand out
	createTheme({ palette: { warning: { main: "#FFCF00" } } }),
];

/**
 * The bars a column header draws along its top and bottom edges: borders of
 * its pseudo elements, which forced-colors mode keeps (it drops box shadows
 * and background images)
 */
const barsOf = (header: HTMLElement) =>
	(["::before", "::after"] as const).flatMap((pseudo) => {
		const style = getComputedStyle(header, pseudo);
		if (style.content === "none") return [];
		return (["top", "bottom"] as const)
			.map((edge) => {
				const side = edge === "top" ? "Top" : "Bottom";
				return {
					edge,
					style: style[`border${side}Style`],
					width: Number.parseFloat(style[`border${side}Width`]),
					color: style[`border${side}Color`],
					// along the whole edge of the header, inside its divider lines
					along:
						style[edge] === "0px" &&
						Math.abs(Number.parseFloat(style.width) - header.clientWidth) < 1,
				};
			})
			.filter((bar) => bar.style !== "none" && bar.width > 0);
	});

/** ISSUE-3480-ITEM-22: today's header differs from the other days by its tint and label color alone, and forced-colors mode drops the accent day's underline (a box shadow). */
export const Issue3480Item22TodayIsMarkedByMoreThanColor: Story = {
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3480-ITEM-22: today's column header has a bar on its top edge, the accent day's header a bar on its bottom edge, each with 3:1 on its header, so neither is told apart by color alone (WCAG 1.4.1), and not from each other either. The bars are borders, which forced-colors mode keeps in a system color, where it drops the tints and box shadows. Weekends and the other days have no bar.",
			},
		},
	},
	render: () => (
		<>
			{ITEM_22_THEMES.map((theme, index) => (
				<ThemeProvider key={index} theme={theme}>
					{/* a section in the theme's own colors, as a page draws it */}
					<Box
						data-palette={index}
						sx={{ mb: 2, color: "text.primary", bgcolor: "background.default" }}
					>
						<MatrixGrid<PlainCell>
							columns={ITEM_22_COLUMNS}
							rows={ITEM_22_ROWS}
							label={`Week roster ${index + 1}`}
							corner={"Ward B"}
							classes={PLAIN_CLASSES}
							renderRowHeader={renderPlainRowHeader}
							renderCell={renderPlainCell}
						/>
					</Box>
				</ThemeProvider>
			))}
		</>
	),
	play: async ({ canvasElement }) => {
		const palettes = Array.from(
			canvasElement.querySelectorAll<HTMLElement>("[data-palette]"),
		);
		await expect(palettes).toHaveLength(ITEM_22_THEMES.length);
		for (const palette of palettes) {
			const headers = plainSlot(palette, "columnHeader");
			await expect(headers).toHaveLength(ITEM_22_COLUMNS.length);
			const [today, accent] = [
				matrixClasses.columnCurrent,
				matrixClasses.columnAccent,
			].map((variant) => {
				const header = headers.find((candidate) =>
					candidate.classList.contains(variant),
				);
				if (!header) throw new Error(`no ${variant} column header`);
				return header;
			});
			const where = `palette ${palette.dataset.palette}`;
			for (const [header, edge] of [
				[today, "top"],
				[accent, "bottom"],
			] as const) {
				const bars = barsOf(header);
				await expect(
					bars.map((bar) => `${bar.edge} ${bar.style}`),
					`${where}: ${header.className}`,
				).toEqual([`${edge} solid`]);
				await expect(bars[0].width).toBeGreaterThanOrEqual(2);
				await expect(bars[0].along, `${where}: ${edge} bar`).toBe(true);
				// WCAG 1.4.11: 3:1 on the header's tint
				await expect(
					contrast(parseColor(bars[0].color), backgroundOf(header)),
					`${where}: ${edge} bar`,
				).toBeGreaterThanOrEqual(3);
			}
			for (const header of headers.filter(
				(candidate) => candidate !== today && candidate !== accent,
			))
				await expect(barsOf(header), `${where}: ${header.textContent}`).toEqual(
					[],
				);
		}
	},
};

// ---- Paging -----------------------------------------------------------------

/** a month view: today lies in February, March has no today */
const ITEM_3_MONTHS = [
	{
		name: "February 2026",
		columns: buildDateColumns({
			from: "2026-02-01",
			to: "2026-02-28",
			locale: "en-GB",
			today: "2026-02-10",
		}),
	},
	{
		name: "March 2026",
		columns: buildDateColumns({
			from: "2026-03-01",
			to: "2026-03-31",
			locale: "en-GB",
			today: "2026-02-10",
		}),
	},
];

/** the roster with a month stepper above it, as a month view pages */
const MonthRoster = () => {
	const [month, setMonth] = React.useState(0);
	const previous = useCallback(() => {
		setMonth((prev) => Math.max(0, prev - 1));
	}, []);
	const next = useCallback(() => {
		setMonth((prev) => Math.min(ITEM_3_MONTHS.length - 1, prev + 1));
	}, []);
	return (
		<>
			<Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1 }}>
				<Button onClick={previous}>Previous month</Button>
				<Typography>{ITEM_3_MONTHS[month].name}</Typography>
				<Button onClick={next}>Next month</Button>
			</Box>
			<PlainRoster columns={ITEM_3_MONTHS[month].columns} />
		</>
	);
};

/**
 * ISSUE-3480-ITEM-3: a month view opens at today, the user pages to a month
 * without today, scrolls it and pages back: the month with today opens at
 * today again, not where the other month was left.
 */
export const Issue3480Item3PagingBackOpensAtToday: Story = {
	parameters: { a11y: { test: "error" } },
	render: () => <MonthRoster />,
	play: async ({ canvas, canvasElement }) => {
		const scroller = plainScroller(canvasElement);
		// February opens at today with the day before it in view: of the nine
		// days before the 10th, eight are scrolled past
		const atToday = scroller.scrollLeft;
		await expect(atToday).toBe(8 * 56);
		await userEvent.click(canvas.getByRole("button", { name: "Next month" }));
		await expect(canvas.getByText("March 2026")).toBeInTheDocument();
		// the user scrolls around in March: two columns back from where
		// February's today was
		const elsewhere = atToday - 2 * 56;
		scroller.scrollLeft = elsewhere;
		await expect(scroller.scrollLeft).toBe(elsewhere);
		await userEvent.click(
			canvas.getByRole("button", { name: "Previous month" }),
		);
		await expect(canvas.getByText("February 2026")).toBeInTheDocument();
		await expect(scroller.scrollLeft).toBe(atToday);
	},
};

// ---- Hidden containers ------------------------------------------------------

/** the roster in a container that is hidden until a button shows it */
const HiddenThenShown = (props: PlainRosterProps) => {
	const [shown, setShown] = React.useState(false);
	const show = useCallback(() => setShown(true), []);
	return (
		<>
			<Button onClick={show}>{"Show roster"}</Button>
			<div hidden={!shown}>
				<PlainRoster {...props} />
			</div>
		</>
	);
};

/**
 * ISSUE-3480-ITEM-4: a grid mounted in a hidden container (a tab panel that
 * stays mounted, a layout hidden at a breakpoint) opens at today once it is
 * shown, as it does when it mounts visible.
 */
export const Issue3480Item4ScrollsToTodayWhenShown: Story = {
	parameters: { a11y: { test: "error" } },
	render: (args) => (
		<HiddenThenShown onExtraCellClick={args.onExtraCellClick} />
	),
	play: async ({ canvas, canvasElement }) => {
		await userEvent.click(canvas.getByRole("button", { name: "Show roster" }));
		const scroller = plainScroller(canvasElement);
		// as when the grid mounts visible: today, the 41st of the 90 days, with
		// the day before it in view, so 39 days are scrolled past
		await waitFor(() => expect(scroller.scrollLeft).toBe(39 * 56));
	},
};
