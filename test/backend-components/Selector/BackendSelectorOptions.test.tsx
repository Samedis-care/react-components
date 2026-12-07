/**
 * The options the backend selectors share, over a model of people
 * (backendSelectorFixture): which props BackendMultipleSelect and BackendSingleSelect's
 * theme take, how BackendMultiSelectWithTags loads its records, and how BackendSingleSelect
 * reports a pick while free text is shown.
 */
import React, { useState } from "react";
import { describe, expect, expectTypeOf, it, vi } from "vitest";
import {
	act,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { Framework } from "../../../src/framework";
import BackendSingleSelect, {
	BackendSingleSelectThemeProps,
} from "../../../src/backend-components/Selector/BackendSingleSelect";
import type { BackendMultiSelectProps } from "../../../src/backend-components/Selector/BackendMultiSelect";
import type { BackendMultipleSelectProps } from "../../../src/backend-components/Selector/BackendMultipleSelect";
import BackendMultiSelectWithTags, {
	BackendMultiSelectWithTagsProps,
} from "../../../src/backend-components/Selector/BackendMultiSelectWithTags";
import type { ModelUnknown } from "../../../src/backend-integration";
import type { MultiSelectorData } from "../../../src/standalone";
import { PartialExcept } from "../../../src/utils/distributiveOmit";
import { setupFormTests } from "../Form/formFixture";
import {
	combobox,
	conv,
	flush,
	openList,
	peopleModel,
	pickOption,
	removeButtons,
	SelectorTestConnector,
	typeText,
} from "./backendSelectorFixture";

// jsdom has "ontouchstart" on window, so TextFieldWithHelp would add its touch Clear
// button next to Autocomplete's own one
vi.mock("../../../src/utils/isTouchDevice", () => ({ default: () => false }));

setupFormTests();

type M = ModelUnknown;
type Multi = MultiSelectorData;

/**
 * The ids the connector looked up, sorted: `batch:<id>` for one in an `id inSet` query (a
 * batch may hold the ids of several lookups), `read:<id>` for a single lookup
 */
const lookups = (connector: SelectorTestConnector) =>
	connector.log
		.flatMap((entry) =>
			entry.startsWith("read:")
				? [entry]
				: entry.includes(":ids=")
					? entry
							.split(":ids=")[1]
							.split(",")
							.map((id) => "batch:" + id)
					: [],
		)
		.sort();

const searches = (connector: SelectorTestConnector) =>
	connector.log.filter(
		(entry) => !entry.startsWith("read:") && !entry.includes(":ids="),
	);

type TagsProps = PartialExcept<
	BackendMultiSelectWithTagsProps<M, M, Multi, Multi>,
	"switchFilterNameGroup" | "switchFilterNameData" | "switchLabel"
> & { groupModel: M; dataModel: M };

const tags = (props: TagsProps) => (
	<Framework>
		<BackendMultiSelectWithTags<M, M, Multi, Multi>
			title={"Members"}
			searchInputLabel={"Add a person"}
			convGroup={conv}
			convData={conv}
			getGroupDataEntries={() => []}
			groupSearchDebounceTime={0}
			dataSearchDebounceTime={0}
			selected={[]}
			{...props}
		/>
	</Framework>
);

/** the group field and the data field of BackendMultiSelectWithTags */
const tagInputs = () => {
	const [group, data] = screen.getAllByRole<HTMLInputElement>("combobox");
	return { group, data };
};

/** an LRU option set whose storage holds the given ids */
const storedLru = (storageKey: string, ids: string[]) => {
	localStorage.setItem(storageKey, JSON.stringify(ids));
	return { storageKey, count: 5, forceQuery: false };
};

/** two teams, the groups of BackendMultiSelectWithTags */
const teams = () =>
	peopleModel([
		{ id: "A", name: "Team A" },
		{ id: "B", name: "Team B" },
	]);

describe("BackendMultiSelectWithTags takes the options of the other backend selectors", () => {
	it("[ISSUE-3510-ITEM-22] onLoadError labels a selected id whose record fails to load, or drops it with null", async () => {
		const group = teams();
		const data = peopleModel();
		const onChange = vi.fn();
		const onLoadError = vi.fn((_error: Error, id: string) =>
			id === "8" ? "Gone" : null,
		);
		render(
			tags({
				groupModel: group.model,
				dataModel: data.model,
				selected: ["1", "8", "9"],
				onChange,
				onLoadError,
			}),
		);
		await waitFor(() =>
			expect(onChange).toHaveBeenCalledWith(
				["1", "8"],
				[
					{ value: "1", label: "Alice" },
					expect.objectContaining({ value: "8", label: "Gone" }),
				],
			),
		);
		expect(onLoadError.mock.calls.map(([, id]) => id).sort()).toEqual([
			"8",
			"9",
		]);
		expect(removeButtons()).toEqual(["Remove Alice", "Remove Gone"]);
	});

	it("[ISSUE-3510-ITEM-22] dataModelFetch loads the selected records and the data LRU entries; dataModel only searches", async () => {
		const group = teams();
		const data = peopleModel();
		const dataFetch = peopleModel();
		render(
			tags({
				groupModel: group.model,
				dataModel: data.model,
				dataModelFetch: dataFetch.model,
				selected: ["1"],
				lruData: storedLru("u-3510-22-data-fetch", ["2"]),
			}),
		);
		await waitFor(() => expect(removeButtons()).toEqual(["Remove Alice"]));
		await openList(tagInputs().data);
		await waitFor(() =>
			expect(screen.getByRole("option", { name: "Bob" })).toBeInTheDocument(),
		);
		expect(lookups(data.connector)).toEqual([]);
		expect(lookups(dataFetch.connector)).toEqual(["batch:1", "batch:2"]);
		await typeText("Car", tagInputs().data);
		await waitFor(() =>
			expect(searches(data.connector)).toContain("index:Car"),
		);
		expect(searches(dataFetch.connector)).toEqual([]);
	});

	it("[ISSUE-3510-ITEM-22] groupModelFetch loads the picked group's record and the group LRU entries; groupModel only searches", async () => {
		const group = teams();
		const groupFetch = teams();
		const data = peopleModel();
		const getGroupDataEntries = vi.fn(() => [{ value: "2", label: "Bob" }]);
		const onChange = vi.fn();
		render(
			tags({
				groupModel: group.model,
				groupModelFetch: groupFetch.model,
				dataModel: data.model,
				getGroupDataEntries,
				onChange,
				lruGroup: storedLru("u-3510-22-group-fetch", ["B"]),
			}),
		);
		await flush();
		await openList(tagInputs().group);
		await waitFor(() =>
			expect(
				screen.getByRole("option", { name: "Team B" }),
			).toBeInTheDocument(),
		);
		await typeText("Team A", tagInputs().group);
		await pickOption("Team A");
		await waitFor(() =>
			expect(onChange).toHaveBeenCalledWith(
				["2"],
				[{ value: "2", label: "Bob" }],
			),
		);
		expect(getGroupDataEntries).toHaveBeenCalledWith([
			expect.objectContaining({ id: "A", name: "Team A" }),
			expect.anything(),
		]);
		expect(lookups(group.connector)).toEqual([]);
		// the LRU entries batched (Team A since its pick), the picked group with read (its
		// model does not enable batching)
		expect(lookups(groupFetch.connector)).toEqual([
			"batch:A",
			"batch:B",
			"read:A",
		]);
		expect(searches(groupFetch.connector)).toEqual([]);
	});

	it("[ISSUE-3510-ITEM-22] the LRU entries are looked up batched, as the selected records are, also over models without enableRequestBatching", async () => {
		const group = teams();
		const data = peopleModel();
		render(
			tags({
				groupModel: group.model,
				dataModel: data.model,
				selected: ["1"],
				lruGroup: storedLru("u-3510-22-batched-group", ["B"]),
				lruData: storedLru("u-3510-22-batched-data", ["2"]),
			}),
		);
		await waitFor(() => expect(removeButtons()).toEqual(["Remove Alice"]));
		await openList(tagInputs().group);
		await waitFor(() =>
			expect(
				screen.getByRole("option", { name: "Team B" }),
			).toBeInTheDocument(),
		);
		await openList(tagInputs().data);
		await waitFor(() =>
			expect(screen.getByRole("option", { name: "Bob" })).toBeInTheDocument(),
		);
		expect(lookups(group.connector)).toEqual(["batch:B"]);
		expect(lookups(data.connector)).toEqual(["batch:1", "batch:2"]);
	});

	it("[ISSUE-3510-ITEM-22] disableRequestBatching loads the selected records, the LRU entries and the picked group with read", async () => {
		const group = teams();
		const data = peopleModel();
		const getGroupDataEntries = vi.fn(() => [{ value: "2", label: "Bob" }]);
		render(
			tags({
				groupModel: group.model,
				dataModel: data.model,
				selected: ["1"],
				getGroupDataEntries,
				disableRequestBatching: true,
				lruGroup: storedLru("u-3510-22-unbatched-group", ["B"]),
				lruData: storedLru("u-3510-22-unbatched-data", ["3"]),
			}),
		);
		await waitFor(() => expect(removeButtons()).toEqual(["Remove Alice"]));
		await openList(tagInputs().data);
		await waitFor(() =>
			expect(screen.getByRole("option", { name: "Carol" })).toBeInTheDocument(),
		);
		await openList(tagInputs().group);
		await waitFor(() =>
			expect(
				screen.getByRole("option", { name: "Team B" }),
			).toBeInTheDocument(),
		);
		await typeText("Team A", tagInputs().group);
		await pickOption("Team A");
		await waitFor(() => expect(getGroupDataEntries).toHaveBeenCalled());
		expect(lookups(data.connector)).toEqual(["read:1", "read:3"]);
		expect(lookups(group.connector)).toEqual(["read:A", "read:B"]);
	});

	it("[ISSUE-3510-ITEM-22] both searches ask for searchResultLimit rows, 25 by default", async () => {
		const run = async (searchResultLimit?: number) => {
			const group = teams();
			const data = peopleModel();
			const { unmount } = render(
				tags({
					groupModel: group.model,
					dataModel: data.model,
					searchResultLimit,
				}),
			);
			await flush();
			await openList(tagInputs().group);
			await typeText("Team", tagInputs().group);
			await openList(tagInputs().data);
			await typeText("Al", tagInputs().data);
			await waitFor(() =>
				expect(searches(data.connector)).toContain("index:Al"),
			);
			unmount();
			return [
				...new Set(
					[...group.connector.params, ...data.connector.params].map(
						(params) => params.rows,
					),
				),
			];
		};
		expect(await run()).toEqual([25]);
		expect(await run(2)).toEqual([2]);
	});
});

describe("BackendMultipleSelect takes no props it has no use for", () => {
	it("[ISSUE-3510-ITEM-22] MultiSelect's list props are no props of BackendMultipleSelect, which shows no list", () => {
		type ListOnly =
			| "selectedEntryRenderer"
			| "selectedSort"
			| "confirmDelete"
			| "added"
			| "removed";
		expectTypeOf<
			Extract<keyof BackendMultipleSelectProps<M, Multi>, ListOnly>
		>().toBeNever();
		// BackendMultiSelect lists the selection, so it keeps them
		expectTypeOf<
			Extract<keyof BackendMultiSelectProps<M, Multi>, ListOnly>
		>().toEqualTypeOf<ListOnly>();
	});
});

describe("BackendSingleSelect: free text", () => {
	it("[ISSUE-3510-ITEM-22] freeSolo is no theme default of BackendSingleSelect, which throws without onSelectFreeSolo", () => {
		expectTypeOf<
			Extract<keyof BackendSingleSelectThemeProps, "freeSolo">
		>().toBeNever();
	});

	/**
	 * A parent that keeps the id and the free text apart, as a form with an id field and a
	 * name field does, and logs what the field reports
	 */
	const FreeTextParent = (props: {
		model: M;
		log: [string, string | null][];
	}) => {
		const { model, log } = props;
		const [id, setId] = useState<string | null>(null);
		const [text, setText] = useState<string | null>("Dr. Who");
		return (
			<BackendSingleSelect
				model={model}
				modelToSelectorData={conv}
				label={"Trainer"}
				searchDebounceTime={0}
				freeSolo
				selected={id}
				selectedFreeSolo={text}
				onSelect={(value) => {
					log.push(["onSelect", value]);
					setId(value);
				}}
				onSelectFreeSolo={(value) => {
					log.push(["onSelectFreeSolo", value]);
					setText(value);
				}}
			/>
		);
	};

	it("[ISSUE-3510-ITEM-22] picking a record while free text is shown reports the free text as cleared, then the pick: a parent that keeps both shows the record", async () => {
		const { model } = peopleModel();
		const log: [string, string | null][] = [];
		render(
			<Framework>
				<FreeTextParent model={model} log={log} />
			</Framework>,
		);
		await flush();
		expect(combobox().value).toBe("Dr. Who");
		// the list holds the records of the empty search the field made when it mounted
		await openList();
		await pickOption("Alice");
		expect(log).toEqual([
			["onSelectFreeSolo", ""],
			["onSelect", "1"],
		]);
		expect(combobox().value).toBe("Alice");
	});

	it("[ISSUE-3510-ITEM-22] clearing the field while free text is shown reports the free text as cleared: the field is empty", async () => {
		const { model } = peopleModel();
		const log: [string, string | null][] = [];
		render(
			<Framework>
				<FreeTextParent model={model} log={log} />
			</Framework>,
		);
		await flush();
		expect(combobox().value).toBe("Dr. Who");
		// the Clear button shows while the field has the focus (or the pointer)
		act(() => combobox().focus());
		fireEvent.click(screen.getByRole("button", { name: "Clear" }));
		await flush();
		expect(log).toEqual([
			["onSelectFreeSolo", ""],
			["onSelect", null],
		]);
		expect(combobox().value).toBe("");
	});

	it("[ISSUE-3510-ITEM-22] committing free text reports only the text, and a pick while a record is shown only the pick", async () => {
		const { model } = peopleModel();
		const log: [string, string | null][] = [];
		render(
			<Framework>
				<FreeTextParent model={model} log={log} />
			</Framework>,
		);
		await flush();
		await openList();
		await pickOption("Alice");
		log.length = 0;
		await openList();
		await typeText("Bo");
		await pickOption("Bob");
		await openList();
		await typeText("Dr. No");
		await pickOption("Dr. No");
		expect(log).toEqual([
			["onSelect", "2"],
			["onSelectFreeSolo", "Dr. No"],
		]);
	});
});
