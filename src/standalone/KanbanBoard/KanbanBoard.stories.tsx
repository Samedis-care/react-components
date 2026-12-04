import React from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
	alpha,
	Avatar,
	avatarClasses,
	AvatarGroup,
	Box,
	Chip,
	createTheme,
	CssBaseline,
	hexToRgb,
	Stack,
	ThemeProvider,
	Typography,
} from "@mui/material";
// eslint-disable-next-line import/no-unresolved
import { expect, fn, userEvent, within } from "storybook/test";
import { KanbanBoard } from "./index";
import type {
	KanbanBoardCardContext,
	KanbanBoardColor,
	KanbanBoardColumnData,
	KanbanBoardProps,
} from "./types";
import visuallyHidden from "../../utils/internal/visuallyHidden";
// the theme augmentation that types components.CcKanbanBoard
import type {} from "../../theme-def";

/** A record of the project board the stories show */
interface Project {
	id: string;
	name: string;
	/** the line under the progress bar */
	summary: string;
	/** the parts of the progress bar, in percent of its width */
	progress?: { captured: number; ready: number; review: number };
	/** initials and names of the people working on it */
	people?: { initials: string; name: string }[];
	/** the text on the right of the people */
	note?: string;
	/** a status pill and its palette color */
	status?: { label: string; color: KanbanBoardColor };
}

const ProgressBar = ({
	progress,
}: {
	progress: NonNullable<Project["progress"]>;
}) => (
	// the numbers are in the summary under it: the bar is decoration
	<Box
		aria-hidden
		sx={{
			display: "flex",
			height: 6,
			my: 1,
			borderRadius: 3,
			overflow: "hidden",
			bgcolor: "action.hover",
		}}
	>
		<Box sx={{ width: `${progress.captured}%`, bgcolor: "primary.main" }} />
		<Box sx={{ width: `${progress.ready}%`, bgcolor: "info.main" }} />
		<Box sx={{ width: `${progress.review}%`, bgcolor: "warning.main" }} />
	</Box>
);

/** a pill as in the design: a tint of the color, with the text color */
const StatusPill = ({ status }: { status: NonNullable<Project["status"]> }) => (
	<Chip
		size={"small"}
		label={status.label}
		sx={(theme) => ({
			mt: 1,
			color: "text.primary",
			bgcolor:
				status.color === "default"
					? "action.selected"
					: alpha(
							theme.palette[status.color as "primary"].main,
							theme.palette.mode === "dark" ? 0.3 : 0.15,
						),
		})}
	/>
);

/**
 * The people of a card as overlapping avatars, as in the design: MUI's
 * AvatarGroup, each avatar covering part of the one before it. An avatar that
 * covers another must be opaque: its tint of the primary color is laid over
 * the card's paper (a see-through tint would show the initials under it), and
 * its ring has the paper's color. The group is decoration: the names follow
 * it as visually hidden text.
 * @param props.people The people
 * @returns The avatars
 */
const People = ({ people }: { people: NonNullable<Project["people"]> }) => (
	<AvatarGroup
		component={"span"}
		aria-hidden
		sx={(theme) => {
			const tint = alpha(theme.palette.primary.main, 0.15);
			return {
				[`& .${avatarClasses.root}`]: {
					width: 24,
					height: 24,
					fontSize: 11,
					color:
						theme.palette.mode === "dark"
							? theme.palette.primary.light
							: theme.palette.primary.dark,
					backgroundColor: theme.palette.background.paper,
					backgroundImage: `linear-gradient(${tint}, ${tint})`,
					borderColor: theme.palette.background.paper,
				},
			};
		}}
	>
		{people.map((person) => (
			<Avatar key={person.initials} component={"span"}>
				{person.initials}
			</Avatar>
		))}
	</AvatarGroup>
);

/**
 * The opacity of a computed color
 * @param color The color, as getComputedStyle gives it: rgb() or rgba()
 * @returns Its alpha, 1 for rgb()
 */
const alphaOf = (color: string) => {
	const parts = /^rgba?\(([^)]*)\)$/.exec(color)?.[1].split(",");
	if (!parts) throw new Error(`not an rgb() color: ${color}`);
	return parts.length === 4 ? Number(parts[3]) : 1;
};

