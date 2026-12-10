import React, { useCallback } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
/* eslint-disable import/no-unresolved */
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
/* eslint-enable import/no-unresolved */
import { Box, createTheme, TextField, ThemeProvider } from "@mui/material";
import WeeklySchedule from "./index";
import type { WeekViewProps } from "./index";
import type { IDayData, ScheduleFilterDefinition } from "../Common/DayContents";

// ─── Sample data ──────────────────────────────────────────────────────────────

/**
 * One week of entries in the order loadData returns them: indexed by JS
 * weekday, [0] = Sunday … [6] = Saturday, whatever the first day of the week
 * of the current locale is. WeeklySchedule picks each column's entries by its
 * date's weekday.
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
	[{ id: "3", title: "Design review 14:00", mine: true }],
	// [3] Wednesday
	[
		{ id: "4", title: "Backend sync 11:00" },
		{ id: "5", title: "1:1 with manager 15:00", mine: true, done: true },
	],
	// [4] Thursday
	[{ id: "6", title: "Demo prep 13:00" }],
	// [5] Friday
	[{ id: "7", title: "Weekly retrospective 16:00", mine: true }],
	// [6] Saturday
	[],
];

/**
 * The sample week; entries of other weeks get " (week N)" appended. Honors
 * the sample filters: `mine` (only entries marked mine) and `status`
 * ("open" hides done entries, "done" shows only those).
 */
const loadSampleWeek = (
	weekOffset: number,
	filter: Record<string, string | boolean>,
): IDayData[][] =>
	SAMPLE_WEEK.map((day) =>
		day
			.filter((entry) => !filter.mine || entry.mine)
			.filter(
				(entry) =>
					filter.status == null ||
					filter.status === "all" ||
					(filter.status === "done") === !!entry.done,
			)
			.map((entry) => ({
				id: `${weekOffset}-${entry.id}`,
				title:
					weekOffset === 0
						? entry.title
						: `${entry.title} (week ${weekOffset})`,
			})),
	);

const MANY_FILTERS: Record<string, ScheduleFilterDefinition> = {
	mine: { type: "checkbox", label: "Only mine", defaultValue: false },
	highlights: { type: "checkbox", label: "Highlights", defaultValue: false },
	status: {
		type: "select",
		label: "Status",
		options: { all: "All", open: "Open", done: "Done" },
		defaultValue: "all",
	},
};

// ─── Story harness ────────────────────────────────────────────────────────────

interface WeeklyScheduleStoryProps extends WeekViewProps {
	/**
	 * Story only: becomes the onClick of every entry that has none, so entry
	 * clicks show up in the Actions panel.
	 */
	onEntryClick?: () => void;
}

/**
 * Renders WeeklySchedule with a loadData that is stable for the story (an
 * inline function would reload on every render) and that wires
 * `onEntryClick` into the entries.
 */
const WeeklyScheduleStory = (props: WeeklyScheduleStoryProps) => {
	const { loadData, onEntryClick, ...other } = props;
	const load = useCallback(
		async (weekOffset: number, filter: Record<string, string | boolean>) => {
			const days = await loadData(weekOffset, filter);
			if (!onEntryClick) return days;
			return days.map((day) =>
				day.map((entry) => ({
					...entry,
					onClick: entry.onClick ?? onEntryClick,
				})),
			);
		},
		[loadData, onEntryClick],
	);
	return <WeeklySchedule {...other} loadData={load} />;
};

const meta: Meta<WeeklyScheduleStoryProps> = {
	title: "standalone/Schedule/WeeklySchedule",
	component: WeeklySchedule,
	render: (args) => <WeeklyScheduleStory {...args} />,
	parameters: {
		layout: "fullscreen",
		docs: {
			description: {
				component:
					"One week as seven day columns under a header with Today, week navigation, a week picker (the week label is a button that opens it and gets the focus back when it closes), up to two inline filters and one inline action. The week, the filter values and the loaded entries are internal state; `loadData` is called for every week and filter change. For narrow screens use `ScrollableSchedule`.",
			},
		},
	},
	args: {
		loadData: fn(loadSampleWeek),
		onEntryClick: fn(),
	},
	argTypes: {
		loadData: {
			control: false,
			description:
				"`(weekOffset, filter) => IDayData[][] | Promise<IDayData[][]>`. Called on mount, on every week change and filter change, and whenever its identity changes (memoize it). `weekOffset` counts whole weeks from the current week; `filter` maps each filter name to its value. Returns 7 arrays indexed by JS weekday: [0] = Sunday … [6] = Saturday, in every locale. A rejection shows the error's `message` in place of the week.",
		},
		filters: {
			control: false,
			description:
				"Filters by name. The first renders left of the week navigation; the second right of the first action; with more than two filters or more than one action, all but the first move into a settings popup behind the gear button, a dialog that takes the focus on its first control and closes on Escape. `defaultValue` is read on mount only.",
		},
		actions: {
			control: false,
			description:
				"Header buttons. The first renders inline on the right while there is at most one action and at most two filters; otherwise the settings popup lists them, after the filters.",
		},
		hideSelectLabelsInHeader: {
			control: "boolean",
			description:
				"Hides the labels of the select filters in the header from sight; they take no room and screen readers still read them as the selects' names. The settings popup keeps showing its filters' labels. Default `false`.",
		},
		className: {
			control: "text",
			description: "Class of the root (header and day row).",
		},
		classes: {
			control: false,
			description:
				"Classes for the slots `todayBtn`, `filterWrapper` and `week`. Day columns and entries are styled through the theme (`CcWeekViewDay`, `CcDayContents`).",
		},
		onEntryClick: {
			control: false,
			description:
				"Story only: becomes the `onClick` of every entry, so clicks show up in the Actions panel.",
		},
	},
};

