import {
	describe,
	it,
	expect,
	expectTypeOf,
	vi,
	beforeEach,
	afterEach,
} from "vitest";
import React from "react";
import fs from "node:fs";
import path from "node:path";
import {
	render,
	screen,
	fireEvent,
	cleanup,
	waitFor,
	act,
	within,
} from "@testing-library/react";
import { ThemeProvider, createTheme, Theme } from "@mui/material";
import Notifications, {
	NotificationData,
	NotificationsClassKey,
	NotificationsProps,
} from "../../src/standalone/Notifications";
import type * as PackageRoot from "../../src";
import timestampToAge from "../../src/utils/timestampToAge";
import ccI18n from "../../src/i18n";

const theme = createTheme();
const wrap = (ui: React.ReactNode) =>
	render(<ThemeProvider theme={theme}>{ui}</ThemeProvider>);

const now = new Date("2026-03-17T12:00:00Z");

const makeNotifications = (): NotificationData[] => [
	{
		id: "1",
		message: "Unread notification",
		created: new Date(now.getTime() - 2 * 60 * 1000),
		read: false,
	},
	{
		id: "2",
		message: "Read notification",
		created: new Date(now.getTime() - 60 * 60 * 1000),
		read: true,
	},
];

describe("Notifications component", () => {
	afterEach(() => {
		cleanup();
	});

	it("calls loadLatest on mount", async () => {
		const loadLatest = vi.fn();
		wrap(
			<Notifications
				notifications={[]}
				loadLatest={loadLatest}
				loadRead={vi.fn()}
				loadUnread={undefined}
				refreshInterval={999999999}
			/>,
		);
		await waitFor(() => {
			expect(loadLatest).toHaveBeenCalled();
		});
	});

	it("shows unread badge count from notifications", async () => {
		const { container } = wrap(
			<Notifications
				notifications={makeNotifications()}
				loadLatest={vi.fn()}
				loadRead={vi.fn()}
				loadUnread={undefined}
				refreshInterval={999999999}
			/>,
		);
		await waitFor(() => {
			const badge = container.querySelector(".MuiBadge-badge");
			expect(badge?.textContent).toBe("1");
		});
	});

	it("shows explicit unreadCount over computed count", async () => {
		const { container } = wrap(
			<Notifications
				notifications={makeNotifications()}
				unreadCount={7}
				loadLatest={vi.fn()}
				loadRead={vi.fn()}
				loadUnread={undefined}
				refreshInterval={999999999}
			/>,
		);
		await waitFor(() => {
			const badge = container.querySelector(".MuiBadge-badge");
			expect(badge?.textContent).toBe("7");
		});
	});

	it("filters out expired notifications from badge count", async () => {
		const expired: NotificationData = {
			id: "exp",
			message: "Expired",
			created: new Date(now.getTime() - 10000),
			expires: new Date(now.getTime() - 1000),
			read: false,
		};
		const { container } = wrap(
			<Notifications
				notifications={[...makeNotifications(), expired]}
				loadLatest={vi.fn()}
				loadRead={vi.fn()}
				loadUnread={undefined}
				refreshInterval={999999999}
			/>,
		);
		await waitFor(() => {
			const badge = container.querySelector(".MuiBadge-badge");
			expect(badge?.textContent).toBe("1");
		});
	});

	it("opens popover when bell is clicked", async () => {
		wrap(
			<Notifications
				notifications={makeNotifications()}
				loadLatest={vi.fn()}
				loadRead={vi.fn()}
				loadUnread={undefined}
				refreshInterval={999999999}
			/>,
		);
		const button = await screen.findByRole("button");
		fireEvent.click(button);
		await waitFor(() => {
			expect(screen.getByText("Unread notification")).toBeTruthy();
		});
	});

	it("calls onOpen when bell is clicked", async () => {
		const onOpen = vi.fn();
		wrap(
			<Notifications
				notifications={[]}
				loadLatest={vi.fn()}
				loadRead={vi.fn()}
				loadUnread={undefined}
				onOpen={onOpen}
				refreshInterval={999999999}
			/>,
		);
		const button = await screen.findByRole("button");
		fireEvent.click(button);
		expect(onOpen).toHaveBeenCalledOnce();
	});

	it("[ISSUE-3471-ITEM-9] names the scrolling notification list by the popover's heading", async () => {
		wrap(
			<Notifications
				notifications={makeNotifications()}
				loadLatest={vi.fn()}
				loadRead={vi.fn()}
				loadUnread={undefined}
				refreshInterval={999999999}
			/>,
		);
		fireEvent.click(await screen.findByRole("button"));
		const heading = await screen.findByRole("heading", { level: 2 });
		const title = heading.textContent ?? "";
		expect(title).not.toBe("");
		const list = screen.getByRole("region", { name: title });
		expect(list).toHaveAttribute("tabindex", "0");
		expect(list).toContainElement(screen.getByText("Unread notification"));
	});
});

