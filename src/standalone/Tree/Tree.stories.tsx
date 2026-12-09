import React, { useCallback, useMemo, useRef, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
/* eslint-disable import/no-unresolved */
import {
	expect,
	fireEvent,
	fn,
	userEvent,
	waitFor,
	within,
} from "storybook/test";
/* eslint-enable import/no-unresolved */
import {
	Box,
	Button,
	CssBaseline,
	ThemeProvider,
	createTheme,
} from "@mui/material";
import type { Theme } from "@mui/material";
import { Folder, FolderOpen, InsertDriveFile } from "@mui/icons-material";
import TreeView from "./TreeView";
import type {
	TreeData,
	TreeDataFlat,
	TreeViewDispatch,
	TreeViewRendererProps,
} from "./TreeView";
import TreeViewCheckboxSelectionRenderer from "./TreeViewCheckboxSelectionRenderer";

// ─── Sample tree data ─────────────────────────────────────────────────────────

const buildSampleTree = (expanded: Set<string>): TreeData => ({
	id: "root",
	label: "Project root",
	icon: expanded.has("root") ? <FolderOpen /> : <Folder />,
	hasChildren: true,
	expanded: expanded.has("root"),
	children: [
		{
			id: "src",
			label: "src",
			icon: expanded.has("src") ? <FolderOpen /> : <Folder />,
			hasChildren: true,
			expanded: expanded.has("src"),
			children: [
				{
					id: "components",
					label: "components",
					icon: expanded.has("components") ? <FolderOpen /> : <Folder />,
					hasChildren: true,
					expanded: expanded.has("components"),
					children: [
						{
							id: "Button.tsx",
							label: "Button.tsx",
							icon: <InsertDriveFile />,
							hasChildren: false,
							expanded: false,
						},
						{
							id: "Input.tsx",
							label: "Input.tsx",
							icon: <InsertDriveFile />,
							hasChildren: false,
							expanded: false,
						},
					],
				},
				{
					id: "utils",
					label: "utils",
					icon: expanded.has("utils") ? <FolderOpen /> : <Folder />,
					hasChildren: true,
					expanded: expanded.has("utils"),
					children: [
						{
							id: "helpers.ts",
							label: "helpers.ts",
							icon: <InsertDriveFile />,
							hasChildren: false,
							expanded: false,
						},
					],
				},
			],
		},
		{
			id: "public",
			label: "public",
			icon: expanded.has("public") ? <FolderOpen /> : <Folder />,
			hasChildren: true,
			expanded: expanded.has("public"),
			children: [
				{
					id: "index.html",
					label: "index.html",
					icon: <InsertDriveFile />,
					hasChildren: false,
					expanded: false,
				},
			],
		},
		{
			id: "package.json",
			label: "package.json",
			icon: <InsertDriveFile />,
			hasChildren: false,
			expanded: false,
		},
	],
});

const EMPTY_FOREST: TreeDataFlat[] = [];

// ─── Meta ─────────────────────────────────────────────────────────────────────

const meta: Meta<typeof TreeView> = {
	title: "standalone/Tree/TreeView",
	component: TreeView,
	parameters: { layout: "centered" },
};

export default meta;

type Story = StoryObj<typeof TreeView>;

// ─── Helpers for the interaction stories ─────────────────────────────────────

/** Expanded ids, toggled per id */
const useToggleSet = (initial: string[]) => {
	const [set, setSet] = useState(() => new Set(initial));
	const toggle = useCallback((id: string) => {
		setSet((prev) => {
			const next = new Set(prev);
			if (next.has(id)) next.delete(id);
			else next.add(id);
			return next;
		});
	}, []);
	return [set, toggle] as const;
};

const leaf = (id: string, extra?: Partial<TreeData>): TreeData => ({
	id,
	label: id,
	icon: <InsertDriveFile />,
	hasChildren: false,
	expanded: false,
	...extra,
});

const folder = (
	id: string,
	children: TreeData[] | null,
	extra?: Partial<TreeData>,
): TreeData => ({
	id,
	label: id,
	icon: <Folder />,
	hasChildren: true,
	expanded: false,
	children,
	...extra,
});

/**
 * The tree with every `expanded` taken from the set. For leaves this is the
 * checkbox renderer's selection.
 */
const applyExpanded = (entry: TreeData, expanded: Set<string>): TreeData => ({
	...entry,
	expanded: expanded.has(entry.id),
	children: entry.children?.map((child) => applyExpanded(child, expanded)),
});

/** The row element that shows the given label */
const rowWithText = (canvasElement: HTMLElement, text: string): HTMLElement => {
	const label = within(canvasElement).getByText(text);
	const row = label.closest<HTMLElement>("[data-react-window-index]");
	if (!row) throw new Error(`no row for ${text}`);
	return row;
};

/** The scroll container of the tree (react-window's List element) */
const scrollerOf = (canvasElement: HTMLElement): HTMLElement => {
	const scroller = canvasElement.querySelector(
		"[data-react-window-index]",
	)?.parentElement;
	if (!scroller) throw new Error("no scroller");
	return scroller;
};

/** The checkbox input of the row that shows the given label */
const checkboxOf = (
	canvasElement: HTMLElement,
	text: string,
): HTMLInputElement => {
	const input = rowWithText(canvasElement, text).querySelector("input");
	if (!input) throw new Error(`no checkbox for ${text}`);
	return input;
};

/**
 * WCAG contrast ratio of a computed rgb() or rgba() color on an opaque
 * computed rgb() background: a translucent color is mixed with the background
 * first, as it shows on screen.
 */
const contrast = (color: string, background: string) => {
	const channels = (rgb: string) => (rgb.match(/[\d.]+/g) ?? []).map(Number);
	const below = channels(background).slice(0, 3);
	const [r, g, b, alpha = 1] = channels(color);
	const mixed = [r, g, b].map((v, i) => v * alpha + below[i] * (1 - alpha));
	const lum = (rgb: number[]) => {
		const [lr, lg, lb] = rgb.map((v) => {
			const c = v / 255;
			return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
		});
		return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
	};
	const [x, y] = [lum(mixed), lum(below)];
	return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

/** root (expanded) > src (collapsed) > [main.ts], public (collapsed) > [index.html], package.json */
const SMALL_TREE = folder("root", [
	folder("src", [leaf("main.ts")]),
	folder("public", [leaf("index.html")]),
	leaf("package.json"),
]);

/** root > leaf 0 … leaf 99 */
const LONG_TREE = folder(
	"root",
	Array.from({ length: 100 }, (_, i) => leaf(`leaf ${i}`)),
);

interface HarnessProps {
	tree: TreeData;
	initial: string[];
	renderer?: React.ComponentType<TreeViewRendererProps>;
	width?: number | string;
	height?: number;
	onToggleExpanded?: (id: string) => void;
	/** Buttons before and after the tree, for Tab order checks */
	withButtons?: boolean;
	treeRef?: React.Ref<TreeViewDispatch>;
}

/** A controlled tree: the set of expanded (or, for checkbox leaves, selected) ids */
const Harness = ({
	tree,
	initial,
	renderer,
	width = 320,
	height = 300,
	onToggleExpanded,
	withButtons,
	treeRef,
}: HarnessProps) => {
	const [expanded, toggle] = useToggleSet(initial);
	const handleToggle = useCallback(
		(id: string) => {
			onToggleExpanded?.(id);
			toggle(id);
		},
		[onToggleExpanded, toggle],
	);
	const handleLoad = useCallback(() => undefined, []);
	const data = useMemo(() => applyExpanded(tree, expanded), [tree, expanded]);
	return (
		<div>
			{withButtons && <button>Before the tree</button>}
			<Box sx={{ width, height, border: "1px solid #ccc" }}>
				<TreeView
					ref={treeRef}
					data={data}
					renderer={renderer}
					onToggleExpanded={handleToggle}
					onLoadChildren={handleLoad}
				/>
			</Box>
			{withButtons && <button>After the tree</button>}
		</div>
	);
};

// ─── Stories ──────────────────────────────────────────────────────────────────

const DefaultTreeStory = () => {
	const [expanded, setExpanded] = useState<Set<string>>(
		new Set(["root", "src"]),
	);

	const tree = buildSampleTree(expanded);

	const handleToggle = useCallback((id: string) => {
		setExpanded((prev) => {
			const next = new Set(prev);
			if (next.has(id)) next.delete(id);
			else next.add(id);
			return next;
		});
	}, []);

	const handleLoadChildren = useCallback(async () => {
		// children are already inline in this example
	}, []);

	return (
		<Box
			sx={{
				width: 300,
				height: 400,
				border: "1px solid #ccc",
				overflow: "hidden",
			}}
		>
			<TreeView
				data={tree}
				onToggleExpanded={handleToggle}
				onLoadChildren={handleLoadChildren}
				aria-label={"Project files"}
			/>
		</Box>
	);
};

export const Default: StoryObj<typeof TreeView> = {
	render: () => <DefaultTreeStory />,
	play: async ({ canvas }) => {
		// Root and src are expanded by default — verify nested items are visible
		await expect(
			await canvas.findByText("Project root", {}, { timeout: 5000 }),
		).toBeVisible();
		await expect(
			await canvas.findByText("src", {}, { timeout: 5000 }),
		).toBeVisible();
		await expect(
			await canvas.findByText("components", {}, { timeout: 5000 }),
		).toBeVisible();
		await expect(
			await canvas.findByText("utils", {}, { timeout: 5000 }),
		).toBeVisible();
		await expect(
			await canvas.findByText("public", {}, { timeout: 5000 }),
		).toBeVisible();
	},
};

// ─── Collapsed tree ───────────────────────────────────────────────────────────

const CollapsedTreeStory = () => {
	const [expanded, setExpanded] = useState<Set<string>>(new Set(["root"]));
	const tree = buildSampleTree(expanded);

	const handleToggle = useCallback((id: string) => {
		setExpanded((prev) => {
			const next = new Set(prev);
			if (next.has(id)) next.delete(id);
			else next.add(id);
			return next;
		});
	}, []);

	const handleLoadChildren = useCallback(async () => {}, []);

	return (
		<Box
			sx={{
				width: 300,
				height: 300,
				border: "1px solid #ccc",
				overflow: "hidden",
			}}
		>
			<TreeView
				data={tree}
				onToggleExpanded={handleToggle}
				onLoadChildren={handleLoadChildren}
			/>
		</Box>
	);
};

export const RootOnlyExpanded: StoryObj<typeof TreeView> = {
	render: () => <CollapsedTreeStory />,
};

// ─── Checkbox selection renderer ─────────────────────────────────────────────

const CheckboxTreeStory = () => {
	const [expanded, setExpanded] = useState<Set<string>>(
		new Set(["root", "src"]),
	);
	const tree = buildSampleTree(expanded);

	const handleToggle = useCallback((id: string) => {
		setExpanded((prev) => {
			const next = new Set(prev);
			if (next.has(id)) next.delete(id);
			else next.add(id);
			return next;
		});
	}, []);

	const handleLoadChildren = useCallback(async () => {}, []);

	return (
		<Box
			sx={{
				width: 320,
				height: 400,
				border: "1px solid #ccc",
				overflow: "hidden",
			}}
		>
			<TreeView
				data={tree}
				renderer={TreeViewCheckboxSelectionRenderer}
				onToggleExpanded={handleToggle}
				onLoadChildren={handleLoadChildren}
			/>
		</Box>
	);
};

export const CheckboxSelection: StoryObj<typeof TreeView> = {
	render: () => <CheckboxTreeStory />,
	parameters: { layout: "centered" },
};

// ─── Forest (multiple roots) ─────────────────────────────────────────────────

const buildSampleForest = (expanded: Set<string>): TreeDataFlat[] => {
	const folder = (
		id: string,
		label: string,
		parentId: string | null,
	): TreeDataFlat => ({
		id,
		label,
		icon: expanded.has(id) ? <FolderOpen /> : <Folder />,
		hasChildren: true,
		expanded: expanded.has(id),
		parentId,
	});
	const file = (id: string, label: string, parentId: string): TreeDataFlat => ({
		id,
		label,
		icon: <InsertDriveFile />,
		hasChildren: false,
		expanded: false,
		parentId,
	});
	// roots render in input order, so the order below is the display order
	return [
		folder("workspace-a", "Workspace A", null),
		folder("a-src", "src", "workspace-a"),
		file("a-index", "index.ts", "a-src"),
		file("a-readme", "README.md", "workspace-a"),
		folder("workspace-b", "Workspace B", null),
		file("b-readme", "README.md", "workspace-b"),
		folder("workspace-c", "Workspace C", null),
	];
};

const ForestStory = () => {
	const [expanded, setExpanded] = useState<Set<string>>(
		new Set(["workspace-a", "a-src", "workspace-b"]),
	);

	const forest = buildSampleForest(expanded);

	const handleToggle = useCallback((id: string) => {
		setExpanded((prev) => {
			const next = new Set(prev);
			if (next.has(id)) next.delete(id);
			else next.add(id);
			return next;
		});
	}, []);

	const handleLoadChildren = useCallback(async () => {}, []);

	return (
		<Box
			sx={{
				width: 320,
				height: 400,
				border: "1px solid #ccc",
				overflow: "hidden",
			}}
		>
			<TreeView
				data={forest}
				renderer={TreeViewCheckboxSelectionRenderer}
				onToggleExpanded={handleToggle}
				onLoadChildren={handleLoadChildren}
			/>
		</Box>
	);
};

export const Forest: StoryObj<typeof TreeView> = {
	render: () => <ForestStory />,
	play: async ({ canvas }) => {
		// all three roots render side by side, each keeping its own children
		await expect(
			await canvas.findByText("Workspace A", {}, { timeout: 5000 }),
		).toBeVisible();
		await expect(
			await canvas.findByText("Workspace B", {}, { timeout: 5000 }),
		).toBeVisible();
		await expect(
			await canvas.findByText("Workspace C", {}, { timeout: 5000 }),
		).toBeVisible();
		await expect(
			await canvas.findByText("index.ts", {}, { timeout: 5000 }),
		).toBeVisible();
	},
};

// ─── Empty tree ──────────────────────────────────────────────────────────────

const EmptyTreeStory = () => {
	const handleToggle = useCallback(() => {}, []);
	const handleLoadChildren = useCallback(async () => {}, []);

	return (
		<Box
			sx={{
				width: 320,
				height: 120,
				border: "1px solid #ccc",
				overflow: "hidden",
			}}
		>
			<TreeView
				data={EMPTY_FOREST}
				onToggleExpanded={handleToggle}
				onLoadChildren={handleLoadChildren}
			/>
		</Box>
	);
};

export const Empty: StoryObj<typeof TreeView> = {
	render: () => <EmptyTreeStory />,
};

export const Issue3476Item12CheckboxesHaveNames: Story = {
	render: () => <CheckboxTreeStory />,
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3476-ITEM-12: the leaf checkboxes of `TreeViewCheckboxSelectionRenderer` have no accessible name; the label next to them is not associated. Fails the axe rule `label`.",
			},
		},
		a11y: {
			test: "error",
			options: { runOnly: { type: "rule", values: ["label"] } },
		},
	},
	play: async ({ canvas }) => {
		// the last row holds the checkbox; axe has to see it
		await expect(
			await canvas.findByText("package.json", {}, { timeout: 5000 }),
		).toBeVisible();
		await expect(canvas.getAllByRole("checkbox")).toHaveLength(1);
	},
};

