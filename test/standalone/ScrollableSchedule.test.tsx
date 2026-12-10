import React, { useCallback } from "react";
import fs from "node:fs";
import path from "node:path";
import {
	afterAll,
	afterEach,
	beforeAll,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from "vitest";
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	within,
} from "@testing-library/react";
import { computeAccessibleName } from "dom-accessibility-api";
import { createTheme, ThemeProvider } from "@mui/material";
import moment from "moment";
import ccI18n from "../../src/i18n";
import ScrollableSchedule from "../../src/standalone/Schedule/Scrollable";
import type { LoadWeekCallback } from "../../src/standalone/Schedule/Scrollable";
import WeekView from "../../src/standalone/Schedule/Weekly";
import type {
	IDayData,
	ScheduleAction,
	ScheduleFilterDefinition,
} from "../../src/standalone/Schedule/Common/DayContents";

// ScrollableSchedule with its weeks (ScrollableScheduleWeek), day rows
// (ScrollableScheduleDay), and the shared DayContents / ScheduleFilterRenderer
// as this view wires them. Fake timers drive InfiniteScroll's 100ms debounce,
// MUI transitions and Date; findBy*/waitFor are not used with them.

// ─── Harness ──────────────────────────────────────────────────────────────────
// jsdom has no layout. Elements with class SCROLLER get clientHeight 300 and a
// scrollHeight computed from the weeks in the list: a loaded week (its
// "Week N, …" label) counts WEEK_PX, so InfiniteScroll's fill check (until the
// content overflows by more than its default threshold of 250px) loads exactly
// weeks 0 and 1, and then week -1 above them, as the list is at its top once
// they fill it. A pending week (spinner) and a failed week (one text
// line) count WEEK_PX too, unless a test sets geometry.pendingPx/errorPx to the
// heights they have in a browser. scrollTop is writable per element. Today's
// day label (the jumpToToday target) reports offsetTop TODAY_TOP.
const SCROLLER = "sched";

const WEEK_PX = 300;

const TODAY_TOP = 777;

const geometry = { pendingPx: WEEK_PX, errorPx: WEEK_PX };

const saved = new Map<string, PropertyDescriptor | undefined>();

const scrollTops = new WeakMap<Element, number>();

const isWeekLabel = (text: string) => /^(Week|Woche) \d+, /.test(text);

/** content height of the scroller: per week in the list, by its state */
const listHeight = (scroller: Element) => {
	const list = scroller.querySelector(".MuiGrid-container");
	if (!list) return 0;
	let height = 0;
	for (const child of Array.from(list.children)) {
		const text = child.textContent ?? "";
		if (child.querySelector(".MuiCircularProgress-root"))
			height += geometry.pendingPx;
		else if (child.childElementCount === 0 && text !== "")
			height += isWeekLabel(text) ? WEEK_PX : geometry.errorPx;
	}
	return height;
};

// a side-effect import of a moment locale has no type declarations (TS2882)
const MOMENT_DE = "moment/locale/de";

const MOMENT_UZ = "moment/locale/uz";

beforeAll(async () => {
	await import(/* @vite-ignore */ MOMENT_DE);
	moment.locale("en");
	await ccI18n.changeLanguage("en");
	for (const [proto, key] of [
		[Element.prototype, "scrollHeight"],
		[Element.prototype, "clientHeight"],
		[Element.prototype, "scrollTop"],
		[HTMLElement.prototype, "offsetTop"],
	] as const) {
		saved.set(key, Object.getOwnPropertyDescriptor(proto, key));
	}
	Object.defineProperty(Element.prototype, "scrollHeight", {
		configurable: true,
		get(this: Element) {
			return this.classList.contains(SCROLLER) ? listHeight(this) : 0;
		},
	});
	Object.defineProperty(Element.prototype, "clientHeight", {
		configurable: true,
		get(this: Element) {
			return this.classList.contains(SCROLLER) ? 300 : 0;
		},
	});
	Object.defineProperty(Element.prototype, "scrollTop", {
		configurable: true,
		get(this: Element) {
			return scrollTops.get(this) ?? 0;
		},
		set(this: Element, v: number) {
			scrollTops.set(this, v);
		},
	});
	Object.defineProperty(HTMLElement.prototype, "offsetTop", {
		configurable: true,
		get(this: HTMLElement) {
			return this.closest(".CcScrollableScheduleDay-today") ? TODAY_TOP : 0;
		},
	});
});

afterAll(() => {
	saved.forEach((d, key) => {
		const proto =
			key === "offsetTop" ? HTMLElement.prototype : Element.prototype;
		if (d) Object.defineProperty(proto, key, d);
		else delete (proto as unknown as Record<string, unknown>)[key];
	});
});

// Wed 2026-10-14 12:00 local
const WED = new Date(2026, 9, 14, 12);

beforeEach(() => {
	moment.locale("en");
	geometry.pendingPx = WEEK_PX;
	geometry.errorPx = WEEK_PX;
	vi.useFakeTimers({ now: WED });
});

afterEach(async () => {
	cleanup();
	vi.useRealTimers();
	vi.restoreAllMocks();
	moment.locale("en");
	if (ccI18n.language !== "en") {
		await act(async () => {
			await ccI18n.changeLanguage("en");
		});
	}
});

/** advances fake time in steps so loads and renders run in between */
const advance = async (ms: number, step = 20) => {
	for (let t = 0; t < ms; t += step) {
		await act(async () => {
			await vi.advanceTimersByTimeAsync(step);
		});
	}
};

/** 7 days, one entry each, titled `<tag>-idx<i>` (i = index in the result) */
const week = (tag: string): IDayData[][] =>
	Array.from({ length: 7 }, (_, i) => [
		{ id: `${tag}-${i}`, title: `${tag}-idx${i}` },
	]);

/** like week(), but every entry has an onClick, so it is an interactive entry */
const clickableWeek = (tag: string): IDayData[][] =>
	week(tag).map((day) => day.map((entry) => ({ ...entry, onClick: vi.fn() })));

