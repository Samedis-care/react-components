import React, { useState } from "react";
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
import TreeView from "../../src/standalone/Tree/TreeView";
import TreeViewCheckboxSelectionRenderer from "../../src/standalone/Tree/TreeViewCheckboxSelectionRenderer";
import {
	configureErrorReporting,
	getErrorReportingConfig,
} from "../../src/framework/ErrorReporting";
import type {
	TreeData,
	TreeDataFlat,
	TreeViewDispatch,
	TreeViewRenderer,
	TreeViewRendererProps,
} from "../../src/standalone/Tree/TreeView";

// react-window List uses ResizeObserver — must be a real class constructor
beforeAll(() => {
	class ResizeObserverStub {
		private readonly callback: ResizeObserverCallback;
		constructor(callback: ResizeObserverCallback) {
			this.callback = callback;
		}
		observe(target: Element) {
			// react-window measures its viewport through the observer, and jsdom reports
			// zero for everything — without a size it virtualizes all but the first few
			// rows out of the DOM. Row elements are measured by a second observer that
			// reads different fields, so only report for the list itself.
			if (target.hasAttribute("data-react-window-index")) return;
			this.callback(
				[
					{
						target,
						contentRect: { height: 1000, width: 500 },
					} as unknown as ResizeObserverEntry,
				],
				this,
			);
		}
		unobserve = vi.fn();
		disconnect = vi.fn();
	}
	globalThis.ResizeObserver = ResizeObserverStub;
});

// ─── Sample data ──────────────────────────────────────────────────────────────

const SIMPLE_TREE: TreeData = {
	id: "root",
	label: "Root",
	icon: null,
	hasChildren: true,
	expanded: true,
	children: [
		{
			id: "child-1",
			label: "Child 1",
			icon: null,
			hasChildren: false,
			expanded: false,
		},
		{
			id: "child-2",
			label: "Child 2",
			icon: null,
			hasChildren: true,
			expanded: true,
			children: [
				{
					id: "grandchild-1",
					label: "Grandchild 1",
					icon: null,
					hasChildren: false,
					expanded: false,
				},
			],
		},
	],
};

const COLLAPSED_TREE: TreeData = {
	id: "root",
	label: "Root",
	icon: null,
	hasChildren: true,
	expanded: false,
	children: [
		{
			id: "child-1",
			label: "Child 1",
			icon: null,
			hasChildren: false,
			expanded: false,
		},
	],
};

const FLAT_DATA: TreeDataFlat[] = [
	{
		id: "root",
		label: "Root",
		icon: null,
		hasChildren: true,
		expanded: true,
		parentId: null,
	},
	{
		id: "a",
		label: "Node A",
		icon: null,
		hasChildren: false,
		expanded: false,
		parentId: "root",
	},
	{
		id: "b",
		label: "Node B",
		icon: null,
		hasChildren: false,
		expanded: false,
		parentId: "root",
	},
];

/**
 * Two roots, the first one with a nested child, the second one lazy (children not
 * loaded yet). Roots are deliberately not adjacent in input order, so that a build
 * that reparents entries shows up.
 */
const FOREST_FLAT: TreeDataFlat[] = [
	{
		id: "root-a",
		label: "Root A",
		icon: null,
		hasChildren: true,
		expanded: true,
		parentId: null,
	},
	{
		id: "a-1",
		label: "A 1",
		icon: null,
		hasChildren: false,
		expanded: false,
		parentId: "root-a",
	},
	{
		id: "a-2",
		label: "A 2",
		icon: null,
		hasChildren: true,
		expanded: true,
		parentId: "root-a",
	},
	{
		id: "a-2-1",
		label: "A 2 1",
		icon: null,
		hasChildren: false,
		expanded: false,
		parentId: "a-2",
	},
	{
		id: "root-b",
		label: "Root B",
		icon: null,
		hasChildren: true,
		expanded: false,
		parentId: null,
	},
];

const noop = vi.fn();

const noopAsync = async () => {};

// ─── Renderer capture helper ─────────────────────────────────────────────────

interface RendererCapture {
	renderer: React.ComponentType<TreeViewRendererProps>;
	/**
	 * All rendered rows, ordered by their list index
	 */
	rows: () => TreeViewRendererProps[];
	/**
	 * The rendered row with the given ID (throws if it did not render)
	 */
	row: (id: string) => TreeViewRendererProps;
}

const createCapture = (): RendererCapture => {
	const seen = new Map<string, TreeViewRendererProps>();
	const CaptureRenderer = (props: TreeViewRendererProps) => {
		seen.set(props.id, props);
		return <div data-testid={"row"}>{props.label}</div>;
	};
	return {
		renderer: CaptureRenderer,
		rows: () =>
			Array.from(seen.values()).sort((row1, row2) => row1.index - row2.index),
		row: (id: string) => {
			const row = seen.get(id);
			if (!row) throw new Error(`row ${id} did not render`);
			return row;
		},
	};
};

/**
 * The [indent, lane count] of every rendered row, for the checkbox selection
 * renderer. Lanes are its 24px wide cells; the connector's own cells are 12px wide.
 */
const rowGeometry = (container: HTMLElement): [string, number][] =>
	Array.from(container.querySelectorAll("[data-react-window-index]")).map(
		(row) => [
			(row.firstElementChild as HTMLElement).style.marginLeft,
			Array.from(row.querySelectorAll("div")).filter(
				(div) => getComputedStyle(div).width === "24px",
			).length,
		],
	);

const labelsInDom = (container: HTMLElement): string[] =>
	Array.from(container.querySelectorAll("[data-testid='row']")).map(
		(element) => element.textContent ?? "",
	);

afterEach(() => {
	// the unit project has no globals, so RTL does not clean up on its own
	cleanup();
	vi.unstubAllEnvs();
	vi.restoreAllMocks();
});

// ─── Tests ───────────────────────────────────────────────────────────────────

describe("TreeView smoke tests", () => {
	it("renders without crashing given a tree data object", () => {
		expect(() =>
			render(
				<TreeView
					data={SIMPLE_TREE}
					onToggleExpanded={noop}
					onLoadChildren={noopAsync}
				/>,
			),
		).not.toThrow();
	});

	it("renders without crashing given flat data array", () => {
		expect(() =>
			render(
				<TreeView
					data={FLAT_DATA}
					onToggleExpanded={noop}
					onLoadChildren={noopAsync}
				/>,
			),
		).not.toThrow();
	});

	it("renders without crashing with custom renderer", () => {
		expect(() =>
			render(
				<TreeView
					data={SIMPLE_TREE}
					renderer={TreeViewCheckboxSelectionRenderer}
					onToggleExpanded={noop}
					onLoadChildren={noopAsync}
				/>,
			),
		).not.toThrow();
	});

	it("renders without crashing when root is collapsed (no children visible)", () => {
		expect(() =>
			render(
				<TreeView
					data={COLLAPSED_TREE}
					onToggleExpanded={noop}
					onLoadChildren={noopAsync}
				/>,
			),
		).not.toThrow();
	});

	it("accepts a custom rendererItemHeight", () => {
		expect(() =>
			render(
				<TreeView
					data={SIMPLE_TREE}
					onToggleExpanded={noop}
					onLoadChildren={noopAsync}
					rendererItemHeight={32}
				/>,
			),
		).not.toThrow();
	});
});

describe("buildTreeFromFlat (via TreeView)", () => {
	it("throws if flat data has no root node (no parentId: null)", () => {
		const badData: TreeDataFlat[] = [
			{
				id: "a",
				label: "A",
				icon: null,
				hasChildren: false,
				expanded: false,
				parentId: "missing-parent",
			},
		];
		expect(() =>
			render(
				<TreeView
					data={badData}
					onToggleExpanded={noop}
					onLoadChildren={noopAsync}
				/>,
			),
		).toThrow("No root node found");
	});
});

// ─── Forests ─────────────────────────────────────────────────────────────────

