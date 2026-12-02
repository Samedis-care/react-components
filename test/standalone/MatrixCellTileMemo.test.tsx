import { afterEach, describe, expect, it, vi } from "vitest";
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createTheme, Theme, ThemeProvider } from "@mui/material";
import MatrixCellTile from "../../src/standalone/Matrix/MatrixCellTile";
import type {
	MatrixCellTileClassKey,
	MatrixCellTileProps,
} from "../../src/standalone/Matrix/MatrixCellTileContext";
import type { MatrixTileItem } from "../../src/standalone/Matrix/types";

/**
 * MatrixCellTile with items an app maps fresh on every render, as a
 * renderCell does: an entry whose fields did not change is not drawn again,
 * and onItemClick and renderItem still get the objects passed last.
 */

afterEach(() => {
	cleanup();
});

/** The tile's parts that are counted, by the classes passed to the tile */
const COUNTED = {
	root: "t-root",
	item: "t-item",
	diagonal: "t-diagonal",
	corner: "t-corner",
	overflow: "t-overflow",
} as const satisfies Partial<Record<MatrixCellTileClassKey, string>>;
type CountedPart = keyof typeof COUNTED;

/**
 * A theme that records which parts of the tile render: each part's styled
 * slot calls the theme's style overrides with its own props (and its class
 * from `classes`) whenever it renders.
 */
const countingTheme = () => {
	const renders: CountedPart[] = [];
	const count = (part: CountedPart) => (props: unknown) => {
		const { className } = props as { className?: string };
		if (className?.split(" ").includes(COUNTED[part])) renders.push(part);
		return {};
	};
	const theme = createTheme({
		components: {
			CcMatrixCellTile: {
				styleOverrides: {
					root: count("root"),
					item: count("item"),
					diagonal: count("diagonal"),
					corner: count("corner"),
					overflow: count("overflow"),
				},
			},
		},
	});
	return { theme, renders };
};

/** A record of the app's, which it fetches again (as a new object) at times */
interface Shift {
	id: string;
	code: string;
	color: string;
	note?: string;
}

/** The app's item: a MatrixTileItem with the record it stands for */
interface ShiftItem extends MatrixTileItem {
	shift: Shift;
}

const SHIFTS: Shift[] = [
	{ id: "a", code: "F", color: "#2e7d32", note: "1" },
	{ id: "b", code: "S", color: "#1565c0", note: "2" },
	{ id: "c", code: "N", color: "#6a1b9a" },
];

/** Maps a record to a new item, as an app's renderCell does every time */
const toItem = (shift: Shift): ShiftItem => ({
	key: shift.id,
	label: shift.code,
	backgroundColor: shift.color,
	tooltip: `${shift.code} shift`,
	corners: shift.note ? { topRight: shift.note } : {},
	shift,
});

const renderTile = (
	props: MatrixCellTileProps<ShiftItem>,
	theme: Theme = createTheme(),
) => {
	const ui = (next: MatrixCellTileProps<ShiftItem>) => (
		<ThemeProvider theme={theme}>
			<MatrixCellTile classes={COUNTED} {...next} />
		</ThemeProvider>
	);
	const result = render(ui(props));
	return {
		container: result.container,
		rerender: (next: MatrixCellTileProps<ShiftItem>) => {
			result.rerender(ui(next));
		},
	};
};

/** The clickable entry that draws this label (its name also has its corners) */
const entry = (label: string) => {
	const button = screen
		.getByText(label)
		.closest<HTMLElement>("[role='button']");
	if (!button) throw new Error(`no clickable entry ${label}`);
	return button;
};

const onItemClick = vi.fn<(item: ShiftItem) => void>();

afterEach(() => {
	onItemClick.mockReset();
});