const FocusFollowsIndexStory = () => {
	const [expanded, toggle] = useToggleSet(["root"]);
	const data = useMemo(() => applyExpanded(SMALL_TREE, expanded), [expanded]);
	const expandPublic = useCallback(() => toggle("public"), [toggle]);
	const handleLoad = useCallback(() => undefined, []);
	return (
		<div>
			<Button onClick={expandPublic}>Expand public</Button>
			<Box sx={{ width: 320, height: 300, border: "1px solid #ccc" }}>
				<TreeView
					data={data}
					renderer={TreeViewCheckboxSelectionRenderer}
					onToggleExpanded={toggle}
					onLoadChildren={handleLoad}
				/>
			</Box>
		</div>
	);
};

export const Issue3476Item15FocusStaysWithItsEntry: Story = {
	render: () => <FocusFollowsIndexStory />,
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3476-ITEM-15: rows are keyed by their list index. With focus on the `package.json` checkbox, an update that expands `public` above it (a lazy load finishing, a refetch) leaves focus on the same row position, which now shows `index.html`; Space would select the wrong entry.",
			},
		},
	},
	play: async ({ canvas, canvasElement }) => {
		await canvas.findByText("package.json", {}, { timeout: 5000 });
		// the tree settles (its tab stop and the scroll position the list reports) after the first rows
		// render; focusing before that can lose the focus under load
		await waitFor(() => expect(tabStopsOf(canvasElement)).toEqual(["root"]));
		checkboxOf(canvasElement, "package.json").focus();
		// a data update that does not move focus (fireEvent does not focus the button)
		await fireEvent.click(
			canvas.getByRole("button", { name: "Expand public" }),
		);
		await canvas.findByText("index.html");
		// package.json is the fifth row now, which the virtualized list draws once
		// it has measured itself, and focus goes back to it then
		await canvas.findByText("package.json", {}, { timeout: 5000 });
		const row = document.activeElement?.closest("[data-react-window-index]");
		await expect(row).toHaveTextContent("package.json");
	},
};

