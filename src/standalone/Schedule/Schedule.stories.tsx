import React, { useCallback, useRef } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
/* eslint-disable import/no-unresolved */
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
/* eslint-enable import/no-unresolved */
import {
	Box,
	createTheme,
	TextField,
	ThemeProvider,
	Typography,
} from "@mui/material";
import { ScrollableSchedule, WeeklySchedule } from "./index";
import ccI18n from "../../i18n";
import type { IDayData, ScheduleFilterDefinition } from "./Common/DayContents";
import type { LoadWeekCallback, ScrollableScheduleProps } from "./Scrollable";
import type { WeekViewProps } from "./Weekly";

// ─── Sample data helpers ─────────────────────────────────────────────────────

/** one week, indexed by JS weekday as both schedules read it: [0] = Sunday */
const SAMPLE_DAY_DATA: IDayData[][] = [
	// [0] Sunday
	[],
	// [1] Monday
	[
		{ id: "1", title: "Team standup 09:00" },
		{
			id: "2",
			title: "Sprint planning 10:00",
			onClick: () => alert("Sprint planning clicked"),
		},
	],
	// [2] Tuesday
	[{ id: "3", title: "Design review 14:00" }],
	// [3] Wednesday
	[
		{ id: "4", title: "Backend sync 11:00" },
		{ id: "5", title: "1:1 with manager 15:00" },
	],
	// [4] Thursday
	[{ id: "6", title: "Demo prep 13:00" }],
	// [5] Friday
	[{ id: "7", title: "Weekly retrospective 16:00" }],
	// [6] Saturday
	[],
];

const loadWeekData: LoadWeekCallback = async () => {
	// simulate a brief network delay
	await new Promise((r) => setTimeout(r, 50));
	return SAMPLE_DAY_DATA;
};

const loadWeekDataForWeeklySchedule: WeekViewProps["loadData"] = async () => {
	await new Promise((r) => setTimeout(r, 50));
	return SAMPLE_DAY_DATA;
};

/**
 * One week of entries in the order loadWeekCallback returns them: indexed by
 * JS weekday, [0] = Sunday … [6] = Saturday, whatever the first day of the
 * locale's week is. ScrollableSchedule picks each row's entries by its date's
 * weekday.
 */
const SAMPLE_WEEK: {
	id: string;
	title: string;
	mine?: boolean;
	done?: boolean;
}[][] = [
	// [0] Sunday
	[],
	// [1] Monday
	[
		{ id: "1", title: "Team standup 09:00", mine: true },
		{ id: "2", title: "Sprint planning 10:00", done: true },
	],
	// [2] Tuesday
	[
		{ id: "3", title: "Design review 14:00", mine: true },
		{ id: "4", title: "Pump check 16:00" },
	],
	// [3] Wednesday
	[
		{ id: "5", title: "Backend sync 11:00" },
		{ id: "6", title: "1:1 with manager 15:00", mine: true, done: true },
	],
	// [4] Thursday
	[
		{ id: "7", title: "Demo prep 13:00" },
		{ id: "8", title: "Calibration 15:00", mine: true },
	],
	// [5] Friday
	[
		{ id: "9", title: "Weekly retrospective 16:00", mine: true },
		{ id: "10", title: "Infusion pump service 17:00" },
	],
	// [6] Saturday
	[],
];

/**
 * The sample week, synchronously (so a week shows its rows before the scroll
 * container checks again whether it is full); entries of other weeks get
 * " (week N)" appended. Honors the sample filters: `mine` (only entries marked
 * mine) and `status` ("open" hides done entries, "done" shows only those).
 */
const loadSampleWeek = (
	weekOffset: number,
	filters: Record<string, string | boolean>,
): IDayData[][] =>
	SAMPLE_WEEK.map((day) =>
		day
			.filter((entry) => !filters.mine || entry.mine)
			.filter(
				(entry) =>
					filters.status == null ||
					filters.status === "all" ||
					(filters.status === "done") === !!entry.done,
			)
			.map((entry) => ({
				id: `${weekOffset}-${entry.id}`,
				title:
					weekOffset === 0
						? entry.title
						: `${entry.title} (week ${weekOffset})`,
			})),
	);

const STATUS_FILTER: ScheduleFilterDefinition = {
	type: "select",
	label: "Status",
	options: { all: "All", open: "Open", done: "Done" },
	defaultValue: "all",
};
const MINE_FILTER: ScheduleFilterDefinition = {
	type: "checkbox",
	label: "Only mine",
	defaultValue: false,
};
/** a status select and a "mine" checkbox, as a dashboard passes them */
const DASHBOARD_FILTERS: Record<string, ScheduleFilterDefinition> = {
	status: STATUS_FILTER,
	mine: MINE_FILTER,
};

// ─── Story harness ────────────────────────────────────────────────────────────

/** class that gives the scroll container its height (see wrapperClass) */
const HEIGHT_CLASS = "scrollable-schedule-story";
const HOST_SX = { [`& .${HEIGHT_CLASS}`]: { height: 400 } };

interface ScrollableScheduleStoryProps extends ScrollableScheduleProps {
	/**
	 * Story only: becomes the onClick of every entry that has none, so entry
	 * clicks show up in the Actions panel.
	 */
	onEntryClick?: () => void;
}

/**
 * Renders ScrollableSchedule below a box that defines HEIGHT_CLASS, with a
 * loadWeekCallback that is stable for the story and wires `onEntryClick`
 * into the entries.
 */
const ScrollableScheduleStory = (props: ScrollableScheduleStoryProps) => {
	const { loadWeekCallback, onEntryClick, ...other } = props;
	const load = useCallback(
		(weekOffset: number, filters: Record<string, string | boolean>) => {
			const withClick = (days: IDayData[][]) =>
				onEntryClick
					? days.map((day) =>
							day.map((entry) => ({
								...entry,
								onClick: entry.onClick ?? onEntryClick,
							})),
						)
					: days;
			const days = loadWeekCallback(weekOffset, filters);
			return days instanceof Promise ? days.then(withClick) : withClick(days);
		},
		[loadWeekCallback, onEntryClick],
	);
	return (
		<Box sx={HOST_SX}>
			<ScrollableSchedule {...other} loadWeekCallback={load} />
		</Box>
	);
};

