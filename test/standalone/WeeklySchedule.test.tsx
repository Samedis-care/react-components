import React from "react";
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
import { computeAccessibleName } from "dom-accessibility-api";
import moment from "moment";
import ccI18n from "../../src/i18n";
import WeekView from "../../src/standalone/Schedule/Weekly";
import type { IDayData } from "../../src/standalone/Schedule/Common/DayContents";

/** 7 days, one entry each, titled `<tag>-idx<i>` (i = index in the loadData result) */
const week = (tag: string): IDayData[][] =>
	Array.from({ length: 7 }, (_, i) => [
		{ id: `${tag}-${i}`, title: `${tag}-idx${i}` },
	]);

/** like week(), but every entry has an onClick, so it is an interactive entry */
const clickableWeek = (tag: string): IDayData[][] =>
	week(tag).map((day) => day.map((entry) => ({ ...entry, onClick: vi.fn() })));

/** lets the async load IIFE settle (real macrotask; only Date is faked) */
const flush = async () => {
	await act(async () => {
		await new Promise((r) => setTimeout(r, 0));
	});
};

const waitForGone = async (query: () => Element | null) => {
	for (let i = 0; i < 100 && query(); i++) {
		await act(async () => {
			await new Promise((r) => setTimeout(r, 20));
		});
	}
	expect(query()).toBeNull();
};

/** the 7 day columns in DOM order (portals such as the menu are outside container) */
const columns = (container: HTMLElement) =>
	Array.from(container.querySelectorAll<HTMLElement>(".MuiPaper-root"));

const textOf = (el: Element) => el.textContent ?? "";

const click = (name: string | RegExp) =>
	fireEvent.click(screen.getByRole("button", { name }));