describe("TreeView forests", () => {
	it("renders every root of flat data, in input order", () => {
		const capture = createCapture();
		const { container } = render(
			<TreeView
				data={FOREST_FLAT}
				renderer={capture.renderer}
				onToggleExpanded={noop}
				onLoadChildren={noopAsync}
			/>,
		);
		expect(labelsInDom(container)).toEqual([
			"Root A",
			"A 1",
			"A 2",
			"A 2 1",
			"Root B",
		]);
	});

	it("keeps each root's children under their own root", () => {
		const capture = createCapture();
		render(
			<TreeView
				data={FOREST_FLAT}
				renderer={capture.renderer}
				onToggleExpanded={noop}
				onLoadChildren={noopAsync}
			/>,
		);
		expect(capture.rows().map((row) => [row.id, row.depth])).toEqual([
			["root-a", 0],
			["a-1", 1],
			["a-2", 1],
			["a-2-1", 2],
			["root-b", 0],
		]);
	});

	it("reports sibling roots via hasPrev / hasNext at depth 0", () => {
		const capture = createCapture();
		render(
			<TreeView
				data={FOREST_FLAT}
				renderer={capture.renderer}
				onToggleExpanded={noop}
				onLoadChildren={noopAsync}
			/>,
		);
		expect(capture.row("root-a").hasPrev).toBe(false);
		expect(capture.row("root-a").hasNext).toBe(true);
		expect(capture.row("root-b").hasPrev).toBe(true);
		expect(capture.row("root-b").hasNext).toBe(false);
	});

	it("keeps the list index counter running across roots (scrollTo target)", () => {
		const capture = createCapture();
		const ref = React.createRef<TreeViewDispatch>();
		render(
			<TreeView
				ref={ref}
				data={FOREST_FLAT}
				renderer={capture.renderer}
				onToggleExpanded={noop}
				onLoadChildren={noopAsync}
			/>,
		);
		// scrollTo(id) resolves the row by ID and scrolls to its index, so the index of
		// a row in the second root has to account for the whole first subtree
		expect(capture.row("root-b").index).toBe(4);
		expect(capture.rows().map((row) => row.index)).toEqual([0, 1, 2, 3, 4]);
		expect(() => act(() => ref.current?.scrollTo("root-b"))).not.toThrow();
	});

	it("lazy loads children of a node in a later root", async () => {
		const capture = createCapture();
		const onLoadChildren = vi.fn(() => Promise.resolve());
		const onToggleExpanded = vi.fn();
		render(
			<TreeView
				data={FOREST_FLAT}
				renderer={capture.renderer}
				onToggleExpanded={onToggleExpanded}
				onLoadChildren={onLoadChildren}
			/>,
		);
		act(() => {
			capture.row("root-b").onToggleExpanded("root-b");
		});
		await waitFor(() => {
			expect(onToggleExpanded).toHaveBeenCalledWith("root-b");
		});
		expect(onLoadChildren).toHaveBeenCalledTimes(1);
		expect(onLoadChildren).toHaveBeenCalledWith("root-b");
	});

	it("renders an empty tree for empty data instead of throwing", () => {
		const capture = createCapture();
		const { container } = render(
			<TreeView
				data={[]}
				renderer={capture.renderer}
				onToggleExpanded={noop}
				onLoadChildren={noopAsync}
			/>,
		);
		expect(labelsInDom(container)).toEqual([]);
	});

	it("accepts nested data as an array of roots", () => {
		const capture = createCapture();
		const { container } = render(
			<TreeView
				data={[
					SIMPLE_TREE,
					{
						id: "root-2",
						label: "Root 2",
						icon: null,
						hasChildren: false,
						expanded: false,
					},
				]}
				renderer={capture.renderer}
				onToggleExpanded={noop}
				onLoadChildren={noopAsync}
			/>,
		);
		expect(labelsInDom(container)).toEqual([
			"Root",
			"Child 1",
			"Child 2",
			"Grandchild 1",
			"Root 2",
		]);
	});

	it("throws for an array mixing nested and flat entries", () => {
		expect(() =>
			render(
				// TreeDataFlat is structurally a TreeData, so a mixed array type checks —
				// which is exactly why the mix has to be caught at runtime
				<TreeView
					data={[SIMPLE_TREE, FLAT_DATA[0]]}
					onToggleExpanded={noop}
					onLoadChildren={noopAsync}
				/>,
			),
		).toThrow("Mixed tree data");
	});
});

// ─── Connector lanes ─────────────────────────────────────────────────────────

describe("TreeView connector lanes", () => {
	it("gives a single root tree no root lane and no root connector", () => {
		const capture = createCapture();
		render(
			<TreeView
				data={SIMPLE_TREE}
				renderer={capture.renderer}
				onToggleExpanded={noop}
				onLoadChildren={noopAsync}
			/>,
		);
		expect(capture.row("root").hasConnector).toBe(false);
		expect(capture.row("root").ancestorLanes).toEqual([]);
		// depth 1 joins the root's connector directly, without an indent lane
		expect(capture.row("child-1").hasConnector).toBe(true);
		expect(capture.row("child-1").ancestorLanes).toEqual([]);
		// depth 2 gets one lane, for the depth 1 parent ("Child 2", which is last)
		expect(capture.row("grandchild-1").ancestorLanes).toEqual([false]);
	});

	it("gives a forest a root lane that carries the trunk to the next root", () => {
		const capture = createCapture();
		render(
			<TreeView
				data={FOREST_FLAT}
				renderer={capture.renderer}
				onToggleExpanded={noop}
				onLoadChildren={noopAsync}
			/>,
		);
		// roots are siblings of each other, so they sit on a spine of their own
		expect(capture.row("root-a").hasConnector).toBe(true);
		expect(capture.row("root-a").ancestorLanes).toEqual([]);
		// root A has root B below it, so its trunk continues through its whole subtree
		expect(capture.row("a-1").ancestorLanes).toEqual([true]);
		expect(capture.row("a-2").ancestorLanes).toEqual([true]);
		expect(capture.row("a-2-1").ancestorLanes).toEqual([true, false]);
		expect(capture.row("root-b").ancestorLanes).toEqual([]);
	});

	it("indents the checkbox renderer's forest by one lane, roots included", () => {
		const { container } = render(
			<TreeView
				data={FOREST_FLAT}
				renderer={TreeViewCheckboxSelectionRenderer}
				onToggleExpanded={noop}
				onLoadChildren={noopAsync}
			/>,
		);
		// every row is offset by the connector, so a child's connector still lines up
		// with the column its parent's icon sits in
		expect(rowGeometry(container)).toEqual([
			["12px", 0], // root A
			["12px", 1], // A 1
			["12px", 1], // A 2
			["12px", 2], // A 2 1
			["12px", 0], // root B
		]);
	});

	it("keeps the checkbox renderer's indent unchanged for a single root tree", () => {
		const { container } = render(
			<TreeView
				data={SIMPLE_TREE}
				renderer={TreeViewCheckboxSelectionRenderer}
				onToggleExpanded={noop}
				onLoadChildren={noopAsync}
			/>,
		);
		// the lone root has no connector, and no depth gains an indent lane it did
		// not have before the forest support
		expect(rowGeometry(container)).toEqual([
			["0px", 0], // root
			["12px", 0], // child 1
			["12px", 0], // child 2
			["12px", 1], // grandchild 1
		]);
	});
});

// ─── Malformed flat data ─────────────────────────────────────────────────────

describe("TreeView flat data edge cases", () => {
	it("drops entries whose parent is not in the data", () => {
		const capture = createCapture();
		const { container } = render(
			<TreeView
				data={[
					...FLAT_DATA,
					{
						id: "orphan",
						label: "Orphan",
						icon: null,
						hasChildren: false,
						expanded: false,
						parentId: "gone",
					},
				]}
				renderer={capture.renderer}
				onToggleExpanded={noop}
				onLoadChildren={noopAsync}
			/>,
		);
		expect(labelsInDom(container)).toEqual(["Root", "Node A", "Node B"]);
	});

	it("warns about dropped orphans in development", () => {
		vi.stubEnv("NODE_ENV", "development");
		const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
		render(
			<TreeView
				data={[
					...FLAT_DATA,
					{
						id: "orphan",
						label: "Orphan",
						icon: null,
						hasChildren: false,
						expanded: false,
						parentId: "gone",
					},
				]}
				onToggleExpanded={noop}
				onLoadChildren={noopAsync}
			/>,
		);
		expect(warn).toHaveBeenCalledWith(expect.stringContaining("parentId"), [
			"gone",
		]);
	});

	it("does not recurse forever when an entry is its own parent", () => {
		const capture = createCapture();
		const { container } = render(
			<TreeView
				data={[
					...FLAT_DATA,
					// same ID as an entry that is reachable from the root — without a
					// cycle guard this builds "a" as a child of itself, forever
					{
						id: "a",
						label: "Node A (cycle)",
						icon: null,
						hasChildren: false,
						expanded: true,
						parentId: "a",
					},
				]}
				renderer={capture.renderer}
				onToggleExpanded={noop}
				onLoadChildren={noopAsync}
			/>,
		);
		expect(labelsInDom(container)).toEqual(["Root", "Node A", "Node B"]);
	});
});