const meta: Meta<ScrollableScheduleStoryProps> = {
	title: "standalone/Schedule/ScrollableSchedule",
	component: ScrollableSchedule,
	render: (args) => <ScrollableScheduleStory {...args} />,
	parameters: {
		layout: "fullscreen",
		docs: {
			description: {
				component:
					"An endless list of weeks for narrow screens, below a header bar with today's date (click or Enter: scroll to today's row and move the focus to it, once today's week has loaded) and the filters and actions. Each week starts with a heading (level 3) with its dates and year, and each day is a group named by its full date. Weeks are requested one at a time through `loadWeekCallback` while the list fills and whenever the user scrolls to its top or bottom. The view takes its parent's height and the list the space below the header bar; in a parent without a height of its own, `wrapperClass` gives the list its height (here a class with `height: 400px`). For wide screens use `WeeklySchedule`.",
			},
		},
	},
	args: {
		wrapperClass: HEIGHT_CLASS,
		loadWeekCallback: fn(loadSampleWeek),
		onEntryClick: fn(),
	},
	argTypes: {
		wrapperClass: {
			control: false,
			description:
				"Class of the scroll container (the list), optional. The list takes the height the view has left below the header bar, the view its parent's height; where the parent has none, give the list a height here (px, vh).",
		},
		loadWeekCallback: {
			control: false,
			description:
				"`(weekOffset, filters) => IDayData[][] | Promise<IDayData[][]>`. Called once per week as it is added: on open for week 0, 1, … until the list is full, then for -1, -2, … at the top and the following weeks at the bottom; again after a filter or language change, which starts the list over as on open. Returns 7 arrays indexed by JS weekday: [0] = Sunday … [6] = Saturday, in every locale, as WeeklySchedule's `loadData`. A rejection shows an alert in place of the week's rows that names the week, with the error's `message` (or the string rejected with) and a Retry button. A result that is not exactly 7 arrays (fewer, more, `null`) fails the week the same way, with an error that says what it got.",
		},
		filters: {
			control: false,
			description:
				"Filters by name; their values are passed to `loadWeekCallback`. A single filter (and no action) renders inline in the header bar; with two or more filters and actions in total, all of them are listed in a settings popup behind the gear button, a dialog that takes the focus on its first control and closes on Escape. `defaultValue` is read on mount only.",
		},
		actions: {
			control: false,
			description:
				"Header buttons: inline if it is the only filter or action, otherwise in the settings popup, after the filters.",
		},
		className: {
			control: "text",
			description:
				"Class of the root (header bar and scroll container), which takes its parent's height.",
		},
		classes: {
			control: false,
			description:
				"Classes for the slots `root` (with `className`), `today` (the header bar), `todayBtn` (the date button), `scroller` (the scroll container), `filterWrapper` and `filterSettingsBtn` (the gear icon). Day rows and entries are styled through the theme (`CcScrollableScheduleDay`, `CcDayContents`).",
		},
		onEntryClick: {
			control: false,
			description:
				"Story only: becomes the `onClick` of every entry, so clicks show up in the Actions panel.",
		},
	},
};

export default meta;

type Story = StoryObj<ScrollableScheduleStoryProps>;

type ScrollableStory = StoryObj<typeof ScrollableSchedule>;

const ScrollableWrapper = () => {
	return (
		<Box sx={{ height: 500 }}>
			<ScrollableSchedule loadWeekCallback={loadWeekData} />
		</Box>
	);
};

export const Default: ScrollableStory = {
	render: () => <ScrollableWrapper />,
};

const ScrollableWithFilterWrapper = () => {
	return (
		<Box sx={{ height: 500 }}>
			<ScrollableSchedule
				loadWeekCallback={loadWeekData}
				filters={{
					category: {
						type: "select",
						label: "Category",
						options: { all: "All", work: "Work", personal: "Personal" },
						defaultValue: "all",
					},
				}}
				actions={[
					{
						id: "add",
						label: "Add event",
						onClick: () => alert("Add event"),
					},
				]}
			/>
		</Box>
	);
};

export const WithFilterAndAction: ScrollableStory = {
	render: () => <ScrollableWithFilterWrapper />,
};

const BOUNDED_WRAPPER_CLASS = "story-schedule-bounded-wrapper";

export const Issue3471Item6OpensAtTheCurrentWeek: ScrollableStory = {
	render: () => (
		<Box sx={{ width: 420 }}>
			<style>{`.${BOUNDED_WRAPPER_CLASS} { height: 420px; }`}</style>
			<ScrollableSchedule
				wrapperClass={BOUNDED_WRAPPER_CLASS}
				loadWeekCallback={loadWeekData}
			/>
		</Box>
	),
	parameters: {
		layout: "centered",
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"The list opens with the current week at its top, with nothing of it hidden. Once the current week fills the list, the previous week is added above it: first as a spinner, then with its days. The current week stays where it was, and the previous week is out of view above it, reached by scrolling up.",
			},
		},
	},
	play: async ({ canvasElement }) => {
		/** The dividers each week starts with, before today's day */
		const dividersAboveToday = () => {
			const today = canvasElement.querySelector(
				".CcScrollableScheduleDay-today",
			);
			if (!today) return [];
			return Array.from(canvasElement.querySelectorAll("hr")).filter(
				(hr) =>
					hr.compareDocumentPosition(today) & Node.DOCUMENT_POSITION_FOLLOWING,
			);
		};
		// the previous week is added above the current one and loads its days
		await waitFor(() => expect(dividersAboveToday()).toHaveLength(2), {
			timeout: 3000,
		});
		await waitFor(() =>
			expect(
				canvasElement.querySelector(".MuiCircularProgress-root"),
			).toBeNull(),
		);
		// the list's scroll container is the dividers' offsetParent (position: relative)
		const [previousWeek, currentWeek] = dividersAboveToday();
		const scroller = currentWeek.offsetParent as HTMLElement;
		// the current week's divider is where the list's first divider was when
		// it opened; the list follows a week's growth before the next paint, which
		// can be after the frame that shows the days
		await waitFor(() =>
			expect(currentWeek.offsetTop - scroller.scrollTop).toBe(
				previousWeek.offsetTop,
			),
		);
	},
};

/** loads like loadWeekData, but the current week fails on its first load */
const FailingOnceWrapper = () => {
	const failed = useRef(false);
	const load = useCallback<LoadWeekCallback>(async (weekOffset) => {
		await new Promise((r) => setTimeout(r, 50));
		if (weekOffset === 0 && !failed.current) {
			failed.current = true;
			throw new Error("Request failed with status code 500");
		}
		return SAMPLE_DAY_DATA;
	}, []);
	// the scroll container gets a height, so the list stops loading once it is full
	return (
		<Box sx={{ "& .failing-week-wrapper": { height: 400 } }}>
			<ScrollableSchedule
				wrapperClass="failing-week-wrapper"
				loadWeekCallback={load}
			/>
		</Box>
	);
};

// a focus indicator: an outline on the element
const outlineOf = (el: Element) => {
	const style = getComputedStyle(el);
	return style.outlineStyle !== "none" && parseFloat(style.outlineWidth) > 0
		? style.outlineColor
		: null;
};

export const Issue3478Item16FailedWeekCanBeRetried: ScrollableStory = {
	render: () => <FailingOnceWrapper />,
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3478-ITEM-16: a week whose load fails keeps its week line and shows an alert naming the week, with the error's message and a Retry button. Retry loads the week again; the focus moves to the week line, which stays when the week's rows arrive.",
			},
		},
	},
	play: async ({ canvas, canvasElement, userEvent }) => {
		const alert = await canvas.findByRole("alert", {}, { timeout: 3000 });
		await expect(alert).toHaveTextContent(/^Week \d+ could not be loaded/);
		await expect(alert).toHaveTextContent(
			"Request failed with status code 500",
		);
		const weekNo = /^Week (\d+)/.exec(alert.textContent ?? "")![1];
		const weekLine = canvas.getByText(new RegExp(`^Week ${weekNo}, `));
		const retry = within(alert).getByRole("button", { name: "Retry" });
		await expect(retry).toHaveAccessibleDescription(
			`Week ${weekNo} could not be loaded Request failed with status code 500`,
		);
		// the week above has loaded, as by the time a user gets to Retry: Retry is
		// not the list's first focusable element, whose focus loads the week above
		const scroller = canvasElement.querySelector<HTMLElement>(
			".failing-week-wrapper",
		);
		if (!scroller) throw new Error("no scroll container");
		await waitFor(
			() => expect(within(scroller).getAllByRole("button")[0]).not.toBe(retry),
			{ timeout: 3000 },
		);
		await waitFor(() =>
			expect(within(scroller).queryByRole("progressbar")).toBeNull(),
		);
		retry.focus();
		await waitFor(() => expect(retry).toHaveClass("Mui-focusVisible"));
		await expect(outlineOf(retry), "Retry shows no focus ring").not.toBeNull();
		await userEvent.keyboard("{Enter}");
		await expect(weekLine).toHaveFocus();
		await waitFor(() => expect(canvas.queryByRole("alert")).toBeNull());
		await waitFor(() =>
			expect(within(canvasElement).queryByRole("progressbar")).toBeNull(),
		);
		await expect(weekLine).toHaveFocus();
		await expect(weekLine.isConnected).toBe(true);
		await expect(
			outlineOf(weekLine),
			"the week line shows no focus ring",
		).not.toBeNull();
	},
};