describe("MatrixCellTile, with items mapped fresh on every render", () => {
	it("[ISSUE-3481-ITEM-28] does not draw entries again whose fields did not change", () => {
		const { theme, renders } = countingTheme();
		const tile = renderTile(
			{ items: SHIFTS.slice(0, 2).map(toItem), onItemClick },
			theme,
		);
		// the theme sees the entries and their corners render
		expect(renders).toEqual(expect.arrayContaining(["item", "corner"]));
		renders.length = 0;
		tile.rerender({ items: SHIFTS.slice(0, 2).map(toItem), onItemClick });
		// the tile itself rendered, none of its entries
		expect(renders).toEqual(["root"]);
	});

	it("[ISSUE-3481-ITEM-28] draws only the entry that changed, and not its unchanged corners", () => {
		const { theme, renders } = countingTheme();
		const tile = renderTile(
			{ items: SHIFTS.slice(0, 2).map(toItem), onItemClick },
			theme,
		);
		renders.length = 0;
		tile.rerender({
			items: [SHIFTS[0], { ...SHIFTS[1], code: "SL" }].map(toItem),
			onItemClick,
		});
		expect(renders).toEqual(["root", "item"]);
		expect(entry("SL")).toBeInTheDocument();
	});

	it("[ISSUE-3481-ITEM-28] does not draw a diagonal pair again whose entries did not change", () => {
		const { theme, renders } = countingTheme();
		const props = { pairLayout: "diagonal" as const, onItemClick };
		const tile = renderTile(
			{ items: [SHIFTS[2], SHIFTS[0]].map(toItem), ...props },
			theme,
		);
		expect(renders).toContain("diagonal");
		renders.length = 0;
		tile.rerender({ items: [SHIFTS[2], SHIFTS[0]].map(toItem), ...props });
		expect(renders).toEqual(["root"]);
		tile.rerender({
			items: [SHIFTS[2], { ...SHIFTS[0], color: "#ffeb3b" }].map(toItem),
			...props,
		});
		expect(renders).toEqual(["root", "root", "diagonal"]);
	});

	it('[ISSUE-3481-ITEM-28] does not draw the "+N" marker again whose entries did not change', () => {
		const { theme, renders } = countingTheme();
		const extra: Shift = { id: "d", code: "RD", color: "#ef6c00" };
		const tile = renderTile(
			{ items: [...SHIFTS, extra].map(toItem), onItemClick },
			theme,
		);
		expect(renders).toContain("overflow");
		renders.length = 0;
		tile.rerender({ items: [...SHIFTS, extra].map(toItem), onItemClick });
		expect(renders).toEqual(["root"]);
		tile.rerender({
			items: [...SHIFTS, { ...extra, code: "RX" }].map(toItem),
			onItemClick,
		});
		expect(renders).toEqual(["root", "root", "overflow"]);
	});

	it("[ISSUE-3481-ITEM-28] hands onItemClick and renderItem the items passed last, with the app's current records", () => {
		const renderItem = vi.fn((_item: ShiftItem, node: React.ReactNode) => node);
		const tile = renderTile({
			items: SHIFTS.slice(0, 2).map(toItem),
			onItemClick,
			renderItem,
		});
		// the app fetched its records again: new objects, the same fields
		const next = SHIFTS.slice(0, 2).map((shift) => toItem({ ...shift }));
		renderItem.mockClear();
		tile.rerender({ items: next, onItemClick, renderItem });
		expect(renderItem).toHaveBeenCalledTimes(2);
		expect(renderItem.mock.calls[0][0]).toBe(next[0]);
		expect(renderItem.mock.calls[1][0]).toBe(next[1]);

		fireEvent.click(entry("S"));
		fireEvent.keyDown(entry("F"), { key: "Enter" });
		expect(onItemClick).toHaveBeenCalledTimes(2);
		expect(onItemClick.mock.calls[0][0]).toBe(next[1]);
		expect(onItemClick.mock.calls[1][0]).toBe(next[0]);
	});

	it("[ISSUE-3481-ITEM-28] hands onItemClick the first item passed last in the diagonal layout", () => {
		const props = { pairLayout: "diagonal" as const, onItemClick };
		const tile = renderTile({
			items: SHIFTS.slice(0, 2).map(toItem),
			...props,
		});
		const next = SHIFTS.slice(0, 2).map((shift) => toItem({ ...shift }));
		tile.rerender({ items: next, ...props });
		fireEvent.click(screen.getByRole("button"));
		expect(onItemClick).toHaveBeenCalledTimes(1);
		expect(onItemClick.mock.calls[0][0]).toBe(next[0]);
	});

	it("[ISSUE-3481-ITEM-28] hands onItemClick the clicked entry's item after the entries swapped places", () => {
		const tile = renderTile({
			items: SHIFTS.slice(0, 2).map(toItem),
			onItemClick,
		});
		const next = [SHIFTS[1], SHIFTS[0]].map((shift) => toItem({ ...shift }));
		tile.rerender({ items: next, onItemClick });
		fireEvent.click(entry("S"));
		fireEvent.click(entry("F"));
		expect(onItemClick).toHaveBeenCalledTimes(2);
		expect(onItemClick.mock.calls[0][0]).toBe(next[0]);
		expect(onItemClick.mock.calls[1][0]).toBe(next[1]);
	});
});

