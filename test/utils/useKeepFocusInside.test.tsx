import React, { useRef } from "react";
import { describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import useKeepFocusInside from "../../src/utils/internal/useKeepFocusInside";

const findFallback = (container: HTMLElement) =>
	container.querySelector<HTMLElement>("[data-fallback]");

const findNothing = () => null;

interface HarnessProps {
	/** the items rendered in the container, each a button */
	items: number[];
	getFallback?: (container: HTMLElement) => HTMLElement | null;
}

/** a container with a fallback button and a button per item, and a button outside */
const Harness = ({ items, getFallback = findFallback }: HarnessProps) => {
	const containerRef = useRef<HTMLDivElement>(null);
	useKeepFocusInside(containerRef, getFallback);
	return (
		<>
			<div ref={containerRef}>
				<button type={"button"} data-fallback>
					Fallback
				</button>
				{items.map((item) => (
					<button key={item} type={"button"}>{`Item ${item}`}</button>
				))}
			</div>
			<button type={"button"}>Outside</button>
		</>
	);
};

/** lets the microtasks and mutation observers that a DOM change queued run */
const flush = () => act(async () => {});

describe("useKeepFocusInside", () => {
	it("[ISSUE-3472-ITEM-15] moves the focus of a removed element to the fallback, without scrolling", async () => {
		const { rerender } = render(<Harness items={[1, 2]} />);
		const fallback = screen.getByRole("button", { name: "Fallback" });
		const focus = vi.spyOn(fallback, "focus");
		screen.getByRole("button", { name: "Item 1" }).focus();

		rerender(<Harness items={[2]} />);

		await waitFor(() => expect(fallback).toHaveFocus());
		expect(focus).toHaveBeenCalledWith({ preventScroll: true });
	});

	it("[ISSUE-3472-ITEM-15] leaves focus that moved to an element outside where it is", async () => {
		const { rerender } = render(<Harness items={[1, 2]} />);
		screen.getByRole("button", { name: "Item 1" }).focus();
		const outside = screen.getByRole("button", { name: "Outside" });
		outside.focus();

		rerender(<Harness items={[2]} />);
		await flush();

		expect(outside).toHaveFocus();
	});

	it("[ISSUE-3472-ITEM-15] leaves focus that left for the page there when the element goes later", async () => {
		const { rerender } = render(<Harness items={[1, 2]} />);
		const item = screen.getByRole("button", { name: "Item 1" });
		item.focus();
		item.blur();
		await flush();

		rerender(<Harness items={[2]} />);
		await flush();

		expect(document.body).toHaveFocus();
	});

	it("[ISSUE-3472-ITEM-15] leaves focus that moved to another element inside where it is", async () => {
		const { rerender } = render(<Harness items={[1, 2]} />);
		screen.getByRole("button", { name: "Item 1" }).focus();
		const item2 = screen.getByRole("button", { name: "Item 2" });
		item2.focus();

		rerender(<Harness items={[2]} />);
		await flush();

		expect(item2).toHaveFocus();
	});

	it("[ISSUE-3472-ITEM-15] tracks the element that has the focus again after a fallback", async () => {
		const { rerender } = render(<Harness items={[1, 2]} />);
		const fallback = screen.getByRole("button", { name: "Fallback" });
		screen.getByRole("button", { name: "Item 1" }).focus();
		rerender(<Harness items={[2]} />);
		await waitFor(() => expect(fallback).toHaveFocus());

		screen.getByRole("button", { name: "Item 2" }).focus();
		rerender(<Harness items={[]} />);

		await waitFor(() => expect(fallback).toHaveFocus());
	});

	it("[ISSUE-3472-ITEM-15] moves nothing when the container itself goes", async () => {
		const { unmount } = render(<Harness items={[1]} />);
		screen.getByRole("button", { name: "Item 1" }).focus();

		unmount();
		await flush();

		expect(document.body).toHaveFocus();
	});

	it("[ISSUE-3472-ITEM-15] leaves the focus on the page when there is no fallback", async () => {
		const { rerender } = render(
			<Harness items={[1, 2]} getFallback={findNothing} />,
		);
		screen.getByRole("button", { name: "Item 1" }).focus();

		rerender(<Harness items={[2]} getFallback={findNothing} />);
		await flush();

		expect(document.body).toHaveFocus();
	});
});