const deferred = <T,>() => {
	let resolve!: (v: T) => void;
	let reject!: (e: unknown) => void;
	const promise = new Promise<T>((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
};

const setNow = (date: Date) => {
	vi.useFakeTimers({ toFake: ["Date"] });
	vi.setSystemTime(date);
};

// Wed 2026-10-14 12:00 local
const WED = new Date(2026, 9, 14, 12);

const makeFilters = () => ({
	status: {
		type: "select" as const,
		label: "Status",
		options: { all: "All", open: "Open", done: "Done" },
		defaultValue: "open",
		onChange: vi.fn(),
	},
	mine: {
		type: "checkbox" as const,
		label: "Only mine",
		defaultValue: true,
		onChange: vi.fn(),
	},
});

beforeAll(async () => {
	await ccI18n.changeLanguage("en");
});

afterEach(async () => {
	cleanup();
	vi.useRealTimers();
	vi.restoreAllMocks();
	if (ccI18n.language !== "en") {
		await act(async () => {
			await ccI18n.changeLanguage("en");
		});
	}
});

describe("header layout of filters and actions", () => {
	/**
	 * the action button inline in the header, or else inside the settings popup.
	 * Inline is looked up while the popup is closed: the open popup hides the
	 * rest of the page from AT (aria-hidden), so getByRole would not see it then.
	 */
	const findAction = async (name: string) => {
		const inline = screen.queryByRole("button", { name });
		if (inline) return inline;
		click("Filter settings");
		const popup = await screen.findByRole("dialog", {
			name: "Filter settings",
		});
		return within(popup).getByRole("button", { name });
	};

	it("[ISSUE-3477-ITEM-1] with the settings menu, the first action is still reachable", async () => {
		const first = vi.fn();
		render(
			<WeekView
				loadData={() => week("w")}
				actions={[
					{ id: "a", label: "First action", onClick: first },
					{ id: "b", label: "Second action", onClick: vi.fn() },
				]}
			/>,
		);
		await flush();
		fireEvent.click(await findAction("First action"));
		expect(first).toHaveBeenCalledTimes(1);
	});

	it("[ISSUE-3477-ITEM-1] 3 filters and 1 action: the action is still reachable", async () => {
		const only = vi.fn();
		render(
			<WeekView
				loadData={() => week("w")}
				filters={{
					a: { type: "checkbox", label: "Alpha", defaultValue: false },
					b: { type: "checkbox", label: "Beta", defaultValue: false },
					c: { type: "checkbox", label: "Gamma", defaultValue: false },
				}}
				actions={[{ id: "a", label: "Only action", onClick: only }]}
			/>,
		);
		await flush();
		fireEvent.click(await findAction("Only action"));
		expect(only).toHaveBeenCalledTimes(1);
	});

	it("[ISSUE-3477-ITEM-1] 3 filters and no actions: the menu ends without a divider", async () => {
		render(
			<WeekView
				loadData={() => week("w")}
				filters={{
					a: { type: "checkbox", label: "Alpha", defaultValue: false },
					b: { type: "checkbox", label: "Beta", defaultValue: false },
					c: { type: "checkbox", label: "Gamma", defaultValue: false },
				}}
			/>,
		);
		await flush();
		click("Filter settings");
		const popup = await screen.findByRole("dialog", {
			name: "Filter settings",
		});
		expect(within(popup).queryByRole("separator")).toBeNull();
	});

	it("[ISSUE-3477-ITEM-1] 2 filters and 2 actions: the menu lists filter 2, a divider, then both actions in order", async () => {
		render(
			<WeekView
				loadData={() => week("w")}
				filters={{
					a: { type: "checkbox", label: "Alpha", defaultValue: false },
					b: { type: "checkbox", label: "Beta", defaultValue: false },
				}}
				actions={[
					{ id: "a", label: "First action", onClick: vi.fn() },
					{ id: "b", label: "Second action", onClick: vi.fn() },
				]}
			/>,
		);
		await flush();
		click("Filter settings");
		const popup = await screen.findByRole("dialog", {
			name: "Filter settings",
		});
		const order = Array.from(
			popup.querySelectorAll("input, hr, button"),
			(el) =>
				el.tagName === "HR"
					? "divider"
					: el.tagName === "INPUT"
						? el.getAttribute("name")
						: el.textContent,
		);
		expect(order).toEqual(["b", "divider", "First action", "Second action"]);
	});

	it("[ISSUE-3477-ITEM-1] 1 filter and 2 actions: the menu holds only the actions, without a divider", async () => {
		render(
			<WeekView
				loadData={() => week("w")}
				filters={{
					a: { type: "checkbox", label: "Alpha", defaultValue: false },
				}}
				actions={[
					{ id: "a", label: "First action", onClick: vi.fn() },
					{ id: "b", label: "Second action", onClick: vi.fn() },
				]}
			/>,
		);
		await flush();
		click("Filter settings");
		const popup = await screen.findByRole("dialog", {
			name: "Filter settings",
		});
		expect(within(popup).queryByRole("separator")).toBeNull();
		expect(within(popup).queryByRole("checkbox")).toBeNull();
		expect(
			within(popup)
				.getAllByRole("button")
				.map((b) => b.textContent),
		).toEqual(["First action", "Second action"]);
	});
});

describe("load lifecycle and navigation", () => {
	it("[ISSUE-3477-ITEM-2] a late result of an earlier week does not replace the shown week's entries", async () => {
		setNow(WED);
		const pending: Record<
			number,
			ReturnType<typeof deferred<IDayData[][]>>
		> = {};
		const loadData = vi.fn((offset: number) => {
			pending[offset] = deferred<IDayData[][]>();
			return pending[offset].promise;
		});
		render(<WeekView loadData={loadData} />);
		await act(async () => {
			pending[0].resolve(week("w0"));
			await pending[0].promise;
		});
		click("Next week");
		click("Next week");
		await act(async () => {
			pending[2].resolve(week("w2"));
			await pending[2].promise;
		});
		await act(async () => {
			pending[1].resolve(week("w1"));
			await pending[1].promise;
		});
		expect(screen.getByText("Week 44 2026")).toBeInTheDocument();
		expect(screen.queryByText("w1-idx0")).toBeNull();
		expect(screen.getByText("w2-idx0")).toBeInTheDocument();
	});
	it("[ISSUE-3477-ITEM-2] a late rejection of an earlier week does not show an error over the shown week", async () => {
		const pending: Record<
			number,
			ReturnType<typeof deferred<IDayData[][]>>
		> = {};
		const loadData = vi.fn((offset: number) => {
			pending[offset] = deferred<IDayData[][]>();
			return pending[offset].promise;
		});
		render(<WeekView loadData={loadData} />);
		await flush();
		click("Next week");
		await act(async () => {
			pending[1].resolve(week("w1"));
			await pending[1].promise;
		});
		await act(async () => {
			pending[0].reject(new Error("week 0 failed"));
			await pending[0].promise.catch(() => undefined);
		});
		expect(screen.getByText("w1-idx0")).toBeInTheDocument();
		expect(screen.queryByText("week 0 failed")).toBeNull();
	});
	it("[ISSUE-3477-ITEM-2] after loadData changes, a late result of the previous function does not replace the new one's error", async () => {
		const previous = deferred<IDayData[][]>();
		const current = deferred<IDayData[][]>();
		const loadPrevious = () => previous.promise;
		const loadCurrent = () => current.promise;
		const { rerender } = render(<WeekView loadData={loadPrevious} />);
		rerender(<WeekView loadData={loadCurrent} />);
		await act(async () => {
			current.reject(new Error("current source failed"));
			await current.promise.catch(() => undefined);
		});
		await act(async () => {
			previous.resolve(week("previous"));
			await previous.promise;
		});
		expect(screen.getByText("current source failed")).toBeInTheDocument();
		expect(screen.queryByText("previous-idx0")).toBeNull();
	});
	it("[ISSUE-3477-ITEM-3] a language change does not leave the view on the spinner", async () => {
		const loadData = vi.fn(() => week("w"));
		const { container } = render(<WeekView loadData={loadData} />);
		await flush();
		expect(columns(container)).toHaveLength(7);
		await act(async () => {
			await ccI18n.changeLanguage("de");
		});
		await flush();
		expect(screen.queryByRole("progressbar")).toBeNull();
		expect(columns(container)).toHaveLength(7);
	});
	it("[ISSUE-3477-ITEM-3] a language change reloads the shown week and shows the new result", async () => {
		const loadData = vi.fn((offset: number) => week(ccI18n.language + offset));
		render(<WeekView loadData={loadData} />);
		await flush();
		click("Next week");
		await flush();
		expect(screen.getByText("en1-idx0")).toBeInTheDocument();
		loadData.mockClear();
		await act(async () => {
			await ccI18n.changeLanguage("de");
		});
		await flush();
		expect(loadData).toHaveBeenCalledTimes(1);
		expect(loadData).toHaveBeenLastCalledWith(1, {});
		expect(screen.getByText("de1-idx0")).toBeInTheDocument();
		expect(screen.queryByText("en1-idx0")).toBeNull();
	});
	it("[ISSUE-3477-ITEM-3] a result of the previous language that arrives after the change is not shown", async () => {
		const pending: Record<
			string,
			ReturnType<typeof deferred<IDayData[][]>>
		> = {};
		const loadData = vi.fn(() => {
			pending[ccI18n.language] = deferred<IDayData[][]>();
			return pending[ccI18n.language].promise;
		});
		render(<WeekView loadData={loadData} />);
		await act(async () => {
			await ccI18n.changeLanguage("de");
		});
		await act(async () => {
			pending.de.resolve(week("de"));
			await pending.de.promise;
		});
		await act(async () => {
			pending.en.resolve(week("en"));
			await pending.en.promise;
		});
		expect(screen.getByText("de-idx0")).toBeInTheDocument();
		expect(screen.queryByText("en-idx0")).toBeNull();
	});
});

describe("entries", () => {
	it("[ISSUE-3477-ITEM-5] a right click does not call onAuxClick", async () => {
		const onAuxClick = vi.fn();
		const data = week("w");
		data[2] = [{ id: "x", title: "Entry", onClick: vi.fn(), onAuxClick }];
		render(<WeekView loadData={() => data} />);
		await flush();
		const entry = screen.getByRole("button", { name: "Entry" });
		// browsers fire auxclick for every non-primary button, right click included
		fireEvent(entry, new MouseEvent("auxclick", { bubbles: true, button: 2 }));
		expect(onAuxClick).not.toHaveBeenCalled();
	});

	it("[ISSUE-3477-ITEM-5] a middle click calls onAuxClick with its event, not onClick", async () => {
		const onClick = vi.fn();
		const onAuxClick = vi.fn<(evt: React.MouseEvent) => void>();
		const data = week("w");
		data[2] = [{ id: "x", title: "Entry", onClick, onAuxClick }];
		render(<WeekView loadData={() => data} />);
		await flush();
		const entry = screen.getByRole("button", { name: "Entry" });
		fireEvent(entry, new MouseEvent("auxclick", { bubbles: true, button: 1 }));
		expect(onAuxClick).toHaveBeenCalledTimes(1);
		expect(onAuxClick.mock.calls[0][0].button).toBe(1);
		expect(onClick).not.toHaveBeenCalled();
	});

	it("[ISSUE-3477-ITEM-5] the back and forward buttons do not call onAuxClick", async () => {
		const onAuxClick = vi.fn();
		const data = week("w");
		data[2] = [{ id: "x", title: "Entry", onAuxClick }];
		render(<WeekView loadData={() => data} />);
		await flush();
		const entry = screen.getByRole("button", { name: "Entry" });
		fireEvent(entry, new MouseEvent("auxclick", { bubbles: true, button: 3 }));
		fireEvent(entry, new MouseEvent("auxclick", { bubbles: true, button: 4 }));
		expect(onAuxClick).not.toHaveBeenCalled();
	});
});

describe("accessibility", () => {
	it("[ISSUE-3477-ITEM-16] the settings trigger tells AT that it opens a popup and whether it is open", async () => {
		render(
			<WeekView
				loadData={() => week("w")}
				actions={[
					{ id: "a", label: "First", onClick: vi.fn() },
					{ id: "b", label: "Second", onClick: vi.fn() },
				]}
			/>,
		);
		await flush();
		const gear = screen.getByRole("button", { name: "Filter settings" });
		expect(gear).toHaveAttribute("aria-haspopup");
		expect(gear).toHaveAttribute("aria-expanded", "false");
		fireEvent.click(gear);
		// the popup's role is up to the fix (dialog, group or menu)
		await screen.findByRole("button", { name: "Second" });
		expect(gear).toHaveAttribute("aria-expanded", "true");
	});
	it("[ISSUE-3477-ITEM-16] Tab inside the settings popup moves on instead of closing it", async () => {
		render(
			<WeekView
				loadData={() => week("w")}
				filters={{
					a: { type: "checkbox", label: "Alpha", defaultValue: false },
					b: { type: "checkbox", label: "Beta", defaultValue: false },
					c: { type: "checkbox", label: "Gamma", defaultValue: false },
				}}
			/>,
		);
		await flush();
		const gear = screen.getByRole("button", { name: "Filter settings" });
		gear.focus();
		fireEvent.click(gear);
		// the popup's role is up to the fix (a non-menu popup per ISSUE-3477-ITEM-16)
		const beta = await screen.findByRole("checkbox", { name: "Beta" });
		const popup = beta.closest<HTMLElement>(".MuiPaper-root")!;
		beta.focus();
		fireEvent.keyDown(beta, { key: "Tab" });
		await flush();
		expect(gear).not.toHaveFocus();
		expect(popup.contains(document.activeElement)).toBe(true);
	});
	it("[ISSUE-3477-ITEM-16] the settings popup is a dialog named by the gear, which points to it while it is open", async () => {
		render(
			<WeekView
				loadData={() => week("w")}
				filters={{
					a: { type: "checkbox", label: "Alpha", defaultValue: false },
					b: { type: "checkbox", label: "Beta", defaultValue: false },
				}}
				actions={[
					{ id: "a", label: "First", onClick: vi.fn() },
					{ id: "b", label: "Second", onClick: vi.fn() },
				]}
			/>,
		);
		await flush();
		const gear = screen.getByRole("button", { name: "Filter settings" });
		expect(gear).toHaveAttribute("aria-haspopup", "dialog");
		expect(gear).not.toHaveAttribute("aria-controls");
		fireEvent.click(gear);
		const dialog = await screen.findByRole("dialog", {
			name: "Filter settings",
		});
		expect(dialog).toHaveAttribute("aria-modal", "true");
		expect(gear).toHaveAttribute("aria-controls", dialog.id);
		expect(screen.queryByRole("menu")).toBeNull();
		expect(
			within(dialog).getByRole("checkbox", { name: "Beta" }),
		).toBeInTheDocument();
		expect(
			within(dialog).getByRole("button", { name: "Second" }),
		).toBeInTheDocument();
	});
	it("[ISSUE-3477-ITEM-16] the settings popup puts the focus on its first control", async () => {
		render(
			<WeekView
				loadData={() => week("w")}
				filters={{
					a: { type: "checkbox", label: "Alpha", defaultValue: false },
					b: {
						type: "select",
						label: "Beta",
						options: { x: "X", y: "Y" },
						defaultValue: "x",
					},
					c: { type: "checkbox", label: "Gamma", defaultValue: false },
				}}
			/>,
		);
		await flush();
		const gear = screen.getByRole("button", { name: "Filter settings" });
		gear.focus();
		fireEvent.click(gear);
		const dialog = await screen.findByRole("dialog", {
			name: "Filter settings",
		});
		expect(within(dialog).getByRole("combobox")).toHaveFocus();
	});
	it("[ISSUE-3477-ITEM-16] with only actions in it, the first enabled action of the settings popup takes the focus", async () => {
		render(
			<WeekView
				loadData={() => week("w")}
				filters={{
					a: { type: "checkbox", label: "Alpha", defaultValue: false },
				}}
				actions={[
					{ id: "p", label: "Print", onClick: vi.fn(), disabled: true },
					{ id: "a", label: "First", onClick: vi.fn() },
					{ id: "b", label: "Second", onClick: vi.fn() },
				]}
			/>,
		);
		await flush();
		const gear = screen.getByRole("button", { name: "Filter settings" });
		gear.focus();
		fireEvent.click(gear);
		const dialog = await screen.findByRole("dialog", {
			name: "Filter settings",
		});
		expect(within(dialog).getByRole("button", { name: "First" })).toHaveFocus();
	});
	it("[ISSUE-3477-ITEM-16] Escape closes the settings popup and returns focus to the gear", async () => {
		render(
			<WeekView
				loadData={() => week("w")}
				actions={[
					{ id: "a", label: "First", onClick: vi.fn() },
					{ id: "b", label: "Second", onClick: vi.fn() },
				]}
			/>,
		);
		await flush();
		const gear = screen.getByRole("button", { name: "Filter settings" });
		gear.focus();
		fireEvent.click(gear);
		await screen.findByRole("dialog", { name: "Filter settings" });
		fireEvent.keyDown(document.activeElement!, { key: "Escape" });
		await waitForGone(() => screen.queryByRole("dialog"));
		expect(gear).toHaveFocus();
		expect(gear).toHaveAttribute("aria-expanded", "false");
		expect(gear).not.toHaveAttribute("aria-controls");
	});
	it("[ISSUE-3477-ITEM-17] the week label is a button that opens the week picker", async () => {
		setNow(WED);
		render(<WeekView loadData={() => week("w")} />);
		await flush();
		const trigger = screen.getByRole("button", { name: /Week 42 2026/ });
		expect(trigger).toHaveAttribute("aria-haspopup");
		fireEvent.click(trigger);
		expect(await screen.findByRole("dialog")).toBeInTheDocument();
	});
	it("[ISSUE-3477-ITEM-17] the week button says that it opens a dialog and whether it is open", async () => {
		setNow(WED);
		render(<WeekView loadData={() => week("w")} />);
		await flush();
		const trigger = screen.getByRole("button", {
			name: "Week 42 2026, choose week",
		});
		expect(trigger).toHaveTextContent(/^Week 42 2026$/);
		expect(trigger).toHaveAttribute("aria-haspopup", "dialog");
		expect(trigger).toHaveAttribute("aria-expanded", "false");
		fireEvent.click(trigger);
		const dialog = await screen.findByRole("dialog");
		expect(trigger).toHaveAttribute("aria-expanded", "true");
		fireEvent.keyDown(dialog, { key: "Escape" });
		await waitForGone(() => screen.queryByRole("dialog"));
		expect(trigger).toHaveAttribute("aria-expanded", "false");
	});
	it("[ISSUE-3477-ITEM-17] the week button's name follows the shown week and the language", async () => {
		setNow(WED);
		render(<WeekView loadData={() => week("w")} />);
		await flush();
		click("Next week");
		await flush();
		expect(
			screen.getByRole("button", { name: "Week 43 2026, choose week" }),
		).toBeInTheDocument();
		await act(async () => {
			await ccI18n.changeLanguage("de");
		});
		await flush();
		expect(
			screen.getByRole("button", { name: "Woche 43 2026, Woche auswählen" }),
		).toHaveTextContent(/^Woche 43 2026$/);
	});
	it("[ISSUE-3477-ITEM-18] the hidden picker field adds no tab stops", async () => {
		setNow(WED);
		const { container } = render(<WeekView loadData={() => week("w")} />);
		await flush();
		const tabbable = Array.from(
			container.querySelectorAll<HTMLElement>(
				"a[href], button, input, select, textarea, [tabindex], [contenteditable='true']",
			),
		).filter((el) => el.tabIndex >= 0 && !el.hasAttribute("disabled"));
		const prev = screen.getByRole("button", { name: "Previous week" });
		const next = screen.getByRole("button", { name: "Next week" });
		// between the two arrows only the week trigger (ISSUE-3477-ITEM-17) may be a tab stop
		const between = tabbable
			.slice(tabbable.indexOf(prev) + 1, tabbable.indexOf(next))
			.filter((el) => !textOf(el).includes("Week 42 2026"));
		expect(between.map((el) => el.outerHTML.slice(0, 80))).toEqual([]);
	});
	it("[ISSUE-3477-ITEM-18] the hidden picker field puts no format text into the page", async () => {
		const { container } = render(<WeekView loadData={() => week("w")} />);
		await flush();
		expect(textOf(container)).not.toContain("II RRRR");
	});
	it("[ISSUE-3477-ITEM-18] the week button points to the open week picker, which it names", async () => {
		setNow(WED);
		render(<WeekView loadData={() => week("w")} />);
		await flush();
		const trigger = screen.getByRole("button", {
			name: "Week 42 2026, choose week",
		});
		expect(trigger).not.toHaveAttribute("aria-controls");
		fireEvent.click(trigger);
		const dialog = await screen.findByRole("dialog");
		expect(trigger).toHaveAttribute("aria-controls", dialog.id);
		expect(dialog).toHaveAccessibleName("Week 42 2026, choose week");
		fireEvent.keyDown(dialog, { key: "Escape" });
		await waitForGone(() => screen.queryByRole("dialog"));
		expect(trigger).not.toHaveAttribute("aria-controls");
	});
	it("[ISSUE-3477-ITEM-18] the calendar is in the page only while the week picker is open", async () => {
		setNow(WED);
		render(<WeekView loadData={() => week("w")} />);
		await flush();
		expect(screen.queryByRole("grid")).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: /Week 42 2026/ }));
		const dialog = await screen.findByRole("dialog");
		expect(within(dialog).getByRole("grid")).toBeInTheDocument();
		fireEvent.keyDown(dialog, { key: "Escape" });
		await waitForGone(() => screen.queryByRole("dialog"));
		expect(screen.queryByRole("grid")).toBeNull();
	});
	it("[ISSUE-3477-ITEM-19] Escape returns the focus to the week button, also when the click that opened the picker did not focus it", async () => {
		setNow(WED);
		render(<WeekView loadData={() => week("w")} />);
		await flush();
		const trigger = screen.getByRole("button", {
			name: "Week 42 2026, choose week",
		});
		// fireEvent.click does not focus the button, like a click in Safari or
		// Firefox on macOS
		fireEvent.click(trigger);
		const dialog = await screen.findByRole("dialog");
		fireEvent.keyDown(dialog, { key: "Escape" });
		await waitForGone(() => screen.queryByRole("dialog"));
		expect(trigger).toHaveFocus();
	});
	it("[ISSUE-3477-ITEM-19] a picked day returns the focus to the week button, also when the click that opened the picker did not focus it", async () => {
		setNow(WED);
		const loadData = vi.fn((offset: number) => week("o" + offset));
		render(<WeekView loadData={loadData} />);
		await flush();
		const trigger = screen.getByRole("button", {
			name: "Week 42 2026, choose week",
		});
		fireEvent.click(trigger);
		const dialog = await screen.findByRole("dialog");
		fireEvent.click(within(dialog).getByRole("gridcell", { name: "20" }));
		await waitForGone(() => screen.queryByRole("dialog"));
		expect(loadData).toHaveBeenLastCalledWith(1, {});
		expect(trigger).toHaveFocus();
	});
	it("[ISSUE-3477-ITEM-19] touch devices (mobile picker): Escape and a picked day return the focus to the week button", async () => {
		// MUI X picks the mobile variant, a modal dialog, when "(pointer: fine)"
		// does not match
		vi.stubGlobal(
			"matchMedia",
			vi.fn((query: string) => ({
				matches: false,
				media: query,
				onchange: null,
				addListener: vi.fn(),
				removeListener: vi.fn(),
				addEventListener: vi.fn(),
				removeEventListener: vi.fn(),
				dispatchEvent: vi.fn(),
			})),
		);
		try {
			setNow(WED);
			const loadData = vi.fn((offset: number) => week("o" + offset));
			render(<WeekView loadData={loadData} />);
			await flush();
			const trigger = screen.getByRole("button", {
				name: "Week 42 2026, choose week",
			});
			// a tap does not focus the button (fireEvent.click does not either)
			fireEvent.click(trigger);
			let dialog = await screen.findByRole("dialog");
			// the mobile variant has an action bar; the desktop popper has none
			expect(
				within(dialog).getByRole("button", { name: "OK" }),
			).toBeInTheDocument();
			fireEvent.keyDown(dialog, { key: "Escape" });
			await waitForGone(() => screen.queryByRole("dialog"));
			expect(trigger).toHaveFocus();

			trigger.blur();
			fireEvent.click(trigger);
			dialog = await screen.findByRole("dialog");
			fireEvent.click(within(dialog).getByRole("gridcell", { name: "20" }));
			await waitForGone(() => screen.queryByRole("dialog"));
			expect(loadData).toHaveBeenLastCalledWith(1, {});
			expect(trigger).toHaveFocus();
		} finally {
			vi.unstubAllGlobals();
		}
	});
	it("[ISSUE-3477-ITEM-28] today's column is marked as the current date", async () => {
		setNow(WED);
		const { container } = render(<WeekView loadData={() => week("w")} />);
		await flush();
		const current = container.querySelectorAll("[aria-current='date']");
		expect(current).toHaveLength(1);
		// on today's column (Wednesday, the 4th in an en week) or inside it
		const today = columns(container)[3];
		expect(today.contains(current[0]) || current[0].contains(today)).toBe(true);
	});
	it("[ISSUE-3477-ITEM-28] in another week no column is marked as the current date", async () => {
		setNow(WED);
		const { container } = render(<WeekView loadData={() => week("w")} />);
		await flush();
		click("Next week");
		await flush();
		expect(columns(container)).toHaveLength(7);
		expect(container.querySelectorAll("[aria-current]")).toHaveLength(0);
		click(/^Today/);
		await flush();
		expect(container.querySelectorAll("[aria-current='date']")).toHaveLength(1);
	});
	it("[ISSUE-3477-ITEM-20] the select filter has an accessible name", async () => {
		render(<WeekView loadData={() => week("w")} filters={makeFilters()} />);
		await flush();
		expect(screen.getByRole("combobox")).toHaveAccessibleName(/\S/);
	});
	it("[ISSUE-3477-ITEM-20] the select filter is named by its label, a visible <label> on the page", async () => {
		render(<WeekView loadData={() => week("w")} filters={makeFilters()} />);
		await flush();
		const select = screen.getByRole("combobox", { name: "Status" });
		const label = screen.getByText("Status");
		expect(label.tagName).toBe("LABEL");
		expect((label as HTMLLabelElement).control).toBe(select);
		expect(select).not.toHaveAttribute("aria-label");
	});
	it("[ISSUE-3477-ITEM-20] the select filter in the settings menu is named by its label", async () => {
		render(
			<WeekView
				loadData={() => week("w")}
				filters={{
					mine: makeFilters().mine,
					highlights: {
						type: "checkbox",
						label: "Highlights",
						defaultValue: false,
					},
					status: makeFilters().status,
				}}
			/>,
		);
		await flush();
		// the first filter stays in the header, the select is in the menu
		expect(screen.queryByRole("combobox")).toBeNull();
		click("Filter settings");
		expect(await screen.findByRole("combobox", { name: "Status" })).toHaveValue(
			"open",
		);
	});
	it("[ISSUE-3477-ITEM-20] two select filters are each named by their own label", async () => {
		render(
			<WeekView
				loadData={() => week("w")}
				filters={{
					status: makeFilters().status,
					kind: {
						type: "select",
						label: "Kind",
						options: { any: "Any", inspection: "Inspection" },
						defaultValue: "any",
					},
				}}
			/>,
		);
		await flush();
		expect(screen.getByRole("combobox", { name: "Status" })).toHaveValue(
			"open",
		);
		expect(screen.getByRole("combobox", { name: "Kind" })).toHaveValue("any");
	});
	it("[ISSUE-3477-ITEM-20] a changed label renders without a remount", async () => {
		const filters = makeFilters();
		const { rerender } = render(
			<WeekView loadData={() => week("w")} filters={filters} />,
		);
		await flush();
		const select = screen.getByRole("combobox", { name: "Status" });
		rerender(
			<WeekView
				loadData={() => week("w")}
				filters={{ ...filters, status: { ...filters.status, label: "State" } }}
			/>,
		);
		await flush();
		expect(screen.getByRole("combobox", { name: "State" })).toBe(select);
	});
});