// ─── Helpers for the behavior tests below ────────────────────────────────────

const node = (id: string, extra?: Partial<TreeData>): TreeData => ({
	id,
	label: id,
	icon: null,
	hasChildren: false,
	expanded: false,
	...extra,
});

// jsdom has no Element.prototype.scrollTo, and react-window skips the call when it is missing
const stubScrollTo = (fn: (options: ScrollToOptions) => void) => {
	Object.defineProperty(HTMLElement.prototype, "scrollTo", {
		value: fn,
		configurable: true,
		writable: true,
	});
};

/** A root with the children n1..n<count>, all visible */
const manyRows = (count: number) =>
	node("root", {
		hasChildren: true,
		expanded: true,
		children: Array.from({ length: count }, (_, i) => node(`n${i + 1}`)),
	});

describe("TreeView accessibility bugs", () => {
	const TREE = node("root", {
		hasChildren: true,
		expanded: true,
		children: [
			node("folder", { hasChildren: true, children: [node("x")] }),
			node("leaf"),
			node("locked-leaf", { expandLocked: true }),
		],
	});

	it("[ISSUE-3476-ITEM-10] exposes a tree with levels, expanded state and per-sibling positions", () => {
		render(
			<TreeView
				data={TREE}
				onToggleExpanded={vi.fn()}
				onLoadChildren={vi.fn()}
			/>,
		);
		expect(screen.getByRole("tree")).toBeInTheDocument();
		const items = screen.getAllByRole("treeitem");
		expect(items).toHaveLength(4);
		const aria = (item: HTMLElement) => ({
			level: item.getAttribute("aria-level"),
			expanded: item.getAttribute("aria-expanded"),
			setsize: item.getAttribute("aria-setsize"),
			posinset: item.getAttribute("aria-posinset"),
		});
		expect(items.map(aria)).toEqual([
			{ level: "1", expanded: "true", setsize: "1", posinset: "1" },
			{ level: "2", expanded: "false", setsize: "3", posinset: "1" },
			{ level: "2", expanded: null, setsize: "3", posinset: "2" },
			{ level: "2", expanded: null, setsize: "3", posinset: "3" },
		]);
	});

	it("[ISSUE-3476-ITEM-10] counts levels and positions per sibling group in a forest of flat data", () => {
		render(
			<TreeView
				data={FOREST_FLAT}
				onToggleExpanded={noop}
				onLoadChildren={noopAsync}
			/>,
		);
		const aria = (item: HTMLElement) => [
			item.textContent,
			item.getAttribute("aria-level"),
			item.getAttribute("aria-posinset"),
			item.getAttribute("aria-setsize"),
			item.getAttribute("aria-expanded"),
		];
		expect(screen.getAllByRole("treeitem").map(aria)).toEqual([
			["Root A", "1", "1", "2", "true"],
			["A 1", "2", "1", "2", null],
			["A 2", "2", "2", "2", "true"],
			["A 2 1", "3", "1", "1", null],
			// after the deeper rows of root A, the roots' count goes on
			["Root B", "1", "2", "2", "false"],
		]);
	});

	it("[ISSUE-3476-ITEM-10] marks the checkbox renderer's tree multi-selectable and its leaves checked", () => {
		const tree = node("root", {
			hasChildren: true,
			expanded: true,
			children: [
				node("folder", { hasChildren: true, expanded: true, children: [] }),
				node("checked", { expanded: true }),
				node("unchecked"),
			],
		});
		const { rerender } = render(
			<TreeView
				data={tree}
				renderer={TreeViewCheckboxSelectionRenderer}
				onToggleExpanded={noop}
				onLoadChildren={noopAsync}
			/>,
		);
		expect(screen.getByRole("tree")).toHaveAttribute(
			"aria-multiselectable",
			"true",
		);
		const checked = (item: HTMLElement) => item.getAttribute("aria-checked");
		// only the leaves are selectable; a folder's `expanded` stays aria-expanded
		expect(screen.getAllByRole("treeitem").map(checked)).toEqual([
			null,
			null,
			"true",
			"false",
		]);
		expect(screen.getByRole("treeitem", { name: "checked" })).toBeChecked();

		rerender(
			<TreeView
				data={tree}
				onToggleExpanded={noop}
				onLoadChildren={noopAsync}
			/>,
		);
		expect(screen.getByRole("tree")).not.toHaveAttribute(
			"aria-multiselectable",
		);
		expect(screen.getAllByRole("treeitem").map(checked)).toEqual([
			null,
			null,
			null,
			null,
		]);
	});

	it("[ISSUE-3476-ITEM-12] names every checkbox after its entry's label", () => {
		render(
			<TreeView
				data={TREE}
				renderer={TreeViewCheckboxSelectionRenderer}
				onToggleExpanded={vi.fn()}
				onLoadChildren={vi.fn()}
			/>,
		);
		const boxes = screen.getAllByRole("checkbox");
		// precondition: only the two leaves have a checkbox
		expect(boxes).toHaveLength(2);
		expect(boxes[0]).toHaveAccessibleName("leaf");
		expect(boxes[1]).toHaveAccessibleName("locked-leaf");
	});

	it("[ISSUE-3476-ITEM-13] disables the checkbox of an expandLocked leaf", () => {
		const onToggleExpanded = vi.fn();
		render(
			<TreeView
				data={TREE}
				renderer={TreeViewCheckboxSelectionRenderer}
				onToggleExpanded={onToggleExpanded}
				onLoadChildren={vi.fn()}
			/>,
		);
		const locked = screen.getAllByRole("checkbox")[1];
		// precondition: clicking the locked checkbox does nothing
		fireEvent.click(locked);
		expect(onToggleExpanded).not.toHaveBeenCalled();
		expect(locked).toBeDisabled();
	});

	it("[ISSUE-3476-ITEM-14] names the list from aria-label instead of handing it to every row", () => {
		const capture = createCapture();
		render(
			<TreeView
				data={[node("a"), node("b")]}
				renderer={capture.renderer}
				onToggleExpanded={vi.fn()}
				onLoadChildren={vi.fn()}
				// not part of TreeViewProps today
				{...({ "aria-label": "Device tree" } as object)}
			/>,
		);
		const list = screen.getByLabelText("Device tree");
		expect(list.querySelectorAll("[data-react-window-index]")).toHaveLength(2);
		expect(Object.keys(capture.row("a"))).not.toContain("aria-label");
	});

	it("[ISSUE-3476-ITEM-14] names the tree from aria-labelledby and describes it from aria-describedby", () => {
		render(
			<>
				<h2 id={"tree-heading"}>Devices</h2>
				<p id={"tree-help"}>Expand a device to see its parts</p>
				<TreeView
					data={[node("a"), node("b")]}
					onToggleExpanded={vi.fn()}
					onLoadChildren={vi.fn()}
					aria-label={"Ignored"}
					aria-labelledby={"tree-heading"}
					aria-describedby={"tree-help"}
				/>
			</>,
		);
		const tree = screen.getByRole("tree");
		expect(tree).toHaveAccessibleName("Devices");
		expect(tree).toHaveAccessibleDescription(
			"Expand a device to see its parts",
		);
	});

	it("[ISSUE-3476-ITEM-14] puts id, className and sx on the list element, and none of TreeView's props on the rows", () => {
		const capture = createCapture();
		render(
			<TreeView
				data={[node("a"), node("b")]}
				renderer={capture.renderer}
				onToggleExpanded={vi.fn()}
				onLoadChildren={vi.fn()}
				aria-label={"Device tree"}
				id={"device-tree"}
				className={"app-tree"}
				sx={{ backgroundColor: "rgb(1, 2, 3)" }}
				// an attribute TreeView does not declare
				{...({ "data-testid": "tree" } as object)}
			/>,
		);
		const tree = screen.getByRole("tree", { name: "Device tree" });
		expect(tree).toHaveAttribute("id", "device-tree");
		expect(tree).toHaveClass("app-tree");
		expect(tree).toHaveStyle({ backgroundColor: "rgb(1, 2, 3)" });
		// the rows get their entry and onToggleExpanded, nothing given to TreeView
		expect(capture.rows().map((row) => row.id)).toEqual(["a", "b"]);
		const ownProps = [
			"aria-label",
			"className",
			"sx",
			"data-testid",
			"data",
			"renderer",
			"rendererItemHeight",
			"onLoadChildren",
		];
		for (const row of capture.rows())
			expect(Object.keys(row).filter((key) => ownProps.includes(key))).toEqual(
				[],
			);
	});

	it("[ISSUE-3476-ITEM-17] marks an entry busy while its children load", async () => {
		const load = deferred();
		render(
			<TreeView
				data={node("root", {
					hasChildren: true,
					expanded: true,
					children: [node("lazy", { hasChildren: true })],
				})}
				onToggleExpanded={vi.fn()}
				onLoadChildren={() => load.promise}
			/>,
		);
		await settle(() =>
			fireEvent.click(within(rowOf("lazy")).getByTestId("KeyboardArrowUpIcon")),
		);
		expect(rowOf("lazy")).toHaveAttribute("aria-busy", "true");
		expect(rowOf("root")).not.toHaveAttribute("aria-busy");
		await settle(() => load.resolve());
		expect(rowOf("lazy")).not.toHaveAttribute("aria-busy");
	});

	it.each([
		["TreeViewDefaultRenderer", undefined],
		["TreeViewCheckboxSelectionRenderer", TreeViewCheckboxSelectionRenderer],
	])(
		"[ISSUE-3476-ITEM-17] %s shows a loading indicator in place of the chevron while the children load",
		async (_name, renderer) => {
			const load = deferred();
			render(
				<TreeView
					data={node("root", {
						hasChildren: true,
						expanded: true,
						children: [node("lazy", { hasChildren: true })],
					})}
					renderer={renderer}
					onToggleExpanded={vi.fn()}
					onLoadChildren={() => load.promise}
				/>,
			);
			const row = rowOf("lazy");
			expect(
				within(row).queryByRole("progressbar", { hidden: true }),
			).toBeNull();
			await settle(() =>
				fireEvent.click(within(row).getByTestId("KeyboardArrowUpIcon")),
			);
			expect(
				within(row).getByRole("progressbar", { hidden: true }),
			).toBeInTheDocument();
			expect(within(row).queryByTestId("KeyboardArrowUpIcon")).toBeNull();
			// hidden from assistive technology, to which the row's aria-busy tells
			// that it loads: the row keeps its name
			expect(within(row).queryByRole("progressbar")).toBeNull();
			expect(row).toHaveAccessibleName("lazy");
			await settle(() => load.resolve());
			expect(
				within(row).queryByRole("progressbar", { hidden: true }),
			).toBeNull();
			expect(
				within(row).getByTestId("KeyboardArrowUpIcon"),
			).toBeInTheDocument();
		},
	);

	it("[ISSUE-3476-ITEM-17] reports the entry expanded once its children arrived, and collapsed and not busy after a failed load", async () => {
		const loads = { ok: deferred(), broken: deferred() };
		const onLoadChildren = vi.fn((id: string) =>
			id === "ok" ? loads.ok.promise : loads.broken.promise,
		);
		const consoleError = vi
			.spyOn(console, "error")
			.mockImplementation(() => undefined);
		try {
			render(
				<ControlledTree
					tree={node("root", {
						hasChildren: true,
						children: [
							node("ok", { hasChildren: true, children: null }),
							node("broken", { hasChildren: true, children: null }),
						],
					})}
					initial={["root"]}
					onLoadChildren={onLoadChildren}
				/>,
			);
			act(() => rowOf("ok").focus());
			await settle(() => press("ArrowRight"));
			expect(rowOf("ok")).toHaveAttribute("aria-busy", "true");
			expect(rowOf("ok")).toHaveAttribute("aria-expanded", "false");
			await settle(() => loads.ok.resolve());
			expect(rowOf("ok")).not.toHaveAttribute("aria-busy");
			expect(rowOf("ok")).toHaveAttribute("aria-expanded", "true");

			act(() => rowOf("broken").focus());
			await settle(() => press("ArrowRight"));
			expect(rowOf("broken")).toHaveAttribute("aria-busy", "true");
			await settle(() => loads.broken.reject(new Error("network")));
			expect(rowOf("broken")).not.toHaveAttribute("aria-busy");
			expect(rowOf("broken")).toHaveAttribute("aria-expanded", "false");
			expect(
				within(rowOf("broken")).getByTestId("KeyboardArrowUpIcon"),
			).toBeInTheDocument();
		} finally {
			consoleError.mockRestore();
		}
	});

	it("[ISSUE-3476-ITEM-18] exposes the entry marked selected as selected", () => {
		render(
			<TreeView
				data={[node("a"), node("b", { selected: true })]}
				onToggleExpanded={vi.fn()}
				onLoadChildren={vi.fn()}
			/>,
		);
		expect(rowOf("b")).toHaveAttribute("aria-selected", "true");
		expect(rowOf("a")).not.toHaveAttribute("aria-selected", "true");
	});

	it("[ISSUE-3476-ITEM-18] marks an entry with selected false as not selected, and one without it as not selectable", () => {
		render(
			<TreeView
				data={node("root", {
					hasChildren: true,
					expanded: true,
					children: [
						node("chosen", { selected: true }),
						node("other", { selected: false }),
						node("plain"),
					],
				})}
				onToggleExpanded={vi.fn()}
				onLoadChildren={vi.fn()}
			/>,
		);
		expect(screen.getByRole("tree")).not.toHaveAttribute(
			"aria-multiselectable",
		);
		expect(rowOf("chosen")).toHaveAttribute("aria-selected", "true");
		expect(rowOf("other")).toHaveAttribute("aria-selected", "false");
		expect(rowOf("plain")).not.toHaveAttribute("aria-selected");
		expect(rowOf("root")).not.toHaveAttribute("aria-selected");
		expect(screen.getByRole("treeitem", { selected: true })).toBe(
			rowOf("chosen"),
		);
		// the selected entry is not the current one
		for (const item of screen.getAllByRole("treeitem"))
			expect(item).not.toHaveAttribute("aria-current");
	});

	it("[ISSUE-3476-ITEM-18] marks the selected entry current instead of selected in a tree whose leaves are checked", () => {
		const tree = node("root", {
			hasChildren: true,
			expanded: true,
			children: [
				node("folder", {
					hasChildren: true,
					expanded: true,
					selected: false,
					children: [node("chosen", { selected: true, expanded: true })],
				}),
				node("other", { selected: false }),
			],
		});
		const { rerender } = render(
			<TreeView
				data={tree}
				renderer={TreeViewCheckboxSelectionRenderer}
				onToggleExpanded={noop}
				onLoadChildren={noopAsync}
			/>,
		);
		// the checkboxes are the selection: no aria-selected next to aria-checked
		for (const item of screen.getAllByRole("treeitem"))
			expect(item).not.toHaveAttribute("aria-selected");
		expect(rowOf("chosen")).toHaveAttribute("aria-current", "true");
		expect(rowOf("chosen")).toHaveAttribute("aria-checked", "true");
		expect(rowOf("other")).not.toHaveAttribute("aria-current");
		expect(rowOf("other")).toHaveAttribute("aria-checked", "false");
		expect(rowOf("folder")).not.toHaveAttribute("aria-current");

		rerender(
			<TreeView
				data={tree}
				onToggleExpanded={noop}
				onLoadChildren={noopAsync}
			/>,
		);
		expect(rowOf("chosen")).toHaveAttribute("aria-selected", "true");
		expect(rowOf("chosen")).not.toHaveAttribute("aria-current");
		expect(rowOf("folder")).toHaveAttribute("aria-selected", "false");
	});

	it.each([
		["TreeViewDefaultRenderer", undefined],
		["TreeViewCheckboxSelectionRenderer", TreeViewCheckboxSelectionRenderer],
	])(
		"[ISSUE-3476-ITEM-21] %s shows a label cut with an ellipsis in full in a tooltip on hover, and one that fits without",
		(_name, renderer) => {
			vi.useFakeTimers();
			try {
				const label = "A long label that does not fit into its row";
				render(
					<TreeView
						data={node("root", {
							hasChildren: true,
							expanded: true,
							children: [node("cut", { label }), node("fits")],
						})}
						renderer={renderer}
						onToggleExpanded={noop}
						onLoadChildren={noopAsync}
					/>,
				);
				// jsdom has no layout: the first label is cut, the second fits
				const cut = within(rowOf("cut")).getByText(label);
				Object.defineProperty(cut, "scrollWidth", { value: 400 });
				Object.defineProperty(cut, "clientWidth", { value: 100 });
				const fits = within(rowOf("fits")).getByText("fits");
				Object.defineProperty(fits, "scrollWidth", { value: 100 });
				Object.defineProperty(fits, "clientWidth", { value: 100 });

				fireEvent.mouseOver(fits);
				act(() => {
					vi.advanceTimersByTime(1000);
				});
				expect(screen.queryByRole("tooltip")).toBeNull();
				fireEvent.mouseLeave(fits);

				fireEvent.mouseOver(cut);
				act(() => {
					vi.advanceTimersByTime(1000);
				});
				expect(screen.getByRole("tooltip")).toHaveTextContent(label);
				// it repeats the label, and does not rename the row
				expect(cut).toHaveAccessibleDescription(label);
				expect(rowOf("cut")).toHaveAccessibleName(label);
				fireEvent.mouseLeave(cut);
				act(() => {
					vi.advanceTimersByTime(1000);
				});
				expect(cut).not.toHaveAttribute("aria-describedby");
				// the exit transition ends
				act(() => {
					vi.advanceTimersByTime(1000);
				});
				expect(screen.queryByRole("tooltip")).toBeNull();
			} finally {
				vi.useRealTimers();
			}
		},
	);
});

