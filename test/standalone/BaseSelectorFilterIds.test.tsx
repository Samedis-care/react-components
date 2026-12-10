import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
} from "@testing-library/react";
import { createTheme, ThemeProvider } from "@mui/material";
import {
	BaseSelectorData,
	BaseSelectorLoadHandler,
	selectorLocalLoadHandler,
} from "../../src/standalone/Selector/BaseSelector";
import SingleSelect from "../../src/standalone/Selector/SingleSelect";

// jsdom has "ontouchstart" on window, so TextFieldWithHelp would add its touch
// Clear button next to Autocomplete's own one
vi.mock("../../src/utils/isTouchDevice", () => ({ default: () => false }));

afterEach(() => {
	cleanup();
});

const theme = createTheme();

/** lets the option loads started by the last event settle */
const flush = async () => {
	for (let i = 0; i < 10; i++) await act(() => Promise.resolve());
};

const COUNTRIES: BaseSelectorData[] = [
	{ value: "de", label: "Germany" },
	{ value: "fr", label: "France" },
	{ value: "gb", label: "United Kingdom" },
	{ value: "us", label: "United States" },
];
const GERMANY = COUNTRIES[0];

const combobox = () => screen.getByRole<HTMLInputElement>("combobox");
const optionTexts = () =>
	screen.queryAllByRole("option").map((option) => option.textContent ?? "");

/** a SingleSelect over COUNTRIES whose filterIds are set by rerendering it */
const renderSelect = (selected: BaseSelectorData | null = null) => {
	const onLoad = vi.fn<BaseSelectorLoadHandler<BaseSelectorData>>(
		selectorLocalLoadHandler(COUNTRIES),
	);
	const ui = (filterIds: string[]) => (
		<ThemeProvider theme={theme}>
			<SingleSelect
				label="Country"
				selected={selected}
				onSelect={() => {}}
				onLoad={onLoad}
				filterIds={filterIds}
			/>
		</ThemeProvider>
	);
	const { rerender } = render(ui([]));
	return {
		onLoad,
		setFilterIds: async (filterIds: string[]) => {
			rerender(ui(filterIds));
			await flush();
		},
	};
};

/** focuses the input (typing needs focus) and opens the list */
const open = async () => {
	const input = combobox();
	act(() => input.focus());
	fireEvent.mouseDown(input);
	await flush();
	return input;
};

const type = async (input: HTMLElement, text: string) => {
	fireEvent.change(input, { target: { value: text } });
	await flush();
};

describe("BaseSelector: filterIds changed after mount", () => {
	it("[ISSUE-3488-ITEM-10] loads the options for the typed search again, in the same field with its focus and text", async () => {
		const { onLoad, setFilterIds } = renderSelect();
		await flush();
		const input = await open();
		await type(input, "an");
		expect(optionTexts()).toEqual(["Germany", "France"]);

		await setFilterIds(["fr"]);

		expect(onLoad).toHaveBeenLastCalledWith("an", false);
		expect(optionTexts()).toEqual(["Germany"]);
		expect(combobox()).toBe(input);
		expect(input).toHaveFocus();
		expect(input).toHaveValue("an");
	});

	it("[ISSUE-3488-ITEM-10] loads the options for no search while a single select shows its selection", async () => {
		const { onLoad, setFilterIds } = renderSelect(GERMANY);
		await flush();
		const input = await open();
		expect(input).toHaveValue("Germany");

		await setFilterIds(["fr"]);

		expect(onLoad).toHaveBeenLastCalledWith("", false);
		expect(optionTexts()).toEqual([
			"Germany",
			"United Kingdom",
			"United States",
		]);
	});

	it("[ISSUE-3488-ITEM-10] loads the options for what was typed over a single select's selection", async () => {
		const { onLoad, setFilterIds } = renderSelect(GERMANY);
		await flush();
		const input = await open();
		await type(input, "Uni");

		await setFilterIds(["us"]);

		expect(onLoad).toHaveBeenLastCalledWith("Uni", false);
		expect(optionTexts()).not.toContain("United States");
		expect(optionTexts()).toContain("United Kingdom");
	});

	it("[ISSUE-3488-ITEM-10] does not load again for a new array with the same ids", async () => {
		const { onLoad, setFilterIds } = renderSelect();
		await flush();
		await setFilterIds(["fr"]);
		const loads = onLoad.mock.calls.length;

		await setFilterIds(["fr"]);

		expect(onLoad).toHaveBeenCalledTimes(loads);
	});
});