describe("day structure", () => {
	it("[ISSUE-3477-ITEM-23] each day's entries are in a group named by the day", async () => {
		setNow(WED);
		render(<WeekView loadData={() => clickableWeek("w")} />);
		await flush();
		const entry = screen.getByRole("button", { name: "w-idx3" });
		const group = entry.closest(
			"[role=group], [role=list], [role=region], section, ul, ol",
		);
		expect(group, "no grouping element around the entry").not.toBeNull();
		expect(computeAccessibleName(group!)).toMatch(/Wednesday/);
	});

	/** the days of the week of WED (Sun 11 Oct - Sat 17 Oct 2026), named in en */
	const WED_WEEK = [
		"Sunday, October 11, 2026",
		"Monday, October 12, 2026",
		"Tuesday, October 13, 2026",
		"Wednesday, October 14, 2026",
		"Thursday, October 15, 2026",
		"Friday, October 16, 2026",
		"Saturday, October 17, 2026",
	];
	/** 7 days without entries */
	const emptyWeek = () => Array.from({ length: 7 }, (): IDayData[] => []);

	// a side-effect import of a moment locale has no type declarations (TS2882)
	const MOMENT_DE = "moment/locale/de";
	beforeAll(async () => {
		await import(/* @vite-ignore */ MOMENT_DE);
		moment.locale("en");
	});
	afterEach(() => {
		moment.locale("en");
	});

	it("[ISSUE-3477-ITEM-23] every day, also one without entries, is a group named by its full date only", async () => {
		setNow(WED);
		const { container } = render(<WeekView loadData={emptyWeek} />);
		await flush();
		const groups = screen.getAllByRole("group");
		// the day columns are the groups, so today's group is the current date
		expect(groups).toEqual(columns(container));
		// the weekday and the date line ("October 11", "12") are not read in
		// addition to the full date
		expect(groups.map((group) => computeAccessibleName(group))).toEqual(
			WED_WEEK,
		);
		expect(groups[3]).toHaveAttribute("aria-current", "date");
	});

	it("[ISSUE-3477-ITEM-23] each day starts with a heading of level 3 that names its full date and names its group", async () => {
		setNow(WED);
		render(<WeekView loadData={() => clickableWeek("w")} />);
		await flush();
		const headings = screen.getAllByRole("heading");
		expect(headings.map((heading) => computeAccessibleName(heading))).toEqual(
			WED_WEEK,
		);
		const groups = screen.getAllByRole("group");
		headings.forEach((heading, idx) => {
			expect(heading.tagName).toBe("H3");
			expect(heading.id).not.toBe("");
			expect(groups[idx]).toHaveAttribute("aria-labelledby", heading.id);
			expect(groups[idx].contains(heading)).toBe(true);
		});
		// the entries follow their day's heading
		const entry = within(groups[3]).getByRole("button", { name: "w-idx3" });
		expect(
			headings[3].compareDocumentPosition(entry) &
				Node.DOCUMENT_POSITION_FOLLOWING,
		).toBeTruthy();
	});

	it("[ISSUE-3477-ITEM-23] the visible weekday and date line are hidden from assistive technology, which reads the full date in their place", async () => {
		setNow(WED);
		render(<WeekView loadData={emptyWeek} />);
		await flush();
		// the visible labels of the first column and of today's
		for (const text of ["Sunday", "October 11", "Wednesday", "14"]) {
			const label = screen.getByText(text);
			expect(label.closest("[aria-hidden='true']"), text).not.toBeNull();
		}
	});

	it("[ISSUE-3477-ITEM-23] a week that runs into the next year names each day with its own year", async () => {
		// Wed 2026-12-30: the week is Sun 27 Dec 2026 - Sat 2 Jan 2027
		setNow(new Date(2026, 11, 30, 12));
		render(<WeekView loadData={emptyWeek} />);
		await flush();
		expect(
			screen.getAllByRole("group").map((group) => computeAccessibleName(group)),
		).toEqual([
			"Sunday, December 27, 2026",
			"Monday, December 28, 2026",
			"Tuesday, December 29, 2026",
			"Wednesday, December 30, 2026",
			"Thursday, December 31, 2026",
			"Friday, January 1, 2027",
			"Saturday, January 2, 2027",
		]);
	});

	it("[ISSUE-3477-ITEM-23] de: the days are named in the locale, Monday-first", async () => {
		moment.locale("de");
		await act(async () => {
			await ccI18n.changeLanguage("de");
		});
		setNow(WED);
		render(<WeekView loadData={() => clickableWeek("w")} />);
		await flush();
		expect(
			screen
				.getAllByRole("heading")
				.map((heading) => computeAccessibleName(heading)),
		).toEqual([
			"Montag, 12. Oktober 2026",
			"Dienstag, 13. Oktober 2026",
			"Mittwoch, 14. Oktober 2026",
			"Donnerstag, 15. Oktober 2026",
			"Freitag, 16. Oktober 2026",
			"Samstag, 17. Oktober 2026",
			"Sonntag, 18. Oktober 2026",
		]);
		// the result is indexed by JS weekday in every locale: [3] is Wednesday
		const entry = screen.getByRole("button", { name: "w-idx3" });
		expect(entry.closest("[role=group]")).toHaveAccessibleName(
			"Mittwoch, 14. Oktober 2026",
		);
	});
});