const deferred = <T,>() => {
	let resolve!: (v: T) => void;
	let reject!: (e: unknown) => void;
	const promise = new Promise<T>((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
};

const scrollerOf = (container: HTMLElement) =>
	container.querySelector<HTMLElement>("." + SCROLLER)!;

const scrollTo = (el: HTMLElement, top: number) => {
	el.scrollTop = top;
	el.dispatchEvent(new Event("scroll"));
};

const scrollToBottom = (el: HTMLElement) =>
	scrollTo(el, el.scrollHeight - el.clientHeight);

/**
 * What a browser does when the content of a scrolled container gets shorter
 * than its scroll position (jsdom does not): it clamps scrollTop to the new
 * maximum and fires a scroll event
 */
const clampScroll = (el: HTMLElement) => {
	const max = Math.max(0, el.scrollHeight - el.clientHeight);
	if (el.scrollTop > max) scrollTo(el, max);
};

/**
 * A text with plain spaces: Intl writes a range with thin spaces around its
 * dash in some locales ("Oct 11 – 17, 2026" in en)
 */
const plain = (text: string | null) => (text ?? "").replace(/\s/gu, " ");

const weekLabels = (container: HTMLElement) =>
	Array.from(scrollerOf(container).querySelectorAll(".MuiGrid-container > *"))
		.map((d) => plain(d.textContent))
		.filter(isWeekLabel);

const dayRows = (container: HTMLElement) =>
	Array.from(
		scrollerOf(container).querySelectorAll<HTMLElement>(
			"[class*=CcScrollableScheduleDay-root]",
		),
	);

/** an entry: a button, or a div if it has no handler (ISSUE-3477-ITEM-24) */
const ENTRY = "[class*=CcDayContents-button]";

const entriesOf = (row: HTMLElement) =>
	Array.from(row.querySelectorAll(ENTRY)).map((b) => b.textContent);

const allEntries = (container: HTMLElement) =>
	Array.from(scrollerOf(container).querySelectorAll(ENTRY)).map(
		(b) => b.textContent,
	);

const todayButton = (container: HTMLElement) =>
	container.querySelector<HTMLElement>(
		"[class*=CcScrollableSchedule-todayBtn]",
	)!;

const todayRow = (container: HTMLElement) =>
	container.querySelector<HTMLElement>(".CcScrollableScheduleDay-today");

/** one checkbox filter, checked by default */
const ONE_CHECKBOX: Record<string, ScheduleFilterDefinition> = {
	f: { type: "checkbox", label: "F", defaultValue: true },
};

/** status select + "my own" checkbox + subscribe action, as a dashboard passes them */
const DASHBOARD_FILTERS: Record<string, ScheduleFilterDefinition> = {
	status: {
		type: "select",
		label: "Status",
		options: { all_open: "All open", all: "All" },
		defaultValue: "all_open",
	},
	my_own: { type: "checkbox", label: "Only my events", defaultValue: true },
};

const dashboardActions = (): ScheduleAction[] => [
	{ id: "subscribe", label: "Subscribe", onClick: vi.fn() },
];

/** catches render errors so a crash is observable instead of an unhandled error */
class Boundary extends React.Component<
	{ onError: (error: unknown) => void; children: React.ReactNode },
	{ crashed: boolean }
> {
	state = { crashed: false };
	static getDerivedStateFromError() {
		return { crashed: true };
	}
	componentDidCatch(error: unknown) {
		this.props.onError(error);
	}
	render() {
		return this.state.crashed ? <p>crashed</p> : this.props.children;
	}
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe("fill and weeks", () => {
	it("[ISSUE-3478-ITEM-1] a new loadWeekCallback does not leave the shown weeks with the old one's data", async () => {
		const calls: string[] = [];
		const Harness = ({ tag }: { tag: string }) => {
			const cb = useCallback(
				(o: number) => {
					calls.push(`${tag}${o}`);
					return week(`${tag}${o}`);
				},
				[tag],
			);
			return (
				<ScrollableSchedule wrapperClass={SCROLLER} loadWeekCallback={cb} />
			);
		};
		const { container, rerender } = render(<Harness tag="A" />);
		await advance(400);
		expect(calls).toEqual(["A0", "A1", "A-1"]);
		rerender(<Harness tag="B" />);
		await advance(400);
		const scroller = scrollerOf(container);
		scrollToBottom(scroller);
		await advance(400);
		// the list shows data of one callback only: B's (reloaded or reset)
		const entries = allEntries(container);
		expect(entries.length).toBeGreaterThan(0);
		expect(entries.filter((t) => !t?.startsWith("B"))).toEqual([]);
	});
	it("[ISSUE-3478-ITEM-1] a new loadWeekCallback reloads the weeks in the list with the filter values; their rows stay until the new result arrives", async () => {
		const calls: [string, number, Record<string, string | boolean>][] = [];
		const pendingB: Record<
			number,
			ReturnType<typeof deferred<IDayData[][]>>
		> = {};
		const Harness = ({ tag }: { tag: string }) => {
			const cb = useCallback<LoadWeekCallback>(
				(o, filters) => {
					calls.push([tag, o, filters]);
					if (tag === "A") return week(`A${o}`);
					pendingB[o] = deferred<IDayData[][]>();
					return pendingB[o].promise;
				},
				[tag],
			);
			return (
				<ScrollableSchedule
					wrapperClass={SCROLLER}
					loadWeekCallback={cb}
					filters={ONE_CHECKBOX}
				/>
			);
		};
		const { container, rerender } = render(<Harness tag="A" />);
		await advance(400);
		const labels = weekLabels(container);
		expect(labels).toEqual([
			"Week 41, Oct 4 – 10, 2026",
			"Week 42, Oct 11 – 17, 2026",
			"Week 43, Oct 18 – 24, 2026",
		]);
		rerender(<Harness tag="B" />);
		await advance(400);
		expect(calls.map(([tag, o]) => tag + o)).toEqual([
			"A0",
			"A1",
			"A-1",
			"B-1",
			"B0",
			"B1",
		]);
		expect(calls.map(([, , filters]) => filters)).toEqual(
			Array(6).fill({ f: true }),
		);
		// B is pending: the weeks keep A's rows, no spinner, no reset
		expect(
			scrollerOf(container).querySelectorAll(".MuiCircularProgress-root"),
		).toHaveLength(0);
		expect(weekLabels(container)).toEqual(labels);
		expect(allEntries(container).filter((t) => t?.endsWith("-idx0"))).toEqual([
			"A-1-idx0",
			"A0-idx0",
			"A1-idx0",
		]);
		await act(async () => {
			pendingB[1].resolve(week("B1"));
			pendingB[-1].resolve(week("B-1"));
			pendingB[0].resolve(week("B0"));
			await Promise.all([
				pendingB[-1].promise,
				pendingB[0].promise,
				pendingB[1].promise,
			]);
		});
		expect(weekLabels(container)).toEqual(labels);
		const entries = allEntries(container);
		expect(entries.filter((t) => t?.endsWith("-idx0"))).toEqual([
			"B-1-idx0",
			"B0-idx0",
			"B1-idx0",
		]);
		expect(entries.filter((t) => !t?.startsWith("B"))).toEqual([]);
	});
	it("[ISSUE-3478-ITEM-1] a result or rejection of the previous loadWeekCallback that arrives late is dropped", async () => {
		const pendingA: ReturnType<typeof deferred<IDayData[][]>>[] = [];
		const a = vi.fn<LoadWeekCallback>(() => {
			const d = deferred<IDayData[][]>();
			pendingA.push(d);
			return d.promise;
		});
		const b = vi.fn<LoadWeekCallback>((o) => week(`B${o}`));
		const { container, rerender } = render(
			<ScrollableSchedule wrapperClass={SCROLLER} loadWeekCallback={a} />,
		);
		await advance(400);
		expect(a).toHaveBeenCalledTimes(3);
		rerender(
			<ScrollableSchedule wrapperClass={SCROLLER} loadWeekCallback={b} />,
		);
		await advance(400);
		expect(b.mock.calls.map((c) => c[0])).toEqual([-1, 0, 1]);
		await act(async () => {
			pendingA[0].resolve(week("A0"));
			pendingA[1].reject(new Error("A failed"));
			pendingA[2].resolve(week("A-1"));
			await Promise.allSettled(pendingA.map((d) => d.promise));
		});
		expect(scrollerOf(container).textContent).not.toContain("A failed");
		const entries = allEntries(container);
		expect(entries.filter((t) => t?.endsWith("-idx0"))).toEqual([
			"B-1-idx0",
			"B0-idx0",
			"B1-idx0",
		]);
		expect(entries.filter((t) => !t?.startsWith("B"))).toEqual([]);
		expect(a).toHaveBeenCalledTimes(3);
	});
	it("[ISSUE-3478-ITEM-1] a re-render with the same loadWeekCallback loads no week again", async () => {
		const cb = vi.fn<LoadWeekCallback>((o) => week(`w${o}`));
		const { rerender } = render(
			<ScrollableSchedule
				wrapperClass={SCROLLER}
				loadWeekCallback={cb}
				filters={ONE_CHECKBOX}
			/>,
		);
		await advance(400);
		rerender(
			<ScrollableSchedule
				wrapperClass={SCROLLER}
				loadWeekCallback={cb}
				filters={ONE_CHECKBOX}
				className="other"
			/>,
		);
		await advance(400);
		expect(cb.mock.calls.map((c) => c[0])).toEqual([0, 1, -1]);
	});
});

describe("header filters and actions", () => {
	it("[ISSUE-3478-ITEM-2] a filter change starts the list over at the current week, as on mount, also when emptying the scrolled list fires a scroll event at its top", async () => {
		const cb = vi.fn<LoadWeekCallback>((o) => week(`w${o}`));
		const { container } = render(
			<ScrollableSchedule
				wrapperClass={SCROLLER}
				loadWeekCallback={cb}
				filters={{
					mine: { type: "checkbox", label: "Mine", defaultValue: false },
				}}
			/>,
		);
		await advance(400);
		// the current week first; below lg the list then loads the week above it
		const offsetsOnMount = cb.mock.calls.map((c) => c[0]);
		expect(offsetsOnMount.slice(0, 2)).toEqual([0, 1]);
		const labelsOnMount = weekLabels(container);
		const scrollTopOnMount = scrollerOf(container).scrollTop;
		// the user has scrolled down into the list
		scrollTo(scrollerOf(container), 50);
		await advance(200);
		const box = screen.getByRole("checkbox", { name: "Mine" });
		act(() => box.focus());
		fireEvent.click(box);
		// the browser clamps the scroll position once the list is emptied
		act(() => clampScroll(scrollerOf(container)));
		await advance(400);
		expect(cb.mock.calls.slice(offsetsOnMount.length)).toEqual(
			offsetsOnMount.map((offset) => [offset, { mine: true }]),
		);
		expect(weekLabels(container)).toEqual(labelsOnMount);
		expect(scrollerOf(container).scrollTop).toBe(scrollTopOnMount);
		// the focus stays on the filter
		expect(box).toHaveFocus();
	});

	const STATUS: ScheduleFilterDefinition = {
		type: "select",
		label: "Status",
		options: { all: "All", done: "Done" },
		defaultValue: "done",
	};

	it("[ISSUE-3477-ITEM-20] the select filter in the header bar is named by its label", async () => {
		render(
			<ScrollableSchedule
				wrapperClass={SCROLLER}
				loadWeekCallback={(o) => week("w" + o)}
				filters={{ status: STATUS }}
			/>,
		);
		await advance(400);
		const select = screen.getByRole("combobox", { name: "Status" });
		expect(select).toHaveValue("done");
		expect(screen.getByText("Status").tagName).toBe("LABEL");
	});

	it("[ISSUE-3477-ITEM-20] the select filter in the settings menu is named by its label", async () => {
		render(
			<ScrollableSchedule
				wrapperClass={SCROLLER}
				loadWeekCallback={(o) => week("w" + o)}
				filters={{ status: STATUS, f: ONE_CHECKBOX.f }}
			/>,
		);
		await advance(400);
		expect(screen.queryByRole("combobox")).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: "Filter settings" }));
		await advance(400);
		expect(screen.getByRole("combobox", { name: "Status" })).toHaveValue(
			"done",
		);
	});
});

