import {
	afterEach,
	beforeAll,
	describe,
	expect,
	expectTypeOf,
	it,
	vi,
} from "vitest";
import React from "react";
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	within,
} from "@testing-library/react";
import { createTheme, Theme, ThemeProvider } from "@mui/material";
import { createMemoryHistory, MemoryHistory } from "history";
import SignalPortlet, {
	SignalPortletClassKey,
	SignalPortletProps,
} from "../../src/standalone/SignalPortlet";
import SignalPortletItem, {
	SignalPortletItemClassKey,
	SignalPortletItemProps,
} from "../../src/standalone/SignalPortlet/SignalPortletItem";
import type * as PackageRoot from "../../src";
import HistoryRouter from "../../src/standalone/Routes/HistoryRouter";
import ccI18n, { langs } from "../../src/i18n";
import timestampToAge from "../../src/utils/timestampToAge";
import {
	configureErrorReporting,
	getErrorReportingConfig,
} from "../../src/framework/ErrorReporting";

// The component-level tests. SignalPortlet.test.ts next to this file mocks the
// i18n module for the timestampToAge helper, so the component, which needs the
// real translations, is tested here.

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const theme = createTheme();

const renderP = (
	props: SignalPortletProps,
	opts: { history?: MemoryHistory; theme?: Theme } = {},
) => {
	const history = opts.history ?? createMemoryHistory();
	const t = opts.theme ?? theme;
	const Wrapper = ({ children }: { children: React.ReactNode }) => (
		<ThemeProvider theme={t}>
			<HistoryRouter history={history}>{children}</HistoryRouter>
		</ThemeProvider>
	);
	const result = render(<SignalPortlet {...props} />, { wrapper: Wrapper });
	return {
		...result,
		history,
		rerenderP: (next: SignalPortletProps) =>
			result.rerender(<SignalPortlet {...next} />),
	};
};

/** The count avatars, in item order */
const avatars = (container: HTMLElement) =>
	Array.from(container.querySelectorAll<HTMLElement>(".MuiAvatar-root"));

const ageLabel = () => screen.queryByText(/^Last refresh: /);

// named "Refresh" and the card's title
const refreshButton = () =>
	screen.queryByRole("button", { name: /^Refresh\b/ });