export default meta;

type Story = StoryObj<WeeklyScheduleStoryProps>;

// ─── Helpers for the play functions ──────────────────────────────────────────

/** the day column (Paper), a group named by its full date, of `weekday` */
const columnOf = (root: HTMLElement, weekday: string) =>
	within(root).getByRole("group", { name: new RegExp(`^${weekday}, `) });

const rectOf = (el: Element) => el.getBoundingClientRect();

/** the week label, the trigger of the week picker */
const weekLabelOf = (canvasElement: HTMLElement) =>
	within(canvasElement).getByText(/^Week \d+ \d{4}$/);

// ─── Bug stories (fail until the bug is fixed) ───────────────────────────────

export const Issue3477Item4LongWordsWrapInsideEntries: Story = {
	args: {
		loadData: fn(
			(weekOffset: number, filter: Record<string, string | boolean>) => {
				const days = loadSampleWeek(weekOffset, filter);
				days[3] = [
					{
						id: "long",
						title: "Medizinproduktebetreiberverordnungsprüfung",
					},
					...days[3],
				];
				return days;
			},
		),
	},
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3477-ITEM-4: a long word (common in German) runs out of its entry and over the next column; the columns keep their width. Expected: the text wraps inside the entry.",
			},
		},
	},
	play: async ({ canvas }) => {
		const entry = await canvas.findByRole("button", {
			name: "Medizinproduktebetreiberverordnungsprüfung",
		});
		await expect(entry.scrollWidth).toBeLessThanOrEqual(entry.clientWidth);
	},
};

export const Issue3477Item4LongWordsKeepColumnWidths: Story = {
	args: Issue3477Item4LongWordsWrapInsideEntries.args,
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3477-ITEM-4: the text of an entry with a long word stays inside its day column, and the seven columns keep the same width.",
			},
		},
	},
	play: async ({ canvas, canvasElement }) => {
		const entry = await canvas.findByRole("button", {
			name: "Medizinproduktebetreiberverordnungsprüfung",
		});
		const text = document.createRange();
		text.selectNodeContents(entry);
		await expect(text.getBoundingClientRect().right).toBeLessThanOrEqual(
			rectOf(columnOf(canvasElement, "Wednesday")).right,
		);
		const widths = Array.from(
			canvasElement.querySelectorAll(".MuiPaper-root"),
			(paper) => rectOf(paper).width,
		);
		await expect(widths).toHaveLength(7);
		for (const width of widths) await expect(width).toBeCloseTo(widths[0], 0);
	},
};

export const Issue3477Item16SettingsMenuHasItems: Story = {
	args: {
		filters: MANY_FILTERS,
		actions: [
			{ id: "subscribe", label: "Subscribe", onClick: fn() },
			{ id: "export", label: "Export", onClick: fn() },
		],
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
					"ISSUE-3477-ITEM-16: the settings menu is a `role=menu` that holds checkboxes, a select and buttons but no menu items (axe `aria-required-children`); keyboard users cannot move through it.",
			},
		},
	},
	play: async ({ canvas }) => {
		await canvas.findByText("Team standup 09:00");
		await userEvent.click(
			canvas.getByRole("button", { name: "Filter settings" }),
		);
		const popup = await within(document.body).findByText("Highlights");
		// axe runs after play: leave the popup open and fully shown
		await waitFor(() =>
			expect(getComputedStyle(popup.closest(".MuiPaper-root")!).opacity).toBe(
				"1",
			),
		);
	},
};

export const Issue3477Item16SettingsPopupByKeyboard: Story = {
	args: {
		filters: MANY_FILTERS,
		actions: [
			{ id: "subscribe", label: "Subscribe", onClick: fn() },
			{ id: "export", label: "Export", onClick: fn() },
		],
	},
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					'ISSUE-3477-ITEM-16: Enter on the gear opens the settings popup, a dialog named "Filter settings", with the focus on its first control. Tab and Shift+Tab move between its controls and wrap around inside it, Space checks the checkbox, Escape closes it and puts the focus back on the gear.',
			},
		},
	},
	play: async ({ canvas, args }) => {
		await canvas.findByText("Team standup 09:00");
		const gear = canvas.getByRole("button", { name: "Filter settings" });
		await expect(gear).toHaveAttribute("aria-haspopup", "dialog");
		await expect(gear).toHaveAttribute("aria-expanded", "false");
		gear.focus();
		await userEvent.keyboard("{Enter}");
		const dialog = await within(document.body).findByRole("dialog", {
			name: "Filter settings",
		});
		await expect(gear).toHaveAttribute("aria-expanded", "true");
		await expect(gear).toHaveAttribute("aria-controls", dialog.id);
		const highlights = within(dialog).getByRole("checkbox", {
			name: "Highlights",
		});
		await waitFor(() => expect(highlights).toHaveFocus());
		await userEvent.keyboard(" ");
		await waitFor(() =>
			expect(args.loadData).toHaveBeenLastCalledWith(0, {
				mine: false,
				highlights: true,
				status: "all",
			}),
		);
		await expect(highlights).toHaveFocus();
		await userEvent.tab();
		await expect(within(dialog).getByRole("combobox")).toHaveFocus();
		await userEvent.tab();
		const subscribe = within(dialog).getByRole("button", {
			name: "Subscribe",
		});
		await expect(subscribe).toHaveFocus();
		await userEvent.keyboard("{Enter}");
		await expect(args.actions?.[0].onClick).toHaveBeenCalledTimes(1);
		await userEvent.tab();
		const exportBtn = within(dialog).getByRole("button", { name: "Export" });
		await expect(exportBtn).toHaveFocus();
		// the focus stays inside: Tab on the last control goes to the first
		await userEvent.tab();
		await expect(highlights).toHaveFocus();
		await userEvent.tab({ shift: true });
		await expect(exportBtn).toHaveFocus();
		await userEvent.keyboard("{Escape}");
		await waitFor(() =>
			expect(within(document.body).queryByRole("dialog")).toBeNull(),
		);
		await expect(gear).toHaveFocus();
		await expect(gear).toHaveAttribute("aria-expanded", "false");
		await expect(gear).not.toHaveAttribute("aria-controls");
		// axe runs after play: leave the popup open and fully shown
		await userEvent.keyboard("{Enter}");
		const reopened = await within(document.body).findByRole("dialog");
		await waitFor(() => expect(getComputedStyle(reopened).opacity).toBe("1"));
	},
};