describe("language change", () => {
	it("[ISSUE-3478-ITEM-2] a language change starts the list over at the current week, as on mount, also when emptying the scrolled list fires a scroll event at its top", async () => {
		const cb = vi.fn<LoadWeekCallback>((o) => week(`w${o}`));
		const { container } = render(
			<ScrollableSchedule
				wrapperClass={SCROLLER}
				loadWeekCallback={cb}
				filters={{
					mine: { type: "checkbox", label: "Mine", defaultValue: true },
				}}
			/>,
		);
		await advance(400);
		// the current week first; below lg the list then loads the week above it
		const offsetsOnMount = cb.mock.calls.map((c) => c[0]);
		expect(offsetsOnMount.slice(0, 2)).toEqual([0, 1]);
		const scrollTopOnMount = scrollerOf(container).scrollTop;
		// the user has scrolled down into the list
		scrollTo(scrollerOf(container), 50);
		await advance(200);
		// the app switches moment first, as apps do
		moment.locale("de");
		await act(async () => {
			await ccI18n.changeLanguage("de");
		});
		// the browser clamps the scroll position once the list is emptied
		act(() => clampScroll(scrollerOf(container)));
		await advance(400);
		expect(cb.mock.calls.slice(offsetsOnMount.length)).toEqual(
			offsetsOnMount.map((offset) => [offset, { mine: true }]),
		);
		// as on mount: the current week, the next one, and the week above them
		expect(weekLabels(container)).toEqual([
			"Woche 41, 5.–11. Okt. 2026",
			"Woche 42, 12.–18. Okt. 2026",
			"Woche 43, 19.–25. Okt. 2026",
		]);
		expect(scrollerOf(container).scrollTop).toBe(scrollTopOnMount);
	});
	it("[ISSUE-3478-ITEM-2] when a language change starts the list over, focus on the list stays on it", async () => {
		const { container } = render(
			<ScrollableSchedule
				wrapperClass={SCROLLER}
				loadWeekCallback={(o) => week(`w${o}`)}
			/>,
		);
		await advance(400);
		act(() => scrollerOf(container).focus());
		await act(async () => {
			await ccI18n.changeLanguage("de");
		});
		await advance(400);
		expect(scrollerOf(container)).toHaveFocus();
	});
	it("[ISSUE-3478-ITEM-2] when a language change starts the list over, focus on an entry moves to the list instead of the page", async () => {
		const { container } = render(
			<ScrollableSchedule
				wrapperClass={SCROLLER}
				loadWeekCallback={(o) => clickableWeek(`w${o}`)}
			/>,
		);
		await advance(400);
		const entry = scrollerOf(container).querySelector("button")!;
		act(() => entry.focus());
		expect(entry).toHaveFocus();
		await act(async () => {
			await ccI18n.changeLanguage("de");
		});
		await advance(400);
		expect(scrollerOf(container)).toHaveFocus();
	});
});