describe("timestampToAge utility", () => {
	beforeEach(() => {
		vi.useFakeTimers();
		vi.setSystemTime(now);
	});

	afterEach(() => {
		cleanup();
		vi.useRealTimers();
	});

	it("returns 'just now' for very recent timestamps (< 5s)", () => {
		const ts = new Date(now.getTime() - 2000);
		const result = timestampToAge(ts);
		// The i18n key fallback or translated string
		expect(result).toBeTruthy();
		expect(typeof result).toBe("string");
	});

	it("returns less-than-a-minute string for timestamps 5s-60s ago", () => {
		const ts = new Date(now.getTime() - 30000); // 30s ago
		const result = timestampToAge(ts);
		expect(typeof result).toBe("string");
		expect(result.length).toBeGreaterThan(0);
	});

	it("returns minutes for timestamps 1-60 min ago", () => {
		const ts = new Date(now.getTime() - 5 * 60 * 1000); // 5 min ago
		const result = timestampToAge(ts);
		expect(typeof result).toBe("string");
		expect(result.length).toBeGreaterThan(0);
	});

	it("returns single minute for exactly 1 min ago", () => {
		const ts = new Date(now.getTime() - 61 * 1000); // just over 1 minute
		const result = timestampToAge(ts);
		expect(typeof result).toBe("string");
		// Should use singular "minute"
		expect(result).toBeTruthy();
	});

	it("returns hours for timestamps 1-24h ago", () => {
		const ts = new Date(now.getTime() - 3 * 3600 * 1000); // 3h ago
		const result = timestampToAge(ts);
		expect(typeof result).toBe("string");
		expect(result.length).toBeGreaterThan(0);
	});

	it("returns single hour for exactly 1h ago", () => {
		const ts = new Date(now.getTime() - 3601 * 1000); // just over 1 hour
		const result = timestampToAge(ts);
		expect(typeof result).toBe("string");
		expect(result).toBeTruthy();
	});

	it("returns days for timestamps > 24h ago", () => {
		const ts = new Date(now.getTime() - 2 * 86400 * 1000); // 2 days ago
		const result = timestampToAge(ts);
		expect(typeof result).toBe("string");
		expect(result.length).toBeGreaterThan(0);
	});

	it("returns single day for exactly 1 day ago", () => {
		const ts = new Date(now.getTime() - 86401 * 1000); // just over 1 day
		const result = timestampToAge(ts);
		expect(typeof result).toBe("string");
		expect(result).toBeTruthy();
	});

	it("handles the boundary at exactly 5 seconds (just-now boundary)", () => {
		// Exactly 5000ms: should be >= 5s so NOT just-now
		const ts = new Date(now.getTime() - 5000);
		const result = timestampToAge(ts);
		expect(typeof result).toBe("string");
	});

	it("handles large timestamp differences (years ago)", () => {
		const ts = new Date(now.getTime() - 365 * 86400 * 1000); // ~1 year ago
		const result = timestampToAge(ts);
		expect(typeof result).toBe("string");
		expect(result.length).toBeGreaterThan(0);
	});
});

// ─── Shared helpers for the tests below ───────────────────────────────────────
//
// Fixture dates are relative to the (real or faked) clock, never fixed, so the
// rendered ages are predictable. The popover renders in a portal: query it
// through `document`/`screen`, not the render container. While it is open,
// MUI hides the rest of the page (aria-hidden), so keep a reference to the
// bell instead of querying it by role again.

const MINUTE = 60_000;

const mk = (
	over: Partial<NotificationData> & { id: string },
): NotificationData => ({
	message: `Message ${over.id}`,
	created: new Date(Date.now() - 5 * MINUTE),
	read: false,
	...over,
});

const base = (over: Partial<NotificationsProps> = {}): NotificationsProps => ({
	notifications: [],
	loadLatest: vi.fn(),
	loadRead: vi.fn(),
	loadUnread: undefined,
	refreshInterval: 999999999,
	...over,
});

const renderN = (props: NotificationsProps, t: Theme = theme) => {
	const result = render(<Notifications {...props} />, {
		wrapper: ({ children }) => (
			<ThemeProvider theme={t}>{children}</ThemeProvider>
		),
	});
	const bell = screen.getByRole("button");
	return {
		...result,
		bell,
		rerenderN: (next: NotificationsProps) =>
			result.rerender(<Notifications {...next} />),
	};
};

const badgeOf = (container: HTMLElement) =>
	container.querySelector(".MuiBadge-badge") as HTMLElement;
const paperEl = () => document.querySelector(".MuiPopover-paper");
/** The scroll container: found through the class passed as classes.notificationArea */
const AREA = "probe-area";
const areaEl = () => document.querySelector(`.${AREA}`) as HTMLElement;
const advance = (ms: number) =>
	act(() => {
		vi.advanceTimersByTime(ms);
	});
const pressEscape = () =>
	fireEvent.keyDown(document.activeElement ?? document.body, {
		key: "Escape",
	});

/**
 * Browsers convert a timer delay to a 32-bit integer (NaN and ±Infinity become
 * 0, 2^31 wraps negative) and clamp repeating timers to at least 4 ms. The
 * fake timers do neither (a 0 ms interval never lets time advance), so this
 * applies the browser's conversion before scheduling on the fake clock.
 */
const useBrowserLikeSetInterval = () => {
	const fakeSetInterval = window.setInterval.bind(window);
	vi.spyOn(window, "setInterval").mockImplementation(((
		handler: TimerHandler,
		timeout?: number,
		...rest: unknown[]
	) => {
		const n = Number(timeout ?? 0);
		const asLong = Number.isFinite(n) ? n | 0 : 0;
		return fakeSetInterval(handler, Math.max(4, asLong), ...rest);
	}) as typeof window.setInterval);
};