export const Issue3476Item16KeepsFocusWhenScrolledAway: Story = {
	render: () => (
		<Harness
			tree={LONG_TREE}
			initial={["root"]}
			renderer={TreeViewCheckboxSelectionRenderer}
			height={200}
		/>
	),
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3476-ITEM-16: when the row that holds focus is scrolled out of react-window's rendered range, it unmounts and focus falls back to the page body, so the next Tab starts over.",
			},
		},
	},
	play: async ({ canvas, canvasElement }) => {
		await canvas.findByText("leaf 0", {}, { timeout: 5000 });
		const box = checkboxOf(canvasElement, "leaf 0");
		box.focus();
		await expect(box).toHaveFocus();
		const scroller = scrollerOf(canvasElement);
		scroller.scrollTop = scroller.scrollHeight;
		// the last row, which the virtualized list draws once it has measured itself
		await canvas.findByText("leaf 99", {}, { timeout: 5000 });
		await expect(document.activeElement).not.toBe(document.body);
		await expect(canvasElement.contains(document.activeElement)).toBe(true);
	},
};

export const Issue3476Item16FocusReturnsWhenScrolledBack: Story = {
	render: () => (
		<Harness tree={LONG_TREE} initial={["root"]} height={200} withButtons />
	),
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3476-ITEM-16: when the focused row is scrolled out of the rendered range, the list takes over its focus, with the rows' focus ring, and the arrow keys move on from the row's entry. Once the row is rendered again, focus goes back to it, unless focus left the tree meanwhile.",
			},
		},
	},
	play: async ({ canvas, canvasElement }) => {
		await canvas.findByText("leaf 10", {}, { timeout: 5000 });
		const scroller = scrollerOf(canvasElement);
		const tree = canvas.getByRole("tree");
		const after = canvas.getByRole("button", { name: "After the tree" });
		canvas.getByRole("button", { name: "Before the tree" }).focus();
		await userEvent.tab();
		await userEvent.keyboard("{ArrowDown}");
		await expect(rowById(canvasElement, "leaf 0")).toHaveFocus();
		// scrolled away: the list holds focus and is the tab stop
		scroller.scrollTop = scroller.scrollHeight;
		await waitFor(() => expect(canvas.queryByText("leaf 0")).toBeNull());
		await waitFor(() => expect(tree).toHaveFocus());
		const ring = getComputedStyle(tree);
		await expect(`${ring.outlineStyle} ${ring.outlineWidth}`).toBe("solid 2px");
		await waitFor(() => expect(tabStopsOf(canvasElement)).toEqual(["tree"]));
		// scrolled back: the row has focus again
		scroller.scrollTop = 0;
		await waitFor(() => expect(rowById(canvasElement, "leaf 0")).toHaveFocus());
		await waitFor(() => expect(tabStopsOf(canvasElement)).toEqual(["leaf 0"]));
		// the arrow keys on the list move on from the row scrolled away
		scroller.scrollTop = scroller.scrollHeight;
		await waitFor(() => expect(tree).toHaveFocus());
		await userEvent.keyboard("{ArrowDown}");
		await waitFor(() => expect(rowById(canvasElement, "leaf 1")).toHaveFocus());
		await waitFor(() =>
			expectInView(scroller, rowById(canvasElement, "leaf 1")),
		);
		// focus that left the tree stays where it went
		scroller.scrollTop = scroller.scrollHeight;
		await waitFor(() => expect(tree).toHaveFocus());
		await userEvent.tab();
		await expect(after).toHaveFocus();
		scroller.scrollTop = 0;
		await waitFor(() => expect(tabStopsOf(canvasElement)).toEqual(["leaf 1"]));
		await expect(after).toHaveFocus();
		// and so does focus that went to the page (a click on its empty part)
		await userEvent.tab({ shift: true });
		await expect(rowById(canvasElement, "leaf 1")).toHaveFocus();
		scroller.scrollTop = scroller.scrollHeight;
		await waitFor(() => expect(tree).toHaveFocus());
		tree.blur();
		await expect(document.body).toHaveFocus();
		scroller.scrollTop = 0;
		await waitFor(() => expect(tabStopsOf(canvasElement)).toEqual(["leaf 1"]));
		await expect(document.body).toHaveFocus();
	},
};

/** SMALL_TREE with root and src expanded, and a button that collapses src */
const CollapsedFromOutsideStory = () => {
	const [expanded, toggle] = useToggleSet(["root", "src"]);
	const data = useMemo(() => applyExpanded(SMALL_TREE, expanded), [expanded]);
	const collapseSrc = useCallback(() => toggle("src"), [toggle]);
	const handleLoad = useCallback(() => undefined, []);
	return (
		<div>
			<Button onClick={collapseSrc}>Collapse src</Button>
			<Box sx={{ width: 320, height: 300, border: "1px solid #ccc" }}>
				<TreeView
					aria-label="Files"
					data={data}
					renderer={TreeViewCheckboxSelectionRenderer}
					onToggleExpanded={toggle}
					onLoadChildren={handleLoad}
				/>
			</Box>
		</div>
	);
};

export const Issue3476Item15FocusMovesOnWhenItsEntryIsHidden: Story = {
	render: () => <CollapsedFromOutsideStory />,
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3476-ITEM-15: the rows are keyed by entry, so an update that hides the focused entry (here: its folder collapses) unmounts its row. Focus then moves to the row in its place, which becomes the tree's tab stop, instead of falling to the page.",
			},
		},
	},
	play: async ({ canvas, canvasElement }) => {
		await canvas.findByText("package.json", {}, { timeout: 5000 });
		rowById(canvasElement, "main.ts").focus();
		// a data update that does not move focus (fireEvent does not focus the button)
		await fireEvent.click(canvas.getByRole("button", { name: "Collapse src" }));
		await waitFor(() => expect(canvas.queryByText("main.ts")).toBeNull());
		await expect(rowById(canvasElement, "public")).toHaveFocus();
		await waitFor(() => expect(tabStopsOf(canvasElement)).toEqual(["public"]));
	},
};

const ScrollOnMountStory = () => {
	const ref = useRef<TreeViewDispatch>(null);
	// as an app does to reveal the selected entry when the tree appears
	React.useEffect(() => {
		ref.current?.scrollTo("leaf 80");
	}, []);
	return (
		<Harness tree={LONG_TREE} initial={["root"]} height={200} treeRef={ref} />
	);
};