/** a span shown as a block: inside the card's button, which takes phrasing content */
const BLOCK = { display: "block" };

const renderProject = (project: Project) => (
	<>
		<Typography variant={"subtitle2"} component={"span"} sx={BLOCK}>
			{project.name}
		</Typography>
		{project.progress && <ProgressBar progress={project.progress} />}
		<Typography
			variant={"body2"}
			component={"span"}
			color={"text.secondary"}
			sx={{ display: "block", mt: project.progress ? 0 : 0.5 }}
		>
			{project.summary}
		</Typography>
		{(project.people || project.note) && (
			<Stack
				component={"span"}
				direction={"row"}
				sx={{ alignItems: "center", justifyContent: "space-between", mt: 1 }}
			>
				{project.people && <People people={project.people} />}
				{project.people && (
					<Box component={"span"} sx={visuallyHidden}>
						{`(${project.people.map((person) => person.name).join(", ")})`}
					</Box>
				)}
				{project.note && (
					<Typography variant={"caption"} component={"span"}>
						{project.note}
					</Typography>
				)}
			</Stack>
		)}
		{project.status && <StatusPill status={project.status} />}
	</>
);

const PROJECT_COLUMNS: KanbanBoardColumnData<Project>[] = [
	{
		id: "new",
		title: "New",
		cards: [
			{
				id: "p1",
				name: "Ward 3 East",
				summary: "MT-##### · 120 labels · print on site",
				status: { label: "Draft", color: "primary" },
			},
		],
	},
	{
		id: "running",
		title: "In progress",
		color: "primary",
		cards: [
			{
				id: "p2",
				name: "Intensive care 2",
				summary: "84 captured · 36 ready · 12 in processing",
				progress: { captured: 45, ready: 20, review: 0 },
				people: [
					{ initials: "AI", name: "Anna Ivanova" },
					{ initials: "MO", name: "Mark Olsen" },
				],
				note: "3 uploads pending",
			},
			{
				id: "p3",
				name: "Operating theatres",
				summary: "18 captured · 0 ready",
				progress: { captured: 12, ready: 0, review: 0 },
				people: [{ initials: "SY", name: "Sam Young" }],
			},
		],
	},
	{
		id: "final",
		title: "Finalizing",
		color: "warning",
		cards: [
			{
				id: "p4",
				name: "Radiology",
				summary: "212 ready · 9 to review · 4 not found",
				progress: { captured: 0, ready: 70, review: 30 },
				status: { label: "9 to review", color: "warning" },
			},
		],
	},
	{
		id: "archive",
		title: "Archive",
		color: "success",
		// more archived projects than the column shows
		count: 5,
		cards: [
			{
				id: "p5",
				name: "Outpatients",
				summary: "completed 11/12 · 340 items",
				status: { label: "completed", color: "success" },
			},
		],
	},
];

type ProjectBoardProps = KanbanBoardProps<Project>;

const meta: Meta<ProjectBoardProps> = {
	title: "Standalone/KanbanBoard",
	component: KanbanBoard as React.ComponentType<ProjectBoardProps>,
	parameters: { a11y: { test: "error" } },
	args: {
		columns: PROJECT_COLUMNS,
		renderCard: renderProject,
		onCardClick: fn(),
		columnHeadingComponent: "h2",
		// how the play functions find the board
		className: "story-board",
	},
	argTypes: {
		columnHeadingComponent: {
			control: "select",
			options: ["h2", "h3", "h4", "div"],
		},
		getCardHref: { control: false },
		renderCard: { control: false },
	},
};
export default meta;

type Story = StoryObj<ProjectBoardProps>;

const MOBILE = { viewport: { value: "mobile1", isRotated: false } };

const elementOf = (el: Element | null | undefined): HTMLElement => {
	if (!(el instanceof HTMLElement)) throw new TypeError("element missing");
	return el;
};

/** the board's root in the canvas (the stories' boards have the class story-board) */
const boardIn = (canvasElement: HTMLElement) =>
	elementOf(canvasElement.querySelector(".story-board"));