describe("loading results", () => {
	it("[ISSUE-3478-ITEM-5] a rejection that is not an Error still shows an error text", async () => {
		render(
			<ScrollableSchedule
				wrapperClass={SCROLLER}
				loadWeekCallback={(o) =>
					o === 0
						? // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- the case under test
							Promise.reject("Server down")
						: week("w" + o)
				}
			/>,
		);
		await advance(400);
		// the alert's title and text describe its Retry button
		const alert = screen.getByRole("alert");
		expect(
			within(alert).getByRole("button", { name: "Retry" }),
		).toHaveAccessibleDescription("Week 42 could not be loaded Server down");
		expect(screen.queryAllByRole("progressbar")).toHaveLength(0);
	});

	it("[ISSUE-3478-ITEM-5] a rejection without a value ends the loading state", async () => {
		render(
			<ScrollableSchedule
				wrapperClass={SCROLLER}
				loadWeekCallback={(o) =>
					o === 0
						? // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- the case under test
							Promise.reject(undefined)
						: week("w" + o)
				}
			/>,
		);
		await advance(400);
		expect(screen.queryAllByRole("progressbar")).toHaveLength(0);
	});

	it.each([
		["undefined", undefined],
		["null", null],
		["0", 0],
		["an object without a message", { status: 503 }],
	])(
		"[ISSUE-3478-ITEM-5] a rejection with %s shows the week's error title only",
		async (_, reason) => {
			render(
				<ScrollableSchedule
					wrapperClass={SCROLLER}
					loadWeekCallback={(o) =>
						o === 0
							? // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- the case under test
								Promise.reject(reason)
							: week("w" + o)
					}
				/>,
			);
			await advance(400);
			const alert = screen.getByRole("alert");
			expect(
				within(alert).getByRole("button", { name: "Retry" }),
			).toHaveAccessibleDescription("Week 42 could not be loaded");
			expect(alert).toHaveTextContent(/^Week 42 could not be loadedRetry$/);
		},
	);

	it("[ISSUE-3478-ITEM-5] a rejection with an object that is not an Error shows its message", async () => {
		render(
			<ScrollableSchedule
				wrapperClass={SCROLLER}
				loadWeekCallback={(o) =>
					o === 0
						? // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- the case under test
							Promise.reject({ status: 429, message: "Too many requests" })
						: week("w" + o)
				}
			/>,
		);
		await advance(400);
		expect(
			within(screen.getByRole("alert")).getByRole("button", { name: "Retry" }),
		).toHaveAccessibleDescription(
			"Week 42 could not be loaded Too many requests",
		);
	});

	it("[ISSUE-3478-ITEM-5] Retry after a rejection without a value loads the week", async () => {
		let fail = true;
		const { container } = render(
			<ScrollableSchedule
				wrapperClass={SCROLLER}
				loadWeekCallback={(o) =>
					o === 0 && fail
						? // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- the case under test
							Promise.reject(undefined)
						: week("w" + o)
				}
			/>,
		);
		await advance(400);
		fail = false;
		fireEvent.click(screen.getByRole("button", { name: "Retry" }));
		await advance(400);
		expect(screen.queryByRole("alert")).toBeNull();
		expect(screen.queryAllByRole("progressbar")).toHaveLength(0);
		expect(allEntries(container)).toContain("w0-idx0");
	});

	it("[ISSUE-3478-ITEM-6] a null result ends the loading state", async () => {
		render(
			<ScrollableSchedule
				wrapperClass={SCROLLER}
				loadWeekCallback={() => null as unknown as IDayData[][]}
			/>,
		);
		await advance(400);
		expect(screen.queryAllByRole("progressbar")).toHaveLength(0);
	});

	const NOT_7_DAYS = "ScrollableSchedule: loadWeekCallback must return 7 days";
	/** results for week 0 that are not 7 days, and the text of their error */
	const NOT_A_WEEK: [string, () => unknown, string][] = [
		[
			"a result of 5 days",
			() => week("w0").slice(0, 5),
			`${NOT_7_DAYS}, got 5`,
		],
		["a result of 8 days", () => [...week("w0"), []], `${NOT_7_DAYS}, got 8`],
		["a null result", () => null, `${NOT_7_DAYS}, got null`],
		["an undefined result", () => undefined, `${NOT_7_DAYS}, got undefined`],
		[
			"an object keyed by day",
			() => ({ ...week("w0") }),
			`${NOT_7_DAYS}, got an object`,
		],
		[
			"7 days, one of them null",
			() => week("w0").map((day, i) => (i === 2 ? null : day)),
			`${NOT_7_DAYS}, each an array of entries, got null at index 2`,
		],
	];
	it.each(
		NOT_A_WEEK.flatMap(([what, result, text]) => [
			[
				what,
				"returned directly",
				((o) => (o === 0 ? result() : week("w" + o))) as LoadWeekCallback,
				text,
			],
			[
				what,
				"from a promise",
				((o) =>
					Promise.resolve(
						o === 0 ? result() : week("w" + o),
					)) as LoadWeekCallback,
				text,
			],
		]),
	)(
		"[ISSUE-3478-ITEM-6] %s (%s) fails the week: its alert says why and offers Retry; the other weeks show their days",
		async (_, __, loadWeekCallback, text) => {
			const errors: unknown[] = [];
			vi.spyOn(console, "error").mockImplementation(() => {});
			const { container } = render(
				<Boundary onError={(e) => errors.push(e)}>
					<ScrollableSchedule
						wrapperClass={SCROLLER}
						loadWeekCallback={loadWeekCallback}
					/>
				</Boundary>,
			);
			await advance(400);
			expect(errors).toEqual([]);
			expect(screen.queryAllByRole("progressbar")).toHaveLength(0);
			const alert = screen.getByRole("alert");
			expect(alert).toHaveTextContent(text);
			expect(
				within(alert).getByRole("button", { name: "Retry" }),
			).toHaveAccessibleDescription(`Week 42 could not be loaded ${text}`);
			const entries = allEntries(container);
			expect(entries.filter((e) => e?.startsWith("w0-"))).toEqual([]);
			expect(entries).toEqual(expect.arrayContaining(["w-1-idx0", "w1-idx0"]));
		},
	);

	it("[ISSUE-3478-ITEM-6] Retry after a result that is not 7 days loads the week, whose 7 days show", async () => {
		let fail = true;
		const { container } = render(
			<ScrollableSchedule
				wrapperClass={SCROLLER}
				loadWeekCallback={(o) =>
					o === 0 && fail ? week("w0").slice(0, 5) : week("w" + o)
				}
			/>,
		);
		await advance(400);
		fail = false;
		fireEvent.click(screen.getByRole("button", { name: "Retry" }));
		await advance(400);
		expect(screen.queryByRole("alert")).toBeNull();
		expect(allEntries(container).filter((e) => e?.startsWith("w0-"))).toEqual(
			week("w0").map(([entry]) => entry.title),
		);
	});

	it("[ISSUE-3478-ITEM-6] a week of 7 days without entries shows its 7 days, empty", async () => {
		const { container } = render(
			<ScrollableSchedule
				wrapperClass={SCROLLER}
				loadWeekCallback={(o) =>
					o === 0 ? Array.from({ length: 7 }, () => []) : week("w" + o)
				}
			/>,
		);
		await advance(400);
		expect(screen.queryByRole("alert")).toBeNull();
		// week 0's rows, from its Sunday on (week -1 is loaded above it)
		const rows = dayRows(container);
		const sunday = rows.findIndex(
			(row) => computeAccessibleName(row) === "Sunday, October 11, 2026",
		);
		expect(sunday).toBeGreaterThanOrEqual(0);
		expect(rows.slice(sunday, sunday + 7).map(entriesOf)).toEqual([
			[],
			[],
			[],
			[],
			[],
			[],
			[],
		]);
		expect(computeAccessibleName(rows[sunday + 6])).toBe(
			"Saturday, October 17, 2026",
		);
	});
});