export const Issue3477Item17WeekButtonByKeyboard: Story = {
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					'ISSUE-3477-ITEM-17: the week label is a button, named "Week N YYYY, choose week", that Tab reaches after "Previous week" and that shows a focus ring. Enter or Space opens the week picker, a dialog, with the focus on the selected day; the button says that it opens a dialog and whether it is open. It is at least 24px high.',
			},
		},
	},
	play: async ({ canvas }) => {
		await canvas.findByText("Team standup 09:00");
		canvas.getByRole("button", { name: "Previous week" }).focus();
		await userEvent.tab();
		const weekBtn = canvas.getByRole("button", {
			name: /^Week \d+ \d{4}, choose week$/,
		});
		await expect(weekBtn).toHaveFocus();
		await expect(weekBtn).toHaveAttribute("aria-haspopup", "dialog");
		await expect(weekBtn).toHaveAttribute("aria-expanded", "false");
		await waitFor(() => expect(weekBtn).toHaveClass("Mui-focusVisible"));
		const style = getComputedStyle(weekBtn);
		await expect(style.outlineStyle).toBe("solid");
		await expect(parseFloat(style.outlineWidth)).toBeGreaterThanOrEqual(2);
		await expect(rectOf(weekBtn).height).toBeGreaterThanOrEqual(24);
		await expect(rectOf(weekBtn).width).toBeGreaterThanOrEqual(24);

		/** the open picker, once the focus is on its selected day */
		const pickerWithSelectedDayFocused = async () => {
			const dialog = await within(document.body).findByRole("dialog");
			await waitFor(() =>
				expect(document.activeElement).toHaveAttribute("aria-selected", "true"),
			);
			await expect(dialog.contains(document.activeElement)).toBe(true);
			await expect(weekBtn).toHaveAttribute("aria-expanded", "true");
			return dialog;
		};

		await userEvent.keyboard("{Enter}");
		await pickerWithSelectedDayFocused();
		await userEvent.keyboard("{Escape}");
		await waitFor(() =>
			expect(within(document.body).queryByRole("dialog")).toBeNull(),
		);
		await expect(weekBtn).toHaveAttribute("aria-expanded", "false");

		weekBtn.focus();
		await userEvent.keyboard(" ");
		// axe runs after play: leave the picker open and fully shown
		const dialog = await pickerWithSelectedDayFocused();
		const paper = dialog.querySelector(".MuiPaper-root");
		if (!paper) throw new Error("no picker paper");
		await waitFor(() => expect(getComputedStyle(paper).opacity).toBe("1"));
	},
};

export const Issue3477Item18TabGoesFromWeekButtonToNextWeek: Story = {
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					'ISSUE-3477-ITEM-18: the week picker has no field of its own, so Tab goes from the week button straight to "Next week" and Shift+Tab straight back; nothing of the picker is in the page while it is closed.',
			},
		},
	},
	play: async ({ canvas, canvasElement }) => {
		await canvas.findByText("Team standup 09:00");
		const prev = canvas.getByRole("button", { name: "Previous week" });
		const weekBtn = canvas.getByRole("button", {
			name: /^Week \d+ \d{4}, choose week$/,
		});
		const next = canvas.getByRole("button", { name: "Next week" });
		prev.focus();
		await userEvent.tab();
		await expect(weekBtn).toHaveFocus();
		await userEvent.tab();
		await expect(next).toHaveFocus();
		await userEvent.tab({ shift: true });
		await expect(weekBtn).toHaveFocus();
		await userEvent.tab({ shift: true });
		await expect(prev).toHaveFocus();
		await expect(canvasElement.querySelector("input")).toBeNull();
		await expect(canvasElement.textContent).not.toMatch(/II RRRR/);
	},
};

export const Issue3477Item19FocusReturnsAfterPicker: Story = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3477-ITEM-19: when the week picker closes (Escape or a picked day), focus goes to the document body, so the next Tab starts at the top of the page. Expected: focus returns to the week trigger.",
			},
		},
	},
	play: async ({ canvas, canvasElement }) => {
		await canvas.findByText("Team standup 09:00");
		await userEvent.click(weekLabelOf(canvasElement));
		await within(document.body).findByRole("dialog");
		await waitFor(() =>
			expect(document.activeElement).toHaveAttribute("aria-selected", "true"),
		);
		await userEvent.keyboard("{Escape}");
		await waitFor(() =>
			expect(within(document.body).queryByRole("dialog")).toBeNull(),
		);
		await expect(document.activeElement).not.toBe(document.body);
		await expect(canvasElement.contains(document.activeElement)).toBe(true);
	},
};

