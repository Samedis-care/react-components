import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import RendererDecimal from "../../src/backend-integration/Model/Types/Renderers/UIKit/RendererDecimal";
import type ModelRenderParams from "../../src/backend-integration/Model/RenderParams";

afterEach(cleanup);

const renderParams = (
	value: number,
	editable: boolean,
	grid = false,
): ModelRenderParams<number | null> => ({
	field: "rate",
	value,
	initialValue: value,
	label: "Rate",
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

describe("ModelDataTypeDecimalRendererCC", () => {
	it.each([
		{ where: "the read-only view", grid: false, expected: "Rate: 75%" },
		{ where: "a grid cell", grid: true, expected: "75%" },
	])(
		'[ISSUE-3484-ITEM-37] $where shows 0.75 in the renderer\'s percent format, as "$expected"',
		({ grid, expected }) => {
			const { container } = render(
				new RendererDecimal({ format: { style: "percent" } }).render(
					renderParams(0.75, false, grid),
				),
			);
			expect(container.textContent).toBe(expected);
		},
	);

	it.each([
		["a percent format", { style: "percent" } as const, 0.755, "76%"],
		[
			"a format with two fraction digits",
			{ minimumFractionDigits: 2, maximumFractionDigits: 2 },
			1234.5,
			"1,234.50",
		],
		["no format", undefined, 1234.5678, "1,234.568"],
	])(
		"[ISSUE-3484-ITEM-37] with %s, the read-only view shows the text the edit view shows",
		(_format, format, value, text) => {
			const renderer = new RendererDecimal({ format });
			const edit = render(renderer.render(renderParams(value, true)));
			expect(edit.container.querySelector("input")!.value).toBe(text);
			cleanup();
			const view = render(renderer.render(renderParams(value, false)));
			expect(view.container.textContent).toBe(`Rate: ${text}`);
		},
	);
});