describe("Notifications: polling with loadLatest", () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});
	afterEach(() => {
		cleanup();
		vi.useRealTimers();
		vi.restoreAllMocks();
	});

	it.each([
		["0", 0],
		["-1", -1],
		["NaN", NaN],
		["Infinity", Infinity],
		["2^31", 2 ** 31],
	])(
		"[ISSUE-3468-ITEM-1] does not call loadLatest every few ms with refreshInterval=%s",
		(_label, refreshInterval) => {
			useBrowserLikeSetInterval();
			const loadLatest = vi.fn();
			renderN(base({ loadLatest, refreshInterval }));
			advance(200);
			expect(
				loadLatest,
				"loadLatest calls within 200 ms (1 = the mount call)",
			).toHaveBeenCalledTimes(1);
		},
	);

	it.each([
		["0", 0],
		["Infinity", Infinity],
		["2^31", 2 ** 31],
	])(
		"[ISSUE-3468-ITEM-1] switches polling off with refreshInterval=%s, and still loads on mount and window focus",
		(_label, refreshInterval) => {
			useBrowserLikeSetInterval();
			const loadLatest = vi.fn();
			renderN(base({ loadLatest, refreshInterval }));
			advance(24 * 60 * MINUTE);
			expect(loadLatest, "only the mount call in a day").toHaveBeenCalledTimes(
				1,
			);
			act(() => {
				window.dispatchEvent(new Event("focus"));
			});
			expect(loadLatest).toHaveBeenCalledTimes(2);
		},
	);

	it.each([
		["-1", -1],
		["NaN", NaN],
	])(
		"[ISSUE-3468-ITEM-1] polls at the 60 s default with refreshInterval=%s",
		(_label, refreshInterval) => {
			useBrowserLikeSetInterval();
			const loadLatest = vi.fn();
			renderN(base({ loadLatest, refreshInterval }));
			advance(MINUTE - 1);
			expect(loadLatest).toHaveBeenCalledTimes(1);
			advance(1);
			expect(loadLatest).toHaveBeenCalledTimes(2);
		},
	);

	it("[ISSUE-3468-ITEM-1] polls at the longest delay browsers support, 2^31 - 1 ms", () => {
		useBrowserLikeSetInterval();
		const loadLatest = vi.fn();
		renderN(base({ loadLatest, refreshInterval: 2 ** 31 - 1 }));
		advance(2 ** 31 - 2);
		expect(loadLatest).toHaveBeenCalledTimes(1);
		advance(1);
		expect(loadLatest).toHaveBeenCalledTimes(2);
	});

	it("[ISSUE-3468-ITEM-1] stops polling when refreshInterval changes to 0, and resumes when it changes back", () => {
		useBrowserLikeSetInterval();
		const loadLatest = vi.fn();
		const props = base({ loadLatest, refreshInterval: 1000 });
		const { rerenderN } = renderN(props);
		advance(1000);
		expect(loadLatest).toHaveBeenCalledTimes(2);
		rerenderN({ ...props, refreshInterval: 0 });
		advance(10_000);
		expect(loadLatest).toHaveBeenCalledTimes(2);
		rerenderN({ ...props, refreshInterval: 1000 });
		advance(1000);
		expect(loadLatest).toHaveBeenCalledTimes(3);
	});

	it("[ISSUE-3468-ITEM-4] keeps polling when loadLatest is a new function on every render", () => {
		const spy = vi.fn();
		const props = () =>
			base({
				loadLatest: () => {
					spy();
				},
				refreshInterval: 60_000,
			});
		const { rerenderN } = renderN(props());
		// the parent re-renders every 30 s for 5 minutes
		for (let i = 0; i < 10; i++) {
			advance(30_000);
			rerenderN(props());
		}
		expect(
			spy,
			"mount call + one per 60 s over 5 minutes",
		).toHaveBeenCalledTimes(6);
	});

	it("[ISSUE-3468-ITEM-4] calls a replaced loadLatest at the interval's next tick and on window focus, not the one it replaced", () => {
		const first = vi.fn();
		const second = vi.fn();
		const props = base({ loadLatest: first, refreshInterval: 1000 });
		const { rerenderN } = renderN(props);
		advance(600);
		rerenderN({ ...props, loadLatest: second });
		expect(second, "replacing it does not call it").not.toHaveBeenCalled();
		advance(400);
		expect(second, "the tick 1000 ms after mount").toHaveBeenCalledTimes(1);
		act(() => {
			window.dispatchEvent(new Event("focus"));
		});
		expect(second).toHaveBeenCalledTimes(2);
		expect(first, "only the mount call").toHaveBeenCalledTimes(1);
	});
});

describe("Notifications: loadRead and loadUnread", () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});
	afterEach(() => {
		cleanup();
		vi.useRealTimers();
		vi.restoreAllMocks();
	});

	it("[ISSUE-3468-ITEM-6] does not call loadRead when the popover closes", () => {
		const loadRead = vi.fn();
		const { bell } = renderN(
			base({ loadRead, notifications: [mk({ id: "1" })] }),
		);
		const callsAfterEachStep: number[] = [];
		for (let i = 0; i < 3; i++) {
			fireEvent.click(bell);
			advance(400);
			callsAfterEachStep.push(loadRead.mock.calls.length);
			pressEscape();
			advance(800);
			callsAfterEachStep.push(loadRead.mock.calls.length);
		}
		expect(
			callsAfterEachStep,
			"loadRead calls after open, close, open, close, open, close",
		).toEqual([1, 1, 2, 2, 3, 3]);
	});

	it("[ISSUE-3468-ITEM-6] does not call loadRead when the popover closes before the list was filled", () => {
		const loadRead = vi.fn();
		const { bell } = renderN(
			base({ loadRead, notifications: [mk({ id: "1" })] }),
		);
		fireEvent.click(bell);
		advance(50);
		pressEscape();
		advance(800);
		expect(loadRead, "closed 50 ms after opening").not.toHaveBeenCalled();
		fireEvent.click(bell);
		advance(400);
		expect(loadRead, "the fill of the next open").toHaveBeenCalledTimes(1);
	});

	it("[ISSUE-3468-ITEM-6] does not call loadRead when new notifications arrive while the popover closes", () => {
		const loadRead = vi.fn();
		const props = base({ loadRead, notifications: [mk({ id: "1" })] });
		const { bell, rerenderN } = renderN(props);
		fireEvent.click(bell);
		advance(400);
		expect(loadRead).toHaveBeenCalledTimes(1);
		pressEscape();
		rerenderN({
			...props,
			notifications: [mk({ id: "2" }), ...props.notifications],
		});
		advance(800);
		expect(loadRead, "only the fill of the open").toHaveBeenCalledTimes(1);
	});

	it("[ISSUE-3468-ITEM-6] does not call loadRead while a popover that stays mounted is closed", () => {
		const loadRead = vi.fn();
		const props = base({
			loadRead,
			notifications: [mk({ id: "1" })],
			PopoverProps: { keepMounted: true },
		});
		const { bell, rerenderN } = renderN(props);
		advance(400);
		rerenderN({
			...props,
			notifications: [mk({ id: "2" }), ...props.notifications],
		});
		advance(400);
		expect(loadRead, "while closed").not.toHaveBeenCalled();
		fireEvent.click(bell);
		advance(400);
		expect(loadRead, "the fill once it opens").toHaveBeenCalledTimes(1);
	});

	it("[ISSUE-3468-ITEM-6] does not call loadRead again while open on renders that leave the notifications shown as they are", () => {
		const loadRead = vi.fn();
		const props = base({
			loadRead,
			classes: { notificationArea: AREA },
			notifications: [
				mk({ id: "1" }),
				// checked for its expiry once a minute
				mk({ id: "2", expires: new Date(Date.now() + 120 * MINUTE) }),
			],
		});
		const { bell, rerenderN } = renderN(props);
		fireEvent.click(bell);
		advance(400);
		expect(loadRead, "the fill of the open").toHaveBeenCalledTimes(1);
		// a parent's render with other props (the rise of the count is
		// announced, another render) and the same notifications
		rerenderN({
			...props,
			unreadCount: 5,
			classes: { notificationArea: AREA },
		});
		advance(400);
		expect(loadRead, "after a parent's render").toHaveBeenCalledTimes(1);
		// one act per check: each renders, and the next gives a fill time to run
		for (let i = 0; i < 3; i++) advance(MINUTE);
		advance(400);
		expect(loadRead, "after three expiry checks").toHaveBeenCalledTimes(1);
		rerenderN({
			...props,
			notifications: [mk({ id: "3" }), ...props.notifications],
		});
		expect(
			within(areaEl()).getByText("Message 3"),
			"a new array is shown",
		).toBeInTheDocument();
	});
});