/** the week button, named by the shown week */
const weekButtonOf = (canvasElement: HTMLElement) =>
	within(canvasElement).getByRole("button", {
		name: /^Week \d+ \d{4}, choose week$/,
	});

/** the open week picker, once the focus is on its selected day */
const openWeekPicker = async () => {
	const dialog = await within(document.body).findByRole("dialog");
	await waitFor(() =>
		expect(document.activeElement).toHaveAttribute("aria-selected", "true"),
	);
	return dialog;
};

/**
 * Opens the week picker as a click does in Safari and Firefox on macOS,
 * which don't focus a button on a click: the focus stays on the page.
 */
const openWeekPickerWithoutFocus = async (weekBtn: HTMLElement) => {
	if (document.activeElement instanceof HTMLElement) {
		document.activeElement.blur();
	}
	await expect(document.activeElement).toBe(document.body);
	weekBtn.click(); // a click event without mousedown, so without focus
	return openWeekPicker();
};

const weekPickerClosed = () =>
	waitFor(() => expect(within(document.body).queryByRole("dialog")).toBeNull());

export const Issue3477Item19FocusReturnsAfterKeyboardPick: Story = {
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3477-ITEM-19: a day picked in the week picker with the arrow keys and Enter closes the picker and shows that day's week, with the focus back on the week button.",
			},
		},
	},
	play: async ({ canvas, canvasElement }) => {
		await canvas.findByText("Team standup 09:00");
		const weekBtn = weekButtonOf(canvasElement);
		const shownWeek = weekBtn.textContent;
		weekBtn.focus();
		await userEvent.keyboard("{Enter}");
		await openWeekPicker();
		await userEvent.keyboard("{ArrowDown}{Enter}");
		await weekPickerClosed();
		await expect(weekBtn).not.toHaveTextContent(shownWeek ?? "");
		await expect(weekBtn).toHaveFocus();
	},
};

export const Issue3477Item19FocusReturnsWhenClickDoesNotFocus: Story = {
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3477-ITEM-19: in browsers where a click does not focus a button (Safari, Firefox on macOS), the week picker opened by a click also returns the focus to the week button when it closes, on Escape and on a clicked day.",
			},
		},
	},
	play: async ({ canvas, canvasElement }) => {
		await canvas.findByText("Team standup 09:00");
		const weekBtn = weekButtonOf(canvasElement);

		await openWeekPickerWithoutFocus(weekBtn);
		await userEvent.keyboard("{Escape}");
		await weekPickerClosed();
		await expect(weekBtn).toHaveFocus();

		const dialog = await openWeekPickerWithoutFocus(weekBtn);
		const otherDay = within(dialog)
			.getAllByRole("gridcell")
			.find(
				(cell) =>
					cell.tagName === "BUTTON" &&
					cell.getAttribute("aria-selected") !== "true",
			);
		if (!otherDay) throw new Error("no other day in the picker");
		await userEvent.click(otherDay);
		await weekPickerClosed();
		await expect(weekBtn).toHaveFocus();
	},
};

export const Issue3477Item19FocusReturnsAfterYearPick: Story = {
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3477-ITEM-19: a year picked in the week picker closes the picker and shows a week of that year, with the focus back on the week button, also where the click that opened the picker did not focus the button.",
			},
		},
	},
	play: async ({ canvas, canvasElement }) => {
		await canvas.findByText("Team standup 09:00");
		const weekBtn = weekButtonOf(canvasElement);
		const shownWeek = weekBtn.textContent;
		const dialog = await openWeekPickerWithoutFocus(weekBtn);
		await userEvent.click(
			within(dialog).getByRole("button", { name: /switch to year view/ }),
		);
		const nextYear = String(new Date().getFullYear() + 1);
		await userEvent.click(
			await within(dialog).findByRole("radio", { name: nextYear }),
		);
		await weekPickerClosed();
		await expect(weekBtn).not.toHaveTextContent(shownWeek ?? "");
		await expect(weekBtn).toHaveFocus();
	},
};

