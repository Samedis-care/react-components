import React, { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
} from "@testing-library/react";
import RendererEnumMultiSelect from "../../src/backend-integration/Model/Types/Renderers/RendererEnumMultiSelect";
import type ModelRenderParams from "../../src/backend-integration/Model/RenderParams";
import type { AdvancedMultiEnumValue } from "../../src/backend-integration/Model/Types/TypeEnumMulti";
import { getStringLabel } from "../../src/standalone/Selector/BaseSelector";
import type { MultiSelectorData } from "../../src/standalone/Selector/MultiSelect";
import type { MultiSelectEntryProps } from "../../src/standalone/Selector/MultiSelectEntry";

/**
 * The enum multi select renderer (ModelDataTypeEnumMultiSelectRenderer) rendered on its
 * own, with the field's value held in a state as a form holds it.
 */

afterEach(cleanup);

/** lets the option loads started by the last event settle */
const flush = async () => {
	for (let i = 0; i < 10; i++) await act(() => Promise.resolve());
};

const renderParams = (
	value: string[],
	handleChange: ModelRenderParams<string[]>["handleChange"],
): ModelRenderParams<string[]> => ({
	field: "status",
	value,
	initialValue: value,
	label: "Status",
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
	handleChange,
	handleBlur: vi.fn(),
	errorMsg: null,
	warningMsg: null,
	setError: vi.fn(),
	setFieldValue: vi.fn(),
	setFieldTouched: vi.fn(),
	values: {},
});

// "Retired" is retired from new picks; "Limited use" is a value the app disables itself
const VALUES: AdvancedMultiEnumValue[] = [
	{ value: "active", getLabel: () => "Active" },
	{ value: "limited", getLabel: () => "Limited use", isDisabled: true },
	{ value: "retired", getLabel: () => "Retired", invisible: true },
	{ value: "broken", getLabel: () => "Out of order" },
];

/** the field, with its value in a state that handleChange sets */
const Host = (props: {
	renderer: RendererEnumMultiSelect;
	initial: string[];
	onChange?: (value: string[]) => void;
}) => {
	const { renderer, initial, onChange } = props;
	const [value, setValue] = useState(initial);
	return renderer.render(
		renderParams(value, (_field, next: string[]) => {
			onChange?.(next);
			setValue(next);
		}),
	);
};

/** focuses the search field and opens the list of options */
const openOptions = async () => {
	const input = screen.getByRole("combobox", { name: "Status" });
	act(() => input.focus());
	fireEvent.mouseDown(input);
	await flush();
};

const optionLabels = () =>
	screen.queryAllByRole("option").map((option) => option.textContent);

/** a selected entry that shows what the multi select hands it */
const DataEntry = (props: MultiSelectEntryProps<MultiSelectorData>) => (
	<li data-value={props.data.value} data-disabled={!!props.data.isDisabled}>
		{getStringLabel(props.data)}
	</li>
);

describe("ModelDataTypeEnumMultiSelectRenderer", () => {
	it("[ISSUE-3501-ITEM-58] a held invisible value reaches the multi select disabled, as the enum select marks it", async () => {
		const { container } = render(
			<Host
				renderer={
					new RendererEnumMultiSelect(VALUES, {
						selectedEntryRenderer: DataEntry,
					})
				}
				initial={["retired", "limited", "active"]}
			/>,
		);
		await flush();
		const disabledOf = (value: string) =>
			container
				.querySelector(`li[data-value="${value}"]`)
				?.getAttribute("data-disabled");
		expect(disabledOf("retired")).toBe("true");
		// a value's own isDisabled is kept, and the others stay enabled
		expect(disabledOf("limited")).toBe("true");
		expect(disabledOf("active")).toBe("false");
	});

	it("[ISSUE-3501-ITEM-58] a held invisible value keeps its remove button, and once removed it is not offered again", async () => {
		const onChange = vi.fn();
		render(
			<Host
				renderer={new RendererEnumMultiSelect(VALUES)}
				initial={["retired", "active"]}
				onChange={onChange}
			/>,
		);
		await flush();
		// held, it is listed with the selected values, not among the options
		await openOptions();
		expect(optionLabels()).toEqual(["Limited use", "Out of order"]);
		expect(screen.getByRole("option", { name: "Limited use" })).toHaveAttribute(
			"aria-disabled",
			"true",
		);
		// a click focuses the button, which closes the list
		const remove = screen.getByRole("button", { name: "Remove Retired" });
		act(() => remove.focus());
		fireEvent.click(remove);
		await flush();
		expect(onChange).toHaveBeenLastCalledWith(["active"]);
		expect(
			screen.queryByRole("button", { name: "Remove Retired" }),
		).not.toBeInTheDocument();
		await openOptions();
		expect(optionLabels()).toEqual(["Limited use", "Out of order"]);
	});
});