/** A pending promise and the functions that settle it */
const deferred = () => {
	let resolve: () => void = () => {};
	let reject: (error: unknown) => void = () => {};
	const promise = new Promise<void>((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
};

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

describe("SignalPortlet: content", () => {
	it("[ISSUE-3469-ITEM-1] does not show a count above 999 as 999", () => {
		const { container } = renderP({
			title: "T",
			items: [
				{ count: 999, text: "exactly" },
				{ count: 1500, text: "more" },
			],
		});
		const [exactly, more] = avatars(container).map((a) => a.textContent);
		expect(exactly).toBe("999");
		// e.g. "999+", with the full number for assistive technology
		expect(more, "1500 reads exactly like 999").not.toBe(exactly);
	});

	it('[ISSUE-3469-ITEM-1] shows a count above 999 as "999+" and names the row with the full number', () => {
		const { container, rerenderP } = renderP({
			title: "T",
			items: [
				{ count: 1000, text: "Records", link: "/records" },
				{ count: 1500, text: "Devices" },
			],
		});
		const [linked, plain] = avatars(container);
		// the visible "999+" is hidden from assistive technology, which gets
		// the full number instead
		for (const [avatar, full] of [
			[linked, "1000"],
			[plain, "1500"],
		] as const) {
			const capped = within(avatar).getByText("999+");
			expect(capped).toHaveAttribute("aria-hidden", "true");
			expect(within(avatar).getByText(full)).not.toHaveAttribute("aria-hidden");
		}
		expect(
			screen.getByRole("link", { name: "1000 Records" }),
		).toBeInTheDocument();

		// a count that drops to 999 or below shows as it is again
		rerenderP({
			title: "T",
			items: [
				{ count: 999, text: "Records", link: "/records" },
				{ count: 12, text: "Devices" },
			],
		});
		expect(avatars(container).map((a) => a.textContent)).toEqual(["999", "12"]);
		expect(
			screen.getByRole("link", { name: "999 Records" }),
		).toBeInTheDocument();
		expect(screen.queryByText("999+")).toBeNull();
	});

	it("[ISSUE-3469-ITEM-1] applies an item's classes.countCapped and countFull", () => {
		renderP({
			title: "T",
			items: [
				{
					count: 1500,
					text: "Devices",
					classes: { countCapped: "capped", countFull: "full" },
				},
			],
		});
		expect(screen.getByText("999+")).toHaveClass("capped");
		expect(screen.getByText("1500")).toHaveClass("full");
	});

	it("[ISSUE-3469-ITEM-6] renders without a HistoryRouter when no item has a link", () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		render(
			<ThemeProvider theme={theme}>
				<SignalPortlet title="T" items={[{ count: 1, text: "plain" }]} />
			</ThemeProvider>,
		);
		expect(screen.getByText("plain")).toBeInTheDocument();
	});
});

describe("SignalPortlet: footer", () => {
	it("[ISSUE-3469-ITEM-2] updates the age while mounted, without new props", () => {
		vi.useFakeTimers();
		const props: SignalPortletProps = {
			title: "T",
			items: [],
			updatedAt: Date.now(),
		};
		renderP(props);
		expect(ageLabel()).toHaveTextContent("Last refresh: now");
		act(() => {
			vi.advanceTimersByTime(10 * MINUTE);
		});
		expect(ageLabel()).toHaveTextContent("Last refresh: 10 minutes ago");
	});

	it("[ISSUE-3469-ITEM-2] changes the age when it reaches the next minute, also when mounted mid-minute", () => {
		vi.useFakeTimers();
		const updatedAt = new Date(Date.now() - 90_000);
		renderP({ title: "T", items: [], updatedAt });
		const shown = ageLabel()?.textContent;
		act(() => {
			vi.advanceTimersByTime(30_000 - 1);
		});
		expect(ageLabel()?.textContent).toBe(shown);
		act(() => {
			vi.advanceTimersByTime(1);
		});
		expect(ageLabel()?.textContent).not.toBe(shown);
		expect(ageLabel()?.textContent).toBe(
			`Last refresh: ${timestampToAge(updatedAt)}`,
		);
		// the changing age is not announced
		expect(
			ageLabel()?.closest(
				'[aria-live]:not([aria-live="off"]), [role="status"]',
			),
		).toBeNull();
	});

	it("[ISSUE-3469-ITEM-2] leaves no timer behind once unmounted", () => {
		vi.useFakeTimers();
		const { unmount } = renderP({
			title: "T",
			items: [],
			updatedAt: Date.now(),
		});
		expect(vi.getTimerCount()).toBeGreaterThan(0);
		unmount();
		expect(vi.getTimerCount()).toBe(0);
	});

	it.each([
		["0", 0],
		["NaN", NaN],
	])(
		"[ISSUE-3469-ITEM-3] shows no stray text for updatedAt=%s next to the Refresh button",
		(_, updatedAt) => {
			renderP({ title: "T", items: [], updatedAt, onRefresh: vi.fn() });
			const footer = (refreshButton() as HTMLElement).parentElement
				?.parentElement as HTMLElement;
			expect(footer.textContent).not.toBe("0");
			expect(footer.textContent).not.toContain("NaN");
		},
	);

	it("[ISSUE-3469-ITEM-3] shows no NaN age for an invalid Date", () => {
		renderP({ title: "T", items: [], updatedAt: new Date("garbage") });
		expect(screen.queryByText(/NaN/)).toBeNull();
	});

	it.each([
		["null", null],
		["undefined", undefined],
		["0", 0],
		["NaN", NaN],
		['new Date("garbage")', new Date("garbage")],
		["new Date(0)", new Date(0)],
	])(
		"[ISSUE-3469-ITEM-3] treats updatedAt=%s as no time: no label, no timer, and no footer text besides the Refresh button",
		(_, updatedAt) => {
			vi.useFakeTimers();
			const { rerenderP } = renderP({
				title: "T",
				items: [],
				updatedAt,
				onRefresh: vi.fn(),
			});
			const footer = (refreshButton() as HTMLElement).parentElement
				?.parentElement as HTMLElement;
			expect(footer.textContent).toBe("");
			expect(vi.getTimerCount()).toBe(0);

			// without onRefresh, nothing shows below the title
			rerenderP({ title: "T", items: [], updatedAt });
			expect(refreshButton()).toBeNull();
			expect(
				screen.getByRole("heading").closest(".MuiPaper-root"),
			).toHaveTextContent(/^T$/);
		},
	);

	it("[ISSUE-3469-ITEM-3] shows the label once updatedAt turns from 0 to a time, as react-query's dataUpdatedAt does after the first fetch", () => {
		vi.useFakeTimers();
		const onRefresh = vi.fn();
		const { rerenderP } = renderP({
			title: "T",
			items: [],
			updatedAt: 0,
			onRefresh,
		});
		expect(ageLabel()).toBeNull();
		const fetchedAt = Date.now() - 2 * MINUTE;
		rerenderP({ title: "T", items: [], updatedAt: fetchedAt, onRefresh });
		expect(ageLabel()).toHaveTextContent(
			`Last refresh: ${timestampToAge(new Date(fetchedAt))}`,
		);
	});

	it("[ISSUE-3469-ITEM-7] calls onRefresh without arguments", () => {
		const onRefresh = vi.fn();
		renderP({ title: "T", items: [], onRefresh });
		fireEvent.click(refreshButton() as HTMLElement);
		expect(onRefresh).toHaveBeenCalledWith();
	});

	it("[ISSUE-3469-ITEM-7] calls an onRefresh replaced after mount, and only that one, without arguments", () => {
		const first = vi.fn();
		const second = vi.fn();
		const { rerenderP } = renderP({ title: "T", items: [], onRefresh: first });
		rerenderP({ title: "T", items: [], onRefresh: second });
		fireEvent.click(refreshButton() as HTMLElement);
		expect(first).not.toHaveBeenCalled();
		expect(second.mock.calls).toEqual([[]]);
	});
});

describe("SignalPortlet: theme and classes", () => {
	it("[ISSUE-3469-ITEM-13] puts a row's className, classes.item and root on its <li>, and rootBtn on the link of a linked row", () => {
		const t = createTheme({
			components: {
				CcSignalPortlet: { styleOverrides: { item: { columnGap: "8px" } } },
				CcSignalPortletItem: {
					styleOverrides: {
						root: { rowGap: "6px" },
						rootBtn: { rowGap: "7px" },
					},
				},
			},
		});
		const itemClasses = { root: "i-root", rootBtn: "i-btn" };
		renderP(
			{
				title: "T",
				classes: { item: "c-item" },
				items: [
					{ count: 1, text: "linked", link: "/a", classes: itemClasses },
					{ count: 2, text: "plain", classes: itemClasses },
				],
			},
			{ theme: t },
		);
		const [linked, plain] = Array.from(screen.getByRole("list").children);
		for (const row of [linked, plain]) {
			expect(row).toHaveClass("c-item", "i-root");
			expect(row).not.toHaveClass("i-btn");
			expect(getComputedStyle(row).columnGap).toBe("8px");
			expect(getComputedStyle(row).rowGap).toBe("6px");
		}
		const btn = screen.getByRole("link", { name: "1 linked" });
		expect(btn.parentElement).toBe(linked);
		expect(btn).toHaveClass("i-btn");
		expect(btn).not.toHaveClass("c-item");
		expect(btn).not.toHaveClass("i-root");
		expect(getComputedStyle(btn).rowGap).toBe("7px");
		expect(getComputedStyle(btn).columnGap).not.toBe("8px");
		// a row without link has no link
		expect(within(plain as HTMLElement).queryByRole("link")).toBeNull();
	});

	it("[ISSUE-3469-ITEM-4] applies classes.lastUpdatedAt, refreshIconButton and refreshIcon, and an item's classes.listText", () => {
		renderP({
			title: "T",
			items: [{ count: 1, text: "row", classes: { listText: "i-listText" } }],
			updatedAt: Date.now(),
			onRefresh: vi.fn(),
			classes: {
				lastUpdatedAt: "c-last",
				refreshIconButton: "c-btn",
				refreshIcon: "c-icon",
			},
		});
		const btn = refreshButton() as HTMLElement;
		expect({
			lastUpdatedAt: ageLabel()?.classList.contains("c-last"),
			refreshIconButton: btn.classList.contains("c-btn"),
			refreshIcon: btn.querySelector("svg")?.classList.contains("c-icon"),
			listText: screen
				.getByText("row")
				.closest(".MuiListItemText-root")
				?.classList.contains("i-listText"),
		}).toEqual({
			lastUpdatedAt: true,
			refreshIconButton: true,
			refreshIcon: true,
			listText: true,
		});
	});

	it("[ISSUE-3469-ITEM-4] keeps the theme's styleOverrides of those slots next to their classes", () => {
		const t = createTheme({
			components: {
				CcSignalPortlet: {
					styleOverrides: {
						lastUpdatedAt: { columnGap: "1px" },
						refreshIconButton: { columnGap: "2px" },
						refreshIcon: { columnGap: "3px" },
					},
				},
				CcSignalPortletItem: {
					styleOverrides: { listText: { columnGap: "4px" } },
				},
			},
		});
		renderP(
			{
				title: "T",
				items: [{ count: 1, text: "row", classes: { listText: "i-listText" } }],
				updatedAt: Date.now(),
				onRefresh: vi.fn(),
				classes: {
					lastUpdatedAt: "c-last",
					refreshIconButton: "c-btn",
					refreshIcon: "c-icon",
				},
			},
			{ theme: t },
		);
		const label = ageLabel() as HTMLElement;
		const btn = refreshButton() as HTMLElement;
		const icon = btn.querySelector("svg") as SVGElement;
		const text = screen
			.getByText("row")
			.closest(".MuiListItemText-root") as HTMLElement;
		expect(label).toHaveClass("c-last");
		expect(getComputedStyle(label).columnGap).toBe("1px");
		expect(btn).toHaveClass("c-btn");
		expect(getComputedStyle(btn).columnGap).toBe("2px");
		expect(icon).toHaveClass("c-icon");
		expect(getComputedStyle(icon).columnGap).toBe("3px");
		expect(text).toHaveClass("i-listText");
		expect(getComputedStyle(text).columnGap).toBe("4px");
	});

	it("[ISSUE-3469-ITEM-5] keeps classes.item on a row that has its own className", () => {
		renderP({
			title: "T",
			classes: { item: "c-item" },
			items: [
				{ count: 1, text: "own", className: "own-class" },
				{ count: 1, text: "plain" },
			],
		});
		const [own, plain] = Array.from(screen.getByRole("list").children);
		expect(plain).toHaveClass("c-item");
		expect(own).toHaveClass("own-class", "c-item");
	});
});

describe("SignalPortlet: accessibility", () => {
	it("[ISSUE-3469-ITEM-12] exposes a linked row as a link to its path, and leaves modified clicks to the browser", () => {
		const { history } = renderP({
			title: "T",
			items: [{ count: 5, text: "Open", link: "/a?x=1" }],
		});
		const link = screen.getByRole("link", { name: "5 Open" });
		expect(link).toHaveAttribute("href", "/a?x=1");
		fireEvent.click(link, { ctrlKey: true });
		expect(history.location.pathname).toBe("/");
	});

	it("[ISSUE-3469-ITEM-12] routes a plain click on a linked row in the app, and follows a changed link", () => {
		vi.spyOn(window, "scrollTo").mockImplementation(() => {});
		const { history, rerenderP } = renderP({
			title: "T",
			items: [
				{ count: 5, text: "Open", link: "/a?x=1" },
				{ count: 2, text: "Plain" },
			],
		});
		// no button left: the linked row is the link, the plain row is static
		expect(screen.queryByRole("button")).toBeNull();
		const link = screen.getByRole("link", { name: "5 Open" });
		// a plain click goes through the history instead of loading the href
		expect(fireEvent.click(link), "default prevented").toBe(false);
		expect(history.location).toMatchObject({ pathname: "/a", search: "?x=1" });

		rerenderP({ title: "T", items: [{ count: 5, text: "Open", link: "/b" }] });
		expect(screen.getByRole("link", { name: "5 Open" })).toHaveAttribute(
			"href",
			"/b",
		);
	});

	it("[ISSUE-3469-ITEM-12] links a row to a URL with a scheme as a plain link", () => {
		renderP({
			title: "T",
			items: [{ count: 1, text: "Docs", link: "https://example.com/docs" }],
		});
		expect(screen.getByRole("link", { name: "1 Docs" })).toHaveAttribute(
			"href",
			"https://example.com/docs",
		);
	});

	it("[ISSUE-3469-ITEM-13] renders every row, linked or not, as a list item", () => {
		renderP({
			title: "T",
			items: [
				{ count: 1, text: "linked", link: "/a" },
				{ count: 2, text: "plain" },
				{ count: null, text: "loading", link: "/b" },
			],
		});
		const list = screen.getByRole("list");
		expect(Array.from(list.children).map((c) => c.tagName)).toEqual([
			"LI",
			"LI",
			"LI",
		]);
		expect(within(list).getAllByRole("listitem")).toHaveLength(3);
	});

	it("[ISSUE-3469-ITEM-16] marks Refresh busy while the promise returned by onRefresh is pending, and ignores clicks meanwhile", async () => {
		let resolve: () => void = () => {};
		const pending = new Promise<void>((r) => {
			resolve = r;
		});
		const onRefresh = vi.fn(() => pending);
		renderP({ title: "T", items: [], onRefresh });
		const btn = refreshButton() as HTMLElement;
		fireEvent.click(btn);
		expect(btn).toHaveAttribute("aria-busy", "true");
		fireEvent.click(btn);
		expect(onRefresh).toHaveBeenCalledTimes(1);
		await act(async () => {
			resolve();
			await pending;
		});
		expect(btn).not.toHaveAttribute("aria-busy", "true");
	});

	it("[ISSUE-3469-ITEM-16] keeps the busy Refresh enabled and focused, shows progress, and calls onRefresh again once the promise settled", async () => {
		const first = deferred();
		const onRefresh = vi.fn(() => first.promise);
		const { container } = renderP({ title: "T", items: [], onRefresh });
		const btn = refreshButton() as HTMLElement;
		btn.focus();
		fireEvent.click(btn);
		expect(btn).toHaveFocus();
		expect(btn).toBeEnabled();
		expect(btn).toHaveAttribute("aria-disabled", "true");
		expect(btn).toHaveClass("CcSignalPortlet-refreshing");
		// the progress circle, hidden from assistive technology like the icon
		expect(
			within(btn).getByRole("progressbar", { hidden: true }),
		).toBeVisible();
		expect(screen.queryByRole("progressbar")).toBeNull();
		await act(async () => {
			first.resolve();
			await first.promise;
		});
		expect(btn).not.toHaveAttribute("aria-disabled");
		expect(btn).not.toHaveClass("CcSignalPortlet-refreshing");
		expect(container.querySelector(".MuiCircularProgress-root")).toBeNull();
		onRefresh.mockImplementation(() => deferred().promise);
		fireEvent.click(btn);
		expect(onRefresh).toHaveBeenCalledTimes(2);
	});

	it("[ISSUE-3469-ITEM-16] ignores a second click that lands before the render that marks Refresh busy", () => {
		const onRefresh = vi.fn(() => deferred().promise);
		renderP({ title: "T", items: [], onRefresh });
		const btn = refreshButton() as HTMLElement;
		act(() => {
			btn.click();
			btn.click();
		});
		expect(onRefresh).toHaveBeenCalledTimes(1);
	});

	it("[ISSUE-3469-ITEM-16] tells how a refresh ended in a polite status region next to the button, and reports a rejection", async () => {
		const report = vi.fn();
		const configBefore = { ...getErrorReportingConfig() };
		configureErrorReporting({ report, shouldReport: () => true });
		try {
			let current = deferred();
			const onRefresh = vi.fn(() => current.promise);
			renderP({ title: "T", items: [], onRefresh });
			const btn = refreshButton() as HTMLElement;
			const status = screen.getByRole("status");
			expect(btn).not.toContainElement(status);
			expect(status).toHaveTextContent(/^$/);

			fireEvent.click(btn);
			expect(status).toHaveTextContent(/^$/);
			await act(async () => {
				current.resolve();
				await current.promise;
			});
			expect(status).toHaveTextContent(/^Refreshed$/);

			// emptied while the next refresh runs, so the next outcome is told again
			current = deferred();
			fireEvent.click(btn);
			expect(status).toHaveTextContent(/^$/);
			const error = new Error("offline");
			await act(async () => {
				current.reject(error);
				await current.promise.catch(() => {});
			});
			expect(status).toHaveTextContent(/^Could not refresh$/);
			expect(report.mock.calls).toEqual([
				[error, expect.objectContaining({ source: "SignalPortlet.onRefresh" })],
			]);
			// focus is not moved to the message
			expect(btn).not.toHaveAttribute("aria-busy");
		} finally {
			configureErrorReporting(configBefore);
		}
	});

	it("[ISSUE-3469-ITEM-16] tells a refresh that resolved with a failed react-query result as failed, without reporting it", async () => {
		const report = vi.fn();
		const configBefore = { ...getErrorReportingConfig() };
		configureErrorReporting({ report, shouldReport: () => true });
		try {
			// what react-query's refetch resolves with when the fetch failed
			const failed = Promise.resolve({ status: "error", isError: true });
			const succeeded = Promise.resolve({ status: "success", isError: false });
			const onRefresh = vi.fn(() => failed);
			renderP({ title: "T", items: [], onRefresh });
			await act(async () => {
				fireEvent.click(refreshButton() as HTMLElement);
				await failed;
			});
			expect(screen.getByRole("status")).toHaveTextContent(
				/^Could not refresh$/,
			);
			onRefresh.mockImplementation(() => succeeded);
			await act(async () => {
				fireEvent.click(refreshButton() as HTMLElement);
				await succeeded;
			});
			expect(screen.getByRole("status")).toHaveTextContent(/^Refreshed$/);
			expect(report).not.toHaveBeenCalled();
		} finally {
			configureErrorReporting(configBefore);
		}
	});

	it("[ISSUE-3469-ITEM-16] shows no progress and tells nothing for an onRefresh that returns no promise", () => {
		const onRefresh = vi.fn();
		renderP({ title: "T", items: [], onRefresh });
		const btn = refreshButton() as HTMLElement;
		fireEvent.click(btn);
		expect(btn).not.toHaveAttribute("aria-busy");
		expect(btn).not.toHaveAttribute("aria-disabled");
		expect(screen.getByRole("status")).toHaveTextContent(/^$/);
		fireEvent.click(btn);
		expect(onRefresh).toHaveBeenCalledTimes(2);
	});

	it("[ISSUE-3469-ITEM-16] reports a refresh that rejects after the card unmounted", async () => {
		const report = vi.fn();
		const configBefore = { ...getErrorReportingConfig() };
		configureErrorReporting({ report, shouldReport: () => true });
		try {
			const pending = deferred();
			const { unmount } = renderP({
				title: "T",
				items: [],
				onRefresh: () => pending.promise,
			});
			fireEvent.click(refreshButton() as HTMLElement);
			unmount();
			const error = new Error("offline");
			pending.reject(error);
			await pending.promise.catch(() => {});
			expect(report.mock.calls).toEqual([
				[error, expect.objectContaining({ source: "SignalPortlet.onRefresh" })],
			]);
		} finally {
			configureErrorReporting(configBefore);
		}
	});

	it("[ISSUE-3469-ITEM-17] tells the Refresh buttons of two portlets apart", () => {
		const Wrapper = ({ children }: { children: React.ReactNode }) => (
			<ThemeProvider theme={theme}>
				<HistoryRouter history={createMemoryHistory()}>
					{children}
				</HistoryRouter>
			</ThemeProvider>
		);
		render(
			<>
				<SignalPortlet title="Incidents" items={[]} onRefresh={vi.fn()} />
				<SignalPortlet title="Contracts" items={[]} onRefresh={vi.fn()} />
			</>,
			{ wrapper: Wrapper },
		);
		// named after the card, or described by it; a button that is both counts once
		const refreshOf = (title: string): HTMLElement[] =>
			Array.from(
				new Set<HTMLElement>([
					...screen.queryAllByRole("button", {
						name: new RegExp(`Refresh.*${title}|${title}.*Refresh`),
					}),
					...screen.queryAllByRole("button", {
						name: /Refresh/,
						description: new RegExp(title),
					}),
				]),
			);
		expect(
			refreshOf("Incidents"),
			"Refresh named or described by Incidents",
		).toHaveLength(1);
		expect(
			refreshOf("Contracts"),
			"Refresh named or described by Contracts",
		).toHaveLength(1);
	});

	it("[ISSUE-3469-ITEM-17] names Refresh after the card's title, and follows a changed title", () => {
		const { rerenderP } = renderP({
			title: "Incidents",
			items: [],
			onRefresh: vi.fn(),
		});
		expect(
			screen.getByRole("button", { name: "Refresh Incidents" }),
		).toBeInTheDocument();
		rerenderP({ title: "Contracts", items: [], onRefresh: vi.fn() });
		expect(
			screen.getByRole("button", { name: "Refresh Contracts" }),
		).toBeInTheDocument();
	});

	it("[ISSUE-3469-ITEM-17] names Refresh after a title made of elements, and Refresh alone for an empty title", () => {
		const { rerenderP } = renderP({
			title: (
				<>
					Open <em>incidents</em>
				</>
			),
			items: [],
			onRefresh: vi.fn(),
		});
		expect(
			screen.getByRole("button", { name: "Refresh Open incidents" }),
		).toBeInTheDocument();
		rerenderP({ title: "", items: [], onRefresh: vi.fn() });
		expect(screen.getByRole("button", { name: "Refresh" })).toBeInTheDocument();
	});
});

describe("SignalPortlet: translations", () => {
	it("[ISSUE-3469-ITEM-10] does not capitalize the age in the middle of the footer label", async () => {
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(new Date(2026, 9, 18, 12, 0, 0));
		const { rerenderP } = renderP({
			title: "T",
			items: [],
			updatedAt: Date.now() - 30_000,
		});
		const en = ageLabel()?.textContent;
		await act(async () => {
			await ccI18n.changeLanguage("de");
		});
		rerenderP({ title: "T", items: [], updatedAt: Date.now() - 3 * HOUR });
		const de = screen.getByText(/^Letzte Aktualisierung: /).textContent;
		expect([en, de]).toEqual([
			"Last refresh: 30 seconds ago",
			"Letzte Aktualisierung: vor 3 Stunden",
		]);
	});

	it("[ISSUE-3469-ITEM-10] starts the age in lower case after the label's colon, in every locale and at every age", async () => {
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(new Date(2026, 9, 18, 12, 0, 0));
		await ccI18n.loadLanguages(langs);
		const props = (age: number): SignalPortletProps => ({
			title: "T",
			items: [],
			updatedAt: Date.now() - age,
			classes: { lastUpdatedAt: "age" },
		});
		const { container, rerenderP } = renderP(props(0));
		for (const lng of langs) {
			await act(async () => {
				await ccI18n.changeLanguage(lng);
			});
			const [before] = String(
				ccI18n.getResource(
					lng,
					"translation",
					"standalone.signal-portlet.last-updated",
				),
			).split("{{AGE}}");
			for (const age of [0, 30_000, 5 * MINUTE, 3 * HOUR, 2 * DAY]) {
				rerenderP(props(age));
				const text = container.querySelector(".age")?.textContent ?? "";
				expect(text.startsWith(before), `${lng} ${text}`).toBe(true);
				const first = text.charAt(before.length);
				expect(first, `${lng} ${text}`).toBe(first.toLocaleLowerCase(lng));
			}
		}
	});
});

describe("SignalPortlet: exports", () => {
	const importTimeout = 90000;
	it(
		"[ISSUE-3469-ITEM-11] exports SignalPortlet and SignalPortletItem from the package root",
		async () => {
			const root = (await import("../../src")) as Record<string, unknown>;
			expect(
				root.SignalPortlet,
				"SignalPortlet is missing from the package root",
			).toBe(SignalPortlet);
			expect(
				root.SignalPortletItem,
				"SignalPortletItem is missing from the package root",
			).toBe(SignalPortletItem);
		},
		importTimeout,
	);
	it("[ISSUE-3469-ITEM-11] exports the props and class key types of SignalPortlet and SignalPortletItem from the package root", () => {
		// checked by tsc (tsconfig-test.json), not at runtime
		expectTypeOf<PackageRoot.SignalPortletProps>().toEqualTypeOf<SignalPortletProps>();
		expectTypeOf<PackageRoot.SignalPortletClassKey>().toEqualTypeOf<SignalPortletClassKey>();
		expectTypeOf<PackageRoot.SignalPortletItemProps>().toEqualTypeOf<SignalPortletItemProps>();
		expectTypeOf<PackageRoot.SignalPortletItemClassKey>().toEqualTypeOf<SignalPortletItemClassKey>();
	});
});