// ─── WeeklySchedule ───────────────────────────────────────────────────────────

export const WeeklyDefault: StoryObj<typeof WeeklySchedule> = {
	render: () => (
		<Box sx={{ height: 500, width: "100%" }}>
			<WeeklySchedule loadData={loadWeekDataForWeeklySchedule} />
		</Box>
	),
	parameters: { layout: "fullscreen" },
};

export const WeeklyWithFilter: StoryObj<typeof WeeklySchedule> = {
	render: () => (
		<Box sx={{ height: 500, width: "100%" }}>
			<WeeklySchedule
				loadData={loadWeekDataForWeeklySchedule}
				filters={{
					showWeekends: {
						type: "checkbox",
						defaultValue: false,
						label: "Show weekends",
					},
				}}
			/>
		</Box>
	),
	parameters: { layout: "fullscreen" },
};

// ─── Helpers for the play functions ──────────────────────────────────────────

const rectOf = (el: Element) => el.getBoundingClientRect();
const scrollerOf = (root: HTMLElement) => {
	const scroller = root.querySelector<HTMLElement>(`.${HEIGHT_CLASS}`);
	if (!scroller) throw new Error("no scroll container");
	return scroller;
};
const todayButtonOf = (root: HTMLElement) => {
	const button = root.querySelector<HTMLElement>(
		"[class*=CcScrollableSchedule-todayBtn]",
	);
	if (!button) throw new Error("no date button");
	return button;
};
const todayRowOf = (root: HTMLElement) =>
	root.querySelector<HTMLElement>(".CcScrollableScheduleDay-today");
/** the numbers of the weeks in the list, from their "Week N, …" lines */
const weekNumbers = (scroller: HTMLElement) =>
	Array.from(scroller.querySelectorAll<HTMLElement>(".MuiGrid-container > *"))
		.map((d) => /^Week (\d+), /.exec(d.textContent ?? "")?.[1])
		.filter((n): n is string => n != null)
		.map(Number);
/**
 * the weeks in the list, in document order: a week starts with its divider
 * row, followed by its "Week N, …" line and its day rows
 */
const weeksOf = (scroller: HTMLElement) => {
	const weeks: { number: number; rows: HTMLElement[] }[] = [];
	for (const row of Array.from(
		scroller.querySelectorAll<HTMLElement>(".MuiGrid-container > *"),
	)) {
		if (row.querySelector("hr")) weeks.push({ number: NaN, rows: [] });
		const week = weeks[weeks.length - 1];
		if (!week) continue;
		week.rows.push(row);
		const number = /^Week (\d+), /.exec(row.textContent ?? "")?.[1];
		if (number != null) week.number = Number(number);
	}
	return weeks;
};
/** the number of the week whose rows are the first ones in view */
const weekAtTopOf = (scroller: HTMLElement) => {
	const viewTop = rectOf(scroller).top;
	return weeksOf(scroller).find((week) =>
		week.rows.some((row) => rectOf(row).bottom > viewTop + 1),
	)?.number;
};
/** the number of the week that holds today's row */
const currentWeekOf = (scroller: HTMLElement) => {
	const today = todayRowOf(scroller);
	return weeksOf(scroller).find((week) =>
		week.rows.some((row) => today != null && row.contains(today)),
	)?.number;
};
/**
 * no week is loading, and the weeks overflow the list by more than the 250px
 * up to which InfiniteScroll keeps filling it (its default threshold)
 */
const isFull = (scroller: HTMLElement) =>
	!scroller.querySelector(".MuiCircularProgress-root") &&
	scroller.scrollHeight > scroller.clientHeight + 250;
/** waits until the initial fill is done: the weeks have loaded and overflow */
const waitForFill = async (
	canvasElement: HTMLElement,
	loadWeekCallback: ScrollableScheduleProps["loadWeekCallback"],
) => {
	const scroller = scrollerOf(canvasElement);
	await waitFor(() => expect(loadWeekCallback).toHaveBeenCalled());
	await waitFor(() => expect(isFull(scroller)).toBe(true), { timeout: 3000 });
	return scroller;
};

// contrast (WCAG relative luminance) of an element's text against what is
// painted behind it
type RGBA = [number, number, number, number];
const parseColor = (color: string): RGBA => {
	const m = /rgba?\(([^)]+)\)/.exec(color);
	if (!m) return [0, 0, 0, 0];
	const p = m[1]
		.split(/[ ,/]+/)
		.filter(Boolean)
		.map(Number);
	return [p[0], p[1], p[2], p[3] ?? 1];
};
const over = (fg: RGBA, bg: RGBA): RGBA => [
	fg[0] * fg[3] + bg[0] * (1 - fg[3]),
	fg[1] * fg[3] + bg[1] * (1 - fg[3]),
	fg[2] * fg[3] + bg[2] * (1 - fg[3]),
	1,
];
const luminance = ([r, g, b]: RGBA) => {
	const f = (v: number) => {
		const s = v / 255;
		return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
	};
	return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const contrast = (a: RGBA, b: RGBA) => {
	const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return (l1 + 0.05) / (l2 + 0.05);
};
const backgroundBehind = (el: Element): RGBA => {
	const chain: RGBA[] = [];
	for (let n: Element | null = el; n; n = n.parentElement)
		chain.push(parseColor(getComputedStyle(n).backgroundColor));
	let bg: RGBA = [255, 255, 255, 1];
	for (let i = chain.length - 1; i >= 0; i--)
		if (chain[i][3] > 0) bg = over(chain[i], bg);
	return bg;
};
const textContrast = (el: Element) => {
	const bg = backgroundBehind(el);
	return contrast(over(parseColor(getComputedStyle(el).color), bg), bg);
};

// ─── Bug stories (fail until the bug is fixed) ───────────────────────────────

export const Issue3478Item2RestartsAtTheCurrentWeek: Story = {
	args: { filters: { mine: MINE_FILTER } },
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3478-ITEM-2: a filter change empties the list; the browser clamps the scroll position to 0, which counts as reaching the top, so last week is requested and shown first. Expected: the list restarts at the current week, as after mount.",
			},
		},
	},
	play: async ({ canvas, canvasElement, args }) => {
		const { mock } = args.loadWeekCallback as unknown as {
			mock: { calls: unknown[][] };
		};
		const scroller = await waitForFill(canvasElement, args.loadWeekCallback);
		// on mount, the current week is the first one in view
		const currentWeek = currentWeekOf(scroller);
		await expect(currentWeek).toBeGreaterThan(0);
		await expect(weekAtTopOf(scroller)).toBe(currentWeek);
		// the user has scrolled down into the list
		scroller.scrollTop = (scroller.scrollHeight - scroller.clientHeight) / 2;
		await expect(scroller.scrollTop).toBeGreaterThan(0);
		const callsBefore = mock.calls.length;
		await userEvent.click(canvas.getByRole("checkbox", { name: "Only mine" }));
		await waitFor(() =>
			expect(args.loadWeekCallback).toHaveBeenCalledWith(0, { mine: true }),
		);
		const afterChange = mock.calls.slice(callsBefore);
		await expect(afterChange[0]).toEqual([0, { mine: true }]);
		// once the list is full again, the current week is the first one in view
		const list = () => scrollerOf(canvasElement);
		await waitFor(() => expect(isFull(list())).toBe(true), { timeout: 3000 });
		await waitFor(() => expect(weekAtTopOf(list())).toBe(currentWeek));
	},
};