export const Issue3476Item7ScrollToRightAfterMount: Story = {
	render: () => <ScrollOnMountStory />,
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3476-ITEM-7: `scrollTo` from an effect that runs when the tree mounts happens before react-window has measured the list. It aligns the row as if the list were 0px high, so the target ends up just above the visible area.",
			},
		},
	},
	play: async ({ canvas, canvasElement }) => {
		const target = await canvas.findByText("leaf 80", {}, { timeout: 5000 });
		const scroller = scrollerOf(canvasElement);
		await waitFor(async () => {
			const box = scroller.getBoundingClientRect();
			const row = target.getBoundingClientRect();
			await expect(row.top, "row top vs list top").toBeGreaterThanOrEqual(
				box.top - 0.5,
			);
			await expect(row.bottom, "row bottom vs list bottom").toBeLessThanOrEqual(
				box.bottom + 0.5,
			);
		});
	},
};

export const Issue3476Item11ExpandsWithKeyboard: Story = {
	args: { onToggleExpanded: fn() },
	render: (args) => (
		<Harness
			tree={SMALL_TREE}
			initial={["root"]}
			onToggleExpanded={args.onToggleExpanded}
			withButtons
		/>
	),
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3476-ITEM-11: nothing in the default renderer's rows is focusable, so Tab reaches no row (in Chromium at most the scroll container itself) and no key expands an entry. Expected (WAI-ARIA tree pattern): Tab moves focus to a row, ArrowDown moves to the next row, and ArrowRight expands a collapsed folder.",
			},
		},
	},
	play: async ({ args, canvas, canvasElement }) => {
		await canvas.findByText("package.json", {}, { timeout: 5000 });
		canvas.getByRole("button", { name: "Before the tree" }).focus();
		await userEvent.tab();
		const focused = document.activeElement;
		await expect(
			focused instanceof HTMLElement &&
				focused.closest("[data-react-window-index]") !== null &&
				canvasElement.contains(focused),
			"Tab moves focus to a row of the tree",
		).toBe(true);
		await userEvent.keyboard("{ArrowDown}");
		await userEvent.keyboard("{ArrowRight}");
		await expect(args.onToggleExpanded).toHaveBeenCalledTimes(1);
		await expect(args.onToggleExpanded).toHaveBeenCalledWith("src");
	},
};

export const Issue3476Item11ScrollerReachableByKeyboard: Story = {
	render: () => <Harness tree={LONG_TREE} initial={["root"]} height={200} />,
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3476-ITEM-11: with the default renderer, a tree that scrolls contains nothing focusable, so keyboard users cannot scroll it in browsers that do not make scroll containers focusable. Fails the axe rule `scrollable-region-focusable`.",
			},
		},
		a11y: {
			test: "error",
			options: {
				runOnly: { type: "rule", values: ["scrollable-region-focusable"] },
			},
		},
	},
	play: async ({ canvas, canvasElement }) => {
		// Wait for a row beyond the overscan: it renders only once react-window
		// has measured the list. Before that every rendered row fits the box,
		// axe sees no hidden content and skips the rule, and the story would pass.
		await canvas.findByText("leaf 10", {}, { timeout: 5000 });
		// precondition: the tree overflows its box
		const scroller = scrollerOf(canvasElement);
		await expect(scroller.scrollHeight).toBeGreaterThan(
			scroller.clientHeight + 24,
		);
	},
};

/** The row element (treeitem) of the entry with the given id */
const rowById = (canvasElement: HTMLElement, id: string): HTMLElement => {
	const row = canvasElement.querySelector<HTMLElement>(
		`[role="treeitem"][data-id="${id}"]`,
	);
	if (!row) throw new Error(`no row for ${id}`);
	return row;
};

/** The ids of the tree's rows in the Tab order, and "tree" for the list itself */
const tabStopsOf = (canvasElement: HTMLElement): string[] => {
	const tree = canvasElement.querySelector<HTMLElement>('[role="tree"]');
	if (!tree) throw new Error("no tree");
	return [
		...(tree.tabIndex === 0 ? ["tree"] : []),
		...Array.from(tree.querySelectorAll<HTMLElement>('[role="treeitem"]'))
			.filter((row) => row.tabIndex === 0)
			.map((row) => row.dataset.id ?? ""),
	];
};

/** Expects the row to be fully inside the scroll container's box */
const expectInView = async (scroller: HTMLElement, row: HTMLElement) => {
	const box = scroller.getBoundingClientRect();
	const rect = row.getBoundingClientRect();
	await expect(rect.top, "row top vs list top").toBeGreaterThanOrEqual(
		box.top - 0.5,
	);
	await expect(rect.bottom, "row bottom vs list bottom").toBeLessThanOrEqual(
		box.bottom + 0.5,
	);
};

export const Issue3476Item11ArrowKeys: Story = {
	args: { onToggleExpanded: fn() },
	render: (args) => (
		<Harness
			tree={SMALL_TREE}
			initial={["root"]}
			onToggleExpanded={args.onToggleExpanded}
			withButtons
		/>
	),
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3476-ITEM-11: the tree is one tab stop, the row focused last (at first the first row), with a focus ring. ArrowRight moves from an expanded entry to its first child and expands a collapsed one, ArrowLeft collapses an expanded entry and moves from any other to its parent, ArrowDown, ArrowUp, Home and End move between the rows. Tab leaves the tree, Shift+Tab comes back to the same row.",
			},
		},
	},
	play: async ({ args, canvas, canvasElement }) => {
		await canvas.findByText("package.json", {}, { timeout: 5000 });
		const row = (id: string) => rowById(canvasElement, id);
		await waitFor(() => expect(tabStopsOf(canvasElement)).toEqual(["root"]));
		canvas.getByRole("button", { name: "Before the tree" }).focus();
		await userEvent.tab();
		await expect(row("root")).toHaveFocus();
		const ring = getComputedStyle(row("root"));
		await expect(`${ring.outlineStyle} ${ring.outlineWidth}`).toBe("solid 2px");
		// an expanded entry: to its first child
		await userEvent.keyboard("{ArrowRight}");
		await expect(row("src")).toHaveFocus();
		// a collapsed entry: expanded, focus stays
		await userEvent.keyboard("{ArrowRight}");
		await expect(args.onToggleExpanded).toHaveBeenCalledTimes(1);
		await expect(args.onToggleExpanded).toHaveBeenLastCalledWith("src");
		await waitFor(() =>
			expect(row("src")).toHaveAttribute("aria-expanded", "true"),
		);
		await expect(row("src")).toHaveFocus();
		await userEvent.keyboard("{ArrowRight}");
		await expect(row("main.ts")).toHaveFocus();
		// a leaf: nothing
		await userEvent.keyboard("{ArrowRight}");
		await expect(row("main.ts")).toHaveFocus();
		// a leaf: to its parent; an expanded entry: collapsed, focus stays
		await userEvent.keyboard("{ArrowLeft}");
		await expect(row("src")).toHaveFocus();
		await userEvent.keyboard("{ArrowLeft}");
		await expect(args.onToggleExpanded).toHaveBeenCalledTimes(2);
		await expect(args.onToggleExpanded).toHaveBeenLastCalledWith("src");
		await waitFor(() =>
			expect(row("src")).toHaveAttribute("aria-expanded", "false"),
		);
		await expect(row("src")).toHaveFocus();
		// a collapsed entry: to its parent
		await userEvent.keyboard("{ArrowLeft}");
		await expect(row("root")).toHaveFocus();
		await userEvent.keyboard("{End}");
		await expect(row("package.json")).toHaveFocus();
		// no wrapping
		await userEvent.keyboard("{ArrowDown}");
		await expect(row("package.json")).toHaveFocus();
		await userEvent.keyboard("{ArrowUp}");
		await expect(row("public")).toHaveFocus();
		await userEvent.keyboard("{Home}");
		await expect(row("root")).toHaveFocus();
		await userEvent.keyboard("{ArrowUp}");
		await expect(row("root")).toHaveFocus();
		await userEvent.keyboard("{ArrowDown}{ArrowDown}");
		await expect(row("public")).toHaveFocus();
		await waitFor(() => expect(tabStopsOf(canvasElement)).toEqual(["public"]));
		// one tab stop: Tab leaves the tree, Shift+Tab comes back to the same row
		await userEvent.tab();
		await expect(
			canvas.getByRole("button", { name: "After the tree" }),
		).toHaveFocus();
		await userEvent.tab({ shift: true });
		await expect(row("public")).toHaveFocus();
		await expect(args.onToggleExpanded).toHaveBeenCalledTimes(2);
	},
};