describe("accessibility", () => {
	it("[ISSUE-3478-ITEM-11] the settings trigger tells AT that it opens a popup and whether it is open", async () => {
		render(
			<ScrollableSchedule
				wrapperClass={SCROLLER}
				loadWeekCallback={() => week("w")}
				filters={DASHBOARD_FILTERS}
				actions={dashboardActions()}
			/>,
		);
		await advance(400);
		const gear = screen.getByRole("button", { name: "Filter settings" });
		expect(gear).toHaveAttribute("aria-haspopup");
		expect(gear).toHaveAttribute("aria-expanded", "false");
		fireEvent.click(gear);
		await advance(400);
		// the popup's role is up to the fix (dialog, group or menu)
		expect(screen.getByRole("button", { name: "Subscribe" })).toBeVisible();
		expect(gear).toHaveAttribute("aria-expanded", "true");
	});
	it("[ISSUE-3478-ITEM-11] Tab inside the settings popup moves on instead of closing it", async () => {
		render(
			<ScrollableSchedule
				wrapperClass={SCROLLER}
				loadWeekCallback={() => week("w")}
				filters={DASHBOARD_FILTERS}
				actions={dashboardActions()}
			/>,
		);
		await advance(400);
		const gear = screen.getByRole("button", { name: "Filter settings" });
		gear.focus();
		fireEvent.click(gear);
		await advance(400);
		const mine = screen.getByRole("checkbox", { name: "Only my events" });
		const popup = mine.closest<HTMLElement>(".MuiPaper-root")!;
		mine.focus();
		fireEvent.keyDown(mine, { key: "Tab" });
		await advance(400);
		expect(gear).not.toHaveFocus();
		expect(popup.contains(document.activeElement)).toBe(true);
	});
	it("[ISSUE-3478-ITEM-11] the settings popup is a dialog named by the gear, which points to it while it is open", async () => {
		render(
			<ScrollableSchedule
				wrapperClass={SCROLLER}
				loadWeekCallback={() => week("w")}
				filters={DASHBOARD_FILTERS}
				actions={dashboardActions()}
			/>,
		);
		await advance(400);
		const gear = screen.getByRole("button", { name: "Filter settings" });
		expect(gear).toHaveAttribute("aria-haspopup", "dialog");
		expect(gear).not.toHaveAttribute("aria-controls");
		fireEvent.click(gear);
		await advance(400);
		const dialog = screen.getByRole("dialog", { name: "Filter settings" });
		expect(dialog).toHaveAttribute("aria-modal", "true");
		expect(gear).toHaveAttribute("aria-controls", dialog.id);
		expect(screen.queryByRole("menu")).toBeNull();
		expect(
			within(dialog).getByRole("checkbox", { name: "Only my events" }),
		).toBeInTheDocument();
		expect(
			within(dialog).getByRole("button", { name: "Subscribe" }),
		).toBeInTheDocument();
	});
	it("[ISSUE-3478-ITEM-11] the settings popup puts the focus on its first control", async () => {
		render(
			<ScrollableSchedule
				wrapperClass={SCROLLER}
				loadWeekCallback={() => week("w")}
				filters={DASHBOARD_FILTERS}
				actions={dashboardActions()}
			/>,
		);
		await advance(400);
		const gear = screen.getByRole("button", { name: "Filter settings" });
		gear.focus();
		fireEvent.click(gear);
		await advance(400);
		const dialog = screen.getByRole("dialog", { name: "Filter settings" });
		expect(within(dialog).getByRole("combobox")).toHaveFocus();
	});
	it("[ISSUE-3478-ITEM-11] without filters, the first enabled action of the settings popup takes the focus", async () => {
		render(
			<ScrollableSchedule
				wrapperClass={SCROLLER}
				loadWeekCallback={() => week("w")}
				actions={[
					{ id: "print", label: "Print", onClick: vi.fn(), disabled: true },
					...dashboardActions(),
				]}
			/>,
		);
		await advance(400);
		const gear = screen.getByRole("button", { name: "Filter settings" });
		gear.focus();
		fireEvent.click(gear);
		await advance(400);
		const dialog = screen.getByRole("dialog", { name: "Filter settings" });
		expect(
			within(dialog).getByRole("button", { name: "Subscribe" }),
		).toHaveFocus();
	});
	it("[ISSUE-3478-ITEM-11] Escape closes the settings popup and returns focus to the gear", async () => {
		render(
			<ScrollableSchedule
				wrapperClass={SCROLLER}
				loadWeekCallback={() => week("w")}
				filters={DASHBOARD_FILTERS}
				actions={dashboardActions()}
			/>,
		);
		await advance(400);
		const gear = screen.getByRole("button", { name: "Filter settings" });
		gear.focus();
		fireEvent.click(gear);
		await advance(400);
		fireEvent.keyDown(document.activeElement!, { key: "Escape" });
		await advance(400);
		expect(screen.queryByRole("dialog")).toBeNull();
		expect(gear).toHaveFocus();
		expect(gear).toHaveAttribute("aria-expanded", "false");
		expect(gear).not.toHaveAttribute("aria-controls");
	});
	it("[ISSUE-3478-ITEM-16] a failed week keeps its week label and announces the error", async () => {
		const { container } = render(
			<ScrollableSchedule
				wrapperClass={SCROLLER}
				loadWeekCallback={(o) =>
					o === 0 ? Promise.reject(new Error("Network failure")) : week("w" + o)
				}
			/>,
		);
		await advance(400);
		// announced through an alert or a polite status region
		const announcer =
			screen.queryByRole("alert") ?? screen.queryByRole("status");
		expect(announcer, "no alert or status region").not.toBeNull();
		expect(announcer).toHaveTextContent("Network failure");
		expect(weekLabels(container)).toContain("Week 42, Oct 11 – 17, 2026");
	});
	it("[ISSUE-3478-ITEM-16] Retry loads the failed week again with the filter values; its rows replace the error", async () => {
		let fail = true;
		const cb = vi.fn<LoadWeekCallback>((o) =>
			o === 0 && fail
				? Promise.reject(new Error("Network failure"))
				: week("w" + o),
		);
		const { container } = render(
			<ScrollableSchedule
				wrapperClass={SCROLLER}
				loadWeekCallback={cb}
				filters={ONE_CHECKBOX}
			/>,
		);
		await advance(400);
		const alert = screen.getByRole("alert");
		const callsOfWeek0 = () => cb.mock.calls.filter(([o]) => o === 0);
		expect(callsOfWeek0()).toEqual([[0, { f: true }]]);
		fail = false;
		fireEvent.click(within(alert).getByRole("button", { name: "Retry" }));
		await advance(400);
		expect(callsOfWeek0()).toEqual([
			[0, { f: true }],
			[0, { f: true }],
		]);
		expect(screen.queryByRole("alert")).toBeNull();
		expect(weekLabels(container)).toContain("Week 42, Oct 11 – 17, 2026");
		expect(allEntries(container)).toContain("w0-idx0");
	});
	it("[ISSUE-3478-ITEM-16] the error is announced once: the failed week re-renders with the same alert", async () => {
		const failing: LoadWeekCallback = (o) =>
			o === 0 ? Promise.reject(new Error("Network failure")) : week("w" + o);
		const reload = deferred<IDayData[][]>();
		const { rerender } = render(
			<ScrollableSchedule wrapperClass={SCROLLER} loadWeekCallback={failing} />,
		);
		await advance(400);
		const alert = screen.getByRole("alert");
		// a new loadWeekCallback re-renders the week; the error stays until the
		// new result arrives
		rerender(
			<ScrollableSchedule
				wrapperClass={SCROLLER}
				loadWeekCallback={(o) => (o === 0 ? reload.promise : week("w" + o))}
			/>,
		);
		await advance(400);
		expect(screen.getByRole("alert")).toBe(alert);
		await act(async () => {
			reload.reject(new Error("Network failure"));
			await reload.promise.catch(() => {});
		});
		expect(screen.getByRole("alert")).toBe(alert);
	});
	it("[ISSUE-3478-ITEM-16] the error names the week, and each Retry button is described by its week's error", async () => {
		render(
			<ScrollableSchedule
				wrapperClass={SCROLLER}
				loadWeekCallback={(o) => Promise.reject(new Error(`Server error ${o}`))}
			/>,
		);
		await advance(400);
		const alerts = screen.getAllByRole("alert");
		for (const [weekNo, offset] of [
			[42, 0],
			[43, 1],
		]) {
			const title = `Week ${weekNo} could not be loaded`;
			const alert = alerts.find((a) => a.textContent?.startsWith(title));
			expect(alert, title).toBeDefined();
			expect(alert).toHaveTextContent(`Server error ${offset}`);
			expect(
				within(alert!).getByRole("button", { name: "Retry" }),
			).toHaveAccessibleDescription(`${title} Server error ${offset}`);
		}
	});
	it("[ISSUE-3478-ITEM-16] Retry moves the focus to the week line, which keeps it when the week loads", async () => {
		let fail = true;
		const pending = deferred<IDayData[][]>();
		const { container } = render(
			<ScrollableSchedule
				wrapperClass={SCROLLER}
				loadWeekCallback={(o) =>
					o !== 0
						? week("w" + o)
						: fail
							? Promise.reject(new Error("Network failure"))
							: pending.promise
				}
			/>,
		);
		await advance(400);
		const retry = screen.getByRole("button", { name: "Retry" });
		retry.focus();
		fail = false;
		fireEvent.click(retry);
		await advance(100);
		const line = document.activeElement as HTMLElement;
		expect(plain(line.textContent)).toBe("Week 42, Oct 11 – 17, 2026");
		// the retry is pending: a spinner below the week line, no alert
		expect(screen.queryByRole("alert")).toBeNull();
		expect(screen.getAllByRole("progressbar")).toHaveLength(1);
		await act(async () => {
			pending.resolve(week("w0"));
			await pending.promise;
		});
		expect(screen.queryAllByRole("progressbar")).toHaveLength(0);
		expect(allEntries(container)).toContain("w0-idx0");
		expect(line).toHaveFocus();
		expect(line.isConnected).toBe(true);
	});
	it("[ISSUE-3478-ITEM-16] a retry that fails again shows a new alert with the new error", async () => {
		const errors = ["Network failure", "Still down"];
		render(
			<ScrollableSchedule
				wrapperClass={SCROLLER}
				loadWeekCallback={(o) =>
					o === 0 ? Promise.reject(new Error(errors.shift())) : week("w" + o)
				}
			/>,
		);
		await advance(400);
		const first = screen.getByRole("alert");
		expect(first).toHaveTextContent("Network failure");
		fireEvent.click(within(first).getByRole("button", { name: "Retry" }));
		await advance(400);
		const second = screen.getByRole("alert");
		// inserted anew, so a screen reader announces it again
		expect(second).not.toBe(first);
		expect(second).toHaveTextContent("Still down");
		expect(first.isConnected).toBe(false);
	});
	it("[ISSUE-3478-ITEM-16] de: the error and the Retry button are in German", async () => {
		moment.locale("de");
		await act(async () => {
			await ccI18n.changeLanguage("de");
		});
		render(
			<ScrollableSchedule
				wrapperClass={SCROLLER}
				loadWeekCallback={(o) =>
					o === 0 ? Promise.reject(new Error("Network failure")) : week("w" + o)
				}
			/>,
		);
		await advance(400);
		const alert = screen.getByRole("alert");
		expect(alert).toHaveTextContent("Woche 42 konnte nicht geladen werden");
		expect(
			within(alert).getByRole("button", { name: "Erneut versuchen" }),
		).toBeInTheDocument();
	});
	it("[ISSUE-3478-ITEM-17] each day's entries are in a group named by the day and its date", async () => {
		render(
			<ScrollableSchedule
				wrapperClass={SCROLLER}
				loadWeekCallback={(o) => clickableWeek("w" + o)}
			/>,
		);
		await advance(400);
		const entry = screen.getByRole("button", { name: "w0-idx3" });
		const group = entry.closest(
			"[role=group], [role=list], [role=region], section, ul, ol",
		);
		expect(group, "no grouping element around the entry").not.toBeNull();
		// weekday, month and day, in whatever order the locale uses
		const name = computeAccessibleName(group!);
		expect(name).toMatch(/Wednesday/);
		expect(name).toMatch(/October/);
		expect(name).toMatch(/\b14\b/);
	});
	it("[ISSUE-3478-ITEM-17] each week has a heading with its dates including the year", async () => {
		render(
			<ScrollableSchedule
				wrapperClass={SCROLLER}
				loadWeekCallback={(o) => week("w" + o)}
			/>,
		);
		await advance(400);
		expect(
			screen.getAllByRole("heading", { name: /\b42\b.*2026/ }),
		).toHaveLength(1);
	});
	it("[ISSUE-3478-ITEM-17] every day, also one without entries, is a group named by its full date only", async () => {
		render(
			<ScrollableSchedule
				wrapperClass={SCROLLER}
				loadWeekCallback={(o) =>
					o === 0 ? Array.from({ length: 7 }, () => []) : week("w" + o)
				}
			/>,
		);
		await advance(400);
		const names = screen
			.getAllByRole("group")
			.map((group) => computeAccessibleName(group));
		const sunday = names.indexOf("Sunday, October 11, 2026");
		expect(sunday).toBeGreaterThanOrEqual(0);
		// the short label ("14 Wed") is not read in addition to the full date
		expect(names.slice(sunday, sunday + 7)).toEqual([
			"Sunday, October 11, 2026",
			"Monday, October 12, 2026",
			"Tuesday, October 13, 2026",
			"Wednesday, October 14, 2026",
			"Thursday, October 15, 2026",
			"Friday, October 16, 2026",
			"Saturday, October 17, 2026",
		]);
	});
	it("[ISSUE-3478-ITEM-17] a week that runs into the next year names both years; the week headings are of level 3", async () => {
		// Wed 2026-12-30: the current week is Sun 27 Dec 2026 - Sat 2 Jan 2027
		vi.setSystemTime(new Date(2026, 11, 30, 12));
		render(
			<ScrollableSchedule
				wrapperClass={SCROLLER}
				loadWeekCallback={(o) => week("w" + o)}
			/>,
		);
		await advance(400);
		expect(
			screen
				.getAllByRole("heading", { level: 3 })
				.map((h) => plain(h.textContent)),
		).toEqual([
			"Week 52, Dec 20 – 26, 2026",
			"Week 1, Dec 27, 2026 – Jan 2, 2027",
			"Week 2, Jan 3 – 9, 2027",
		]);
	});
	it("[ISSUE-3478-ITEM-17] de: the day groups and the week headings follow the locale", async () => {
		moment.locale("de");
		await act(async () => {
			await ccI18n.changeLanguage("de");
		});
		render(
			<ScrollableSchedule
				wrapperClass={SCROLLER}
				loadWeekCallback={(o) => clickableWeek("w" + o)}
			/>,
		);
		await advance(400);
		expect(
			screen.getByRole("heading", { name: "Woche 42, 12.–18. Okt. 2026" }),
		).toBeInTheDocument();
		// the result is indexed by JS weekday in every locale: [3] is Wednesday
		const entry = screen.getByRole("button", { name: "w0-idx3" });
		expect(entry.closest("[role=group]")).toHaveAccessibleName(
			"Mittwoch, 14. Oktober 2026",
		);
	});
	it("[ISSUE-3478-ITEM-19] today's row is marked as the current date", async () => {
		const { container } = render(
			<ScrollableSchedule
				wrapperClass={SCROLLER}
				loadWeekCallback={(o) => week("w" + o)}
			/>,
		);
		await advance(400);
		const current = container.querySelectorAll("[aria-current='date']");
		expect(current).toHaveLength(1);
		const today = todayRow(container)!;
		expect(today.contains(current[0]) || current[0].contains(today)).toBe(true);
	});
	it("[ISSUE-3478-ITEM-19] by default today's row has a bar on its left edge and a bold label; the other rows have neither", async () => {
		const { container } = render(
			<ScrollableSchedule
				wrapperClass={SCROLLER}
				loadWeekCallback={(o) => week("w" + o)}
			/>,
		);
		await advance(400);
		const rows = dayRows(container);
		// whole weeks of 7 day rows: at least the current and the next one (mount
		// also loads the week above, through InfiniteScroll)
		expect(rows.length % 7).toBe(0);
		expect(rows.length).toBeGreaterThanOrEqual(14);
		const today = todayRow(container)!;
		// a border survives forced-colors mode, which replaces backgrounds
		const marked = rows.filter(
			(r) =>
				getComputedStyle(r).borderLeftStyle === "solid" &&
				getComputedStyle(r).borderLeftWidth === "4px",
		);
		expect(marked).toEqual([today]);
		const bold = rows.filter((r) => getComputedStyle(r).fontWeight === "700");
		expect(bold).toEqual([today]);
		// the padding shrinks by the bar's width: every label stays in line
		const inset = (r: HTMLElement) =>
			(parseFloat(getComputedStyle(r).borderLeftWidth) || 0) +
			parseFloat(getComputedStyle(r).paddingLeft);
		expect(rows.map(inset)).toEqual(rows.map(() => 8));
	});
});