/** the column elements of the board */
const columnsIn = (canvasElement: HTMLElement) =>
	Array.from(boardIn(canvasElement).children).map(elementOf);

/** the board on the blue gradient of the design, as the page shows it */
const OnGradient = ({ children }: { children: React.ReactNode }) => (
	<Box
		sx={{
			p: 2,
			background: "linear-gradient(90deg, #2f7fc1 0%, #11b1c9 100%)",
			borderRadius: 1,
		}}
	>
		{children}
	</Box>
);

/**
 * The project board of the design: four columns with a count, cards with a
 * colored edge per column, and what the app renders in each card (a progress
 * bar, avatars, a note, a status pill). A click on a card calls
 * `onCardClick`.
 */
export const ProjectBoard: Story = {
	render: (args) => (
		<OnGradient>
			<KanbanBoard<Project> {...args} />
		</OnGradient>
	),
	play: async ({ canvas, args }) => {
		const headings = canvas.getAllByRole("heading", { level: 2 });
		await expect(headings.map((heading) => heading.textContent)).toEqual([
			"New1, 1 item",
			"In progress2, 2 items",
			"Finalizing1, 1 item",
			"Archive5, 5 items",
		]);
		const running = canvas.getByRole("list", { name: "In progress" });
		await expect(within(running).getAllByRole("listitem")).toHaveLength(2);
		// the card is one button, named by its text
		const card = within(running).getByRole("button", {
			name: /^Intensive care 2/,
		});
		await expect(card).toHaveAccessibleName(
			"Intensive care 2 84 captured · 36 ready · 12 in processing (Anna Ivanova, Mark Olsen) 3 uploads pending",
		);
		// the people overlap, as in the design, and each avatar is opaque, so
		// the initials of the one it covers don't show through it
		const avatars = [
			...card.querySelectorAll<HTMLElement>(`.${avatarClasses.root}`),
		];
		await expect(avatars).toHaveLength(2);
		const [left, right] = avatars
			.map((avatar) => avatar.getBoundingClientRect())
			.sort((a, b) => a.left - b.left);
		await expect(left.right).toBeGreaterThan(right.left);
		for (const avatar of avatars) {
			await expect(alphaOf(getComputedStyle(avatar).backgroundColor)).toBe(1);
		}
		await userEvent.click(card);
		await expect(args.onCardClick).toHaveBeenCalledWith(
			PROJECT_COLUMNS[1].cards[0],
			{ columnId: "running", index: 0 },
			expect.anything(),
		);
	},
};

/**
 * Tab moves from card to card, column after column, and shows a focus ring
 * inside the card; Enter opens it.
 */
export const Keyboard: Story = {
	play: async ({ canvas, args }) => {
		await userEvent.tab();
		const first = canvas.getByRole("button", { name: /^Ward 3 East/ });
		await expect(first).toHaveFocus();
		const ring = getComputedStyle(first);
		await expect(ring.outlineStyle).toBe("solid");
		await expect(ring.outlineWidth).toBe("2px");
		await expect(ring.outlineOffset).toBe("-2px");
		await userEvent.tab();
		await expect(
			canvas.getByRole("button", { name: /^Intensive care 2/ }),
		).toHaveFocus();
		await userEvent.keyboard("{Enter}");
		await expect(args.onCardClick).toHaveBeenCalledWith(
			PROJECT_COLUMNS[1].cards[0],
			{ columnId: "running", index: 0 },
			expect.anything(),
		);
	},
};

/** each column's color, from the theme's palette, on the left edge of its cards */
export const Colors: Story = {
	args: {
		columns: (
			[
				"default",
				"primary",
				"secondary",
				"info",
				"success",
				"warning",
				"error",
			] as KanbanBoardColor[]
		).map((color) => ({
			id: color,
			title: color,
			color,
			cards: [{ id: `card-${color}`, name: `A ${color} card`, summary: "" }],
		})),
	},
	play: async ({ canvas }) => {
		const theme = createTheme();
		const edgeOf = (name: string) =>
			getComputedStyle(elementOf(canvas.getByText(name).closest("li")))
				.borderLeftColor;
		await expect(edgeOf("A default card")).toBe(
			hexToRgb(theme.palette.grey[400]),
		);
		for (const color of [
			"primary",
			"secondary",
			"info",
			"success",
			"warning",
			"error",
		] as const) {
			await expect(edgeOf(`A ${color} card`), color).toBe(
				hexToRgb(theme.palette[color].main),
			);
		}
	},
};

