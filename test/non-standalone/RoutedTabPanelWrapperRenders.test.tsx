import React, { useEffect, useState } from "react";
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	within,
} from "@testing-library/react";
import { createMemoryHistory } from "history";
import type { RoutesProps } from "../../src/standalone/Routes/Routes";
import HistoryRouter from "../../src/standalone/Routes/HistoryRouter";
import Route from "../../src/standalone/Routes/Route";
import {
	RoutedTabPanelWrapper,
	useRoutedTabPanel,
} from "../../src/non-standalone/RoutedTabs";

/**
 * The renders of every Routes. The probe is the library's Routes, the same
 * function under React.memo with the same comparison, plus the counter.
 */
const routesRenders = vi.hoisted(() => ({ count: 0 }));
vi.mock("../../src/standalone/Routes/Routes", async (importOriginal) => {
	const original =
		await importOriginal<typeof import("../../src/standalone/Routes/Routes")>();
	const { memo } = await import("react");
	const renderRoutes = original.default.type;
	const CountedRoutes = (props: RoutesProps) => {
		routesRenders.count++;
		return renderRoutes(props);
	};
	return { ...original, default: memo(CountedRoutes) };
});

beforeEach(() => {
	routesRenders.count = 0;
});

afterEach(() => {
	cleanup();
});

/**
 * Renders the panels of a page at /settings, the default tab's open. The page's
 * Route stands alone, without a Routes around it, so that the panel's Routes is
 * the only one counted.
 * @param mainPanel The default tab's panel content
 * @returns The tabpanel
 */
const renderPanel = (mainPanel: React.ReactElement) => {
	const Page = () => {
		const tab = useRoutedTabPanel();
		return (
			<RoutedTabPanelWrapper>
				{[tab("security", <div>SECURITY PANEL</div>), tab("", mainPanel)]}
			</RoutedTabPanelWrapper>
		);
	};
	render(
		<HistoryRouter
			history={createMemoryHistory({ initialEntries: ["/settings"] })}
		>
			<Route path="/settings/*" element={<Page />} />
		</HistoryRouter>,
	);
	return screen.getByRole("tabpanel");
};

describe("RoutedTabPanelWrapper: renders", () => {
	it("[ISSUE-3500-ITEM-29] a panel with a control renders its Routes once on mount, though the wrapper renders again to take the panel out of the tab order", () => {
		const panel = renderPanel(<button type="button">EDIT</button>);
		expect(within(panel).getByRole("button", { name: "EDIT" })).toBeVisible();
		// the wrapper rendered again: the panel is no tab stop
		expect(panel).not.toHaveAttribute("tabindex");
		expect(routesRenders.count).toBe(1);
	});

	it("[ISSUE-3500-ITEM-29] a control that appears in the panel after mount changes its tab stop without rendering its Routes again", async () => {
		let resolveDetails!: () => void;
		const details = new Promise<void>((resolve) => {
			resolveDetails = resolve;
		});
		/** Shows a button once its details have loaded */
		const Details = () => {
			const [loaded, setLoaded] = useState(false);
			useEffect(() => {
				let mounted = true;
				void details.then(() => {
					if (mounted) setLoaded(true);
				});
				return () => {
					mounted = false;
				};
			}, []);
			return loaded ? (
				<button type="button">EDIT DETAILS</button>
			) : (
				<p>NO DETAILS YET</p>
			);
		};
		const panel = renderPanel(<Details />);
		expect(panel).toHaveAttribute("tabindex", "0");
		routesRenders.count = 0;

		await act(async () => {
			resolveDetails();
			await details;
		});

		expect(
			within(panel).getByRole("button", { name: "EDIT DETAILS" }),
		).toBeVisible();
		// the wrapper rendered again: the panel is no tab stop now
		expect(panel).not.toHaveAttribute("tabindex");
		expect(routesRenders.count).toBe(0);
	});

	it("[ISSUE-3500-ITEM-29] a panel that suspends again and shows again does not render its Routes again", async () => {
		const pending: (() => void)[] = [];
		const figures = new Map<number, React.ReactElement>();
		/**
		 * The figures of a month: they suspend until `release` delivers them, as
		 * a suspending query whose key is the month does
		 */
		const figuresOf = (month: number) => {
			let element = figures.get(month);
			if (element === undefined) {
				const Figures = React.lazy(
					() =>
						new Promise<{ default: React.ComponentType }>((resolve) => {
							pending.push(() =>
								resolve({ default: () => <p>FIGURES OF MONTH {month}</p> }),
							);
						}),
				);
				element = <Figures />;
				figures.set(month, element);
			}
			return element;
		};
		const MonthlyReport = () => {
			const [month, setMonth] = useState(1);
			return (
				<>
					{figuresOf(month)}
					<button type="button" onClick={() => setMonth((prev) => prev + 1)}>
						NEXT MONTH
					</button>
				</>
			);
		};
		const release = () =>
			act(async () => {
				for (const resolve of pending.splice(0)) resolve();
				await Promise.resolve();
			});
		const panel = renderPanel(<MonthlyReport />);
		await release();
		expect(await within(panel).findByText("FIGURES OF MONTH 1")).toBeVisible();
		routesRenders.count = 0;

		fireEvent.click(within(panel).getByRole("button", { name: "NEXT MONTH" }));
		await act(async () => {});
		try {
			// the wrapper rendered again: the panel is busy
			expect(panel).toHaveAttribute("aria-busy", "true");
		} finally {
			await release();
		}
		expect(await within(panel).findByText("FIGURES OF MONTH 2")).toBeVisible();
		expect(panel).not.toHaveAttribute("aria-busy");
		expect(routesRenders.count).toBe(0);
	});
});