export const Issue3478Item11SettingsMenuHasItems: Story = {
	args: {
		filters: DASHBOARD_FILTERS,
		actions: [{ id: "subscribe", label: "Subscribe", onClick: fn() }],
	},
	parameters: {
		a11y: {
			test: "error",
			options: {
				runOnly: { type: "rule", values: ["aria-required-children"] },
			},
		},
		docs: {
			description: {
				story:
					"ISSUE-3478-ITEM-11: the settings menu is a `role=menu` that holds a select, a checkbox and buttons but no menu items (axe `aria-required-children`); keyboard users cannot move through it.",
			},
		},
	},
	play: async ({ canvas, canvasElement, args }) => {
		await waitForFill(canvasElement, args.loadWeekCallback);
		await userEvent.click(
			canvas.getByRole("button", { name: "Filter settings" }),
		);
		const popup = await within(document.body).findByText("Only mine");
		// axe runs after play: leave the popup open and fully shown
		await waitFor(() =>
			expect(getComputedStyle(popup.closest(".MuiPaper-root")!).opacity).toBe(
				"1",
			),
		);
	},
};

export const Issue3478Item11SettingsPopupByKeyboard: Story = {
	args: {
		filters: DASHBOARD_FILTERS,
		actions: [{ id: "subscribe", label: "Subscribe", onClick: fn() }],
	},
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					'ISSUE-3478-ITEM-11: Enter on the gear opens the settings popup, a dialog named "Filter settings", with the focus on its first control. Tab and Shift+Tab move between its controls, Space checks the checkbox, Escape closes it and puts the focus back on the gear.',
			},
		},
	},
	play: async ({ canvas, canvasElement, args }) => {
		await waitForFill(canvasElement, args.loadWeekCallback);
		const gear = canvas.getByRole("button", { name: "Filter settings" });
		await expect(gear).toHaveAttribute("aria-haspopup", "dialog");
		gear.focus();
		await userEvent.keyboard("{Enter}");
		const dialog = await within(document.body).findByRole("dialog", {
			name: "Filter settings",
		});
		await expect(gear).toHaveAttribute("aria-expanded", "true");
		await expect(gear).toHaveAttribute("aria-controls", dialog.id);
		await waitFor(() =>
			expect(within(dialog).getByRole("combobox")).toHaveFocus(),
		);
		await userEvent.tab();
		const mine = within(dialog).getByRole("checkbox", { name: "Only mine" });
		await expect(mine).toHaveFocus();
		await userEvent.keyboard(" ");
		await waitFor(() =>
			expect(args.loadWeekCallback).toHaveBeenCalledWith(0, {
				status: "all",
				mine: true,
			}),
		);
		await expect(mine).toHaveFocus();
		await userEvent.tab();
		const subscribe = within(dialog).getByRole("button", {
			name: "Subscribe",
		});
		await expect(subscribe).toHaveFocus();
		await userEvent.keyboard("{Enter}");
		await expect(args.actions?.[0].onClick).toHaveBeenCalledTimes(1);
		await userEvent.tab({ shift: true });
		await expect(mine).toHaveFocus();
		await userEvent.keyboard("{Escape}");
		await waitFor(() =>
			expect(within(document.body).queryByRole("dialog")).toBeNull(),
		);
		await expect(gear).toHaveFocus();
		await expect(gear).toHaveAttribute("aria-expanded", "false");
		// axe runs after play: leave the popup open and fully shown
		await userEvent.keyboard("{Enter}");
		const reopened = await within(document.body).findByRole("dialog");
		await waitFor(() => expect(getComputedStyle(reopened).opacity).toBe("1"));
	},
};

export const Issue3478Item12TodayMovesFocusToToday: Story = {
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3478-ITEM-12: the date button scrolls today's row into view but leaves focus in the header, so the next Tab goes to the first entry of the top-most loaded week and scrolls the list back there. Expected: focus moves to today's row.",
			},
		},
	},
	play: async ({ canvasElement, args }) => {
		const scroller = await waitForFill(canvasElement, args.loadWeekCallback);
		// load last week above the current one
		scroller.scrollTop = 0;
		await waitFor(() =>
			expect(args.loadWeekCallback).toHaveBeenLastCalledWith(-1, {}),
		);
		await waitFor(() =>
			expect(weekNumbers(scroller)[0]).not.toBe(currentWeekOf(scroller)),
		);
		const todayButton = todayButtonOf(canvasElement);
		todayButton.focus();
		await userEvent.keyboard("{Enter}");
		await userEvent.tab();
		const today = todayRowOf(canvasElement)!;
		const active = document.activeElement!;
		// focus is in today's row, or past it (when today has no entries);
		// today it is on the first entry of last week
		const inOrAfterToday =
			today.contains(active) ||
			!!(
				today.compareDocumentPosition(active) & Node.DOCUMENT_POSITION_FOLLOWING
			);
		await expect(
			inOrAfterToday,
			`focus is on "${active.textContent}", above today's row`,
		).toBe(true);
	},
};

export const Issue3478Item12TodayRowShowsFocusRing: Story = {
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3478-ITEM-12: Enter on the date button scrolls today's row to the top of the list and moves the focus to it, a group named by its full date. The row shows a focus ring inside its edges, which the top of the list does not clip.",
			},
		},
	},
	play: async ({ canvasElement, args }) => {
		const scroller = await waitForFill(canvasElement, args.loadWeekCallback);
		// load the week after today's, so that today's row can reach the top of
		// the list on any weekday
		const weeks = weekNumbers(scroller).length;
		scroller.scrollTop = scroller.scrollHeight;
		await waitFor(() =>
			expect(weekNumbers(scroller).length).toBeGreaterThan(weeks),
		);
		todayButtonOf(canvasElement).focus();
		await userEvent.keyboard("{Enter}");
		const today = todayRowOf(canvasElement)!;
		await expect(today).toHaveFocus();
		await expect(today).toHaveAccessibleName(
			/^[A-Z][a-z]+day, [A-Z][a-z]+ \d{1,2}, \d{4}$/,
		);
		await expect(
			Math.abs(rectOf(today).top - rectOf(scroller).top),
		).toBeLessThanOrEqual(1);
		await expect(outlineOf(today), "today's row shows no focus ring").not.toBe(
			null,
		);
		const style = getComputedStyle(today);
		await expect(
			parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth),
			"the focus ring lies outside today's row",
		).toBeLessThanOrEqual(0);
	},
};