/** Runs fn inside an async act, so the toggle's promise chain settles before the asserts */
const settle = (fn: () => void) =>
	act(async () => {
		fn();
		await Promise.resolve();
	});

const deferred = () => {
	let resolve!: () => void;
	let reject!: (err: unknown) => void;
	const promise = new Promise<void>((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
};

/** The part of Node's process this file uses (the test config has no Node types) */
interface RejectionEvents {
	listeners(event: "unhandledRejection"): ((reason: unknown) => void)[];
	removeAllListeners(event: "unhandledRejection"): void;
	on(event: "unhandledRejection", listener: (reason: unknown) => void): void;
	off(event: "unhandledRejection", listener: (reason: unknown) => void): void;
}

const nodeProcess = (globalThis as unknown as { process: RejectionEvents })
	.process;

describe("TreeView lazy loading bugs", () => {
	it("[ISSUE-3476-ITEM-1] clears the loading state after onLoadChildren rejects, so that a retry loads again", async () => {
		const capture = createCapture();
		const onLoadChildren = vi
			.fn<(id: string) => Promise<void>>()
			.mockRejectedValueOnce(new Error("network"))
			.mockResolvedValue(undefined);
		render(
			<TreeView
				data={node("a", { hasChildren: true })}
				renderer={capture.renderer}
				onToggleExpanded={vi.fn()}
				onLoadChildren={onLoadChildren}
			/>,
		);
		await settle(() => capture.row("a").onToggleExpanded("a"));
		await waitFor(() => expect(capture.row("a").childrenLoading).toBe(false));
		await settle(() => capture.row("a").onToggleExpanded("a"));
		expect(onLoadChildren).toHaveBeenCalledTimes(2);
	});

	it("[ISSUE-3476-ITEM-1] clears the loading state after onLoadChildren throws", async () => {
		const capture = createCapture();
		const onLoadChildren = vi.fn(() => {
			throw new Error("sync");
		});
		render(
			<TreeView
				data={node("a", { hasChildren: true })}
				renderer={capture.renderer}
				onToggleExpanded={vi.fn()}
				onLoadChildren={onLoadChildren}
			/>,
		);
		await settle(() => capture.row("a").onToggleExpanded("a"));
		await waitFor(() => expect(capture.row("a").childrenLoading).toBe(false));
	});

	it("[ISSUE-3476-ITEM-2] does not load children when the toggle collapses the entry", async () => {
		const capture = createCapture();
		const onLoadChildren = vi.fn();
		const onToggleExpanded = vi.fn();
		render(
			<TreeView
				data={node("a", { hasChildren: true, expanded: true })}
				renderer={capture.renderer}
				onToggleExpanded={onToggleExpanded}
				onLoadChildren={onLoadChildren}
			/>,
		);
		await settle(() => capture.row("a").onToggleExpanded("a"));
		expect(onLoadChildren).not.toHaveBeenCalled();
		expect(onToggleExpanded).toHaveBeenCalledExactlyOnceWith("a");
	});

	it("[ISSUE-3476-ITEM-1] reports a failed load instead of leaving it unhandled, and does not toggle the entry", async () => {
		const before = { ...getErrorReportingConfig() };
		const report = vi.fn();
		configureErrorReporting({ report, shouldReport: () => true });
		const unhandled = vi.fn();
		nodeProcess.on("unhandledRejection", unhandled);
		try {
			const capture = createCapture();
			const failure = new Error("network");
			const onToggleExpanded = vi.fn();
			render(
				<TreeView
					data={node("a", { hasChildren: true })}
					renderer={capture.renderer}
					onToggleExpanded={onToggleExpanded}
					onLoadChildren={() => Promise.reject(failure)}
				/>,
			);
			await settle(() => capture.row("a").onToggleExpanded("a"));
			await waitFor(() => expect(capture.row("a").childrenLoading).toBe(false));
			// Node reports unhandled rejections once the microtask queue is empty
			await new Promise((resolve) => setTimeout(resolve, 0));
			expect(report).toHaveBeenCalledExactlyOnceWith(failure, {
				source: "TreeView.onLoadChildren",
				extra: { id: "a" },
			});
			expect(unhandled).not.toHaveBeenCalled();
			expect(onToggleExpanded).not.toHaveBeenCalled();
		} finally {
			nodeProcess.off("unhandledRejection", unhandled);
			configureErrorReporting(before);
		}
	});
});

describe("TreeView data and rendering bugs", () => {
	afterEach(() => {
		delete (HTMLElement.prototype as Partial<HTMLElement>).scrollTo;
	});

	it("[ISSUE-3476-ITEM-7] scrolls to an entry once it appears, when scrollTo was called before", () => {
		const scrollTo = vi.fn();
		stubScrollTo(scrollTo);
		const ref = React.createRef<TreeViewDispatch>();
		const { rerender } = render(
			<TreeView
				ref={ref}
				data={manyRows(99)}
				onToggleExpanded={vi.fn()}
				onLoadChildren={vi.fn()}
			/>,
		);
		// n120 is not loaded yet
		act(() => ref.current?.scrollTo("n120"));
		rerender(
			<TreeView
				ref={ref}
				data={manyRows(150)}
				onToggleExpanded={vi.fn()}
				onLoadChildren={vi.fn()}
			/>,
		);
		expect(scrollTo).toHaveBeenCalledExactlyOnceWith({
			behavior: "auto",
			top: 121 * 24 - 1000,
		});
	});

	it("[ISSUE-3476-ITEM-7] waits until the list has been measured, also while it is 0px high", () => {
		// react-window measures the list in a ResizeObserver callback, which the
		// browser runs after the first render; this one reports only on demand
		const observed: { callback: ResizeObserverCallback; target: Element }[] =
			[];
		class DeferredResizeObserver {
			private readonly callback: ResizeObserverCallback;
			constructor(callback: ResizeObserverCallback) {
				this.callback = callback;
			}
			observe(target: Element) {
				observed.push({ callback: this.callback, target });
			}
			unobserve = vi.fn();
			disconnect = vi.fn();
		}
		const resize = (height: number) =>
			act(() => {
				for (const { callback, target } of observed) {
					callback(
						[
							{
								target,
								contentRect: { height, width: 500 },
							} as unknown as ResizeObserverEntry,
						],
						{} as ResizeObserver,
					);
				}
			});
		const instantResizeObserver = globalThis.ResizeObserver;
		globalThis.ResizeObserver = DeferredResizeObserver;
		try {
			const scrollTo = vi.fn();
			stubScrollTo(scrollTo);
			const ref = React.createRef<TreeViewDispatch>();
			render(
				<TreeView
					ref={ref}
					data={manyRows(99)}
					onToggleExpanded={vi.fn()}
					onLoadChildren={vi.fn()}
				/>,
			);
			act(() => ref.current?.scrollTo("n80"));
			expect(scrollTo).not.toHaveBeenCalled();
			// laid out, but hidden (display: none)
			resize(0);
			expect(scrollTo).not.toHaveBeenCalled();
			resize(200);
			expect(scrollTo).toHaveBeenCalledExactlyOnceWith({
				behavior: "auto",
				top: 81 * 24 - 200,
			});
		} finally {
			globalThis.ResizeObserver = instantResizeObserver;
		}
	});

	it("[ISSUE-3476-ITEM-7] scrolls to an entry under a collapsed ancestor once the ancestor expands", () => {
		const scrollTo = vi.fn();
		stubScrollTo(scrollTo);
		const ref = React.createRef<TreeViewDispatch>();
		const withFolder = (expanded: boolean) =>
			node("root", {
				hasChildren: true,
				expanded: true,
				children: [
					...(manyRows(99).children ?? []),
					node("folder", {
						hasChildren: true,
						expanded,
						children: Array.from({ length: 30 }, (_, i) => node(`f${i + 1}`)),
					}),
				],
			});
		const { rerender } = render(
			<TreeView
				ref={ref}
				data={withFolder(false)}
				onToggleExpanded={vi.fn()}
				onLoadChildren={vi.fn()}
			/>,
		);
		act(() => ref.current?.scrollTo("f20"));
		expect(scrollTo).not.toHaveBeenCalled();
		rerender(
			<TreeView
				ref={ref}
				data={withFolder(true)}
				onToggleExpanded={vi.fn()}
				onLoadChildren={vi.fn()}
			/>,
		);
		// root, n1..n99, folder, then f20 at index 120
		expect(scrollTo).toHaveBeenCalledExactlyOnceWith({
			behavior: "auto",
			top: 121 * 24 - 1000,
		});
	});

	it("[ISSUE-3476-ITEM-7] scrolls once per call, and a later call replaces a waiting one", () => {
		const scrollTo = vi.fn();
		stubScrollTo(scrollTo);
		const ref = React.createRef<TreeViewDispatch>();
		const { rerender } = render(
			<TreeView
				ref={ref}
				data={manyRows(99)}
				onToggleExpanded={vi.fn()}
				onLoadChildren={vi.fn()}
			/>,
		);
		act(() => ref.current?.scrollTo("n120"));
		act(() => ref.current?.scrollTo("n50"));
		expect(scrollTo).toHaveBeenCalledExactlyOnceWith({
			behavior: "auto",
			top: 51 * 24 - 1000,
		});
		// n120 appears, and the data changes after the scroll: nothing scrolls again
		rerender(
			<TreeView
				ref={ref}
				data={manyRows(150)}
				onToggleExpanded={vi.fn()}
				onLoadChildren={vi.fn()}
			/>,
		);
		expect(scrollTo).toHaveBeenCalledTimes(1);
		// the same id again is a new request
		act(() => ref.current?.scrollTo("n50"));
		expect(scrollTo).toHaveBeenCalledTimes(2);
	});

	it("[ISSUE-3476-ITEM-15] keeps a renderer's state with its entry when rows are inserted above it", () => {
		const Stateful = (props: TreeViewRendererProps) => {
			const [mountedFor] = useState(props.id);
			return <div data-testid={"row"}>{`${mountedFor}|${props.id}`}</div>;
		};
		const { rerender, container } = render(
			<TreeView
				data={[node("a"), node("b")]}
				renderer={Stateful}
				onToggleExpanded={vi.fn()}
				onLoadChildren={vi.fn()}
			/>,
		);
		rerender(
			<TreeView
				data={[node("x"), node("a"), node("b")]}
				renderer={Stateful}
				onToggleExpanded={vi.fn()}
				onLoadChildren={vi.fn()}
			/>,
		);
		expect(labelsInDom(container)).toEqual(["x|x", "a|a", "b|b"]);
	});

	it("[ISSUE-3476-ITEM-15] renders every row of entries that share an id", () => {
		const consoleError = vi
			.spyOn(console, "error")
			.mockImplementation(() => undefined);
		const Label = (props: TreeViewRendererProps) => (
			<div data-testid={"row"}>{props.label}</div>
		);
		const first = node("dup", { label: "first" });
		const second = node("dup", { label: "second" });
		const { rerender, container } = render(
			<TreeView
				data={[first, second]}
				renderer={Label}
				onToggleExpanded={vi.fn()}
				onLoadChildren={vi.fn()}
			/>,
		);
		rerender(
			<TreeView
				data={[node("x"), first, second]}
				renderer={Label}
				onToggleExpanded={vi.fn()}
				onLoadChildren={vi.fn()}
			/>,
		);
		expect(labelsInDom(container)).toEqual(["x", "first", "second"]);
		// React reports two rows with the same key
		expect(consoleError).not.toHaveBeenCalled();
	});
});

// ─── Keyboard ────────────────────────────────────────────────────────────────

/** The entry with every `expanded` taken from the set, children included */
const withExpanded = (entry: TreeData, expanded: Set<string>): TreeData => ({
	...entry,
	expanded: expanded.has(entry.id),
	children: entry.children?.map((child) => withExpanded(child, expanded)),
});

interface ControlledTreeProps {
	tree: TreeData;
	/** The ids expanded (for the checkbox renderer's leaves: selected) at first */
	initial: string[];
	renderer?: TreeViewRenderer;
	onToggleExpanded?: (id: string) => void;
	onLoadChildren?: (id: string) => Promise<void> | void;
}

/** A tree whose expanded state follows onToggleExpanded, as an app keeps it */
const ControlledTree = (props: ControlledTreeProps) => {
	const { tree, initial, renderer, onToggleExpanded, onLoadChildren } = props;
	const [expanded, setExpanded] = React.useState(() => new Set(initial));
	const handleToggle = React.useCallback(
		(id: string) => {
			onToggleExpanded?.(id);
			setExpanded((prev) => {
				const next = new Set(prev);
				if (next.has(id)) next.delete(id);
				else next.add(id);
				return next;
			});
		},
		[onToggleExpanded],
	);
	const data = React.useMemo(
		() => withExpanded(tree, expanded),
		[tree, expanded],
	);
	return (
		<TreeView
			data={data}
			renderer={renderer}
			onToggleExpanded={handleToggle}
			onLoadChildren={onLoadChildren ?? noopAsync}
		/>
	);
};

/** The row element (treeitem) of the entry with the given id */
const rowOf = (id: string): HTMLElement => {
	const row = document.querySelector<HTMLElement>(
		`[role="treeitem"][data-id="${id}"]`,
	);
	if (!row) throw new Error(`no row for ${id}`);
	return row;
};

/** The ids of the rows in the Tab order, and "tree" for the list itself */
const tabStops = (): string[] => [
	...(screen.getByRole("tree").tabIndex === 0 ? ["tree"] : []),
	...screen
		.getAllByRole("treeitem")
		.filter((row) => row.tabIndex === 0)
		.map((row) => row.dataset.id ?? ""),
];

/** Presses the key on the element that has focus */
const press = (key: string, init?: KeyboardEventInit) => {
	const focused = document.activeElement;
	if (!focused) throw new Error("nothing has focus");
	fireEvent.keyDown(focused, { key, ...init });
};

const focusedId = () =>
	(document.activeElement as HTMLElement | null)?.dataset.id;

describe("TreeView keyboard", () => {
	/**
	 * root > folder > [x], leaf, locked-folder (expanded) > [y],
	 * closed-locked (collapsed) > [z]
	 */
	const TREE = node("root", {
		hasChildren: true,
		children: [
			node("folder", { hasChildren: true, children: [node("x")] }),
			node("leaf"),
			node("locked-folder", {
				hasChildren: true,
				expandLocked: true,
				children: [node("y")],
			}),
			node("closed-locked", {
				hasChildren: true,
				expandLocked: true,
				children: [node("z")],
			}),
		],
	});

	it("[ISSUE-3476-ITEM-11] makes the first row the tree's only tab stop, then the row focused last", () => {
		render(<ControlledTree tree={TREE} initial={["root"]} />);
		expect(tabStops()).toEqual(["root"]);
		// a click focuses the row
		act(() => rowOf("leaf").focus());
		expect(tabStops()).toEqual(["leaf"]);
	});

	it("[ISSUE-3476-ITEM-11] gives an empty tree no tab stop", () => {
		render(
			<TreeView data={[]} onToggleExpanded={noop} onLoadChildren={noopAsync} />,
		);
		expect(screen.getByRole("tree")).not.toHaveAttribute("tabindex");
	});

	it("[ISSUE-3476-ITEM-11] moves focus with ArrowDown, ArrowUp, Home and End, without wrapping", () => {
		render(<ControlledTree tree={TREE} initial={["root", "locked-folder"]} />);
		act(() => rowOf("root").focus());
		const visit = (key: string) => {
			press(key);
			return focusedId();
		};
		expect(
			["ArrowDown", "ArrowDown", "ArrowUp", "End", "ArrowDown"].map(visit),
		).toEqual(["folder", "leaf", "folder", "closed-locked", "closed-locked"]);
		expect(["Home", "ArrowUp"].map(visit)).toEqual(["root", "root"]);
		expect(tabStops()).toEqual(["root"]);
		// keys with a modifier are the app's or the browser's
		press("ArrowDown", { ctrlKey: true });
		press("End", { shiftKey: true });
		expect(focusedId()).toBe("root");
	});

	it("[ISSUE-3476-ITEM-11] expands with ArrowRight and collapses with ArrowLeft, and moves between parent and child", () => {
		const onToggleExpanded = vi.fn();
		render(
			<ControlledTree
				tree={TREE}
				initial={["root"]}
				onToggleExpanded={onToggleExpanded}
			/>,
		);
		act(() => rowOf("root").focus());
		// expanded: to the first child
		press("ArrowRight");
		expect(focusedId()).toBe("folder");
		// collapsed: expanded, focus stays
		press("ArrowRight");
		expect(onToggleExpanded).toHaveBeenLastCalledWith("folder");
		expect(rowOf("folder")).toHaveAttribute("aria-expanded", "true");
		expect(focusedId()).toBe("folder");
		press("ArrowRight");
		expect(focusedId()).toBe("x");
		// a leaf: nothing
		press("ArrowRight");
		expect(focusedId()).toBe("x");
		// a leaf: to its parent
		press("ArrowLeft");
		expect(focusedId()).toBe("folder");
		// expanded: collapsed, focus stays
		press("ArrowLeft");
		expect(rowOf("folder")).toHaveAttribute("aria-expanded", "false");
		expect(focusedId()).toBe("folder");
		// collapsed: to its parent
		press("ArrowLeft");
		expect(focusedId()).toBe("root");
		// a root has no parent
		press("ArrowLeft");
		expect(rowOf("root")).toHaveAttribute("aria-expanded", "false");
		press("ArrowLeft");
		expect(focusedId()).toBe("root");
		expect(onToggleExpanded.mock.calls).toEqual([
			["folder"],
			["folder"],
			["root"],
		]);
	});

	it("[ISSUE-3476-ITEM-11] loads an entry's children before ArrowRight expands it", async () => {
		const onToggleExpanded = vi.fn();
		const onLoadChildren = vi.fn(() => Promise.resolve());
		render(
			<ControlledTree
				tree={node("root", {
					hasChildren: true,
					children: [node("lazy", { hasChildren: true, children: null })],
				})}
				initial={["root"]}
				onToggleExpanded={onToggleExpanded}
				onLoadChildren={onLoadChildren}
			/>,
		);
		act(() => rowOf("lazy").focus());
		await settle(() => press("ArrowRight"));
		expect(onLoadChildren).toHaveBeenCalledExactlyOnceWith("lazy");
		expect(onToggleExpanded).toHaveBeenCalledExactlyOnceWith("lazy");
	});

	it("[ISSUE-3476-ITEM-11] leaves an entry with expandLocked expanded or collapsed", () => {
		const onToggleExpanded = vi.fn();
		render(
			<ControlledTree
				tree={TREE}
				initial={["root", "locked-folder"]}
				onToggleExpanded={onToggleExpanded}
			/>,
		);
		act(() => rowOf("closed-locked").focus());
		press("ArrowRight");
		press("Enter");
		expect(focusedId()).toBe("closed-locked");
		// expanded: ArrowLeft goes on to the parent, ArrowRight into the entry
		act(() => rowOf("locked-folder").focus());
		press("Enter");
		press("ArrowLeft");
		expect(focusedId()).toBe("root");
		act(() => rowOf("locked-folder").focus());
		press("ArrowRight");
		expect(focusedId()).toBe("y");
		expect(onToggleExpanded).not.toHaveBeenCalled();
	});

	it("[ISSUE-3476-ITEM-11] calls the entry's onClick on Enter, with a click on its row", () => {
		const onToggleExpanded = vi.fn();
		const clicks: unknown[][] = [];
		// React clears currentTarget once the handler returned
		const onClick = vi.fn((event: React.MouseEvent) => {
			clicks.push([
				event.type,
				event.detail,
				event.ctrlKey,
				(event.currentTarget as HTMLElement).dataset.id,
			]);
		});
		const tree = node("root", {
			hasChildren: true,
			children: [
				node("folder", { hasChildren: true, onClick, children: [node("x")] }),
				node("leaf", { onClick }),
			],
		});
		render(
			<ControlledTree
				tree={tree}
				initial={["root"]}
				onToggleExpanded={onToggleExpanded}
			/>,
		);
		act(() => rowOf("leaf").focus());
		press("Enter");
		act(() => rowOf("folder").focus());
		press("Enter", { ctrlKey: true });
		expect(clicks).toEqual([
			["click", 0, false, "leaf"],
			["click", 0, true, "folder"],
		]);
		// a folder with onClick is activated, not expanded
		expect(onToggleExpanded).not.toHaveBeenCalled();
	});

	it("[ISSUE-3476-ITEM-11] activates an entry for a click without a pointer on its row element only", () => {
		const onClick = vi.fn();
		render(
			<ControlledTree
				tree={node("root", { onClick })}
				initial={[]}
				renderer={createCapture().renderer}
			/>,
		);
		// a mouse click: the renderer's business
		fireEvent.click(rowOf("root"), { detail: 1 });
		fireEvent.click(screen.getByTestId("row"));
		expect(onClick).not.toHaveBeenCalled();
		// assistive technology clicks the row element itself
		fireEvent.click(rowOf("root"));
		expect(onClick).toHaveBeenCalledTimes(1);
	});

	it("[ISSUE-3476-ITEM-11] expands a folder without onClick on Enter, and leaves Space to the checkbox renderer", () => {
		const onToggleExpanded = vi.fn();
		render(
			<ControlledTree
				tree={TREE}
				initial={["root"]}
				onToggleExpanded={onToggleExpanded}
			/>,
		);
		act(() => rowOf("folder").focus());
		press("Enter");
		expect(rowOf("folder")).toHaveAttribute("aria-expanded", "true");
		press(" ");
		act(() => rowOf("leaf").focus());
		press("Enter");
		press(" ");
		expect(onToggleExpanded).toHaveBeenCalledExactlyOnceWith("folder");
	});

	it("[ISSUE-3476-ITEM-11] selects a checkbox renderer's leaf with Space and Enter, unless it is locked", () => {
		const onToggleExpanded = vi.fn();
		const tree = node("root", {
			hasChildren: true,
			children: [
				node("folder", { hasChildren: true, children: [node("x")] }),
				node("leaf"),
				node("locked-leaf", { expandLocked: true }),
			],
		});
		render(
			<ControlledTree
				tree={tree}
				initial={["root"]}
				renderer={TreeViewCheckboxSelectionRenderer}
				onToggleExpanded={onToggleExpanded}
			/>,
		);
		act(() => rowOf("leaf").focus());
		press(" ");
		expect(rowOf("leaf")).toHaveAttribute("aria-checked", "true");
		press("Enter");
		expect(rowOf("leaf")).toHaveAttribute("aria-checked", "false");
		act(() => rowOf("locked-leaf").focus());
		press(" ");
		press("Enter");
		// Space on a folder: nothing, it is not selectable
		act(() => rowOf("folder").focus());
		press(" ");
		expect(onToggleExpanded.mock.calls).toEqual([["leaf"], ["leaf"]]);
		// the row is the tab stop, not the checkboxes
		for (const checkbox of screen.getAllByRole("checkbox"))
			expect(checkbox).toHaveAttribute("tabindex", "-1");
	});

	it("[ISSUE-3476-ITEM-11] leaves Enter and Space to a control in the row, and every key to a text field", () => {
		const onToggleExpanded = vi.fn();
		const onClick = vi.fn();
		const ControlsRenderer = (props: TreeViewRendererProps) => (
			<div>
				<button tabIndex={-1}>{props.label} action</button>
				<input aria-label={`${props.label} note`} tabIndex={-1} />
			</div>
		);
		const tree = node("root", {
			hasChildren: true,
			expanded: true,
			children: [node("a", { onClick }), node("b", { onClick })],
		});
		render(
			<ControlledTree
				tree={tree}
				initial={["root"]}
				renderer={Object.assign(ControlsRenderer, { checkableLeaves: true })}
				onToggleExpanded={onToggleExpanded}
			/>,
		);
		const button = screen.getByRole("button", { name: "a action" });
		act(() => button.focus());
		// a control that got focus makes its row the tab stop
		expect(tabStops()).toEqual(["a"]);
		press("Enter");
		press(" ");
		expect(onClick).not.toHaveBeenCalled();
		expect(onToggleExpanded).not.toHaveBeenCalled();
		// the arrow keys still move between the rows
		press("ArrowDown");
		expect(focusedId()).toBe("b");
		const note = screen.getByRole("textbox", { name: "b note" });
		act(() => note.focus());
		press("ArrowUp");
		press("Home");
		press("Enter");
		expect(note).toHaveFocus();
		expect(onClick).not.toHaveBeenCalled();
	});

	it("[ISSUE-3476-ITEM-11] keeps the tab stop on the row focused last when rows change above it, and on its place when it is gone", () => {
		const tree = (children: TreeData[]) =>
			node("root", { hasChildren: true, expanded: true, children });
		const { rerender } = render(
			<TreeView
				data={tree([node("a"), node("b"), node("c")])}
				onToggleExpanded={noop}
				onLoadChildren={noopAsync}
			/>,
		);
		act(() => rowOf("b").focus());
		rerender(
			<TreeView
				data={tree([node("new"), node("a"), node("b"), node("c")])}
				onToggleExpanded={noop}
				onLoadChildren={noopAsync}
			/>,
		);
		expect(tabStops()).toEqual(["b"]);
		// b, the third row when it got focus, is gone: the third row now
		rerender(
			<TreeView
				data={tree([node("a"), node("c")])}
				onToggleExpanded={noop}
				onLoadChildren={noopAsync}
			/>,
		);
		expect(tabStops()).toEqual(["c"]);
	});

	it("[ISSUE-3476-ITEM-18] starts the tab stop on the selected entry, then keeps it on the row focused last", () => {
		const tree = (selected: string, expanded = true) =>
			node("root", {
				hasChildren: true,
				expanded: true,
				children: [
					node("a", { selected: selected === "a" }),
					node("folder", {
						hasChildren: true,
						expanded,
						selected: selected === "folder",
						children: [node("b", { selected: selected === "b" })],
					}),
				],
			});
		const { rerender } = render(
			<TreeView
				data={tree("b")}
				onToggleExpanded={noop}
				onLoadChildren={noopAsync}
			/>,
		);
		expect(tabStops()).toEqual(["b"]);
		// the selection moves before the tree got focus: so does the tab stop
		rerender(
			<TreeView
				data={tree("a")}
				onToggleExpanded={noop}
				onLoadChildren={noopAsync}
			/>,
		);
		expect(tabStops()).toEqual(["a"]);
		// the selected entry is under a collapsed one: the first row
		rerender(
			<TreeView
				data={tree("b", false)}
				onToggleExpanded={noop}
				onLoadChildren={noopAsync}
			/>,
		);
		expect(tabStops()).toEqual(["root"]);
		rerender(
			<TreeView
				data={tree("b")}
				onToggleExpanded={noop}
				onLoadChildren={noopAsync}
			/>,
		);
		expect(tabStops()).toEqual(["b"]);
		// once a row had focus, the row focused last
		act(() => rowOf("folder").focus());
		expect(tabStops()).toEqual(["folder"]);
		rerender(
			<TreeView
				data={tree("a")}
				onToggleExpanded={noop}
				onLoadChildren={noopAsync}
			/>,
		);
		expect(tabStops()).toEqual(["folder"]);
	});

	it("[ISSUE-3476-ITEM-2] collapses an expanded entry without children in data on ArrowLeft without loading, and loads them on the next expand", async () => {
		const onToggleExpanded = vi.fn();
		const onLoadChildren = vi.fn(() => Promise.resolve());
		render(
			<ControlledTree
				tree={node("root", {
					hasChildren: true,
					children: [node("lazy", { hasChildren: true, children: null })],
				})}
				initial={["root", "lazy"]}
				onToggleExpanded={onToggleExpanded}
				onLoadChildren={onLoadChildren}
			/>,
		);
		act(() => rowOf("lazy").focus());
		expect(rowOf("lazy")).toHaveAttribute("aria-expanded", "true");
		await settle(() => press("ArrowLeft"));
		expect(onLoadChildren).not.toHaveBeenCalled();
		expect(rowOf("lazy")).toHaveAttribute("aria-expanded", "false");
		expect(focusedId()).toBe("lazy");
		await settle(() => press("ArrowRight"));
		expect(onLoadChildren).toHaveBeenCalledExactlyOnceWith("lazy");
		expect(rowOf("lazy")).toHaveAttribute("aria-expanded", "true");
		expect(onToggleExpanded.mock.calls).toEqual([["lazy"], ["lazy"]]);
	});
});

// ─── Middle click ────────────────────────────────────────────────────────────

/** Fires the auxclick that a press of the given mouse button makes */
const auxClick = (element: Element, button: number) =>
	fireEvent(element, new MouseEvent("auxclick", { bubbles: true, button }));

describe("TreeView middle click", () => {
	it.each([
		["TreeViewDefaultRenderer", undefined],
		["TreeViewCheckboxSelectionRenderer", TreeViewCheckboxSelectionRenderer],
	])(
		"[ISSUE-3476-ITEM-28] %s calls onAuxClick for a middle click on an entry's icon or label, not for a right click",
		(_name, renderer) => {
			const onClick = vi.fn();
			const onAuxClick = vi.fn<(event: React.MouseEvent) => void>();
			render(
				<TreeView
					data={node("root", {
						hasChildren: true,
						expanded: true,
						children: [
							node("a", {
								icon: <span data-testid={"icon-a"} />,
								onClick,
								onAuxClick,
							}),
						],
					})}
					renderer={renderer}
					onToggleExpanded={noop}
					onLoadChildren={noopAsync}
				/>,
			);
			const targets = [screen.getByText("a"), screen.getByTestId("icon-a")];
			// browsers fire auxclick for every button but the primary one: the
			// right button (2), next to the context menu, and back (3) and forward (4)
			for (const target of targets)
				for (const button of [2, 3, 4]) auxClick(target, button);
			expect(onAuxClick).not.toHaveBeenCalled();
			for (const target of targets) auxClick(target, 1);
			expect(onAuxClick.mock.calls.map(([event]) => event.button)).toEqual([
				1, 1,
			]);
			expect(onClick).not.toHaveBeenCalled();
		},
	);

	it("[ISSUE-3476-ITEM-28] passes a custom renderer an onAuxClick that runs for the middle button only, with the renderer's element as currentTarget", () => {
		const targets: (string | null)[] = [];
		const onAuxClick = vi.fn((event: React.MouseEvent) => {
			targets.push(event.currentTarget.getAttribute("data-entry"));
		});
		const LinkRenderer = (props: TreeViewRendererProps) => (
			<div data-entry={props.id} onAuxClick={props.onAuxClick}>
				{props.label}
			</div>
		);
		render(
			<TreeView
				data={[node("a", { onAuxClick }), node("b")]}
				renderer={LinkRenderer}
				onToggleExpanded={noop}
				onLoadChildren={noopAsync}
			/>,
		);
		auxClick(screen.getByText("a"), 2);
		expect(onAuxClick).not.toHaveBeenCalled();
		auxClick(screen.getByText("a"), 1);
		expect(targets).toEqual(["a"]);
	});

	it("[ISSUE-3476-ITEM-28] keeps the onAuxClick it passes a renderer while the entry's handler stays the same, and passes none for an entry without one", () => {
		const handlersOf: Record<string, unknown[]> = { a: [], b: [] };
		const RecordingRenderer = (props: TreeViewRendererProps) => {
			handlersOf[props.id]?.push(props.onAuxClick);
			return <div>{props.label}</div>;
		};
		const tree = node("root", {
			hasChildren: true,
			children: [node("a", { onAuxClick: vi.fn() }), node("b")],
		});
		render(
			<ControlledTree
				tree={tree}
				initial={["root"]}
				renderer={RecordingRenderer}
			/>,
		);
		act(() => rowOf("root").focus());
		// the tab stop moves: every row renders again
		press("ArrowDown");
		expect(handlersOf.a.length).toBeGreaterThan(1);
		expect(new Set(handlersOf.a).size).toBe(1);
		expect(handlersOf.a[0]).toBeInstanceOf(Function);
		expect(handlersOf.b.length).toBeGreaterThan(1);
		expect(handlersOf.b.every((handler) => handler === undefined)).toBe(true);
	});
});