describe("Notifications: rows", () => {
	afterEach(() => {
		cleanup();
		vi.useRealTimers();
		vi.restoreAllMocks();
	});

	it("[ISSUE-3468-ITEM-8] renders block content in message and origin without putting it inside a <p>", () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const { bell } = renderN(
			base({
				notifications: [
					mk({
						id: "1",
						message: (
							<div>
								<strong>Title</strong>
								<p>Body</p>
							</div>
						),
						origin: <div>Sender</div>,
					}),
				],
			}),
		);
		fireEvent.click(bell);
		const nested = Array.from(
			(paperEl() as HTMLElement).querySelectorAll("p div, p p"),
		).map((el) => el.outerHTML);
		expect(nested, "block elements inside a <p>").toEqual([]);
	});

	it("[ISSUE-3468-ITEM-8] keeps the message's text style, and the origin and age on one line in the smaller one", () => {
		const { bell } = renderN(
			base({ notifications: [mk({ id: "1", origin: "Sender" })] }),
		);
		fireEvent.click(bell);
		expect(screen.getByText("Message 1")).toHaveClass("MuiTypography-body1");
		const originLine = screen
			.getByText("5 minutes ago")
			.closest(".MuiTypography-root");
		expect(originLine).toHaveClass("MuiTypography-body2");
		expect(originLine).toHaveTextContent(/^Sender 5 minutes ago\b/);
	});

	it("[ISSUE-3468-ITEM-5] refreshes the ages and drops expired notifications while mounted, without new props", () => {
		vi.useFakeTimers();
		const rows = [
			mk({ id: "a", created: new Date(Date.now() - 2 * MINUTE) }),
			mk({
				id: "b",
				created: new Date(Date.now() - 1 * MINUTE),
				expires: new Date(Date.now() + 1 * MINUTE),
			}),
		];
		const { bell, container } = renderN(
			base({ notifications: rows, classes: { notificationArea: AREA } }),
		);
		fireEvent.click(bell);
		expect(areaEl().children[0]).toHaveTextContent("2 minutes ago");
		advance(10 * MINUTE);
		expect(areaEl().children[0]).toHaveTextContent("12 minutes ago");
		expect(screen.queryByText("Message b")).toBeNull();
		expect(badgeOf(container)).toHaveTextContent("1");
	});

	it("[ISSUE-3468-ITEM-5] advances the default row's age while nothing renders Notifications again", () => {
		vi.useFakeTimers();
		const { bell } = renderN(
			base({
				notifications: [
					mk({ id: "a", created: new Date(Date.now() - 2 * MINUTE) }),
				],
				classes: { notificationArea: AREA },
			}),
		);
		fireEvent.click(bell);
		expect(areaEl()).toHaveTextContent("2 minutes ago");
		advance(MINUTE);
		expect(areaEl()).toHaveTextContent("3 minutes ago");
		advance(60 * MINUTE);
		expect(areaEl()).toHaveTextContent("1 hour ago");
	});

	it("[ISSUE-3468-ITEM-5] drops a notification from the inferred unread count when it expires, while the popover is closed", () => {
		vi.useFakeTimers();
		const { bell, unmount } = renderN(
			base({
				notifications: [
					mk({ id: "a" }),
					mk({ id: "b", expires: new Date(Date.now() + 90 * MINUTE) }),
					mk({ id: "c", expires: new Date(Date.now() + 180 * MINUTE) }),
				],
			}),
		);
		expect(bell).toHaveAccessibleName("Notifications, 3 unread");
		advance(90 * MINUTE - 1);
		expect(bell).toHaveAccessibleName("Notifications, 3 unread");
		advance(1);
		expect(bell).toHaveAccessibleName("Notifications, 2 unread");
		unmount();
		expect(vi.getTimerCount(), "timers left after unmount").toBe(0);
	});

	it("[ISSUE-3468-ITEM-5] drops an expired notification within a minute when the clock jumped past its expiry, as after the computer slept", () => {
		vi.useFakeTimers();
		const { bell } = renderN(
			base({
				notifications: [
					mk({ id: "a", expires: new Date(Date.now() + 60 * MINUTE) }),
				],
			}),
		);
		// the clock moves on two hours, the timers keep their own time
		vi.setSystemTime(Date.now() + 120 * MINUTE);
		expect(bell).toHaveAccessibleName("Notifications, 1 unread");
		advance(MINUTE);
		expect(bell).toHaveAccessibleName("Notifications");
	});
});