/**
 * The loads of the current week by the story below, held until its play
 * function calls them; each one then resolves with the sample week
 */
const heldCurrentWeeks: (() => void)[] = [];
/** loads like loadSampleWeek, but holds the current week (see heldCurrentWeeks) */
const loadHoldingCurrentWeek: LoadWeekCallback = (weekOffset, filters) =>
	weekOffset === 0
		? new Promise<IDayData[][]>((resolve) => {
				heldCurrentWeeks.push(() => resolve(loadSampleWeek(0, filters)));
			})
		: loadSampleWeek(weekOffset, filters);

export const Issue3478Item12JumpWaitsForTodaysWeek: Story = {
	args: { loadWeekCallback: fn(loadHoldingCurrentWeek) },
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3478-ITEM-12: Enter on the date button while today's week is still loading leaves the focus on the button; once the week has loaded, today's row takes the focus and is scrolled into view, to the top of the list as far as the weeks loaded below it allow.",
			},
		},
	},
	play: async ({ canvasElement, args }) => {
		const scroller = scrollerOf(canvasElement);
		await waitFor(() =>
			expect(args.loadWeekCallback).toHaveBeenCalledWith(0, {}),
		);
		await waitFor(() => expect(heldCurrentWeeks.length).toBeGreaterThan(0));
		const todayButton = todayButtonOf(canvasElement);
		todayButton.focus();
		await userEvent.keyboard("{Enter}");
		await expect(todayRowOf(canvasElement)).toBeNull();
		await expect(todayButton).toHaveFocus();
		for (const release of heldCurrentWeeks.splice(0)) release();
		await waitFor(() => expect(todayRowOf(canvasElement)).toHaveFocus());
		const today = todayRowOf(canvasElement)!;
		// the row stays in view while the weeks around it load
		await waitFor(() =>
			expect(scroller.querySelector(".MuiCircularProgress-root")).toBeNull(),
		);
		await waitFor(() => expect(isFull(scroller)).toBe(true));
		const row = rectOf(today);
		const view = rectOf(scroller);
		await expect(
			row.top >= view.top - 1 && row.bottom <= view.bottom + 1,
			"today's row is out of view",
		).toBe(true);
		await expect(today).toHaveFocus();
	},
};

export const Issue3478Item13InlineActionIsVisible: Story = {
	args: {
		actions: [{ id: "subscribe", label: "Subscribe", onClick: fn() }],
	},
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3478-ITEM-13: a single inline action has the header bar's text color, as the date does: white on the primary-colored bar, at least 4.5:1.",
			},
		},
	},
	play: async ({ canvas, canvasElement, args }) => {
		await waitForFill(canvasElement, args.loadWeekCallback);
		// the date button passes (white on primary, 4.6:1)
		await expect(
			textContrast(todayButtonOf(canvasElement)),
		).toBeGreaterThanOrEqual(4.5);
		await expect(
			textContrast(canvas.getByRole("button", { name: "Subscribe" })),
		).toBeGreaterThanOrEqual(4.5);
	},
};

export const Issue3478Item14ButtonsShowFocusRing: Story = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3478-ITEM-14: a keyboard-focused header button only gets MUI's focus ripple (about 1.3-1.7:1 against the header, nothing in forced colors). Expected: a focus outline.",
			},
		},
	},
	play: async ({ canvasElement, args }) => {
		await waitForFill(canvasElement, args.loadWeekCallback);
		const todayButton = todayButtonOf(canvasElement);
		await userEvent.tab();
		await expect(todayButton).toHaveFocus();
		await waitFor(() => expect(todayButton).toHaveClass("Mui-focusVisible"));
		const style = getComputedStyle(todayButton);
		await expect(style.outlineStyle).not.toBe("none");
		await expect(parseFloat(style.outlineWidth)).toBeGreaterThanOrEqual(2);
	},
};

/** contrast of an element's outline against what is painted behind the element */
const outlineContrast = (el: Element) => {
	const bg = backgroundBehind(el);
	return contrast(over(parseColor(getComputedStyle(el).outlineColor), bg), bg);
};

/**
 * expects the keyboard focus ring of a focused button: a solid outline of at
 * least 2px, with at least 3:1 against what it is drawn on
 */
const expectFocusRing = async (button: HTMLElement) => {
	await waitFor(() => expect(button).toHaveClass("Mui-focusVisible"));
	const style = getComputedStyle(button);
	await expect(style.outlineStyle).toBe("solid");
	await expect(parseFloat(style.outlineWidth)).toBeGreaterThanOrEqual(2);
	await expect(outlineContrast(button)).toBeGreaterThanOrEqual(3);
};

export const Issue3478Item14HeaderButtonsRingInTheBarsTextColor: Story = {
	args: {
		filters: DASHBOARD_FILTERS,
		actions: [{ id: "subscribe", label: "Subscribe", onClick: fn() }],
	},
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3478-ITEM-14: Tab onto the date button and on to the gear: each draws a 2px ring in the header bar's text color, at least 3:1 against the bar. The date button's ring is inside it, as the button is flush with the bar's edges. The date button is an inherit-colored button, as the inline action, so its hover tint shows on the bar.",
			},
		},
	},
	play: async ({ canvas, canvasElement, args }) => {
		await waitForFill(canvasElement, args.loadWeekCallback);
		const todayButton = todayButtonOf(canvasElement);
		await userEvent.tab();
		await expect(todayButton).toHaveFocus();
		await expectFocusRing(todayButton);
		const style = getComputedStyle(todayButton);
		await expect(
			parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth),
		).toBeLessThanOrEqual(0);
		// MUI's hover tint of an inherit-colored button (text.primary), where a
		// primary-colored one tints with the bar's own color
		await expect(todayButton).toHaveClass("MuiButton-colorInherit");
		await userEvent.tab();
		const gear = canvas.getByRole("button", { name: "Filter settings" });
		await expect(gear).toHaveFocus();
		await expectFocusRing(gear);
	},
};

export const Issue3478Item14InlineActionShowsFocusRing: Story = {
	args: {
		actions: [{ id: "subscribe", label: "Subscribe", onClick: fn() }],
	},
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3478-ITEM-14: Tab onto a single inline action: it draws a 2px ring in the header bar's text color, at least 3:1 against the bar.",
			},
		},
	},
	play: async ({ canvas, canvasElement, args }) => {
		await waitForFill(canvasElement, args.loadWeekCallback);
		await userEvent.tab();
		await userEvent.tab();
		const subscribe = canvas.getByRole("button", { name: "Subscribe" });
		await expect(subscribe).toHaveFocus();
		await expectFocusRing(subscribe);
	},
};

export const Issue3478Item14SettingsActionsShowFocusRing: Story = {
	args: {
		filters: DASHBOARD_FILTERS,
		actions: [{ id: "subscribe", label: "Subscribe", onClick: fn() }],
	},
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3478-ITEM-14: an action in the settings popup draws a 2px ring on keyboard focus, at least 3:1 against the popup, where MUI shows only its focus ripple.",
			},
		},
	},
	play: async ({ canvas, canvasElement, args }) => {
		await waitForFill(canvasElement, args.loadWeekCallback);
		canvas.getByRole("button", { name: "Filter settings" }).focus();
		await userEvent.keyboard("{Enter}");
		const dialog = await within(document.body).findByRole("dialog");
		await waitFor(() =>
			expect(within(dialog).getByRole("combobox")).toHaveFocus(),
		);
		await userEvent.tab();
		await userEvent.tab();
		const subscribe = within(dialog).getByRole("button", {
			name: "Subscribe",
		});
		await expect(subscribe).toHaveFocus();
		await expectFocusRing(subscribe);
		await userEvent.keyboard("{Escape}");
		await waitFor(() =>
			expect(within(document.body).queryByRole("dialog")).toBeNull(),
		);
	},
};