describe("[ISSUE-3478-ITEM-23] day label", () => {
	it("[ISSUE-3478-ITEM-23] the label is the day of the month over the short weekday, in the theme slots dayNumber and weekday", async () => {
		const theme = createTheme({
			components: {
				CcScrollableScheduleDay: {
					styleOverrides: {
						dayNumber: { fontSize: "21px" },
						weekday: { fontSize: "11px" },
					},
				},
			},
		});
		render(
			<ThemeProvider theme={theme}>
				<ScrollableSchedule
					wrapperClass={SCROLLER}
					loadWeekCallback={(o) => week("w" + o)}
				/>
			</ThemeProvider>,
		);
		await advance(400);
		const wednesday = screen.getByRole("group", {
			name: "Wednesday, October 14, 2026",
		});
		const dayNumber = wednesday.querySelector(
			"[class*=CcScrollableScheduleDay-dayNumber]",
		)!;
		const weekday = wednesday.querySelector(
			"[class*=CcScrollableScheduleDay-weekday]",
		)!;
		expect(dayNumber).toHaveTextContent(/^14$/);
		expect(weekday).toHaveTextContent(/^Wed$/);
		expect(
			dayNumber.compareDocumentPosition(weekday) &
				Node.DOCUMENT_POSITION_FOLLOWING,
		).toBeTruthy();
		// both lines are the short label, which assistive technology skips
		const shown = dayNumber.closest("[aria-hidden]");
		expect(shown).not.toBeNull();
		expect(weekday.closest("[aria-hidden]")).toBe(shown);
		expect(getComputedStyle(dayNumber).fontSize).toBe("21px");
		expect(getComputedStyle(weekday).fontSize).toBe("11px");
	});
});