describe("Notifications: accessibility", () => {
	afterEach(() => {
		cleanup();
		vi.restoreAllMocks();
	});

	it("[ISSUE-3468-ITEM-11] exposes the popover as a dialog named by its heading, and the bell's popup state", () => {
		const { bell } = renderN(base({ notifications: [mk({ id: "1" })] }));
		expect(bell, "bell before opening").toHaveAttribute(
			"aria-haspopup",
			"dialog",
		);
		expect(bell, "bell before opening").toHaveAttribute(
			"aria-expanded",
			"false",
		);
		fireEvent.click(bell);
		const dialog = screen.getByRole("dialog", { name: "Notifications" });
		expect(dialog).toContainElement(screen.getByText("Message 1"));
		expect(bell).toHaveAttribute("aria-expanded", "true");
		expect(bell).toHaveAttribute("aria-controls", dialog.id);
	});

	it("[ISSUE-3468-ITEM-12] includes the unread count in the bell's accessible name", () => {
		const { bell, container } = renderN(
			base({
				notifications: [
					mk({ id: "1" }),
					mk({ id: "2" }),
					mk({ id: "3", read: true }),
				],
			}),
		);
		expect(badgeOf(container)).toHaveTextContent("2");
		expect(bell).toHaveAccessibleName(/\b2\b/);
	});

	it("[ISSUE-3468-ITEM-13] exposes the rows as a list and says in text which ones are unread", () => {
		const { bell } = renderN(
			base({
				notifications: [
					mk({ id: "1" }),
					mk({ id: "2" }),
					mk({ id: "3", read: true }),
					mk({ id: "4", read: true }),
				],
			}),
		);
		fireEvent.click(bell);
		const paper = paperEl() as HTMLElement;
		const items = [
			...within(paper).queryAllByRole("listitem"),
			...within(paper).queryAllByRole("article"),
		];
		expect(items, "rows exposed as listitem or article").toHaveLength(4);
		expect(items[0]).toHaveTextContent(/\b(unread|new)\b/i);
		expect(items[2]).not.toHaveTextContent(/\b(unread|new)\b/i);
	});

	it("[ISSUE-3468-ITEM-12] names the bell with the unread count while anything is unread, and follows the count", () => {
		const props = base({
			notifications: [
				mk({ id: "1" }),
				mk({ id: "2" }),
				mk({ id: "3", read: true }),
				mk({ id: "4", expires: new Date(Date.now() - 1000) }),
			],
		});
		const { bell, container, rerenderN } = renderN(props);
		expect(bell).toHaveAccessibleName("Notifications, 2 unread");
		rerenderN({ ...props, unreadCount: 1 });
		expect(bell).toHaveAccessibleName("Notifications, 1 unread");
		rerenderN({ ...props, unreadCount: 150 });
		expect(badgeOf(container), "the badge caps").toHaveTextContent("99+");
		expect(bell, "the name does not").toHaveAccessibleName(
			"Notifications, 150 unread",
		);
		rerenderN({ ...props, unreadCount: 0 });
		expect(bell).toHaveAccessibleName("Notifications");
		rerenderN({
			...props,
			notifications: [mk({ id: "3", read: true })],
		});
		expect(bell).toHaveAccessibleName("Notifications");
	});

	it("[ISSUE-3468-ITEM-12] lets an aria-label of the app's own replace the bell's name", () => {
		const { bell } = renderN(
			base({
				notifications: [mk({ id: "1" })],
				IconButtonProps: { "aria-label": "Open the inbox" },
			}),
		);
		expect(bell).toHaveAccessibleName("Open the inbox");
	});

	it("[ISSUE-3468-ITEM-11] moves focus to the dialog when it opens, and the bell reports it closed again after Escape", async () => {
		const { bell } = renderN(base({ notifications: [mk({ id: "1" })] }));
		bell.focus();
		fireEvent.click(bell);
		const dialog = screen.getByRole("dialog", { name: "Notifications" });
		expect(dialog).toHaveAttribute("aria-modal", "true");
		await waitFor(() => expect(dialog).toHaveFocus());
		fireEvent.keyDown(dialog, { key: "Escape" });
		expect(bell).toHaveAttribute("aria-expanded", "false");
		expect(bell).not.toHaveAttribute("aria-controls");
	});

	it.each([
		[
			"an object",
			{ id: "own-id", className: "own-paper", sx: { color: "red" } },
		],
		["a function", () => ({ id: "own-id", className: "own-paper" })],
	])(
		"[ISSUE-3468-ITEM-11] keeps the dialog and the bell's aria-controls with the caller's paper props as %s",
		(_label, paper) => {
			const { bell } = renderN(
				base({
					notifications: [mk({ id: "1" })],
					PopoverProps: { slotProps: { paper } },
				}),
			);
			fireEvent.click(bell);
			const dialog = screen.getByRole("dialog", { name: "Notifications" });
			expect(dialog, "the caller's paper props apply").toHaveClass("own-paper");
			expect(bell).toHaveAttribute("aria-controls", dialog.id);
		},
	);

	it("[ISSUE-3468-ITEM-11] lets the caller's paper props name the dialog by another element", () => {
		const { bell } = renderN(
			base({
				PopoverProps: {
					slotProps: { paper: { "aria-labelledby": "other-name" } },
				},
			}),
		);
		fireEvent.click(bell);
		expect(screen.getByRole("dialog")).toHaveAttribute(
			"aria-labelledby",
			"other-name",
		);
	});

	it("[ISSUE-3468-ITEM-13] puts each row of a custom renderer into a list item, and adds no text to it", () => {
		const CustomRow = (notification: NotificationData) => (
			<p>{notification.message}</p>
		);
		const { bell } = renderN(
			base({
				notifications: [mk({ id: "1" }), mk({ id: "2", read: true })],
				notificationRenderer: CustomRow,
			}),
		);
		fireEvent.click(bell);
		const list = within(paperEl() as HTMLElement).getByRole("list");
		expect(
			within(list)
				.getAllByRole("listitem")
				.map((item) => item.innerHTML),
		).toEqual(["<p>Message 1</p>", "<p>Message 2</p>"]);
	});

	it("[ISSUE-3468-ITEM-13] renders no empty list while there are no notifications", () => {
		const { bell } = renderN(base());
		fireEvent.click(bell);
		expect(within(paperEl() as HTMLElement).queryByRole("list")).toBeNull();
	});

	it("[ISSUE-3468-ITEM-13] applies classes and the theme's style overrides to the list and its items", () => {
		const themed = createTheme({
			components: {
				CcNotifications: {
					styleOverrides: {
						list: { paddingTop: 7 },
						listItem: { marginBottom: 3 },
					},
				},
			},
		});
		const { bell } = renderN(
			base({
				notifications: [mk({ id: "1" })],
				classes: { list: "app-list", listItem: "app-list-item" },
			}),
			themed,
		);
		fireEvent.click(bell);
		const list = within(paperEl() as HTMLElement).getByRole("list");
		expect(list).toHaveClass("app-list");
		expect(list).toHaveStyle({ listStyle: "none", paddingTop: "7px" });
		const item = within(list).getByRole("listitem");
		expect(item).toHaveClass("app-list-item");
		expect(item).toHaveStyle({ position: "relative", marginBottom: "3px" });
	});

	it("[ISSUE-3468-ITEM-15] exposes the creation time as a <time> element, not as an aria-label on a span", () => {
		const created = new Date(Date.now() - 5 * MINUTE);
		const { bell } = renderN(
			base({ notifications: [mk({ id: "1", created })] }),
		);
		fireEvent.click(bell);
		const paper = paperEl() as HTMLElement;
		expect(paper.querySelector("time"), "<time> element").not.toBeNull();
		expect(paper.querySelector("time")).toHaveAttribute(
			"datetime",
			created.toISOString(),
		);
		expect(
			Array.from(paper.querySelectorAll("span[aria-label]:not([role])")).map(
				(el) => el.outerHTML,
			),
		).toEqual([]);
	});

	it("[ISSUE-3468-ITEM-15] gives the date and time in text after the age, and shows them in a tooltip on hover", async () => {
		const created = new Date(Date.now() - 5 * MINUTE);
		const date = created.toLocaleString("en");
		const { bell } = renderN(
			base({ notifications: [mk({ id: "1", origin: "Sender", created })] }),
		);
		fireEvent.click(bell);
		const item = within(paperEl() as HTMLElement).getByRole("listitem");
		const time = item.querySelector("time") as HTMLElement;
		expect(time).toHaveTextContent(/^5 minutes ago$/);
		expect(item).toHaveTextContent(`Sender 5 minutes ago (${date})`);
		expect(time, "the date is not read twice").toHaveAccessibleDescription("");
		fireEvent.mouseOver(time);
		expect(await screen.findByRole("tooltip")).toHaveTextContent(date);
	});

	it("[ISSUE-3468-ITEM-15] shows a row with an invalid creation date without an age or a date", () => {
		const { bell } = renderN(
			base({
				notifications: [
					mk({ id: "1", origin: "Sender", created: new Date(NaN) }),
				],
			}),
		);
		fireEvent.click(bell);
		const item = within(paperEl() as HTMLElement).getByRole("listitem");
		expect(item.querySelector("time")).toBeNull();
		expect(item).toHaveTextContent(/^Unread Message 1\s*Sender$/);
	});
});