const darkTheme = createTheme({ palette: { mode: "dark" } });

/** in a dark theme: the columns and cards take the theme's paper and text */
export const DarkTheme: Story = {
	render: (args) => (
		<ThemeProvider theme={darkTheme}>
			<CssBaseline />
			<Box sx={{ p: 2, bgcolor: "background.default" }}>
				<KanbanBoard<Project> {...args} />
			</Box>
		</ThemeProvider>
	),
	play: async ({ canvas }) => {
		const card = elementOf(canvas.getByText("Radiology").closest("li"));
		await expect(getComputedStyle(card).borderLeftColor).toBe(
			hexToRgb(darkTheme.palette.warning.main),
		);
		await expect(getComputedStyle(card).color).toBe(
			hexToRgb(darkTheme.palette.text.primary),
		);
		await expect(getComputedStyle(card).backgroundColor).toBe(
			hexToRgb(darkTheme.palette.background.paper),
		);
	},
};

/** cards as links, with an href each: a task board, with other card content */
interface Task {
	id: string;
	title: string;
	due: string;
}
const TASK_COLUMNS: KanbanBoardColumnData<Task>[] = [
	{
		id: "todo",
		title: "To do",
		cards: [
			{ id: "t1", title: "Check the defibrillators", due: "Due Dec 4" },
			{ id: "t2", title: "Order labels", due: "Due Dec 9" },
		],
	},
	{
		id: "doing",
		title: "Doing",
		color: "info",
		cards: [{ id: "t3", title: "Train the night shift", due: "Due today" }],
	},
	{ id: "done", title: "Done", color: "success", cards: [] },
];
const renderTask = (task: Task) => (
	<>
		<Typography variant={"subtitle2"} component={"span"} sx={BLOCK}>
			{task.title}
		</Typography>
		<Typography
			variant={"caption"}
			component={"span"}
			color={"text.secondary"}
			sx={BLOCK}
		>
			{task.due}
		</Typography>
	</>
);
const taskHref = (task: Task) => `#task-${task.id}`;

/**
 * With `getCardHref` the cards are links: a middle click opens the record in
 * a new tab. Here without `onCardClick`, so a click follows the link.
 */
export const Links: Story = {
	render: () => (
		<KanbanBoard<Task>
			columns={TASK_COLUMNS}
			renderCard={renderTask}
			getCardHref={taskHref}
		/>
	),
	play: async ({ canvas }) => {
		const links = canvas.getAllByRole("link");
		await expect(links.map((link) => link.getAttribute("href"))).toEqual([
			"#task-t1",
			"#task-t2",
			"#task-t3",
		]);
		await expect(links[0]).toHaveAccessibleName(
			"Check the defibrillators Due Dec 4",
		);
		await expect(canvas.queryAllByRole("button")).toEqual([]);
	},
};

/**
 * A column without cards shows "No items" (translated), or its own
 * `emptyText`; with `emptyText: null` only its heading
 */
export const EmptyColumns: Story = {
	args: {
		columns: [
			{ id: "a", title: "New", cards: [] },
			{
				id: "b",
				title: "In progress",
				color: "primary",
				emptyText: "No project is being captured.",
				cards: [],
			},
			{
				id: "c",
				title: "Finalizing",
				color: "warning",
				emptyText: null,
				cards: [],
			},
			PROJECT_COLUMNS[3],
		],
	},
	play: async ({ canvas, canvasElement }) => {
		await expect(canvas.getByText("No items")).toBeVisible();
		await expect(
			canvas.getByText("No project is being captured."),
		).toBeVisible();
		await expect(columnsIn(canvasElement)[2].children).toHaveLength(1);
		await expect(canvas.getAllByRole("list")).toHaveLength(1);
	},
};