describe("entries without a handler", () => {
	it("[ISSUE-3477-ITEM-24] an entry without a handler is not a button", async () => {
		render(<WeekView loadData={() => week("w")} />);
		await flush();
		expect(screen.getByText("w-idx0")).toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "w-idx0" })).toBeNull();
	});

	it("[ISSUE-3477-ITEM-24] an entry without a handler cannot take the focus", async () => {
		render(<WeekView loadData={() => week("w")} />);
		await flush();
		const entry = screen.getByText("w-idx0");
		act(() => entry.focus());
		expect(entry).not.toHaveFocus();
		expect(entry).not.toHaveAttribute("tabindex");
	});

	it("[ISSUE-3477-ITEM-24] entries with onClick or onAuxClick stay buttons, in order with one without", async () => {
		const data = week("w");
		data[2] = [
			{ id: "a", title: "Open", onClick: vi.fn() },
			{ id: "b", title: "Note" },
			{ id: "c", title: "Middle", onAuxClick: vi.fn() },
		];
		render(<WeekView loadData={() => data} />);
		await flush();
		const open = screen.getByRole("button", { name: "Open" });
		const middle = screen.getByRole("button", { name: "Middle" });
		expect(screen.queryByRole("button", { name: "Note" })).toBeNull();
		const note = screen.getByText("Note");
		expect(open.compareDocumentPosition(note)).toBe(
			Node.DOCUMENT_POSITION_FOLLOWING,
		);
		expect(note.compareDocumentPosition(middle)).toBe(
			Node.DOCUMENT_POSITION_FOLLOWING,
		);
	});

	it("[ISSUE-3477-ITEM-24] an entry that gets a handler on the next load becomes a button", async () => {
		const plain = () => week("w");
		const clickable = () =>
			week("w").map((day) =>
				day.map((entry) => ({ ...entry, onClick: vi.fn() })),
			);
		const { rerender } = render(<WeekView loadData={plain} />);
		await flush();
		expect(screen.queryByRole("button", { name: "w-idx0" })).toBeNull();
		rerender(<WeekView loadData={clickable} />);
		await flush();
		expect(screen.getByRole("button", { name: "w-idx0" })).toBeInTheDocument();
		rerender(<WeekView loadData={plain} />);
		await flush();
		expect(screen.queryByRole("button", { name: "w-idx0" })).toBeNull();
		expect(screen.getByText("w-idx0")).toBeInTheDocument();
	});
});