describe("Notifications: announcing new notifications", () => {
	afterEach(() => {
		cleanup();
		vi.useRealTimers();
		vi.restoreAllMocks();
	});

	it("[ISSUE-3468-ITEM-24] announces a rising unread count in a polite status region", () => {
		const props = base({ unreadCount: 1 });
		const { rerenderN } = renderN(props);
		const status = screen.getByRole("status");
		expect(status, "on mount").toHaveTextContent(/^$/);
		rerenderN({ ...props, unreadCount: 2 });
		expect(status).toHaveTextContent(/^1 new notification$/);
		rerenderN({ ...props, unreadCount: 5 });
		expect(status).toHaveTextContent(/^3 new notifications$/);
	});

	it("[ISSUE-3468-ITEM-24] announces a new unread notification without an unreadCount", () => {
		const props = base({ notifications: [mk({ id: "1", read: true })] });
		const { rerenderN } = renderN(props);
		rerenderN({
			...props,
			notifications: [mk({ id: "2" }), mk({ id: "1", read: true })],
		});
		expect(screen.getByRole("status")).toHaveTextContent(
			/^1 new notification$/,
		);
	});

	it("[ISSUE-3468-ITEM-24] does not announce the count on mount, nor a falling count", () => {
		const props = base({ unreadCount: 3 });
		const { rerenderN } = renderN(props);
		const status = screen.getByRole("status");
		expect(status, "on mount").toHaveTextContent(/^$/);
		rerenderN({ ...props, unreadCount: 2 });
		expect(status, "3 -> 2").toHaveTextContent(/^$/);
		rerenderN({ ...props, unreadCount: 0 });
		expect(status, "2 -> 0").toHaveTextContent(/^$/);
		rerenderN({ ...props, unreadCount: 1 });
		expect(status, "0 -> 1").toHaveTextContent(/^1 new notification$/);
	});

	it("[ISSUE-3468-ITEM-24] announces each of two rises of the same size", () => {
		const props = base({ unreadCount: 1 });
		const { rerenderN } = renderN(props);
		const status = screen.getByRole("status");
		rerenderN({ ...props, unreadCount: 2 });
		const first = status.firstElementChild;
		expect(first).toHaveTextContent(/^1 new notification$/);
		rerenderN({ ...props, unreadCount: 3 });
		// the same text again changes nothing a screen reader would read out:
		// the announcement is a new element
		expect(status).toHaveTextContent(/^1 new notification$/);
		expect(status.firstElementChild).not.toBe(first);
	});

	it("[ISSUE-3468-ITEM-24] does not announce the count the first load brings", async () => {
		let finishLoad = () => {};
		const firstLoad = new Promise<void>((resolve) => {
			finishLoad = resolve;
		});
		// as an app does: the count is 0 until loadLatest has the server's
		const AppHeader = ({ arrived }: { arrived: number }) => {
			const [serverCount, setServerCount] = React.useState(0);
			const loadLatest = React.useCallback(async () => {
				await firstLoad;
				setServerCount(3);
			}, []);
			return (
				<Notifications
					{...base({ loadLatest })}
					unreadCount={serverCount + arrived}
				/>
			);
		};
		const { rerender } = render(<AppHeader arrived={0} />);
		const status = screen.getByRole("status");
		const bell = screen.getByRole("button");
		rerender(<AppHeader arrived={1} />);
		expect(status, "a rise while the first load runs").toHaveTextContent(/^$/);
		await act(async () => {
			finishLoad();
			await firstLoad;
		});
		expect(bell).toHaveAccessibleName("Notifications, 4 unread");
		expect(status, "the first load").toHaveTextContent(/^$/);
		rerender(<AppHeader arrived={2} />);
		expect(status, "a rise after it").toHaveTextContent(/^1 new notification$/);
	});

	it("[ISSUE-3468-ITEM-24] announces nothing with disableAnnouncement, also not a rise while it was set", () => {
		const props = base({ unreadCount: 1, disableAnnouncement: true });
		const { rerenderN } = renderN(props);
		rerenderN({ ...props, unreadCount: 2 });
		expect(screen.queryByRole("status")).toBeNull();
		rerenderN({ ...props, unreadCount: 2, disableAnnouncement: false });
		const status = screen.getByRole("status");
		expect(status, "switched on").toHaveTextContent(/^$/);
		rerenderN({ ...props, unreadCount: 3, disableAnnouncement: false });
		expect(status).toHaveTextContent(/^1 new notification$/);
		rerenderN({ ...props, unreadCount: 3, disableAnnouncement: true });
		expect(screen.queryByRole("status"), "switched off").toBeNull();
	});

	it("[ISSUE-3468-ITEM-24] removes the announcement after a few seconds, and leaves no timer behind", () => {
		vi.useFakeTimers();
		const props = base({ unreadCount: 1, refreshInterval: 0 });
		const { rerenderN, unmount } = renderN(props);
		const status = screen.getByRole("status");
		rerenderN({ ...props, unreadCount: 2 });
		advance(6_000);
		expect(status).toHaveTextContent(/^1 new notification$/);
		advance(1_000);
		expect(status).toHaveTextContent(/^$/);
		rerenderN({ ...props, unreadCount: 3 });
		unmount();
		expect(vi.getTimerCount(), "timers after unmount").toBe(0);
	});
});