export const Issue3476Item11CheckboxRendererKeys: Story = {
	args: { onToggleExpanded: fn() },
	render: (args) => (
		<Harness
			tree={folder("root", [
				folder("src", [leaf("main.ts")]),
				leaf("README.md"),
			])}
			initial={["root"]}
			renderer={TreeViewCheckboxSelectionRenderer}
			onToggleExpanded={args.onToggleExpanded}
			withButtons
		/>
	),
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3476-ITEM-11: with `TreeViewCheckboxSelectionRenderer`, the rows are the tab stop as well, and the checkboxes are not. A leaf under a collapsed folder is reached with ArrowRight and selected with Space; Enter selects a leaf without `onClick` too.",
			},
		},
	},
	play: async ({ args, canvas, canvasElement }) => {
		await canvas.findByText("README.md", {}, { timeout: 5000 });
		const row = (id: string) => rowById(canvasElement, id);
		canvas.getByRole("button", { name: "Before the tree" }).focus();
		await userEvent.tab();
		await expect(row("root")).toHaveFocus();
		await userEvent.keyboard("{ArrowDown}{ArrowRight}");
		await expect(args.onToggleExpanded).toHaveBeenLastCalledWith("src");
		await canvas.findByText("main.ts");
		await userEvent.keyboard("{ArrowRight}");
		await expect(row("main.ts")).toHaveFocus();
		await userEvent.keyboard(" ");
		await expect(args.onToggleExpanded).toHaveBeenLastCalledWith("main.ts");
		await waitFor(() =>
			expect(row("main.ts")).toHaveAttribute("aria-checked", "true"),
		);
		await expect(
			canvas.getByRole("checkbox", { name: "main.ts" }),
		).toBeChecked();
		await userEvent.keyboard("{ArrowDown}{Enter}");
		await expect(row("README.md")).toHaveFocus();
		await expect(args.onToggleExpanded).toHaveBeenLastCalledWith("README.md");
		await waitFor(() =>
			expect(row("README.md")).toHaveAttribute("aria-checked", "true"),
		);
		await expect(args.onToggleExpanded).toHaveBeenCalledTimes(3);
		// the checkboxes are no tab stops: Tab leaves the tree
		await userEvent.tab();
		await expect(
			canvas.getByRole("button", { name: "After the tree" }),
		).toHaveFocus();
	},
};

export const Issue3476Item11KeepsFocusedRowInView: Story = {
	render: () => (
		<Harness tree={LONG_TREE} initial={["root"]} height={200} withButtons />
	),
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3476-ITEM-11: in a tree that scrolls, End, Home, PageDown and PageUp move focus to rows that are not rendered yet and scroll them into view. While the row focused last is scrolled away, the list itself is the tab stop, and Shift+Tab into it focuses that row again, scrolled into view.",
			},
		},
	},
	play: async ({ canvas, canvasElement }) => {
		await canvas.findByText("leaf 10", {}, { timeout: 5000 });
		const scroller = scrollerOf(canvasElement);
		const focused = () => {
			const element = document.activeElement;
			if (!(element instanceof HTMLElement)) throw new Error("no focus");
			return element;
		};
		canvas.getByRole("button", { name: "Before the tree" }).focus();
		await userEvent.tab();
		await expect(rowById(canvasElement, "root")).toHaveFocus();
		await userEvent.keyboard("{End}");
		await waitFor(() =>
			expect(rowById(canvasElement, "leaf 99")).toHaveFocus(),
		);
		await waitFor(() => expectInView(scroller, focused()));
		await userEvent.keyboard("{Home}");
		await waitFor(() => expect(rowById(canvasElement, "root")).toHaveFocus());
		await waitFor(() => expectInView(scroller, focused()));
		// PageDown and PageUp: by the rows in view, less one (8 of 8.3 in 200px)
		await userEvent.keyboard("{PageDown}");
		await waitFor(() => expect(rowById(canvasElement, "leaf 7")).toHaveFocus());
		await userEvent.keyboard("{PageDown}");
		await waitFor(() =>
			expect(rowById(canvasElement, "leaf 15")).toHaveFocus(),
		);
		await waitFor(() => expectInView(scroller, focused()));
		await userEvent.keyboard("{PageUp}");
		await waitFor(() => expect(rowById(canvasElement, "leaf 7")).toHaveFocus());
		await waitFor(() => expectInView(scroller, focused()));
		// the row focused last scrolled away: the list is the tab stop
		await userEvent.tab();
		await expect(
			canvas.getByRole("button", { name: "After the tree" }),
		).toHaveFocus();
		scroller.scrollTop = 2000;
		await waitFor(() => expect(canvas.queryByText("leaf 7")).toBeNull());
		await waitFor(() => expect(tabStopsOf(canvasElement)).toEqual(["tree"]));
		await userEvent.tab({ shift: true });
		await waitFor(() => expect(rowById(canvasElement, "leaf 7")).toHaveFocus());
		await waitFor(() => expectInView(scroller, focused()));
		// the list stops being a tab stop once react-window reports the rows it
		// rendered, an effect after the row got focus
		await waitFor(() => expect(tabStopsOf(canvasElement)).toEqual(["leaf 7"]));
	},
};

const LockedLeafTreeStory = () => {
	const [selected, setSelected] = useState<Set<string>>(
		new Set(["defibrillator"]),
	);

	const handleToggle = useCallback((id: string) => {
		setSelected((prev) => {
			const next = new Set(prev);
			if (next.has(id)) next.delete(id);
			else next.add(id);
			return next;
		});
	}, []);

	const handleLoadChildren = useCallback(async () => {}, []);

	const leaf = (id: string, label: string, locked?: boolean): TreeData => ({
		id,
		label,
		icon: <InsertDriveFile />,
		hasChildren: false,
		expanded: selected.has(id),
		expandLocked: locked,
	});

	return (
		<Box
			sx={{
				width: 320,
				height: 160,
				border: "1px solid #ccc",
				overflow: "hidden",
			}}
		>
			<TreeView
				data={{
					id: "devices",
					label: "Devices",
					icon: <FolderOpen />,
					hasChildren: true,
					expanded: true,
					children: [
						leaf("pump", "Infusion pump"),
						leaf("defibrillator", "Defibrillator (locked)", true),
						leaf("ventilator", "Ventilator"),
						leaf("monitor", "Monitor (locked)", true),
					],
				}}
				renderer={TreeViewCheckboxSelectionRenderer}
				onToggleExpanded={handleToggle}
				onLoadChildren={handleLoadChildren}
			/>
		</Box>
	);
};