describe("loading", () => {
	it("[ISSUE-3477-ITEM-21] the loading indicator has an accessible name", async () => {
		render(<WeekView loadData={() => new Promise(() => {})} />);
		await flush();
		expect(screen.getByRole("progressbar")).toHaveAccessibleName(/\S/);
	});

	it('[ISSUE-3477-ITEM-21] the loading indicator is named "Loading…" in the current language', async () => {
		render(<WeekView loadData={() => new Promise(() => {})} />);
		await flush();
		expect(screen.getByRole("progressbar")).toHaveAccessibleName("Loading…");
		await act(async () => {
			await ccI18n.changeLanguage("de");
		});
		await flush();
		expect(screen.getByRole("progressbar")).toHaveAccessibleName("Lädt…");
	});

	it("[ISSUE-3477-ITEM-21] the week is busy while it loads, the header is not", async () => {
		const loads = [deferred<IDayData[][]>(), deferred<IDayData[][]>()];
		render(<WeekView loadData={(offset) => loads[offset].promise} />);
		await flush();
		const region = screen.getByRole("progressbar").closest("[aria-busy]");
		expect(region, "no aria-busy element around the spinner").not.toBeNull();
		expect(region).toHaveAttribute("aria-busy", "true");
		const next = screen.getByRole("button", { name: "Next week" });
		expect(next.closest("[aria-busy='true']")).toBeNull();

		// the same region holds the week once it has loaded, and is not busy
		await act(async () => {
			loads[0].resolve(week("w"));
			await loads[0].promise;
		});
		expect(region).toContainElement(screen.getByText("w-idx0"));
		expect(region).not.toHaveAttribute("aria-busy", "true");

		// busy again while the next week loads
		click("Next week");
		await flush();
		expect(region).toContainElement(screen.getByRole("progressbar"));
		expect(region).toHaveAttribute("aria-busy", "true");
		expect(next.closest("[aria-busy='true']")).toBeNull();
	});

	it("[ISSUE-3477-ITEM-21] the week is not busy once its load has failed", async () => {
		const load = deferred<IDayData[][]>();
		render(<WeekView loadData={() => load.promise} />);
		await flush();
		const region = screen.getByRole("progressbar").closest("[aria-busy]");
		expect(region).toHaveAttribute("aria-busy", "true");
		await act(async () => {
			load.reject(new Error("Network failure"));
			await load.promise.catch(() => undefined);
		});
		expect(region).toContainElement(screen.getByText("Network failure"));
		expect(region).not.toHaveAttribute("aria-busy", "true");
	});
});