/** n projects for a column */
const manyProjects = (prefix: string, n: number): Project[] =>
	Array.from({ length: n }, (_, i) => ({
		id: `${prefix}-${i + 1}`,
		name: `${prefix} ${i + 1}`,
		summary: `${(i * 7) % 50} captured · ${(i * 3) % 20} ready`,
		progress: { captured: (i * 7) % 50, ready: (i * 3) % 20, review: 0 },
	}));

const MANY_COLUMNS: KanbanBoardColumnData<Project>[] = [
	PROJECT_COLUMNS[0],
	{ ...PROJECT_COLUMNS[1], cards: manyProjects("Ward", 12) },
	PROJECT_COLUMNS[2],
	{
		...PROJECT_COLUMNS[3],
		count: 40,
		cards: manyProjects("Archived project", 40),
	},
];

/**
 * Many cards: each column is as tall as its cards, and the page scrolls, as
 * with MUI's Card or Paper
 */
export const ManyCards: Story = {
	args: { columns: MANY_COLUMNS },
	play: async ({ canvas, canvasElement }) => {
		const [first, , , archive] = columnsIn(canvasElement);
		await expect(archive.offsetHeight).toBeGreaterThan(first.offsetHeight * 10);
		const list = canvas.getByRole("list", { name: "Archive" });
		// the list doesn't scroll: the column has its content's height
		await expect(list.scrollHeight).toBe(list.clientHeight);
		await expect(boardIn(canvasElement).offsetHeight).toBe(
			archive.offsetHeight,
		);
	},
};

/**
 * Many cards on a board of bounded height (`sx={{ height: 400 }}`): each
 * column is at most as tall as the board, and its list scrolls below the
 * heading. Tab scrolls the focused card into view.
 */
export const ManyCardsBoundedHeight: Story = {
	args: { columns: MANY_COLUMNS, sx: { height: 400 } },
	play: async ({ canvas, canvasElement }) => {
		const board = boardIn(canvasElement);
		await expect(board.offsetHeight).toBe(400);
		const archive = columnsIn(canvasElement)[3];
		await expect(archive.offsetHeight).toBe(400);
		const list = canvas.getByRole("list", { name: "Archive" });
		await expect(list.scrollHeight).toBeGreaterThan(list.clientHeight);
		// the heading stays at the top of the column
		const heading = canvas.getByRole("heading", { name: /^Archive/ });
		await expect(heading.getBoundingClientRect().top).toBeGreaterThanOrEqual(
			archive.getBoundingClientRect().top,
		);
		// a short column keeps its content's height
		await expect(columnsIn(canvasElement)[0].offsetHeight).toBeLessThan(400);
		// the last card, reached by keyboard, is scrolled into view
		const last = canvas.getByRole("button", { name: /^Archived project 40/ });
		last.focus();
		await expect(list.scrollTop).toBeGreaterThan(0);
		const listBox = list.getBoundingClientRect();
		const cardBox = last.getBoundingClientRect();
		await expect(cardBox.bottom).toBeLessThanOrEqual(listBox.bottom + 0.5);
	},
};

/**
 * More columns than fit at their minimum width (200px): the board scrolls
 * sideways, the page does not
 */
export const ManyColumns: Story = {
	args: {
		columns: Array.from({ length: 7 }, (_, i) => ({
			id: `column-${i}`,
			title: `Phase ${i + 1}`,
			color: (["primary", "info", "warning", "success"] as const)[i % 4],
			cards: manyProjects(`Project ${i + 1}.`, 2),
		})),
	},
	play: async ({ canvasElement }) => {
		const board = boardIn(canvasElement);
		await expect(board.scrollWidth).toBeGreaterThan(board.clientWidth);
		for (const column of columnsIn(canvasElement)) {
			await expect(column.offsetWidth).toBe(200);
		}
		const page = document.documentElement;
		await expect(page.scrollWidth).toBe(page.clientWidth);
	},
};