export const Issue3476Item13LockedLeafCheckboxDisabled: Story = {
	render: () => <LockedLeafTreeStory />,
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3476-ITEM-13: the checkbox of a leaf with `expandLocked` is disabled and keeps its checked state, also when Space is pressed on its row (ISSUE-3476-ITEM-11: the rows are the tree's focus targets).",
			},
		},
		a11y: { test: "error" },
	},
	play: async ({ canvas, userEvent }) => {
		// the virtualized list draws the rows that fit its first size estimate and
		// the rest once it has measured itself, so wait for the last row
		const monitor = await canvas.findByRole(
			"checkbox",
			{ name: "Monitor (locked)" },
			{ timeout: 5000 },
		);
		const pump = canvas.getByRole("checkbox", { name: "Infusion pump" });
		const defibrillator = canvas.getByRole("checkbox", {
			name: "Defibrillator (locked)",
		});
		const ventilator = canvas.getByRole("checkbox", { name: "Ventilator" });
		await expect(defibrillator).toBeDisabled();
		await expect(defibrillator).toBeChecked();
		await expect(monitor).toBeDisabled();
		await expect(monitor).not.toBeChecked();
		await expect(pump).toBeEnabled();
		// Space on a locked leaf's row leaves it as it is, on the next leaf's row
		// it toggles that one
		const rowOf = (checkbox: HTMLElement) => {
			const row = checkbox.closest<HTMLElement>('[role="treeitem"]');
			if (!row) throw new Error("no row");
			return row;
		};
		rowOf(pump).focus();
		await userEvent.keyboard("{ArrowDown}");
		await expect(rowOf(defibrillator)).toHaveFocus();
		await userEvent.keyboard(" ");
		await userEvent.keyboard("{ArrowDown}");
		await expect(rowOf(ventilator)).toHaveFocus();
		await userEvent.keyboard(" ");
		await waitFor(() => expect(ventilator).toBeChecked());
		await expect(defibrillator).toBeChecked();
	},
};

export const Issue3476Item10ExposesATree: Story = {
	render: () => <DefaultTreeStory />,
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3476-ITEM-10: the list is a `tree` and every row a `treeitem` with its level, its position among its siblings and, for a folder, whether it is expanded.",
			},
		},
		a11y: { test: "error" },
	},
	play: async ({ canvas }) => {
		// the last row: react-window renders every row once it has measured the list
		await canvas.findByRole(
			"treeitem",
			{ name: "package.json" },
			{ timeout: 5000 },
		);
		await expect(canvas.getByRole("tree")).not.toHaveAttribute(
			"aria-multiselectable",
		);
		const aria = (name: string) => {
			const item = canvas.getByRole("treeitem", { name });
			return [
				item.getAttribute("aria-level"),
				item.getAttribute("aria-posinset"),
				item.getAttribute("aria-setsize"),
				item.getAttribute("aria-expanded"),
			];
		};
		await expect(aria("Project root")).toEqual(["1", "1", "1", "true"]);
		await expect(aria("src")).toEqual(["2", "1", "3", "true"]);
		await expect(aria("utils")).toEqual(["3", "2", "2", "false"]);
		await expect(aria("public")).toEqual(["2", "2", "3", "false"]);
		await expect(aria("package.json")).toEqual(["2", "3", "3", null]);
	},
};

interface LazyLoadingStoryProps {
	renderer?: React.ComponentType<TreeViewRendererProps>;
	onLoadChildren?: (id: string) => void;
}

/**
 * root > lazy folder, second lazy folder: the children of both load until
 * Finish loading is clicked
 */
const LazyLoadingStory = ({
	renderer,
	onLoadChildren,
}: LazyLoadingStoryProps) => {
	const [expanded, toggle] = useToggleSet(["root"]);
	const [loaded, setLoaded] = useState<string[]>([]);
	const pending = useRef<{ id: string; resolve: () => void }[]>([]);
	const handleLoad = useCallback(
		(id: string) => {
			onLoadChildren?.(id);
			return new Promise<void>((resolve) => {
				pending.current.push({ id, resolve });
			});
		},
		[onLoadChildren],
	);
	const handleFinish = useCallback(() => {
		const loads = pending.current;
		pending.current = [];
		// the children are in data before the promises resolve
		setLoaded((prev) => [...prev, ...loads.map((load) => load.id)]);
		loads.forEach((load) => load.resolve());
	}, []);
	const data = useMemo(
		() =>
			applyExpanded(
				folder("root", [
					folder(
						"lazy folder",
						loaded.includes("lazy folder") ? [leaf("lazy child")] : null,
					),
					folder(
						"second lazy folder",
						loaded.includes("second lazy folder")
							? [leaf("second lazy child")]
							: null,
					),
				]),
				expanded,
			),
		[expanded, loaded],
	);
	return (
		<div>
			<Button onClick={handleFinish}>Finish loading</Button>
			<Box sx={{ width: 320, height: 200, border: "1px solid #ccc" }}>
				<TreeView
					aria-label="Files"
					data={data}
					renderer={renderer}
					onToggleExpanded={toggle}
					onLoadChildren={handleLoad}
				/>
			</Box>
		</div>
	);
};

const playLoadingState: Story["play"] = async ({
	args,
	canvas,
	canvasElement,
}) => {
	const label = await canvas.findByText("lazy folder", {}, { timeout: 5000 });
	const row = rowById(canvasElement, "lazy folder");
	const labelLeft = label.getBoundingClientRect().left;
	const chevron = within(row).getByTestId("KeyboardArrowUpIcon");
	const chevronBox = chevron.getBoundingClientRect();
	await userEvent.click(chevron);
	await waitFor(() => expect(row).toHaveAttribute("aria-busy", "true"));
	await expect(args.onLoadChildren).toHaveBeenCalledTimes(1);
	await expect(args.onLoadChildren).toHaveBeenCalledWith("lazy folder");
	// a spinner in the chevron's place, which leaves the row's name alone
	await expect(within(row).queryByTestId("KeyboardArrowUpIcon")).toBeNull();
	const spinner = within(row).getByRole("progressbar", { hidden: true });
	await expect(spinner).toBeVisible();
	const spinnerBox = spinner.getBoundingClientRect();
	await expect(
		spinnerBox.left + spinnerBox.width / 2,
		"spinner centered where the chevron was",
	).toBeCloseTo(chevronBox.left + chevronBox.width / 2, 0);
	await expect(spinnerBox.top + spinnerBox.height / 2).toBeCloseTo(
		chevronBox.top + chevronBox.height / 2,
		0,
	);
	await expect(label.getBoundingClientRect().left, "label in place").toBe(
		labelLeft,
	);
	await expect(row).toHaveAccessibleName("lazy folder");
	// the children arrived: the row is expanded and no longer busy
	await userEvent.click(canvas.getByRole("button", { name: "Finish loading" }));
	await expect(await canvas.findByText("lazy child")).toBeVisible();
	await waitFor(() => expect(row).not.toHaveAttribute("aria-busy"));
	await expect(row).toHaveAttribute("aria-expanded", "true");
	await expect(within(row).getByTestId("KeyboardArrowDownIcon")).toBeVisible();
	await expect(
		within(row).queryByRole("progressbar", { hidden: true }),
	).toBeNull();
	// ArrowRight loads as well. The story ends while it loads, so that axe
	// checks the spinner too
	const second = rowById(canvasElement, "second lazy folder");
	second.focus();
	await userEvent.keyboard("{ArrowRight}");
	await waitFor(() => expect(second).toHaveAttribute("aria-busy", "true"));
	await expect(
		within(second).getByRole("progressbar", { hidden: true }),
	).toBeVisible();
	await expect(second).toHaveFocus();
};

export const Issue3476Item17ShowsLoadingState: Story = {
	args: { onLoadChildren: fn() },
	render: (args) => <LazyLoadingStory onLoadChildren={args.onLoadChildren} />,
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3476-ITEM-17: while `onLoadChildren` loads a folder's children (until **Finish loading**), its row is `aria-busy` and shows a spinner in place of its chevron. Once the children are there, the row is expanded (`aria-expanded`).",
			},
		},
		a11y: { test: "error" },
	},
	play: playLoadingState,
};

export const Issue3476Item17ShowsLoadingStateWithCheckboxes: Story = {
	args: { onLoadChildren: fn() },
	render: (args) => (
		<LazyLoadingStory
			renderer={TreeViewCheckboxSelectionRenderer}
			onLoadChildren={args.onLoadChildren}
		/>
	),
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3476-ITEM-17: `TreeViewCheckboxSelectionRenderer` shows the spinner in place of the chevron as well.",
			},
		},
		a11y: { test: "error" },
	},
	play: playLoadingState,
};