export const Issue3477Item28TodayColumnIsNotMarkedByColorOnly: Story = {
	args: {
		loadData: fn(
			(weekOffset: number, filter: Record<string, string | boolean>) =>
				loadSampleWeek(weekOffset, filter).map((day, idx) =>
					day.length > 0
						? day
						: [{ id: `${weekOffset}-extra-${idx}`, title: "Inventory check" }],
				),
		),
	},
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3477-ITEM-28: today's column is marked by more than its color: a bar on its top edge and a bold weekday and date, which forced-colors mode keeps, and `aria-current=\"date\"`. Its labels stay in line with the other columns' labels, and its entries keep their weight.",
			},
		},
	},
	play: async ({ canvas, canvasElement }) => {
		await canvas.findAllByRole("button", { name: "Inventory check" });
		const columns = Array.from(
			canvasElement.querySelectorAll<HTMLElement>(".MuiPaper-root"),
		);
		await expect(columns).toHaveLength(7);
		const today = canvasElement.querySelector<HTMLElement>(
			"[aria-current='date']",
		);
		if (!today) throw new Error("no column is marked as the current date");
		const others = columns.filter((column) => column !== today);
		await expect(others).toHaveLength(6);
		/** the weekday header and the date line of a column */
		const labelsOf = (column: HTMLElement) => {
			const date =
				column.querySelector(".MuiDivider-root")?.parentElement
					?.nextElementSibling?.firstElementChild;
			if (!date) throw new Error("no date line");
			return [column.querySelector(".CcWeekViewDay-weekday")!, date];
		};
		const weightOf = (el: Element) => Number(getComputedStyle(el).fontWeight);
		const barOf = (column: HTMLElement) => {
			const bar = getComputedStyle(column, "::before");
			return `${bar.borderTopStyle} ${bar.borderTopWidth}`;
		};

		// the bar on the top edge, across the whole column; no other column has one
		await expect(barOf(today)).toBe("solid 4px");
		await expect(
			Number.parseFloat(getComputedStyle(today, "::before").width),
		).toBeCloseTo(rectOf(today).width, 0);
		for (const column of others) await expect(barOf(column)).toBe("none 0px");

		// bold weekday and date in today's column only
		for (const label of labelsOf(today))
			await expect(weightOf(label)).toBeGreaterThanOrEqual(700);
		for (const column of others)
			for (const label of labelsOf(column))
				await expect(weightOf(label)).toBeLessThan(700);

		// the entries keep their own weight
		await expect(weightOf(today.querySelector("button")!)).toBe(
			weightOf(others[0].querySelector("button")!),
		);

		// today's labels line up with the other columns' labels
		const [weekday, date] = labelsOf(today).map((el) => rectOf(el).top);
		for (const column of others) {
			const [otherWeekday, otherDate] = labelsOf(column).map(
				(el) => rectOf(el).top,
			);
			await expect(otherWeekday).toBeCloseTo(weekday, 0);
			await expect(otherDate).toBeCloseTo(date, 0);
		}
	},
};

/** a select and a checkbox filter, both shown in the header next to one action */
const STATUS_AND_MINE_FILTERS: Record<string, ScheduleFilterDefinition> = {
	status: {
		type: "select",
		label: "Status",
		options: { all: "All", open: "Open", done: "Done" },
		defaultValue: "all",
	},
	mine: { type: "checkbox", label: "Only mine", defaultValue: false },
};

export const Issue3477Item20SelectFilterHasName: Story = {
	args: { filters: STATUS_AND_MINE_FILTERS },
	parameters: {
		a11y: {
			test: "error",
			options: { runOnly: { type: "rule", values: ["select-name"] } },
		},
		docs: {
			description: {
				story:
					"ISSUE-3477-ITEM-20: the select filter has no label and no accessible name (axe `select-name`), and its definition has no field for one.",
			},
		},
	},
	play: async ({ canvas }) => {
		await canvas.findByText("Team standup 09:00");
		await expect(canvas.getByRole("combobox")).toBeVisible();
		// ISSUE-3477-ITEM-20: the label is on screen, above the select it names
		const select = canvas.getByRole("combobox", { name: "Status" });
		const label = canvas.getByText("Status");
		await expect(label).toBeVisible();
		await expect(label.getBoundingClientRect().bottom).toBeLessThanOrEqual(
			select.getBoundingClientRect().top + 1,
		);
	},
};

/** a theme whose caption is 1rem, larger than MUI's, as for labels it shows at 75 % */
const LARGE_CAPTION_THEME = createTheme({
	typography: { caption: { fontSize: "1rem" } },
});

/** a select filter in the header and one in the settings popup */
const HEADER_AND_SETTINGS_SELECTS: Record<string, ScheduleFilterDefinition> = {
	status: {
		type: "select",
		label: "Status",
		options: { all: "All", open: "Open", done: "Done" },
		defaultValue: "all",
	},
	mine: { type: "checkbox", label: "Only mine", defaultValue: false },
	priority: {
		type: "select",
		label: "Priority",
		options: { all: "All", high: "High", low: "Low" },
		defaultValue: "all",
	},
};

/** how a label is drawn: its font size and height with its transform applied, its font and color */
const drawnLabel = (label: Element) => {
	const style = getComputedStyle(label);
	return {
		fontSize: parseFloat(style.fontSize) * new DOMMatrix(style.transform).a,
		height: label.getBoundingClientRect().height,
		font: `${style.fontWeight} ${style.fontFamily}`,
		color: style.color,
	};
};

/** the label is drawn as large as the reference, in its font and color, right above its select */
const expectDrawnLike = async (
	label: Element,
	reference: ReturnType<typeof drawnLabel>,
) => {
	const drawn = drawnLabel(label);
	await expect(drawn.fontSize).toBeCloseTo(reference.fontSize, 1);
	await expect(drawn.height).toBeCloseTo(reference.height, 0);
	await expect(drawn.font).toBe(reference.font);
	await expect(drawn.color).toBe(reference.color);
	// it takes as much height in the layout as it is drawn in, so the select follows
	// right below it, not a quarter line further down
	await expect(
		(label as HTMLElement).offsetHeight +
			parseFloat(getComputedStyle(label).marginBottom),
	).toBeCloseTo(drawn.height, 0);
};