describe("MatrixCellTile, updated after mount", () => {
	const full: ShiftItem = {
		key: "a",
		label: "F",
		secondaryLabel: "OR",
		flow: "vertical",
		backgroundColor: "#2e7d32",
		textColor: "#ffffff",
		dimmed: false,
		highlighted: false,
		corners: { topLeft: "1", bottomLeft: "2" },
		tooltip: "Early shift",
		shift: SHIFTS[0],
	};
	const other: ShiftItem = {
		...full,
		key: "b",
		label: "S",
		backgroundColor: "#1565c0",
		corners: { bottomLeft: "3" },
		tooltip: "Late shift",
		shift: SHIFTS[1],
	};
	// a new value for every field of MatrixTileItem
	const changes: Record<keyof MatrixTileItem, Partial<MatrixTileItem>> = {
		key: { key: "z" },
		label: { label: "G" },
		secondaryLabel: { secondaryLabel: "ICU" },
		flow: { flow: "horizontal" },
		backgroundColor: { backgroundColor: "#ffeb3b" },
		textColor: { textColor: "#000000" },
		dimmed: { dimmed: true },
		highlighted: { highlighted: true },
		corners: { corners: { topLeft: "1", bottomLeft: "4" } },
		tooltip: { tooltip: "Early shift, swapped" },
	};

	/** The tile's markup when mounted with these props, for comparison */
	const mounted = (props: MatrixCellTileProps<ShiftItem>) => {
		const { container } = renderTile(props);
		const html = container.innerHTML;
		cleanup();
		return html;
	};

	it.each(Object.entries(changes))(
		"[ISSUE-3481-ITEM-28] draws an entry's new %s",
		(_field, change) => {
			const before = { items: [full, other], onItemClick };
			const after = { items: [{ ...full, ...change }, other], onItemClick };
			const expected = mounted(after);
			const tile = renderTile(before);
			tile.rerender(after);
			expect(tile.container.innerHTML).toBe(expected);
		},
	);

	it.each(Object.entries(changes))(
		"[ISSUE-3481-ITEM-28] draws a diagonal pair's new %s, of either entry",
		(_field, change) => {
			for (const index of [0, 1]) {
				const items = [full, other];
				const before = { items, pairLayout: "diagonal" as const, onItemClick };
				const after = {
					...before,
					items: items.map((item, i) =>
						i === index ? { ...item, ...change } : item,
					),
				};
				const expected = mounted(after);
				const tile = renderTile(before);
				tile.rerender(after);
				expect(tile.container.innerHTML, `entry ${index}`).toBe(expected);
				cleanup();
			}
		},
	);

	it("[ISSUE-3481-ITEM-28] draws the entries stacked when splitDirection changes", () => {
		const before = { items: [full, other], onItemClick };
		const after = { ...before, splitDirection: "column" as const };
		const expected = mounted(after);
		const tile = renderTile(before);
		tile.rerender(after);
		expect(tile.container.innerHTML).toBe(expected);
	});
});