interface SelectionStoryProps {
	renderer?: React.ComponentType<TreeViewRendererProps>;
}

/**
 * root > src > [main.ts, App.tsx], package.json, with main.ts selected at
 * first. An entry's onClick selects it: a click on its label, or Enter on its
 * row
 */
const SelectionStory = ({ renderer }: SelectionStoryProps) => {
	const [expanded, toggle] = useToggleSet(["root", "src"]);
	const [selectedId, setSelectedId] = useState("main.ts");
	const handleLoad = useCallback(() => undefined, []);
	const data = useMemo(() => {
		// every entry can be selected: the others are selected: false
		const withSelection = (entry: TreeData): TreeData => ({
			...entry,
			selected: entry.id === selectedId,
			onClick: () => setSelectedId(entry.id),
			children: entry.children?.map(withSelection),
		});
		return withSelection(
			applyExpanded(
				folder("root", [
					folder("src", [leaf("main.ts"), leaf("App.tsx")]),
					leaf("package.json"),
				]),
				expanded,
			),
		);
	}, [expanded, selectedId]);
	return (
		<div>
			<button>Before the tree</button>
			<Box sx={{ width: 320, height: 200, border: "1px solid #ccc" }}>
				<TreeView
					aria-label="Files"
					data={data}
					renderer={renderer}
					onToggleExpanded={toggle}
					onLoadChildren={handleLoad}
				/>
			</Box>
		</div>
	);
};

/**
 * Checks the selected entry's look and ARIA, the tab stop on it, and that
 * Enter and a click select another entry. With checkboxes, the selected entry
 * is the current one, and no row is aria-selected.
 */
const playSelection =
	(checkboxes: boolean): Story["play"] =>
	async ({ canvas, canvasElement }) => {
		await canvas.findByText("package.json", {}, { timeout: 5000 });
		const row = (id: string) => rowById(canvasElement, id);
		const marked = () =>
			canvas
				.getAllByRole("treeitem")
				.filter((item) =>
					checkboxes
						? item.getAttribute("aria-current") === "true"
						: item.getAttribute("aria-selected") === "true",
				)
				.map((item) => item.dataset.id);
		// MUI's tint of a selected item, and a bold label, so not a color alone
		const look = (id: string) => [
			getComputedStyle(row(id).firstElementChild as HTMLElement)
				.backgroundColor !== "rgba(0, 0, 0, 0)",
			getComputedStyle(within(row(id)).getByText(id)).fontWeight,
		];
		const expectSelected = async (id: string, other: string) => {
			await waitFor(() => expect(marked()).toEqual([id]));
			await expect(look(id)).toEqual([true, "700"]);
			await expect(look(other)).toEqual([false, "400"]);
		};
		await expectSelected("main.ts", "App.tsx");
		if (checkboxes) {
			for (const item of canvas.getAllByRole("treeitem"))
				await expect(item).not.toHaveAttribute("aria-selected");
		} else {
			await expect(row("App.tsx")).toHaveAttribute("aria-selected", "false");
		}
		// the tab stop starts on the selected entry
		await waitFor(() => expect(tabStopsOf(canvasElement)).toEqual(["main.ts"]));
		canvas.getByRole("button", { name: "Before the tree" }).focus();
		await userEvent.tab();
		await expect(row("main.ts")).toHaveFocus();
		// Enter calls the entry's onClick, which selects it here
		await userEvent.keyboard("{ArrowDown}{Enter}");
		await expect(row("App.tsx")).toHaveFocus();
		await expectSelected("App.tsx", "main.ts");
		await userEvent.click(canvas.getByText("package.json"));
		await expectSelected("package.json", "App.tsx");
		if (checkboxes)
			await expect(
				canvas.getByRole("checkbox", { name: "package.json" }),
			).not.toBeChecked();
	};

export const Issue3476Item18ShowsSelectedEntry: Story = {
	render: () => <SelectionStory />,
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3476-ITEM-18: the entry with `selected: true` has MUI's tint of a selected item and a bold label, and its row is `aria-selected=\"true\"` (the others, with `selected: false`, are `aria-selected=\"false\"`). Until a row gets focus, the selected entry's row is the tree's tab stop. Here an entry's `onClick` selects it: a click on its label, or Enter on its row.",
			},
		},
		a11y: { test: "error" },
	},
	play: playSelection(false),
};

export const Issue3476Item18ShowsSelectedEntryWithCheckboxes: Story = {
	render: () => <SelectionStory renderer={TreeViewCheckboxSelectionRenderer} />,
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3476-ITEM-18: `TreeViewCheckboxSelectionRenderer` shows the selected entry the same way. As its checkboxes are the tree's selection (`aria-checked`), the selected entry's row is `aria-current=\"true\"` instead, and no row is `aria-selected`.",
			},
		},
		a11y: { test: "error" },
	},
	play: playSelection(true),
};

/** A chain of folders, level 0 … level 7, all expanded */
const DEEP_CHAIN = Array.from({ length: 8 }, (_, i) => i)
	.reverse()
	.reduce<TreeData | null>(
		(child, level) =>
			folder(`level ${level}`, child ? [child] : [], {
				hasChildren: child !== null,
			}),
		null,
	);

export const Issue3476Item21DeepLabelsKeepWidthOnPhones: Story = {
	render: () => (
		<Box sx={{ width: "100%", height: 300 }}>
			<TreeView
				data={applyExpanded(
					DEEP_CHAIN ?? leaf("missing"),
					new Set(Array.from({ length: 8 }, (_, i) => `level ${i}`)),
				)}
				onToggleExpanded={() => undefined}
				onLoadChildren={() => undefined}
			/>
		</Box>
	),
	globals: { viewport: { value: "mobile1", isRotated: false } },
	parameters: {
		layout: "fullscreen",
		docs: {
			description: {
				story:
					"ISSUE-3476-ITEM-21: on a phone (320px), the default renderer indents by 24px per level instead of 48px, so a chain of 8 levels keeps room for every label.",
			},
		},
	},
	play: async ({ canvas, canvasElement }) => {
		await canvas.findByText("level 7", {}, { timeout: 5000 });
		const widths = Array.from(canvasElement.querySelectorAll("p")).map(
			(label) => Math.round(label.getBoundingClientRect().width),
		);
		await expect(widths).toHaveLength(8);
		await expect(
			Math.min(...widths),
			`label widths ${widths.join(", ")}`,
		).toBeGreaterThanOrEqual(48);
	},
};

/**
 * A chain of folders, level 0 … level 13, all expanded, with level 12
 * selected and the leaf "file" in level 13
 */
const DEEPER_CHAIN = Array.from({ length: 14 }, (_, i) => i)
	.reverse()
	.reduce<TreeData>(
		(child, level) =>
			folder(`level ${level}`, [child], {
				expanded: true,
				selected: level === 12,
			}),
		leaf("file"),
	);

interface DeeperChainStoryProps {
	renderer?: React.ComponentType<TreeViewRendererProps>;
}

const noopToggle = () => undefined;

const DeeperChainStory = ({ renderer }: DeeperChainStoryProps) => (
	<Box sx={{ width: "100%", height: 400 }}>
		<TreeView
			aria-label="Folders"
			data={DEEPER_CHAIN}
			renderer={renderer}
			onToggleExpanded={noopToggle}
			onLoadChildren={noopToggle}
		/>
	</Box>
);

/** The label text element of the row of the entry with the given id */
const labelOf = (canvasElement: HTMLElement, id: string): HTMLElement =>
	within(rowById(canvasElement, id)).getByText(id);

/**
 * Checks that every label of the deeper chain keeps 96px, that the tree, not
 * the page, scrolls sideways for the rows that need more room than the tree
 * has, and that the selected row's tint spans its label
 */
