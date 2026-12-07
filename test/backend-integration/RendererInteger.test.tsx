import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import RendererInteger from "../../src/backend-integration/Model/Types/Renderers/UIKit/RendererInteger";
import type ModelRenderParams from "../../src/backend-integration/Model/RenderParams";

afterEach(cleanup);

const renderParams = (
	value: number | null,
	editable: boolean,
	grid = false,
): ModelRenderParams<number | null> => ({
	field: "count",
	value,
	initialValue: value,
	label: "Count",
	touched: false,
	dirty: false,
	autoFocus: false,
	visibility: {
		disabled: false,
		hidden: false,
		editable,
		readOnly: !editable,
		required: false,
		grid,
	},
	handleChange: vi.fn(),
	handleBlur: vi.fn(),
	errorMsg: null,
	warningMsg: null,
	setError: vi.fn(),
	setFieldValue: vi.fn(),
	setFieldTouched: vi.fn(),
	values: {},
});

describe("ModelDataTypeIntegerRendererCC", () => {
	it.each([
		{ where: "the read-only view", grid: false, expected: "Count: 0" },
		{ where: "a grid cell", grid: true, expected: "0" },
	])(
		'[ISSUE-3484-ITEM-40] with noFormat, $where shows 0, as "$expected"',
		({ grid, expected }) => {
			const { container } = render(
				new RendererInteger({ noFormat: true }).render(
					renderParams(0, false, grid),
				),
			);
			expect(container.textContent).toBe(expected);
		},
	);

	it.each([
		{ where: "the read-only view", grid: false, expected: "Count: " },
		{ where: "a grid cell", grid: true, expected: "" },
	])(
		'[ISSUE-3484-ITEM-40] with noFormat, $where shows nothing for null, as "$expected"',
		({ grid, expected }) => {
			const { container } = render(
				new RendererInteger({ noFormat: true }).render(
					renderParams(null, false, grid),
				),
			);
			expect(container.textContent).toBe(expected);
		},
	);

	it.each([
		{ noFormat: true, value: 0, text: "0" },
		{ noFormat: true, value: 2026, text: "2026" },
		{ noFormat: true, value: -1234567, text: "-1234567" },
		{ noFormat: true, value: 1e21, text: "1000000000000000000000" },
		{ noFormat: false, value: 0, text: "0" },
		{ noFormat: false, value: -1234567, text: "-1,234,567" },
	])(
		'[ISSUE-3484-ITEM-40] with noFormat $noFormat, the read-only view of $value shows "$text", the text the edit view shows',
		({ noFormat, value, text }) => {
			const renderer = new RendererInteger({ noFormat });
			const edit = render(renderer.render(renderParams(value, true)));
			expect(edit.container.querySelector("input")!.value).toBe(text);
			cleanup();
			const view = render(renderer.render(renderParams(value, false)));
			expect(view.container.textContent).toBe(`Count: ${text}`);
		},
	);
});