/** a theme that restyles the header bar: primary text on the paper color */
const RESTYLED_HEADER_BAR_THEME = createTheme({
	components: {
		CcScrollableSchedule: {
			styleOverrides: {
				today: ({ theme }) => ({
					backgroundColor: theme.palette.background.paper,
					color: theme.palette.primary.main,
				}),
			},
		},
	},
});

export const Issue3478Item14RingFollowsARestyledHeaderBar: Story = {
	args: {
		filters: DASHBOARD_FILTERS,
		actions: [{ id: "subscribe", label: "Subscribe", onClick: fn() }],
	},
	decorators: [
		(Story) => (
			<ThemeProvider theme={RESTYLED_HEADER_BAR_THEME}>
				<Story />
			</ThemeProvider>
		),
	],
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3478-ITEM-14: in a theme that gives the header bar the paper color and primary text, the rings of the date button and the gear take that text color, at least 3:1 against the bar.",
			},
		},
	},
	play: async ({ canvas, canvasElement, args }) => {
		await waitForFill(canvasElement, args.loadWeekCallback);
		const todayButton = todayButtonOf(canvasElement);
		await userEvent.tab();
		await expect(todayButton).toHaveFocus();
		await expectFocusRing(todayButton);
		await userEvent.tab();
		const gear = canvas.getByRole("button", { name: "Filter settings" });
		await expect(gear).toHaveFocus();
		await expectFocusRing(gear);
	},
};

export const Issue3478Item17WeeksAndDaysHaveStructure: Story = {
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					'ISSUE-3478-ITEM-17: each week starts with a heading of level 3, "Week N" and the week\'s dates with the year in the locale\'s format ("Week 42, Oct 11 – 17, 2026"), which looks like the text around it. Each day is a group named by its full date ("Wednesday, October 14, 2026"). The full date is visually hidden inside the day\'s label, so a screen reader that brings it into view keeps the list at that day.',
			},
		},
	},
	play: async ({ canvasElement, args }) => {
		const scroller = await waitForFill(canvasElement, args.loadWeekCallback);
		const headings = within(scroller).getAllByRole("heading", { level: 3 });
		await expect(headings.length).toBeGreaterThan(0);
		for (const heading of headings) {
			// en-US: "Oct 11 – 17, 2026", "Oct 25 – Nov 1, 2026",
			// "Dec 27, 2026 – Jan 2, 2027"
			await expect(heading).toHaveAccessibleName(
				/^Week \d+, \w{3} \d{1,2}(, \d{4})?\s–\s(\w{3} )?\d{1,2}, \d{4}$/,
			);
			// no heading font or margins: it looks as the week line did
			const style = getComputedStyle(heading);
			const around = getComputedStyle(heading.parentElement!);
			await expect(style.fontSize).toBe(around.fontSize);
			await expect(style.fontWeight).toBe(around.fontWeight);
			await expect(style.marginTop).toBe("0px");
			await expect(style.marginBottom).toBe("0px");
		}
		const groups = within(scroller).getAllByRole("group");
		await expect(groups).toHaveLength(headings.length * 7);
		for (const group of groups) {
			await expect(group).toHaveAccessibleName(
				/^[A-Z][a-z]+day, [A-Z][a-z]+ \d{1,2}, \d{4}$/,
			);
			// the visually hidden full date lies inside the day's label
			const label = canvasElement.ownerDocument.getElementById(
				group.getAttribute("aria-labelledby")!,
			)!;
			const fullDate = label.querySelector(":scope > :not([aria-hidden])")!;
			const inner = fullDate.getBoundingClientRect();
			const outer = label.getBoundingClientRect();
			await expect(
				inner.top >= outer.top &&
					inner.bottom <= outer.bottom &&
					inner.left >= outer.left &&
					inner.right <= outer.right,
				"the full date is outside the day's label",
			).toBe(true);
		}
	},
};

/**
 * The vertical position of the baseline of an element's first line of text: a
 * probe of no height that sits on it, added and removed at once
 */
const baselineOf = (el: Element) => {
	const probe = document.createElement("span");
	probe.style.display = "inline-block";
	probe.style.height = "0";
	el.prepend(probe);
	const baseline = rectOf(probe).bottom;
	probe.remove();
	return baseline;
};

/**
 * the boxes of the lines of an element's text: of its text nodes, not of the
 * elements around them
 */
const textLinesOf = (el: Element) => {
	const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
	const range = document.createRange();
	const lines: DOMRect[] = [];
	for (let node = walker.nextNode(); node; node = walker.nextNode()) {
		range.selectNodeContents(node);
		lines.push(...Array.from(range.getClientRects()));
	}
	return lines.filter((r) => r.width > 0);
};

/** the box around all of an element's text */
const textBoxOf = (el: Element) => {
	const lines = textLinesOf(el);
	const left = Math.min(...lines.map((r) => r.left));
	const right = Math.max(...lines.map((r) => r.right));
	return {
		left,
		right,
		top: Math.min(...lines.map((r) => r.top)),
		bottom: Math.max(...lines.map((r) => r.bottom)),
		center: (left + right) / 2,
		lines: new Set(lines.map((r) => Math.round(r.top))).size,
	};
};

/**
 * Checks the day rows in the list: each date label is two lines, the day of
 * the month over the weekday, centered in the label's column, and ends left of
 * its row's entries; the day of the month stands on the baseline of the first
 * entry's title; the entries of all rows start at the same place and the week
 * lines with them; a row has as much room on its right as on its left; and the
 * page does not scroll sideways
 */