describe("load errors", () => {
	it("[ISSUE-3477-ITEM-22] a load error is announced", async () => {
		render(
			<WeekView
				loadData={() => Promise.reject(new Error("Network failure"))}
			/>,
		);
		await flush();
		expect(screen.getByRole("alert")).toHaveTextContent("Network failure");
	});

	it("[ISSUE-3477-ITEM-22] a week that fails after Next week is announced, and the focus stays on Next week", async () => {
		const loads = [deferred<IDayData[][]>(), deferred<IDayData[][]>()];
		render(<WeekView loadData={(offset) => loads[offset].promise} />);
		await act(async () => {
			loads[0].resolve(week("w"));
			await loads[0].promise;
		});
		expect(screen.queryByRole("alert")).toBeNull();

		const next = screen.getByRole("button", { name: "Next week" });
		next.focus();
		fireEvent.click(next);
		await flush();
		expect(screen.queryByRole("alert")).toBeNull();
		await act(async () => {
			loads[1].reject(new Error("Network failure"));
			await loads[1].promise.catch(() => undefined);
		});
		expect(screen.getByRole("alert")).toHaveTextContent("Network failure");
		expect(next).toHaveFocus();
	});

	it("[ISSUE-3477-ITEM-22] the alert goes once a week loads", async () => {
		render(
			<WeekView
				loadData={(offset) =>
					offset === 0
						? Promise.reject(new Error("Network failure"))
						: week("w")
				}
			/>,
		);
		await flush();
		expect(screen.getByRole("alert")).toBeInTheDocument();
		click("Next week");
		await flush();
		expect(screen.getByText("w-idx0")).toBeInTheDocument();
		expect(screen.queryByRole("alert")).toBeNull();
	});

	it("[ISSUE-3477-ITEM-22] each failed load is a new alert, also when it rejects at once with the same message", async () => {
		// a screen reader announces an alert as it appears or changes: an
		// alert that stays with the same text says nothing about the new week
		setNow(WED);
		render(
			<WeekView
				loadData={() => Promise.reject(new Error("Network failure"))}
			/>,
		);
		await flush();
		const first = screen.getByRole("alert");
		const weekButton = screen.getByRole("button", { name: /Week 42 2026/ });

		// clicked outside act(), as in a browser: React then renders the reset
		// of the new load together with its rejection, which arrives in a
		// microtask, so no spinner shows between the two errors
		const reactAct = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
		const actEnvironment = reactAct.IS_REACT_ACT_ENVIRONMENT;
		reactAct.IS_REACT_ACT_ENVIRONMENT = false;
		try {
			screen.getByRole("button", { name: "Next week" }).click();
			await waitFor(() => expect(weekButton).toHaveTextContent("Week 43"));
		} finally {
			reactAct.IS_REACT_ACT_ENVIRONMENT = actEnvironment;
		}
		const second = screen.getByRole("alert");
		expect(second).toHaveTextContent("Network failure");
		expect(second).not.toBe(first);
		expect(first).not.toBeInTheDocument();
	});
});