export const Issue3477Item44SelectFilterLabelIsAShrunkFieldLabel: Story = {
	args: { filters: HEADER_AND_SETTINGS_SELECTS },
	decorators: [
		(Story) => (
			<ThemeProvider theme={LARGE_CAPTION_THEME}>
				<Box sx={{ p: 2 }}>
					<TextField label="Text field" defaultValue="Value" />
				</Box>
				<Story />
			</ThemeProvider>
		),
	],
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3477-ITEM-44: in a theme whose caption is 1rem, the select filter's label is drawn like the shrunk label of the text field above: in the header and in the settings popup, at the same size, in the same font and color, with the select right below it.",
			},
		},
	},
	play: async ({ canvas }) => {
		await canvas.findByText("Team standup 09:00");
		const reference = drawnLabel(
			canvas.getByText("Text field", { selector: "label" }),
		);
		// the text field's label is MUI's shrunk label: body1 (16px) at 75 %
		await expect(reference.fontSize).toBeCloseTo(12, 1);
		await expectDrawnLike(canvas.getByText("Status"), reference);

		await userEvent.click(
			canvas.getByRole("button", { name: "Filter settings" }),
		);
		const label = await within(document.body).findByText("Priority");
		// axe runs after play: leave the popup open and fully shown
		await waitFor(() =>
			expect(getComputedStyle(label.closest(".MuiPaper-root")!).opacity).toBe(
				"1",
			),
		);
		await expectDrawnLike(label, reference);
	},
};

/** two select filters, both in the header: the first left of the week navigation, the second on the right */
const TWO_HEADER_SELECTS: Record<string, ScheduleFilterDefinition> = {
	status: {
		type: "select",
		label: "Status",
		options: { all: "All", open: "Open", done: "Done" },
		defaultValue: "all",
	},
	priority: {
		type: "select",
		label: "Priority",
		options: { all: "All", high: "High", low: "Low" },
		defaultValue: "all",
	},
};

/**
 * The label of the select named `name` is hidden from sight but not from screen
 * readers: it still names the select, is not removed (`display: none`,
 * `visibility: hidden`), is drawn as no more than a 1px box, and takes no room:
 * the select is where it is without the label.
 */
const expectLabelOnlyForScreenReaders = async (
	root: HTMLElement,
	name: string,
) => {
	const select = within(root).getByRole("combobox", { name });
	const label = within(root).getByText(name);
	await expect(label).toBeVisible();
	await expect(rectOf(label).width).toBeLessThanOrEqual(1);
	await expect(rectOf(label).height).toBeLessThanOrEqual(1);
	const top = rectOf(select).top;
	label.style.display = "none";
	const topWithoutLabel = rectOf(select).top;
	label.style.display = "";
	await expect(top).toBeCloseTo(topWithoutLabel, 0);
};

export const Issue3477Item45HeaderSelectLabelsOnlyForScreenReaders: Story = {
	args: { filters: TWO_HEADER_SELECTS, hideSelectLabelsInHeader: true },
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3477-ITEM-45: with `hideSelectLabelsInHeader`, the labels of the select filters in the header, left of the week navigation and on the right, are hidden from sight and take no room; screen readers still read them as the selects' names.",
			},
		},
	},
	play: async ({ canvas, canvasElement }) => {
		await canvas.findByText("Team standup 09:00");
		await expectLabelOnlyForScreenReaders(canvasElement, "Status");
		await expectLabelOnlyForScreenReaders(canvasElement, "Priority");
	},
};

export const Issue3477Item45SettingsPopupKeepsSelectLabels: Story = {
	args: {
		filters: HEADER_AND_SETTINGS_SELECTS,
		hideSelectLabelsInHeader: true,
	},
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3477-ITEM-45: with `hideSelectLabelsInHeader`, the select filter in the header shows no label, while the one in the settings popup keeps its label above it.",
			},
		},
	},
	play: async ({ canvas, canvasElement }) => {
		await canvas.findByText("Team standup 09:00");
		await expectLabelOnlyForScreenReaders(canvasElement, "Status");

		await userEvent.click(
			canvas.getByRole("button", { name: "Filter settings" }),
		);
		const dialog = await within(document.body).findByRole("dialog", {
			name: "Filter settings",
		});
		// axe runs after play: leave the popup open and fully shown
		await waitFor(() => expect(getComputedStyle(dialog).opacity).toBe("1"));
		const select = within(dialog).getByRole("combobox", { name: "Priority" });
		const label = within(dialog).getByText("Priority");
		await expect(label).toBeVisible();
		await expect(rectOf(label).width).toBeGreaterThan(10);
		await expect(rectOf(label).height).toBeGreaterThan(10);
		await expect(rectOf(label).bottom).toBeLessThanOrEqual(
			rectOf(select).top + 1,
		);
	},
};

// ─── Entries without a handler ───────────────────────────────────────────────

export const Issue3477Item23DaysHaveStructure: Story = {
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					'ISSUE-3477-ITEM-23: each day column is a group named by its full date ("Wednesday, October 14, 2026") and starts with a heading of level 3, so a screen reader names the day when focus moves into its entries, and heading navigation goes from day to day. The heading shows the weekday as before, in the body text\'s size and weight, without margins; the full date is visually hidden inside it, and the shown weekday and date line are hidden from assistive technology.',
			},
		},
	},
	play: async ({ canvas }) => {
		await canvas.findByText("Team standup 09:00");
		const groups = canvas.getAllByRole("group");
		await expect(groups).toHaveLength(7);
		const headings = canvas.getAllByRole("heading", { level: 3 });
		await expect(headings).toHaveLength(7);
		for (const [idx, group] of groups.entries()) {
			const heading = headings[idx];
			await expect(group).toContainElement(heading);
			// both named by the full date, which starts with the shown weekday
			const weekday = heading.querySelector("[aria-hidden]")!.textContent;
			const fullDate = heading.querySelector(":scope > :not([aria-hidden])")!;
			await expect(heading).toHaveAccessibleName(
				new RegExp(`^${weekday}, [A-Z][a-z]+ \\d{1,2}, \\d{4}$`),
			);
			await expect(group).toHaveAccessibleName(fullDate.textContent);
			// the heading looks as the weekday did: the date line's font, no
			// margins, one line (the hidden full date takes no room)
			const style = getComputedStyle(heading);
			const dateLine = getComputedStyle(
				heading.parentElement!.nextElementSibling!.nextElementSibling!
					.firstElementChild!,
			);
			await expect(style.fontSize).toBe(dateLine.fontSize);
			await expect(style.fontWeight).toBe(dateLine.fontWeight);
			await expect(style.marginTop).toBe("0px");
			await expect(style.marginBottom).toBe("0px");
			await expect(rectOf(heading).height).toBeCloseTo(
				Number.parseFloat(style.lineHeight),
				0,
			);
			// the visually hidden full date lies inside the heading
			const inner = rectOf(fullDate);
			const outer = rectOf(heading);
			await expect(
				inner.top >= outer.top &&
					inner.bottom <= outer.bottom &&
					inner.left >= outer.left &&
					inner.right <= outer.right,
				"the full date is outside the heading",
			).toBe(true);
		}
	},
};