const expectDayLabelsFit = async (scroller: HTMLElement) => {
	const rows = Array.from(
		scroller.querySelectorAll<HTMLElement>(
			"[class*=CcScrollableScheduleDay-root] > .MuiGrid-container",
		),
	);
	await expect(rows.length).toBeGreaterThan(0);
	const days = rows.map((row) => {
		const [label, entries] = Array.from(row.children);
		// the short label that is shown; the full date beside it is visually hidden
		const shown = label.querySelector("[aria-hidden]")!;
		return {
			label: shown.textContent,
			shown,
			textRight: textBoxOf(shown).right,
			labelBox: rectOf(label),
			entries: rectOf(entries),
			firstEntry: entries.querySelector("button"),
		};
	});
	const overlaps = days
		.map(({ label, textRight, entries }) => ({
			label,
			by: textRight - entries.left,
		}))
		.filter((o) => o.by > 0);
	await expect(overlaps).toEqual([]);
	const lines = days.map((day) => {
		const part = (slot: string) =>
			day.shown.querySelector(`[class*=CcScrollableScheduleDay-${slot}]`);
		const dayNumber = part("dayNumber");
		const weekday = part("weekday");
		return {
			...day,
			dayNumber: dayNumber && textBoxOf(dayNumber),
			weekday: weekday && textBoxOf(weekday),
			dayNumberBaseline: dayNumber && baselineOf(dayNumber),
			firstEntryBaseline: day.firstEntry && baselineOf(day.firstEntry),
		};
	});
	// two lines, the day of the month over the weekday, each on one line
	await expect(
		lines
			.filter(
				({ dayNumber, weekday }) =>
					!dayNumber ||
					!weekday ||
					dayNumber.lines !== 1 ||
					weekday.lines !== 1 ||
					weekday.top < dayNumber.bottom - 1,
			)
			.map((day) => day.label),
	).toEqual([]);
	for (const day of lines) {
		const columnCenter = (day.labelBox.left + day.labelBox.right) / 2;
		await expect(day.dayNumber!.center).toBeCloseTo(columnCenter, 0);
		await expect(day.weekday!.center).toBeCloseTo(columnCenter, 0);
		if (day.firstEntryBaseline !== null)
			await expect(day.dayNumberBaseline).toBeCloseTo(
				day.firstEntryBaseline,
				0,
			);
	}
	await expect(lines.some((day) => day.firstEntryBaseline !== null)).toBe(true);
	const entriesLeft = days[0].entries.left;
	for (const day of days)
		await expect(day.entries.left).toBeCloseTo(entriesLeft, 0);
	for (const heading of within(scroller).getAllByRole("heading", {
		level: 3,
	}))
		await expect(textLinesOf(heading)[0].left).toBeCloseTo(entriesLeft, 0);
	const view = rectOf(scroller);
	const viewLeft = view.left + scroller.clientLeft;
	const viewRight = viewLeft + scroller.clientWidth;
	for (const day of days) {
		await expect(day.labelBox.left - viewLeft).toBeGreaterThan(0);
		await expect(viewRight - day.entries.right).toBeCloseTo(
			day.labelBox.left - viewLeft,
			0,
		);
	}
	const page = document.scrollingElement!;
	await expect(page.scrollWidth).toBeLessThanOrEqual(page.clientWidth);
};

export const Issue3478Item23DayLabelsFitOnPhones: Story = {
	globals: { viewport: { value: "mobile1", isRotated: false } },
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3478-ITEM-23: at 320px each day's date label is two lines, the day of the month over the weekday, centered in a column as wide in every row, so the entries of all rows start at the same place, with the week lines, and no label runs into them. The day of the month stands on the baseline of the first entry's title. The rows have as much room on the right as on the left, and the page does not scroll sideways.",
			},
		},
	},
	play: async ({ canvasElement, args }) => {
		const scroller = await waitForFill(canvasElement, args.loadWeekCallback);
		await expect(window.innerWidth).toBe(320);
		await expectDayLabelsFit(scroller);
	},
};

export const Issue3478Item23DayLabelsFitWithLargerText: Story = {
	globals: { viewport: { value: "mobile1", isRotated: false } },
	beforeEach: () => {
		document.documentElement.style.fontSize = "200%";
		return () => {
			document.documentElement.style.fontSize = "";
		};
	},
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3478-ITEM-23: at 320px with text at 200 % (the page's root font size), the label's column grows with the text: each day's date label is still two lines and ends left of its row's entries.",
			},
		},
	},
	play: async ({ canvasElement, args }) => {
		const scroller = await waitForFill(canvasElement, args.loadWeekCallback);
		await expect(
			parseFloat(getComputedStyle(scroller).fontSize),
		).toBeGreaterThanOrEqual(28);
		await expectDayLabelsFit(scroller);
	},
};

export const Issue3478Item23DayLabelsOnWideScreens: Story = {
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3478-ITEM-23: on a wide screen the date label is the same as on a phone, two lines in a narrow column, and the entries take the rest of the row.",
			},
		},
	},
	play: async ({ canvasElement, args }) => {
		const scroller = await waitForFill(canvasElement, args.loadWeekCallback);
		await expect(window.innerWidth).toBeGreaterThanOrEqual(1200);
		await expectDayLabelsFit(scroller);
	},
};

export const Issue3478Item10UzbekDatesInEveryBrowser: Story = {
	beforeEach: async () => {
		await ccI18n.changeLanguage("uz");
		return async () => {
			await ccI18n.changeLanguage("en");
		};
	},
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					'ISSUE-3478-ITEM-10: the view in Uzbek. The dates follow the locale\'s order, as the browser writes them ("Chor, 14-oktabr"). Chromium has no Uzbek date names and would write October as "M10": there the header, the week lines and the day labels take the names of moment\'s locale (the one an app loads with the language) and put the day before the month, so no date reads "M10".',
			},
		},
	},
	play: async ({ canvasElement, args }) => {
		const scroller = await waitForFill(canvasElement, args.loadWeekCallback);
		const dates = [
			todayButtonOf(canvasElement),
			...within(scroller).getAllByRole("heading", { level: 3 }),
			...Array.from(
				scroller.querySelectorAll(
					"[class*=CcScrollableScheduleDay-label] > [aria-hidden]",
				),
			),
		].map((element) => element.textContent ?? "");
		await expect(dates.length).toBeGreaterThan(7);
		await expect(dates.filter((text) => /\bM\d+\b/.test(text))).toEqual([]);
	},
};

/**
 * A theme whose caption is 1rem and whose field labels are 1rem too, so 12px
 * when shrunk, over a body1 of 13px
 */
const FIELD_LABEL_THEME = createTheme({
	typography: {
		body1: { fontSize: "0.8125rem" },
		caption: { fontSize: "1rem" },
	},
	components: {
		MuiInputLabel: { styleOverrides: { root: { fontSize: "1rem" } } },
	},
});

/** a text field above the schedule, in FIELD_LABEL_THEME */
const withFieldLabelTheme: NonNullable<Story["decorators"]> = [
	(Story) => (
		<ThemeProvider theme={FIELD_LABEL_THEME}>
			<Box sx={{ p: 2 }}>
				<TextField label="Text field" defaultValue="Value" />
			</Box>
			<Story />
		</ThemeProvider>
	),
];

/** how a label is drawn: its font size and height with its transform applied, its font */
const drawnLabel = (label: Element) => {
	const style = getComputedStyle(label);
	return {
		fontSize: parseFloat(style.fontSize) * new DOMMatrix(style.transform).a,
		height: label.getBoundingClientRect().height,
		font: `${style.fontWeight} ${style.fontFamily}`,
	};
};

/** the label is drawn as large as the text field's label, in its font, right above its select */
const expectDrawnLikeFieldLabel = async (
	canvas: HTMLElement,
	label: Element,
) => {
	const reference = drawnLabel(
		within(canvas).getByText("Text field", { selector: "label" }),
	);
	// the theme's shrunk label: 1rem (16px) at 75 %
	await expect(reference.fontSize).toBeCloseTo(12, 1);
	const drawn = drawnLabel(label);
	await expect(drawn.fontSize).toBeCloseTo(reference.fontSize, 1);
	await expect(drawn.height).toBeCloseTo(reference.height, 0);
	await expect(drawn.font).toBe(reference.font);
	// it takes as much height in the layout as it is drawn in, so the select follows
	// right below it, not a quarter line further down
	await expect(
		(label as HTMLElement).offsetHeight +
			parseFloat(getComputedStyle(label).marginBottom),
	).toBeCloseTo(drawn.height, 0);
};