const LONG_COLUMNS: KanbanBoardColumnData<Project>[] = [
	{
		id: "a",
		title: "Waiting for the approval of the medical technology department",
		cards: [
			{
				id: "l1",
				name: "Medizinproduktebetreiberverordnungsprüfungsstelle",
				summary: "A card title that is a single very long word",
			},
		],
	},
	{
		id: "b",
		title: "Gerätebeschaffungsfreigabeprozessverantwortliche",
		color: "primary",
		count: 1234,
		cards: [
			{
				id: "l2",
				name: "https://example.com/inventory/projects/0123456789abcdef0123456789abcdef",
				summary: "A long URL as the title",
			},
		],
	},
	PROJECT_COLUMNS[2],
];

/**
 * Long titles wrap, and a word wider than its column or card breaks where it
 * has to: the columns keep their equal widths
 */
export const LongTitles: Story = {
	args: { columns: LONG_COLUMNS },
	play: async ({ canvasElement }) => {
		const columns = columnsIn(canvasElement);
		const widths = columns.map((column) => column.offsetWidth);
		await expect(Math.max(...widths) - Math.min(...widths)).toBeLessThanOrEqual(
			1,
		);
		for (const column of columns) {
			await expect(column.scrollWidth).toBe(column.clientWidth);
			// a card clips what overflows it: a long word breaks inside it
			for (const card of column.querySelectorAll("li")) {
				await expect(card.scrollWidth).toBe(card.clientWidth);
			}
		}
		// the long count is formatted
		await expect(within(columns[1]).getByText("1,234")).toBeVisible();
	},
};

/**
 * On a phone (320px wide) the columns are stacked, each as wide as the board,
 * and nothing scrolls sideways
 */
export const Phone: Story = {
	globals: MOBILE,
	args: {
		columns: [...PROJECT_COLUMNS.slice(0, 2), ...LONG_COLUMNS.slice(0, 2)],
	},
	play: async ({ canvasElement }) => {
		const board = boardIn(canvasElement);
		const columns = columnsIn(canvasElement);
		const boardBox = board.getBoundingClientRect();
		let previousBottom = -Infinity;
		for (const column of columns) {
			const box = column.getBoundingClientRect();
			await expect(Math.abs(box.width - boardBox.width)).toBeLessThan(0.5);
			await expect(box.top).toBeGreaterThan(previousBottom);
			await expect(column.scrollWidth).toBe(column.clientWidth);
			previousBottom = box.bottom;
		}
		await expect(board.scrollWidth).toBe(board.clientWidth);
		const page = document.documentElement;
		await expect(page.scrollWidth).toBe(page.clientWidth);
	},
};

/**
 * Cards without `onCardClick` and `getCardHref` can't be opened and take no
 * focus; each column's list is focusable instead, so it can be scrolled by
 * keyboard on a board of bounded height
 */
export const StaticCards: Story = {
	args: { onCardClick: undefined, columns: MANY_COLUMNS, sx: { height: 400 } },
	play: async ({ canvas }) => {
		await expect(canvas.queryAllByRole("button")).toEqual([]);
		await userEvent.tab();
		const list = canvas.getByRole("list", { name: "New" });
		await expect(list).toHaveFocus();
		await expect(getComputedStyle(list).outlineStyle).toBe("solid");
		await userEvent.tab();
		await expect(
			canvas.getByRole("list", { name: "In progress" }),
		).toHaveFocus();
	},
};

/** `columnHeadingComponent` sets the level of the columns' headings */
export const HeadingLevel: Story = {
	args: { columnHeadingComponent: "h3" },
	play: async ({ canvas }) => {
		await expect(canvas.getAllByRole("heading", { level: 3 })).toHaveLength(4);
		await expect(canvas.queryAllByRole("heading", { level: 2 })).toEqual([]);
	},
};

/** where the board puts a card, as renderCard gets it */
export const RenderCardContext: Story = {
	args: {
		renderCard: (project: Project, context: KanbanBoardCardContext) => (
			<span>{`${project.name} (${context.columnId} #${context.index})`}</span>
		),
	},
	play: async ({ canvas }) => {
		await expect(
			canvas.getByRole("button", { name: "Operating theatres (running #1)" }),
		).toBeInTheDocument();
	},
};