/** the onClick of the story's entries that have one; the story is about the keyboard */
const openVisit = () => undefined;

/** every day: an entry with an onClick ("Visit"), then one without a handler ("Holiday") */
const loadVisitsAndHolidays = (weekOffset: number): IDayData[][] =>
	Array.from({ length: 7 }, (_, day) => [
		{ id: `${weekOffset}-${day}-visit`, title: "Visit", onClick: openVisit },
		{ id: `${weekOffset}-${day}-holiday`, title: "Holiday" },
	]);

/** what makes an entry's box look like the entry buttons */
const ENTRY_BOX = [
	"borderTopWidth",
	"borderTopStyle",
	"borderTopColor",
	"borderRadius",
	"paddingTop",
	"paddingLeft",
	"fontSize",
	"fontWeight",
	"lineHeight",
	"textAlign",
] as const;

export const Issue3477Item24EntriesWithoutHandlerAreNotButtons: Story = {
	args: { loadData: fn(loadVisitsAndHolidays), onEntryClick: undefined },
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					'ISSUE-3477-ITEM-24: an entry without `onClick` and `onAuxClick` ("Holiday") is plain content in the box of the entry buttons, without their hover effect: no button role and no tab stop, so Tab goes from one day\'s "Visit" straight to the next day\'s. Its box is that of the button above it, in today\'s column too.',
			},
		},
	},
	play: async ({ canvas }) => {
		const visits = await canvas.findAllByRole("button", { name: "Visit" });
		await expect(visits).toHaveLength(7);
		await expect(
			canvas.queryAllByRole("button", { name: "Holiday" }),
		).toHaveLength(0);
		const holidays = canvas.getAllByText("Holiday");
		await expect(holidays).toHaveLength(7);

		// Tab goes from one day's Visit to the next day's, past the Holiday between
		visits[0].focus();
		await userEvent.tab();
		await expect(visits[1]).toHaveFocus();
		await userEvent.tab({ shift: true });
		await expect(visits[0]).toHaveFocus();
		visits[0].blur();

		// each Holiday has the box of the Visit button above it
		for (const [day, holiday] of holidays.entries()) {
			const own = getComputedStyle(holiday);
			const button = getComputedStyle(visits[day]);
			for (const prop of ENTRY_BOX)
				await expect(`${prop}: ${own[prop]}`).toBe(`${prop}: ${button[prop]}`);
			await expect(rectOf(holiday).width).toBeCloseTo(
				rectOf(visits[day]).width,
				0,
			);
			await expect(rectOf(holiday).height).toBeCloseTo(
				rectOf(visits[day]).height,
				0,
			);
		}
	},
};

export const Issue3477Item21ProgressbarHasName: Story = {
	args: { loadData: fn(() => new Promise<IDayData[][]>(() => {})) },
	parameters: {
		a11y: {
			test: "error",
			options: { runOnly: { type: "rule", values: ["aria-progressbar-name"] } },
		},
		docs: {
			description: {
				story:
					"ISSUE-3477-ITEM-21: while a week loads, the spinner is a `progressbar` without a name (axe `aria-progressbar-name`).",
			},
		},
	},
	play: async ({ canvas }) => {
		await expect(canvas.getByRole("progressbar")).toBeVisible();
	},
};

export const Issue3477Item21WeekIsBusyWhileLoading: Story = {
	args: {
		// the current week loads, every other week keeps loading
		loadData: fn(
			(weekOffset: number, filter: Record<string, string | boolean>) =>
				weekOffset === 0
					? loadSampleWeek(weekOffset, filter)
					: new Promise<IDayData[][]>(() => {}),
		),
	},
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					'ISSUE-3477-ITEM-21: while a week loads, the spinner in place of the columns is a progressbar named "Loading…" in the library\'s language, and the area of the columns is `aria-busy`. The header is outside of that area, so "Next week", which keeps the focus, is not busy.',
			},
		},
	},
	play: async ({ canvas }) => {
		const entry = await canvas.findByText("Team standup 09:00");
		await expect(entry.closest("[aria-busy='true']")).toBeNull();

		const next = canvas.getByRole("button", { name: "Next week" });
		await userEvent.click(next);
		const progressbar = await canvas.findByRole("progressbar", {
			name: "Loading…",
		});
		await expect(progressbar).toBeVisible();
		await expect(progressbar.closest("[aria-busy='true']")).not.toBeNull();
		await expect(next).toHaveFocus();
		await expect(next.closest("[aria-busy]")).toBeNull();
		// axe runs after play, on the loading week
	},
};

