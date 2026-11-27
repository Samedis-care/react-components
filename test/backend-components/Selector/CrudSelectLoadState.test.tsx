/**
 * CrudSelectLoadState, the lines under a CRUD select's field, on fake timers: "Loading…"
 * waits until the status region has been in the page for 100ms, and the delay costs a
 * render only while a load is pending. A Profiler counts the commits.
 */
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import CrudSelectLoadState from "../../../src/backend-components/Selector/CrudSelectLoadState";
import { setupFormTests } from "../Form/formFixture";

setupFormTests();

beforeEach(() => {
	vi.useFakeTimers();
});
afterEach(() => {
	vi.useRealTimers();
});

const onRender = vi.fn();

const ui = (loading: boolean) => (
	<React.Profiler id={"load-state"} onRender={onRender}>
		<CrudSelectLoadState
			loading={loading}
			loadError={null}
			label={"Members"}
			writing={false}
		/>
	</React.Profiler>
);

/** lets the given time pass since the last call, running what comes due */
const pass = async (ms: number) => {
	await act(() => vi.advanceTimersByTimeAsync(ms));
};

const statusText = () => screen.getByRole("status").textContent;

describe("CrudSelectLoadState", () => {
	it("[TOOLING-CRUD-LOADSTATE-TIMER] a load that ends within 100ms of the mount commits nothing after it, and leaves no timer behind", async () => {
		const { rerender } = render(ui(true));
		await pass(40);
		rerender(ui(false));
		expect(vi.getTimerCount()).toBe(0);
		onRender.mockClear();

		await pass(1000);
		expect(onRender).not.toHaveBeenCalled();
		expect(statusText()).toBe("");
	});

	it("[TOOLING-CRUD-LOADSTATE-TIMER] a field that mounts with nothing to load commits nothing after its mount", async () => {
		render(ui(false));
		expect(vi.getTimerCount()).toBe(0);
		onRender.mockClear();

		await pass(1000);
		expect(onRender).not.toHaveBeenCalled();
		expect(statusText()).toBe("");
	});

	it("[TOOLING-CRUD-LOADSTATE-TIMER] a load pending from the mount says Loading… 100ms after the mount, not sooner", async () => {
		render(ui(true));
		await pass(99);
		expect(statusText()).toBe("");

		await pass(1);
		expect(statusText()).toBe("Loading…");
	});

	it("[TOOLING-CRUD-LOADSTATE-TIMER] a load that starts within 100ms of the mount says Loading… 100ms after the mount, not 100ms after it started", async () => {
		const { rerender } = render(ui(false));
		await pass(60);
		rerender(ui(true));
		await pass(39);
		expect(statusText()).toBe("");

		await pass(1);
		expect(statusText()).toBe("Loading…");
	});

	it("[TOOLING-CRUD-LOADSTATE-TIMER] a load that starts once the region has been in the page for 100ms says Loading… at once", async () => {
		const { rerender } = render(ui(true));
		await pass(30);
		rerender(ui(false));
		await pass(200);

		rerender(ui(true));
		expect(statusText()).toBe("Loading…");
	});
});