describe("[ISSUE-3477-ITEM-6] day order", () => {
	it("[ISSUE-3477-ITEM-6] de: data[0] (Sunday) lands in Sunday's row, as in WeeklySchedule", async () => {
		moment.locale("de");
		const { container } = render(
			<ScrollableSchedule
				wrapperClass={SCROLLER}
				loadWeekCallback={(o) => week("w" + o)}
			/>,
		);
		await advance(400);
		// week 0's rows, from its Monday on (week -1 is loaded above it)
		const rows = dayRows(container);
		const monday = rows.findIndex(
			(row) => computeAccessibleName(row) === "Montag, 12. Oktober 2026",
		);
		expect(monday).toBeGreaterThanOrEqual(0);
		const days = rows.slice(monday, monday + 7);
		expect(days.map((row) => computeAccessibleName(row))).toEqual([
			"Montag, 12. Oktober 2026",
			"Dienstag, 13. Oktober 2026",
			"Mittwoch, 14. Oktober 2026",
			"Donnerstag, 15. Oktober 2026",
			"Freitag, 16. Oktober 2026",
			"Samstag, 17. Oktober 2026",
			"Sonntag, 18. Oktober 2026",
		]);
		expect(days.map(entriesOf)).toEqual([
			["w0-idx1"],
			["w0-idx2"],
			["w0-idx3"],
			["w0-idx4"],
			["w0-idx5"],
			["w0-idx6"],
			["w0-idx0"],
		]);
	});
	it.each(["en", "de"])(
		"[ISSUE-3477-ITEM-6] %s: WeeklySchedule and ScrollableSchedule show one result's entries on the same weekdays",
		async (locale) => {
			moment.locale(locale);
			const load: LoadWeekCallback = (o) => week("w" + o);
			const weekly = render(<WeekView loadData={load} />).container;
			const scrollable = render(
				<ScrollableSchedule wrapperClass={SCROLLER} loadWeekCallback={load} />,
			).container;
			await advance(400);
			// weekday name -> entries of week 0; in both views a day is a group
			// named by its full date, which starts with the weekday
			const inWeekly = Object.fromEntries(
				Array.from(weekly.querySelectorAll<HTMLElement>(".MuiPaper-root")).map(
					(column) => [
						computeAccessibleName(column).split(",")[0],
						entriesOf(column),
					],
				),
			);
			const inScrollable = Object.fromEntries(
				dayRows(scrollable)
					.filter((row) => entriesOf(row).every((e) => e?.startsWith("w0-")))
					.map((row) => [
						computeAccessibleName(row).split(",")[0],
						entriesOf(row),
					]),
			);
			expect(Object.keys(inWeekly)).toHaveLength(7);
			expect(inScrollable).toEqual(inWeekly);
			// [0] is Sunday's in both
			expect(inWeekly[moment().day(0).format("dddd")]).toEqual(["w0-idx0"]);
		},
	);
});

describe("scroll container", () => {
	it("[ISSUE-3471-ITEM-12] the date button scrolls the list to today's row", async () => {
		const { container } = render(
			<ScrollableSchedule
				wrapperClass={SCROLLER}
				loadWeekCallback={(o) => week("w" + o)}
			/>,
		);
		await advance(400);
		const scroller = scrollerOf(container);
		expect(scroller.scrollTop).not.toBe(TODAY_TOP);
		fireEvent.click(screen.getByRole("button", { name: "Wed, October 14" }));
		expect(scroller.scrollTop).toBe(TODAY_TOP);
	});
	it("[ISSUE-3478-ITEM-12] the date button moves the focus to today's row, named by its date", async () => {
		const { container } = render(
			<ScrollableSchedule
				wrapperClass={SCROLLER}
				loadWeekCallback={(o) => week("w" + o)}
			/>,
		);
		await advance(400);
		const button = screen.getByRole("button", { name: "Wed, October 14" });
		button.focus();
		fireEvent.click(button);
		expect(todayRow(container)).toHaveFocus();
		expect(document.activeElement).toHaveAccessibleName(
			"Wednesday, October 14, 2026",
		);
		expect(scrollerOf(container).scrollTop).toBe(TODAY_TOP);
	});
	it("[ISSUE-3478-ITEM-12] a click on the header bar next to the date moves the focus to today's row", async () => {
		const { container } = render(
			<ScrollableSchedule
				wrapperClass={SCROLLER}
				loadWeekCallback={(o) => week("w" + o)}
				classes={{ today: "header-bar" }}
			/>,
		);
		await advance(400);
		fireEvent.click(container.querySelector(".header-bar")!);
		expect(todayRow(container)).toHaveFocus();
		expect(scrollerOf(container).scrollTop).toBe(TODAY_TOP);
	});
	it("[ISSUE-3478-ITEM-12] the date button pressed while today's week loads jumps to today's row once it has loaded", async () => {
		const current = deferred<IDayData[][]>();
		const { container } = render(
			<ScrollableSchedule
				wrapperClass={SCROLLER}
				loadWeekCallback={(o) => (o === 0 ? current.promise : week("w" + o))}
			/>,
		);
		await advance(400);
		expect(todayRow(container)).toBeNull();
		const button = screen.getByRole("button", { name: "Wed, October 14" });
		button.focus();
		fireEvent.click(button);
		expect(button).toHaveFocus();
		await act(async () => {
			current.resolve(week("w0"));
			await current.promise;
		});
		expect(todayRow(container)).toHaveFocus();
		expect(scrollerOf(container).scrollTop).toBe(TODAY_TOP);
	});
	it("[ISSUE-3478-ITEM-12] a click on the header bar while today's week loads jumps to today's row once it has loaded", async () => {
		const current = deferred<IDayData[][]>();
		const { container } = render(
			<ScrollableSchedule
				wrapperClass={SCROLLER}
				loadWeekCallback={(o) => (o === 0 ? current.promise : week("w" + o))}
				classes={{ today: "header-bar" }}
			/>,
		);
		await advance(400);
		// a click on the bar, which cannot take the focus, leaves it on the page
		expect(document.activeElement).toBe(document.body);
		fireEvent.click(container.querySelector(".header-bar")!);
		await act(async () => {
			current.resolve(week("w0"));
			await current.promise;
		});
		expect(todayRow(container)).toHaveFocus();
		expect(scrollerOf(container).scrollTop).toBe(TODAY_TOP);
	});
	it("[ISSUE-3478-ITEM-12] a jump that waits for today's week is dropped when the focus moves on before the week has loaded", async () => {
		const current = deferred<IDayData[][]>();
		const { container } = render(
			<ScrollableSchedule
				wrapperClass={SCROLLER}
				loadWeekCallback={(o) =>
					o === 0 ? current.promise : clickableWeek("w" + o)
				}
			/>,
		);
		await advance(400);
		const button = screen.getByRole("button", { name: "Wed, October 14" });
		button.focus();
		fireEvent.click(button);
		// the user goes on to next week's first entry
		const entry = screen.getByRole("button", { name: "w1-idx0" });
		entry.focus();
		await act(async () => {
			current.resolve(week("w0"));
			await current.promise;
		});
		expect(todayRow(container)).not.toBeNull();
		expect(entry).toHaveFocus();
		expect(scrollerOf(container).scrollTop).not.toBe(TODAY_TOP);
	});
});

