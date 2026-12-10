/**
 * BackendDataGrid's reloads: the one after a delete (refreshGrid) and the one a new
 * forceRefreshToken starts. Both reach the DataGrid as one forceRefreshToken, which
 * has to change whenever either of them does.
 *
 * MultiGrid draws the cells; without it the footer and the loads remain, which is what
 * these tests look at. The timers are fake and run in steps, each in its own act, so
 * the clock moves only when a test moves it.
 */
import React from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
} from "@testing-library/react";
import { Framework } from "../../../src/framework";
import BackendDataGrid from "../../../src/backend-components/DataGrid";
import {
	Model,
	ModelDataTypeStringRendererMUI,
	ModelVisibility,
	ModelVisibilityDisabled,
	ModelVisibilityEdit,
	ModelVisibilityGridView,
} from "../../../src/backend-integration";
import MockConnector from "../../../src/stories/test-utils/MockConnector";

vi.mock("../../../src/standalone/Virtualized/MultiGrid", () => ({
	default: () => null,
}));

beforeAll(() => {
	// jsdom does not implement matchMedia, which the Framework's ThemeProvider needs
	if (!window.matchMedia) {
		window.matchMedia = (query: string) => ({
			matches: false,
			media: query,
			onchange: null,
			addListener: () => {},
			removeListener: () => {},
			addEventListener: () => {},
			removeEventListener: () => {},
			dispatchEvent: () => false,
		});
	}
	window.ResizeObserver ??= class {
		observe() {}
		unobserve() {}
		disconnect() {}
	} as never;
});

afterEach(() => {
	cleanup();
	vi.useRealTimers();
	vi.restoreAllMocks();
});

const field = (label: string, overview: ModelVisibility) => ({
	type: new ModelDataTypeStringRendererMUI(),
	getLabel: () => label,
	visibility: {
		overview,
		edit: ModelVisibilityEdit,
		create: ModelVisibilityEdit,
	},
	customData: null,
});

/** A model of two records, with the spy of its connector's index */
const makeModel = () => {
	const connector = new MockConnector([
		{ id: "1", title: "One" },
		{ id: "2", title: "Two" },
	]);
	const index = vi.spyOn(connector, "index");
	const model = new Model(
		"bdg-reload-" + Math.random().toString(16),
		{
			id: field("ID", ModelVisibilityDisabled),
			title: field("Title", ModelVisibilityGridView),
		},
		connector,
	);
	return { model, index };
};

const CLASSES = { footer: "test-footer" };

/** The grid's footer, which shows the number of records loaded */
const footer = () => document.querySelector<HTMLElement>(".test-footer")!;

/**
 * Lets the given time pass in steps of 100 ms, so that what a step starts (a render,
 * a load, a delete) has finished by the next one
 */
const pass = async (ms: number) => {
	for (let passed = 0; passed < ms; passed += 100) {
		await act(() => vi.advanceTimersByTimeAsync(100));
	}
};

/** Runs what is due now, without moving the clock */
const settle = async () => {
	for (let step = 0; step < 5; step++) {
		await act(() => vi.advanceTimersByTimeAsync(0));
	}
};

/** The grid's reload delay (as for a search), and some time to load */
const RELOAD = 1000;

describe("BackendDataGrid reloads", () => {
	it("[ISSUE-3506-ITEM-24] each delete reloads the rows, also when the clock shows the same time as at the delete before", async () => {
		const NOW = new Date("2026-12-10T12:00:00.000Z");
		vi.useFakeTimers({ now: NOW });
		const { model, index } = makeModel();
		const grid = (selected: string[]) => (
			<Framework>
				<BackendDataGrid
					model={model}
					classes={CLASSES}
					enableDelete
					// no confirmation
					customDeleteConfirm={() => {}}
					// a new array each time: the grid selects it again
					selection={[false, selected]}
				/>
			</Framework>
		);
		const { rerender } = render(grid([]));
		await pass(RELOAD);
		expect(footer()).toHaveTextContent("Total: 2");
		expect(index).toHaveBeenCalledTimes(1);

		/** Deletes the record, the clock showing NOW when the delete ends */
		const deleteAtNow = async (id: string) => {
			vi.setSystemTime(NOW);
			rerender(grid([id]));
			fireEvent.click(screen.getByRole("button", { name: "Delete" }));
			await settle();
			await pass(RELOAD);
		};

		await deleteAtNow("1");
		expect(index, "the reload after the first delete").toHaveBeenCalledTimes(2);
		expect(footer()).toHaveTextContent("Total: 1");

		await deleteAtNow("2");
		expect(index, "the reload after the second delete").toHaveBeenCalledTimes(
			3,
		);
		expect(footer()).toHaveTextContent("Total: 0");
	});

	it("[ISSUE-3506-ITEM-24] forceRefreshToken reloads the rows on every change, also between unset, empty and the text undefined", async () => {
		vi.useFakeTimers();
		const { model, index } = makeModel();
		const grid = (token: string | undefined) => (
			<Framework>
				<BackendDataGrid model={model} forceRefreshToken={token} />
			</Framework>
		);
		const { rerender } = render(grid(undefined));
		await pass(RELOAD);
		expect(index).toHaveBeenCalledTimes(1);

		const tokens = ["", "undefined", undefined, "undefined", ""];
		for (const [change, token] of tokens.entries()) {
			rerender(grid(token));
			await pass(RELOAD);
			const label = token === undefined ? "unset" : `"${token}"`;
			expect(index, `after the change to ${label}`).toHaveBeenCalledTimes(
				change + 2,
			);
		}

		rerender(grid(""));
		await pass(RELOAD);
		expect(index, "the same token again").toHaveBeenCalledTimes(
			tokens.length + 1,
		);
	});
});