const playDeeperChain: Story["play"] = async ({ canvas, canvasElement }) => {
	await canvas.findByText("file", {}, { timeout: 5000 });
	const labels = Array.from(
		canvasElement.querySelectorAll<HTMLElement>('[role="treeitem"] p'),
	);
	await expect(labels).toHaveLength(15);
	const widths = labels.map((label) =>
		Math.round(label.getBoundingClientRect().width),
	);
	await expect(
		Math.min(...widths),
		`label widths ${widths.join(", ")}`,
	).toBeGreaterThanOrEqual(96);
	const tree = canvas.getByRole("tree");
	await expect(tree.scrollWidth).toBeGreaterThan(tree.clientWidth);
	await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
		document.documentElement.clientWidth,
	);
	const selectedRow = rowById(canvasElement, "level 12")
		.firstElementChild as HTMLElement;
	await expect(selectedRow).toHaveClass("Mui-selected");
	await expect(
		selectedRow.getBoundingClientRect().right,
	).toBeGreaterThanOrEqual(
		labelOf(canvasElement, "level 12").getBoundingClientRect().right - 0.5,
	);
};

export const Issue3476Item21DeepRowsScrollTheTreeOnPhones: Story = {
	render: () => <DeeperChainStory />,
	globals: { viewport: { value: "mobile1", isRotated: false } },
	parameters: {
		layout: "fullscreen",
		docs: {
			description: {
				story:
					"ISSUE-3476-ITEM-21: on a phone (320px), the default renderer indents by 24px per level, and every label keeps at least 96px. A row that needs more room than the tree has makes the tree, not the page, scroll sideways, and the selected row's tint spans all of it.",
			},
		},
		a11y: { test: "error" },
	},
	play: async (context) => {
		await playDeeperChain(context);
		const left = (id: string) =>
			labelOf(context.canvasElement, id).getBoundingClientRect().left;
		await expect(Math.round(left("level 1") - left("level 0"))).toBe(24);
	},
};

export const Issue3476Item21DeepRowsScrollTheTreeOnPhonesWithCheckboxes: Story =
	{
		render: () => (
			<DeeperChainStory renderer={TreeViewCheckboxSelectionRenderer} />
		),
		globals: { viewport: { value: "mobile1", isRotated: false } },
		parameters: {
			layout: "fullscreen",
			docs: {
				description: {
					story:
						"ISSUE-3476-ITEM-21: `TreeViewCheckboxSelectionRenderer` keeps its 24px lanes, and every label keeps at least 96px too. A row that needs more room than the tree has makes the tree, not the page, scroll sideways.",
				},
			},
			a11y: { test: "error" },
		},
		play: playDeeperChain,
	};

export const Issue3476Item21KeepsTheWideIndentOnLargerScreens: Story = {
	render: () => <Harness tree={SMALL_TREE} initial={["root", "src"]} />,
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3476-ITEM-21: from the theme's `sm` breakpoint up, the default renderer indents by 48px per level: a child's chevron sits below its parent's label.",
			},
		},
	},
	play: async ({ canvas, canvasElement }) => {
		await canvas.findByText("main.ts", {}, { timeout: 5000 });
		const left = (id: string) =>
			labelOf(canvasElement, id).getBoundingClientRect().left;
		await expect(Math.round(left("src") - left("root"))).toBe(48);
	},
};

const LONG_LABEL =
	"Annual maintenance report of the ventilation system 2026.pdf";

/** The tooltip, which MUI renders at the end of the body */
const tooltip = () => within(document.body).findByRole("tooltip");
const noTooltip = () =>
	waitFor(() =>
		expect(within(document.body).queryByRole("tooltip")).toBeNull(),
	);

export const Issue3476Item21FullLabelInTooltip: Story = {
	render: () => (
		<Harness
			tree={folder("root", [
				leaf("long", { label: LONG_LABEL }),
				leaf("short"),
			])}
			initial={["root"]}
			withButtons
		/>
	),
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3476-ITEM-21: a label cut with an ellipsis shows in full in a tooltip on hover, and while its row has keyboard focus. Escape closes the tooltip.",
			},
		},
		a11y: { test: "error" },
	},
	play: async ({ canvas, canvasElement }) => {
		const label = await canvas.findByText(LONG_LABEL, {}, { timeout: 5000 });
		// precondition: the label is cut
		await expect(label.scrollWidth).toBeGreaterThan(label.clientWidth);
		await userEvent.hover(label);
		await expect(await tooltip()).toHaveTextContent(LONG_LABEL);
		await userEvent.unhover(label);
		await noTooltip();

		await waitFor(() => expect(tabStopsOf(canvasElement)).toEqual(["root"]));
		canvas.getByRole("button", { name: "Before the tree" }).focus();
		await userEvent.tab();
		await userEvent.keyboard("{ArrowDown}");
		await expect(rowById(canvasElement, "long")).toHaveFocus();
		await expect(await tooltip()).toHaveTextContent(LONG_LABEL);
		await userEvent.keyboard("{Escape}");
		await noTooltip();
		await expect(rowById(canvasElement, "long")).toHaveFocus();
		// focus moves on: the tooltip opens again on the next cut label only
		await userEvent.keyboard("{ArrowUp}{ArrowDown}");
		await expect(await tooltip()).toHaveTextContent(LONG_LABEL);
		await userEvent.keyboard("{ArrowDown}");
		await expect(rowById(canvasElement, "short")).toHaveFocus();
		await noTooltip();
	},
};

const darkTheme = createTheme({ palette: { mode: "dark" } });
const lightTheme = createTheme({ palette: { mode: "light" } });

interface ConnectorLinesStoryProps {
	theme: Theme;
}

/** The checkbox renderer's connector lines on the theme's background */
const ConnectorLinesStory = ({ theme }: ConnectorLinesStoryProps) => (
	<ThemeProvider theme={theme}>
		<CssBaseline />
		<Box
			data-testid={"theme-surface"}
			sx={{ p: 1, backgroundColor: theme.palette.background.default }}
		>
			<Harness
				tree={SMALL_TREE}
				initial={["root", "src"]}
				renderer={TreeViewCheckboxSelectionRenderer}
			/>
		</Box>
	</ThemeProvider>
);

/** Every connector line has at least 3:1 against the background */
const playConnectorLines: Story["play"] = async ({ canvas, canvasElement }) => {
	await canvas.findByText("package.json", {}, { timeout: 5000 });
	const background = getComputedStyle(
		canvas.getByTestId("theme-surface"),
	).backgroundColor;
	const sides = Array.from(
		canvasElement.querySelectorAll<HTMLElement>(
			"[data-react-window-index] div",
		),
	).flatMap((div) => {
		const style = getComputedStyle(div);
		return [
			[style.borderLeftStyle, style.borderLeftColor],
			[style.borderBottomStyle, style.borderBottomColor],
		]
			.filter(([lineStyle]) => lineStyle === "solid")
			.map(([, color]) => color);
	});
	// precondition: the connector lines are drawn (spines, elbows and their bottoms)
	await expect(sides.length).toBeGreaterThan(6);
	for (const color of sides) {
		await expect(
			contrast(color, background),
			`connector line ${color} vs background ${background}`,
		).toBeGreaterThanOrEqual(3);
	}
};

export const Issue3476Item22ConnectorLinesVisibleInDarkMode: Story = {
	render: () => <ConnectorLinesStory theme={darkTheme} />,
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3476-ITEM-22: the checkbox renderer draws its connector lines in the theme's secondary text color, the outline color of an unchecked checkbox, with at least 3:1 against the dark theme's background (WCAG 1.4.11).",
			},
		},
		a11y: { test: "error" },
	},
	play: playConnectorLines,
};

export const Issue3476Item22ConnectorLinesVisibleInLightMode: Story = {
	render: () => <ConnectorLinesStory theme={lightTheme} />,
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3476-ITEM-22: the connector lines keep at least 3:1 against the light theme's background too (WCAG 1.4.11).",
			},
		},
		a11y: { test: "error" },
	},
	play: playConnectorLines,
};