// ─── Entries with href ───────────────────────────────────────────────────────

/**
 * The onClick of the story's link entries, as an app that routes within
 * itself writes it: a plain click (or Enter) is routed instead of loading the
 * href (here it goes nowhere), a click with a modifier key is left to the
 * browser, which opens the href in a new tab or window.
 * @param evt the click
 */
const routeInApp = (evt: React.MouseEvent) => {
	if (evt.ctrlKey || evt.metaKey || evt.shiftKey || evt.altKey) return;
	evt.preventDefault();
};

/** every day: a button ("Visit"), a link ("Report") and plain content ("Holiday") */
const loadVisitsReportsAndHolidays = (weekOffset: number): IDayData[][] =>
	Array.from({ length: 7 }, (_, day) => [
		{ id: `${weekOffset}-${day}-visit`, title: "Visit", onClick: openVisit },
		{
			id: `${weekOffset}-${day}-report`,
			title: "Report",
			href: `#report-${weekOffset}-${day}`,
			onClick: routeInApp,
		},
		{ id: `${weekOffset}-${day}-holiday`, title: "Holiday" },
	]);

/**
 * What shows an entry's keyboard focus: its outline (whose offset only counts
 * when one is drawn: browsers give a link an offset of their own), its shadow
 * and MUI's pulsating focus ripple, the ring of the default theme.
 * @param el the entry
 */
const focusRingOf = (el: Element) => {
	const style = getComputedStyle(el);
	return {
		outline:
			style.outlineStyle === "none"
				? "none"
				: `${style.outlineStyle} ${style.outlineWidth} ${style.outlineColor}, offset ${style.outlineOffset}`,
		boxShadow: style.boxShadow,
		ripple: !!el.querySelector(".MuiTouchRipple-ripplePulsate"),
	};
};

export const Issue3477Item30EntriesWithHrefAreLinks: Story = {
	args: {
		loadData: fn(loadVisitsReportsAndHolidays),
		onEntryClick: undefined,
	},
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					'ISSUE-3477-ITEM-30: an entry with `href` ("Report") is a link in the look of the entry buttons ("Visit"): screen readers announce a link, the browser shows its URL and its link context menu, and a middle click, Ctrl-click or Ctrl+Enter opens it in a new tab. Its `onClick` still gets every click: here it routes a plain click or Enter within the app instead of loading the href, and leaves a click with a modifier key to the browser. Tab stops at it between the day\'s Visit and the next day\'s; it shows the focus ring of the buttons.',
			},
		},
	},
	play: async ({ canvas }) => {
		const visits = await canvas.findAllByRole("button", { name: "Visit" });
		const reports = canvas.getAllByRole("link", { name: "Report" });
		await expect(reports).toHaveLength(7);
		await expect(
			canvas.queryAllByRole("button", { name: "Report" }),
		).toHaveLength(0);
		for (const report of reports)
			await expect(report.getAttribute("href")).toMatch(/^#report-0-[0-6]$/);

		// Tab goes from a day's Visit to its Report and on to the next day's Visit
		visits[0].focus();
		await userEvent.tab();
		await expect(reports[0]).toHaveFocus();
		await userEvent.tab();
		await expect(visits[1]).toHaveFocus();

		// keyboard focus shows on the link as on the button
		await userEvent.tab({ shift: true });
		await expect(reports[0]).toHaveFocus();
		await expect(reports[0]).toHaveClass("Mui-focusVisible");
		await waitFor(() => expect(focusRingOf(reports[0]).ripple).toBe(true));
		const ringOnLink = focusRingOf(reports[0]);
		await userEvent.tab({ shift: true });
		await expect(visits[0]).toHaveFocus();
		await expect(visits[0]).toHaveClass("Mui-focusVisible");
		await waitFor(() => expect(focusRingOf(visits[0]).ripple).toBe(true));
		await expect(ringOnLink).toEqual(focusRingOf(visits[0]));

		// Enter opens the link (its onClick routes it), Space does not
		const clicks: { href: string | null; routed: boolean }[] = [];
		const record = (evt: MouseEvent) => {
			const link = (evt.target as Element).closest("a");
			clicks.push({
				href: link?.getAttribute("href") ?? null,
				routed: evt.defaultPrevented,
			});
			// the story never leaves the page
			evt.preventDefault();
		};
		document.addEventListener("click", record);
		try {
			await userEvent.tab();
			await expect(reports[0]).toHaveFocus();
			await userEvent.keyboard("{Enter}");
			await expect(clicks).toEqual([
				{ href: reports[0].getAttribute("href"), routed: true },
			]);
			await userEvent.keyboard(" ");
			await expect(clicks).toHaveLength(1);
		} finally {
			document.removeEventListener("click", record);
		}
		reports[0].blur();

		// each Report has the look of the Visit button above it
		for (const [day, report] of reports.entries()) {
			const own = getComputedStyle(report);
			const button = getComputedStyle(visits[day]);
			for (const prop of [
				...ENTRY_BOX,
				"color",
				"textDecorationLine",
				"cursor",
			] as const)
				await expect(`${prop}: ${own[prop]}`).toBe(`${prop}: ${button[prop]}`);
			await expect(rectOf(report).width).toBeCloseTo(
				rectOf(visits[day]).width,
				0,
			);
			await expect(rectOf(report).height).toBeCloseTo(
				rectOf(visits[day]).height,
				0,
			);
		}
	},
};