export const Issue3477Item44HeaderBarFilterLabelIsAShrunkFieldLabel: Story = {
	args: { filters: { status: STATUS_FILTER } },
	decorators: withFieldLabelTheme,
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3477-ITEM-44: in a theme whose caption and field labels are 1rem, the select filter's label in the header bar is drawn like the shrunk label of the text field above, at the same size and in the same font, with the select right below it, and keeps the select's color, the header bar's text color.",
			},
		},
	},
	play: async ({ canvas, canvasElement, args }) => {
		await waitForFill(canvasElement, args.loadWeekCallback);
		const label = canvas.getByText("Status");
		await expectDrawnLikeFieldLabel(canvasElement, label);
		await expect(getComputedStyle(label).color).toBe(
			getComputedStyle(canvas.getByRole("combobox", { name: "Status" })).color,
		);
		await expect(textContrast(label)).toBeGreaterThanOrEqual(4.5);
	},
};

export const Issue3477Item44SettingsFilterLabelIsAShrunkFieldLabel: Story = {
	args: { filters: DASHBOARD_FILTERS },
	decorators: withFieldLabelTheme,
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3477-ITEM-44: in a theme whose caption and field labels are 1rem, the select filter's label in the settings popup is drawn like the shrunk label of the text field above, at the same size, in the same font and color, with the select right below it.",
			},
		},
	},
	play: async ({ canvas, canvasElement, args }) => {
		await waitForFill(canvasElement, args.loadWeekCallback);
		await userEvent.click(
			canvas.getByRole("button", { name: "Filter settings" }),
		);
		const label = await within(document.body).findByText("Status");
		// axe runs after play: leave the popup open and fully shown
		await waitFor(() =>
			expect(getComputedStyle(label.closest(".MuiPaper-root")!).opacity).toBe(
				"1",
			),
		);
		await expectDrawnLikeFieldLabel(canvasElement, label);
		await expect(getComputedStyle(label).color).toBe(
			getComputedStyle(canvas.getByText("Text field", { selector: "label" }))
				.color,
		);
	},
};

export const Issue3477Item44LongFilterLabelFillsItsPlaceOnAPhone: Story = {
	args: {
		filters: {
			department: {
				...STATUS_FILTER,
				label: "Responsible department of the device under maintenance",
			},
		},
	},
	globals: { viewport: { value: "mobile1", isRotated: false } },
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3477-ITEM-44: on a phone, a select filter's label too long for the header bar is drawn as wide as the select below it and ends in an ellipsis, as a text field's label does; the page doesn't scroll sideways.",
			},
		},
	},
	play: async ({ canvas, canvasElement, args }) => {
		await waitForFill(canvasElement, args.loadWeekCallback);
		const select = canvas.getByRole("combobox", {
			name: "Responsible department of the device under maintenance",
		});
		const label = (select as HTMLSelectElement).labels[0];
		const drawn = label.getBoundingClientRect();
		const place = select.getBoundingClientRect();
		await expect(drawn.left).toBeCloseTo(place.left, 0);
		await expect(Math.abs(drawn.right - place.right)).toBeLessThanOrEqual(2);
		const page = document.scrollingElement!;
		await expect(page.scrollWidth).toBeLessThanOrEqual(page.clientWidth);
	},
};

// ─── ISSUE-3478-ITEM-24: the view's height ────────────────────────────────────

/** class of the view's root in the stories below (its `className`) */
const VIEW_CLASS = "schedule-view";
/** test id of the 500px parent the view is rendered straight into */
const PARENT_ID = "schedule-parent";

/**
 * The 500px parent, the view's root and the view's scroll container, found
 * by its slot class, as it may have no `wrapperClass`
 */
const parts = (canvasElement: HTMLElement) => {
	const parent = canvasElement.querySelector<HTMLElement>(
		`[data-testid=${PARENT_ID}]`,
	);
	const view = canvasElement.querySelector<HTMLElement>(`.${VIEW_CLASS}`);
	const list = view?.querySelector<HTMLElement>(
		"[class*=CcScrollableSchedule-scroller]",
	);
	if (!parent || !view || !list) throw new Error("no parent, view or list");
	return { parent, view, list };
};

/**
 * Waits until the weeks overflow the scroll container, so the list stops
 * loading (a container that grows with its weeks never overflows, and
 * loadWeekCallback is called again and again), and checks that the view and
 * its list end at the parent's bottom edge
 */
const expectViewFillsItsParent = async (canvasElement: HTMLElement) => {
	const { parent, view, list } = parts(canvasElement);
	await waitFor(
		() => expect(isFull(list), "the weeks never overflow the list").toBe(true),
		{ timeout: 3000 },
	);
	await expect(rectOf(view).bottom).toBeCloseTo(rectOf(parent).bottom, 0);
	await expect(rectOf(list).bottom).toBeCloseTo(rectOf(parent).bottom, 0);
};

export const Issue3478Item24ParentHeightBoundsTheView: Story = {
	args: { wrapperClass: "fill-parent" },
	render: (args) => (
		<Box
			data-testid={PARENT_ID}
			sx={{ height: 500, "& .fill-parent": { height: "100%" } }}
		>
			<ScrollableSchedule {...args} className={VIEW_CLASS} />
		</Box>
	),
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3478-ITEM-24: a parent of 500px, and `height: 100%` on the scroll container through `wrapperClass`. The view fits its parent: the list ends at the parent's bottom edge and scrolls, so it stops loading weeks once it is full.",
			},
		},
	},
	play: async ({ canvasElement }) => {
		await expectViewFillsItsParent(canvasElement);
	},
};

export const Issue3478Item24ViewFillsItsParentWithoutWrapperClass: Story = {
	args: { wrapperClass: undefined },
	render: (args) => (
		<Box data-testid={PARENT_ID} sx={{ height: 500 }}>
			<ScrollableSchedule {...args} className={VIEW_CLASS} />
		</Box>
	),
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3478-ITEM-24: a parent of 500px and no `wrapperClass`. The view takes its parent's height, and the list the space below the header bar.",
			},
		},
	},
	play: async ({ canvasElement }) => {
		await expectViewFillsItsParent(canvasElement);
	},
};

export const Issue3478Item24ViewFillsTheRestOfAFlexColumn: Story = {
	args: { wrapperClass: undefined },
	render: (args) => (
		<Box
			data-testid={PARENT_ID}
			sx={{ height: 500, display: "flex", flexDirection: "column" }}
		>
			<Typography variant={"h6"} component={"h2"} sx={{ p: 2 }}>
				Schedule
			</Typography>
			<ScrollableSchedule {...args} className={VIEW_CLASS} />
		</Box>
	),
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3478-ITEM-24: a parent of 500px that is a flex column, with a title above the view. The view takes the space below the title.",
			},
		},
	},
	play: async ({ canvas, canvasElement }) => {
		await expectViewFillsItsParent(canvasElement);
		const title = canvas.getByRole("heading", { level: 2, name: "Schedule" });
		await expect(rectOf(parts(canvasElement).view).top).toBeCloseTo(
			rectOf(title).bottom,
			0,
		);
	},
};

export const Issue3478Item24ListHeightAppliesInAParentWithoutHeight: Story = {
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3478-ITEM-24: a parent without a height of its own, and `height: 400px` on the scroll container through `wrapperClass`. The list is 400px high.",
			},
		},
	},
	play: async ({ canvasElement, args }) => {
		const list = await waitForFill(canvasElement, args.loadWeekCallback);
		await expect(rectOf(list).height).toBe(400);
	},
};