describe("layout", () => {
	it("[ISSUE-3478-ITEM-24] without wrapperClass, the root has className and classes.root, and the header bar and the list (classes.scroller) are its children", () => {
		const { container } = render(
			<ScrollableSchedule
				loadWeekCallback={() => week("A")}
				className="view"
				classes={{ root: "view-root", scroller: "list" }}
			/>,
		);
		const root = container.firstElementChild;
		expect(root).toHaveClass("view", "view-root");
		const headerBar = container.querySelector(
			"[class*=CcScrollableSchedule-today]",
		);
		expect(headerBar?.parentElement).toBe(root);
		expect(container.querySelector(".list")?.parentElement).toBe(root);
	});
});

describe("date formats", () => {
	it("[ISSUE-3478-ITEM-10] en: the header date follows the locale's order (month before day)", async () => {
		const { container } = render(
			<ScrollableSchedule
				wrapperClass={SCROLLER}
				loadWeekCallback={() => week("w")}
			/>,
		);
		await advance(400);
		expect(todayButton(container).textContent).toMatch(/October 14/);
	});
	it("[ISSUE-3478-ITEM-10] de: the header date, the day labels and the week line have the locale's order and forms", async () => {
		moment.locale("de");
		await act(async () => {
			await ccI18n.changeLanguage("de");
		});
		const { container } = render(
			<ScrollableSchedule
				wrapperClass={SCROLLER}
				loadWeekCallback={(o) => week("w" + o)}
			/>,
		);
		await advance(400);
		expect(todayButton(container)).toHaveTextContent(/^Mi\., 14\. Oktober$/);
		const wednesday = screen.getByRole("group", {
			name: "Mittwoch, 14. Oktober 2026",
		});
		expect(
			wednesday.querySelector("[class*=CcScrollableScheduleDay-dayNumber]"),
		).toHaveTextContent(/^14$/);
		expect(
			wednesday.querySelector("[class*=CcScrollableScheduleDay-weekday]"),
		).toHaveTextContent(/^Mi$/);
		expect(weekLabels(container)).toContain("Woche 42, 12.–18. Okt. 2026");
	});
	it("[ISSUE-3478-ITEM-10] en: the week line has the month before the days and the year once, and both months for a week that runs into the next month", async () => {
		// Wed 2026-12-02: the current week is Sun 29 Nov - Sat 5 Dec 2026
		vi.setSystemTime(new Date(2026, 11, 2, 12));
		const { container } = render(
			<ScrollableSchedule
				wrapperClass={SCROLLER}
				loadWeekCallback={(o) => week("w" + o)}
			/>,
		);
		await advance(400);
		expect(weekLabels(container)).toEqual([
			"Week 48, Nov 22 – 28, 2026",
			"Week 49, Nov 29 – Dec 5, 2026",
			"Week 50, Dec 6 – 12, 2026",
		]);
	});
	it("[ISSUE-3478-ITEM-10] the week line is one translated text, which a translation can reorder", async () => {
		const key = "standalone.schedule.week-heading";
		const text: unknown = ccI18n.getResource("en", "translation", key);
		ccI18n.addResource("en", "translation", key, "{{RANGE}} (W{{WEEK}})");
		try {
			render(
				<ScrollableSchedule
					wrapperClass={SCROLLER}
					loadWeekCallback={(o) => week("w" + o)}
				/>,
			);
			await advance(400);
			expect(
				screen
					.getAllByRole("heading", { level: 3 })
					.map((h) => plain(h.textContent)),
			).toContain("Oct 11 – 17, 2026 (W42)");
		} finally {
			ccI18n.addResource("en", "translation", key, text as string);
		}
	});
	it("[ISSUE-3478-ITEM-10] every locale has the week line, with the week's number and its dates", () => {
		const i18nDir = path.resolve(__dirname, "../../src/assets/i18n");
		const missing = fs
			.readdirSync(i18nDir, { withFileTypes: true })
			.filter((entry) => entry.isDirectory())
			.map((entry) => entry.name)
			.filter((locale) => {
				const text = (
					JSON.parse(
						fs.readFileSync(
							path.join(i18nDir, locale, "translation.json"),
							"utf8",
						),
					) as { standalone: { schedule: Record<string, unknown> } }
				).standalone.schedule["week-heading"];
				return (
					typeof text !== "string" ||
					!text.includes("{{WEEK}}") ||
					!text.includes("{{RANGE}}")
				);
			});
		expect(missing).toEqual([]);
	});
	it.each([
		// Chromium resolves uz but has no Uzbek date names: it writes those of
		// CLDR's root locale, "M10" for October
		["writes CLDR's root names, M10 for October", "root"],
		["has no Uzbek and writes English", "english"],
	] as const)(
		"[ISSUE-3478-ITEM-10] uz, in a browser that %s: the dates name their weekday and month as moment's locale does",
		async (_, browser) => {
			const RealDateTimeFormat = Intl.DateTimeFormat;
			vi.spyOn(Intl, "DateTimeFormat").mockImplementation(function (
				locales?: string | string[],
				options?: Intl.DateTimeFormatOptions,
			) {
				const real = new RealDateTimeFormat(locales, options);
				if (!String(locales).startsWith("uz")) return real;
				if (browser === "english")
					return new RealDateTimeFormat("en-US", options);
				const rootNames = (date: Date) =>
					new RealDateTimeFormat("en-US", options)
						.formatToParts(date)
						.map((part) =>
							part.type === "month"
								? `M${String(date.getMonth() + 1).padStart(2, "0")}`
								: part.value,
						)
						.join("");
				return Object.assign(Object.create(real) as Intl.DateTimeFormat, {
					resolvedOptions: () => ({ ...real.resolvedOptions(), locale: "uz" }),
					format: rootNames,
				});
			} as unknown as typeof Intl.DateTimeFormat);
			await import(/* @vite-ignore */ MOMENT_UZ);
			moment.locale("uz");
			await act(async () => {
				await ccI18n.changeLanguage("uz");
			});
			const { container } = render(
				<ScrollableSchedule
					wrapperClass={SCROLLER}
					loadWeekCallback={(o) => week("w" + o)}
				/>,
			);
			await advance(400);
			expect(todayButton(container)).toHaveTextContent(/^Чор, 14 октябр$/);
			const wednesday = screen.getByRole("group", {
				name: "Чоршанба, 14 октябр 2026",
			});
			expect(
				wednesday.querySelector("[class*=CcScrollableScheduleDay-dayNumber]"),
			).toHaveTextContent(/^14$/);
			expect(
				wednesday.querySelector("[class*=CcScrollableScheduleDay-weekday]"),
			).toHaveTextContent(/^Чор$/);
			expect(
				screen.getByRole("heading", { name: "42-hafta, 12 окт – 18 окт 2026" }),
			).toBeInTheDocument();
		},
	);
});

describe("entries with href", () => {
	it("[ISSUE-3477-ITEM-30] an entry with href is a link to it, not a button", async () => {
		const withLinks = (o: number) =>
			week(`w${o}`).map((day) =>
				day.map((entry) => ({ ...entry, href: `/entries/${entry.id}` })),
			);
		render(
			<ScrollableSchedule
				wrapperClass={SCROLLER}
				loadWeekCallback={withLinks}
			/>,
		);
		await advance(400);
		const link = screen.getByRole("link", { name: "w0-idx3" });
		expect(link).toHaveAttribute("href", "/entries/w0-3");
		expect(screen.queryByRole("button", { name: "w0-idx3" })).toBeNull();
	});
});