describe("entries with href", () => {
	/** week("w") with Tuesday's (index 2) entry replaced by "Report" with the given fields */
	const withReport = (fields: Partial<IDayData>): IDayData[][] => {
		const data = week("w");
		data[2] = [{ id: "x", title: "Report", ...fields }];
		return data;
	};

	/**
	 * Clicks el and says whether the browser would follow the link: the click's
	 * default is not prevented once the page's handlers have run. Prevents it
	 * itself afterwards, as jsdom cannot navigate.
	 */
	const clickFollowsLink = (el: HTMLElement, init?: MouseEventInit) => {
		let follows = false;
		const record = (evt: Event) => {
			follows = !evt.defaultPrevented;
			evt.preventDefault();
		};
		document.addEventListener("click", record);
		try {
			fireEvent.click(el, init);
		} finally {
			document.removeEventListener("click", record);
		}
		return follows;
	};

	it("[ISSUE-3477-ITEM-30] an entry with href is a link to it, not a button", async () => {
		render(<WeekView loadData={() => withReport({ href: "/reports/7" })} />);
		await flush();
		const link = screen.getByRole("link", { name: "Report" });
		expect(link.tagName).toBe("A");
		expect(link).toHaveAttribute("href", "/reports/7");
		expect(link).not.toHaveAttribute("role");
		expect(screen.queryByRole("button", { name: "Report" })).toBeNull();
	});

	it("[ISSUE-3477-ITEM-30] an entry with href is a tab stop", async () => {
		render(<WeekView loadData={() => withReport({ href: "/reports/7" })} />);
		await flush();
		const link = screen.getByRole("link", { name: "Report" });
		expect(link.tabIndex).toBe(0);
		act(() => link.focus());
		expect(link).toHaveFocus();
	});

	it("[ISSUE-3477-ITEM-30] a click on an entry with href and no onClick is left to the browser", async () => {
		render(<WeekView loadData={() => withReport({ href: "/reports/7" })} />);
		await flush();
		const link = screen.getByRole("link", { name: "Report" });
		expect(clickFollowsLink(link)).toBe(true);
	});

	it("[ISSUE-3477-ITEM-30] onClick of an entry with href gets the click and can route within the app instead", async () => {
		const route = vi.fn();
		const onClick = vi.fn((evt: React.MouseEvent) => {
			if (evt.ctrlKey || evt.metaKey || evt.shiftKey || evt.altKey) return;
			evt.preventDefault();
			route((evt.currentTarget as HTMLAnchorElement).getAttribute("href"));
		});
		render(
			<WeekView loadData={() => withReport({ href: "/reports/7", onClick })} />,
		);
		await flush();
		const link = screen.getByRole("link", { name: "Report" });
		// a plain click is routed, the browser does not load the href
		expect(clickFollowsLink(link)).toBe(false);
		expect(onClick).toHaveBeenCalledTimes(1);
		expect(route).toHaveBeenCalledWith("/reports/7");
		// a Ctrl-click reaches onClick too, which leaves it to the browser (new tab)
		expect(clickFollowsLink(link, { ctrlKey: true })).toBe(true);
		expect(onClick).toHaveBeenCalledTimes(2);
		expect(onClick.mock.calls[1][0].ctrlKey).toBe(true);
		expect(route).toHaveBeenCalledTimes(1);
	});

	it("[ISSUE-3477-ITEM-30] a click that onClick does not prevent follows the href", async () => {
		const onClick = vi.fn();
		render(
			<WeekView loadData={() => withReport({ href: "/reports/7", onClick })} />,
		);
		await flush();
		const link = screen.getByRole("link", { name: "Report" });
		expect(clickFollowsLink(link)).toBe(true);
		expect(onClick).toHaveBeenCalledTimes(1);
	});

	it("[ISSUE-3477-ITEM-30] a middle click on an entry with href calls onAuxClick and is left to the browser, a right click is not reported", async () => {
		const onAuxClick = vi.fn();
		render(
			<WeekView
				loadData={() => withReport({ href: "/reports/7", onAuxClick })}
			/>,
		);
		await flush();
		const link = screen.getByRole("link", { name: "Report" });
		const middle = new MouseEvent("auxclick", {
			bubbles: true,
			cancelable: true,
			button: 1,
		});
		expect(fireEvent(link, middle)).toBe(true);
		expect(onAuxClick).toHaveBeenCalledTimes(1);
		fireEvent(link, new MouseEvent("auxclick", { bubbles: true, button: 2 }));
		expect(onAuxClick).toHaveBeenCalledTimes(1);
	});

	it("[ISSUE-3477-ITEM-30] an empty href is none: the entry is a button with onClick, else plain content", async () => {
		const { rerender } = render(
			<WeekView loadData={() => withReport({ href: "", onClick: vi.fn() })} />,
		);
		await flush();
		expect(screen.getByRole("button", { name: "Report" })).toBeInTheDocument();
		expect(screen.queryByRole("link", { name: "Report" })).toBeNull();
		rerender(<WeekView loadData={() => withReport({ href: "" })} />);
		await flush();
		expect(screen.queryByRole("button", { name: "Report" })).toBeNull();
		expect(screen.queryByRole("link", { name: "Report" })).toBeNull();
		expect(screen.getByText("Report")).not.toHaveAttribute("href");
	});

	it("[ISSUE-3477-ITEM-30] an entry that gets href on the next load becomes a link, and without it a button or plain content again", async () => {
		const onClick = vi.fn();
		const { rerender } = render(
			<WeekView loadData={() => withReport({ onClick })} />,
		);
		await flush();
		expect(screen.getByRole("button", { name: "Report" })).toBeInTheDocument();
		rerender(
			<WeekView loadData={() => withReport({ href: "/reports/7", onClick })} />,
		);
		await flush();
		expect(screen.getByRole("link", { name: "Report" })).toHaveAttribute(
			"href",
			"/reports/7",
		);
		expect(screen.queryByRole("button", { name: "Report" })).toBeNull();
		rerender(<WeekView loadData={() => withReport({ href: "/reports/8" })} />);
		await flush();
		expect(screen.getByRole("link", { name: "Report" })).toHaveAttribute(
			"href",
			"/reports/8",
		);
		rerender(<WeekView loadData={() => withReport({})} />);
		await flush();
		expect(screen.queryByRole("link", { name: "Report" })).toBeNull();
		expect(screen.queryByRole("button", { name: "Report" })).toBeNull();
		expect(screen.getByText("Report")).toBeInTheDocument();
	});
});
