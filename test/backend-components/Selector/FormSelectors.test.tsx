/**
 * FormBackendSingleSelect and FormBackendMultiSelect inside a Form (formFixture): onAddNew
 * gets the form's current values, and what it returns is selected. Also which of the
 * unit's components and hooks the Selector index (and so the package root) exports.
 */
// first: BackendSingleSelect cannot be the first components-care module imported (ISSUE-3510-ITEM-17)
import "../../../src/standalone";
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { waitFor } from "@testing-library/react";
import * as SelectorIndex from "../../../src/backend-components/Selector";
import {
	FormBackendMultiSelect,
	FormBackendSingleSelect,
} from "../../../src/backend-components/Selector/FormSelectors";
import type { ModelUnknown } from "../../../src/backend-integration";
import type {
	BaseSelectorData,
	MultiSelectorData,
} from "../../../src/standalone";
import {
	capture,
	loaded,
	makeModel,
	mountForm,
	setupFormTests,
	Sink,
} from "../Form/formFixture";
import {
	combobox,
	conv,
	flush,
	openList,
	optionNames,
	peopleModel,
	pickOption,
	typeText,
} from "./backendSelectorFixture";

// jsdom has "ontouchstart" on window, so TextFieldWithHelp would add its touch Clear
// button next to Autocomplete's own one
vi.mock("../../../src/utils/isTouchDevice", () => ({ default: () => false }));

setupFormTests();

describe("FormBackendSingleSelect", () => {
	it("passes the form's current values to onAddNew and selects what it returns", async () => {
		const { model } = peopleModel();
		const onAddNew = vi.fn((): BaseSelectorData => ({
			value: "9",
			label: "New person",
		}));
		const onSelect = vi.fn();
		const sink: Sink = {};
		mountForm(
			makeModel(),
			capture(sink, () => (
				<FormBackendSingleSelect<ModelUnknown>
					model={model}
					modelToSelectorData={conv}
					label={"Person"}
					searchDebounceTime={0}
					selected={null}
					onSelect={onSelect}
					onAddNew={onAddNew}
				/>
			)),
		);
		await loaded(sink);
		await openList();
		await typeText("Zed");
		expect(optionNames()).toEqual(["Create"]);
		await pickOption("Create");
		expect(onAddNew).toHaveBeenCalledTimes(1);
		expect(onAddNew.mock.calls[0]).toEqual([
			expect.objectContaining({ id: "1", title: "T1" }),
		]);
		await waitFor(() => expect(onSelect).toHaveBeenCalledWith("9"));
	});

	it("offers no Create entry without onAddNew", async () => {
		const { model } = peopleModel();
		const sink: Sink = {};
		mountForm(
			makeModel(),
			capture(sink, () => (
				<FormBackendSingleSelect<ModelUnknown>
					model={model}
					modelToSelectorData={conv}
					label={"Person"}
					searchDebounceTime={0}
					selected={null}
				/>
			)),
		);
		await loaded(sink);
		await openList();
		await typeText("Zed");
		await flush();
		expect(optionNames()).not.toContain("Create");
		expect(combobox()).toBeInTheDocument();
	});
});

describe("FormBackendMultiSelect", () => {
	it("passes the form's current values to onAddNew and adds what it returns", async () => {
		const { model } = peopleModel();
		const onAddNew = vi.fn((): MultiSelectorData => ({
			value: "9",
			label: "New person",
		}));
		const onSelect = vi.fn();
		const sink: Sink = {};
		mountForm(
			makeModel(),
			capture(sink, () => (
				<FormBackendMultiSelect<ModelUnknown, MultiSelectorData>
					model={model}
					modelToSelectorData={conv}
					label={"People"}
					searchDebounceTime={0}
					selected={[]}
					onSelect={onSelect}
					onAddNew={onAddNew}
				/>
			)),
		);
		await loaded(sink);
		await openList();
		await typeText("Zed");
		await pickOption("Create");
		expect(onAddNew.mock.calls[0]).toEqual([
			expect.objectContaining({ id: "1", title: "T1" }),
		]);
		await waitFor(() =>
			expect(onSelect).toHaveBeenCalledWith(
				["9"],
				[{ value: "9", label: "New person" }],
			),
		);
	});
});

describe("Selector index exports", () => {
	it("exports the four backend selectors", () => {
		expect(SelectorIndex.BackendSingleSelect).toBeDefined();
		expect(SelectorIndex.BackendMultiSelect).toBeDefined();
		expect(SelectorIndex.BackendMultipleSelect).toBeDefined();
		expect(SelectorIndex.BackendMultiSelectWithTags).toBeDefined();
	});

	it("[ISSUE-3510-ITEM-18] exports BackendDataGridMultiSelect, the Form selectors and useSelectedCache", () => {
		const exported = SelectorIndex as Record<string, unknown>;
		expect(exported.BackendDataGridMultiSelect).toBeDefined();
		expect(exported.FormBackendSingleSelect).toBeDefined();
		expect(exported.FormBackendMultiSelect).toBeDefined();
		expect(exported.useSelectedCache).toBeDefined();
	});
});
