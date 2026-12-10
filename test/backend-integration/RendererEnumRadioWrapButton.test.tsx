import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { ModelDataTypeEnumRadioRendererMUI } from "../../src/backend-integration/Model/Types/Renderers/Material-UI";
import type { ModelDataTypeEnumRadioRendererMUIWrapButtonFunc } from "../../src/backend-integration/Model/Types/Renderers/Material-UI/RendererEnumRadio";
import type ModelRenderParams from "../../src/backend-integration/Model/RenderParams";

/**
 * The wrapButton of the MUI radio enum renderer (ModelDataTypeEnumRadioRendererMUI), the
 * element an app puts around each radio button. React reports a missing key once per
 * parent component name and test file, so the multi-checkbox renderer has its own file.
 */

afterEach(() => {
	vi.restoreAllMocks();
});

const renderParams = (): ModelRenderParams<string> => ({
	field: "priority",
	value: "low",
	initialValue: "low",
	label: "Priority",
	touched: false,
	dirty: false,
	autoFocus: false,
	visibility: {
		disabled: false,
		hidden: false,
		editable: true,
		readOnly: false,
		required: false,
		grid: false,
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

// a wrapper as an app writes it, without a key
const unkeyedWrapper: ModelDataTypeEnumRadioRendererMUIWrapButtonFunc = (
	btn,
) => <div data-testid={"wrapper"}>{btn}</div>;

describe("ModelDataTypeEnumRadioRendererMUI: wrapButton", () => {
	it("[ISSUE-3501-ITEM-59] a wrapper without a key renders around each radio button, without a React warning about keys", () => {
		const errors = vi.spyOn(console, "error").mockImplementation(() => {});
		const renderer = new ModelDataTypeEnumRadioRendererMUI<string>(
			[
				{ value: "low", getLabel: () => "Low" },
				{ value: "medium", getLabel: () => "Medium" },
				{ value: "high", getLabel: () => "High" },
			],
			"low",
			false,
			unkeyedWrapper,
		);
		render(renderer.render(renderParams()));
		const wrappers = screen.getAllByTestId("wrapper");
		expect(wrappers).toHaveLength(3);
		["Low", "Medium", "High"].forEach((name, index) =>
			expect(
				within(wrappers[index]).getByRole("radio", { name }),
			).toBeInTheDocument(),
		);
		expect(errors).not.toHaveBeenCalled();
	});
});