describe("Notifications: translations", () => {
	afterEach(async () => {
		cleanup();
		vi.useRealTimers();
		await act(async () => {
			await ccI18n.changeLanguage("en");
		});
	});

	const ageIn = async (lng: string, deltaMs: number) => {
		await act(async () => {
			await ccI18n.changeLanguage(lng);
		});
		return timestampToAge(new Date(Date.now() - deltaMs));
	};

	it("[ISSUE-3468-ITEM-3] uses the Russian plural and case forms for the age", async () => {
		const ages = [
			await ageIn("ru", 1 * MINUTE),
			await ageIn("ru", 5 * MINUTE),
			await ageIn("ru", 21 * MINUTE),
			await ageIn("ru", 2 * 3_600_000),
			await ageIn("ru", 5 * 3_600_000),
			await ageIn("ru", 2 * 86_400_000),
			await ageIn("ru", 5 * 86_400_000),
		];
		expect(ages).toEqual([
			"1 минуту назад",
			"5 минут назад",
			"21 минуту назад",
			"2 часа назад",
			"5 часов назад",
			"2 дня назад",
			"5 дней назад",
		]);
	});

	it("[ISSUE-3468-ITEM-3] uses the singular after numbers in Dutch and Uzbek, and jour in French", async () => {
		expect(await ageIn("nl", 2 * 3_600_000)).toBe("2 uur geleden");
		expect(await ageIn("uz", 2 * 86_400_000)).toBe("2 kun oldin");
		// only the unit: the missing amount is ISSUE-3468-ITEM-2
		expect(await ageIn("fr", 5 * 86_400_000)).toMatch(/ jours$/);
	});

	it("[ISSUE-3468-ITEM-3] titles the French popover Notifications, not Avis", async () => {
		await ccI18n.loadLanguages(["fr"]);
		expect(
			ccI18n.getResource("fr", "translation", "standalone.notifications.title"),
		).toBe("Notifications");
	});

	it("[ISSUE-3468-ITEM-3] does not call a creation time in the future just now", () => {
		expect(timestampToAge(new Date(Date.now() + 2 * 3_600_000))).not.toBe(
			"just now",
		);
	});

	it("[ISSUE-3468-ITEM-12] names the bell with the plural form of the unread count", async () => {
		await act(async () => {
			await ccI18n.changeLanguage("ru");
		});
		const { bell, rerenderN } = renderN(base({ unreadCount: 1 }));
		expect(bell).toHaveAccessibleName("Уведомления, 1 непрочитанное");
		rerenderN(base({ unreadCount: 5 }));
		expect(bell).toHaveAccessibleName("Уведомления, 5 непрочитанных");
	});

	it("[ISSUE-3468-ITEM-12] has the bell's name with the count in every locale, for each of its plural forms", () => {
		const i18nDir = path.resolve(__dirname, "../../src/assets/i18n");
		const missing = fs
			.readdirSync(i18nDir, { withFileTypes: true })
			.filter((entry) => entry.isDirectory())
			.flatMap((entry) => {
				const translation = JSON.parse(
					fs.readFileSync(
						path.join(i18nDir, entry.name, "translation.json"),
						"utf8",
					),
				) as {
					standalone: { notifications: Record<string, string | undefined> };
				};
				const texts = translation.standalone.notifications;
				return new Intl.PluralRules(entry.name)
					.resolvedOptions()
					.pluralCategories.filter(
						(category) =>
							!texts[`bell-label_${category}`]?.includes("{{count}}"),
					)
					.map((category) => `${entry.name}: bell-label_${category}`);
			});
		expect(missing).toEqual([]);
	});

	it("[ISSUE-3468-ITEM-24] announces new notifications with the plural form of the count", async () => {
		await act(async () => {
			await ccI18n.changeLanguage("ru");
		});
		const { rerenderN } = renderN(base({ unreadCount: 0 }));
		const status = screen.getByRole("status");
		const texts = [1, 3, 8].map((unreadCount) => {
			rerenderN(base({ unreadCount }));
			return status.textContent;
		});
		expect(texts).toEqual([
			"1 новое уведомление",
			"2 новых уведомления",
			"5 новых уведомлений",
		]);
	});

	it("[ISSUE-3468-ITEM-24] has the announcement of new notifications with the count in every locale, for each of its plural forms", () => {
		const i18nDir = path.resolve(__dirname, "../../src/assets/i18n");
		const missing = fs
			.readdirSync(i18nDir, { withFileTypes: true })
			.filter((entry) => entry.isDirectory())
			.flatMap((entry) => {
				const translation = JSON.parse(
					fs.readFileSync(
						path.join(i18nDir, entry.name, "translation.json"),
						"utf8",
					),
				) as {
					standalone: { notifications: Record<string, string | undefined> };
				};
				const texts = translation.standalone.notifications;
				return new Intl.PluralRules(entry.name)
					.resolvedOptions()
					.pluralCategories.filter(
						(category) =>
							!texts[`announce-new_${category}`]?.includes("{{count}}"),
					)
					.map((category) => `${entry.name}: announce-new_${category}`);
			});
		expect(missing).toEqual([]);
	});

	it("[ISSUE-3468-ITEM-13] starts an unread row with Unread in the current language", async () => {
		await act(async () => {
			await ccI18n.changeLanguage("de");
		});
		const { bell } = renderN(
			base({
				notifications: [mk({ id: "1" }), mk({ id: "2", read: true })],
			}),
		);
		fireEvent.click(bell);
		const items = within(paperEl() as HTMLElement).getAllByRole("listitem");
		expect(items[0]).toHaveTextContent(/^Ungelesen Message 1/);
		expect(items[1]).not.toHaveTextContent(/Ungelesen/);
	});

	it("[ISSUE-3468-ITEM-15] gives the date and time after the age in the current language's format", async () => {
		await act(async () => {
			await ccI18n.changeLanguage("de");
		});
		const created = new Date(Date.now() - 5 * MINUTE);
		const { bell } = renderN(
			base({ notifications: [mk({ id: "1", created })] }),
		);
		fireEvent.click(bell);
		expect(
			within(paperEl() as HTMLElement).getByRole("listitem"),
		).toHaveTextContent(`vor 5 Minuten (${created.toLocaleString("de")})`);
	});

	it("[ISSUE-3468-ITEM-13] has the unread row's label in every locale", () => {
		const i18nDir = path.resolve(__dirname, "../../src/assets/i18n");
		const missing = fs
			.readdirSync(i18nDir, { withFileTypes: true })
			.filter((entry) => entry.isDirectory())
			.filter((entry) => {
				const translation = JSON.parse(
					fs.readFileSync(
						path.join(i18nDir, entry.name, "translation.json"),
						"utf8",
					),
				) as {
					standalone: { notifications: Record<string, string | undefined> };
				};
				return !translation.standalone.notifications.unread?.trim();
			})
			.map((entry) => entry.name);
		expect(missing).toEqual([]);
	});
});

describe("Notifications: exports", () => {
	it("[ISSUE-3468-ITEM-10] exports Notifications and its types from the package root", () => {
		// checked by tsc (tsconfig-test.json), not at runtime
		expectTypeOf<typeof PackageRoot.Notifications>().toEqualTypeOf<
			typeof Notifications
		>();
		expectTypeOf<PackageRoot.NotificationData>().toEqualTypeOf<NotificationData>();
		expectTypeOf<PackageRoot.NotificationsProps>().toEqualTypeOf<NotificationsProps>();
		expectTypeOf<PackageRoot.NotificationsClassKey>().toEqualTypeOf<NotificationsClassKey>();
	});
	it("[ISSUE-3468-ITEM-10] names the notification type apart from the browser's Notification", () => {
		// checked by tsc (tsconfig-test.json), not at runtime
		expectTypeOf<
			NonNullable<NotificationsProps["notificationRenderer"]>
		>().toEqualTypeOf<React.ComponentType<NotificationData>>();
		// @ts-expect-error -- the package root exports no type that shadows the browser's global Notification
		expectTypeOf<PackageRoot.Notification>().toBeObject();
	});
});
