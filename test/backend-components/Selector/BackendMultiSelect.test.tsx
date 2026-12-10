/**
 * The multi selectors over a model of people (backendSelectorFixture): BackendMultiSelect
 * and its display cache useSelectedCache (shared with BackendMultipleSelect and
 * BackendMultiSelectWithTags): how the selected ids are resolved and listed.
 */
import React, { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import {
	act,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { Framework } from "../../../src/framework";
import BackendMultiSelect, {
	BackendMultiSelectProps,
} from "../../../src/backend-components/Selector/BackendMultiSelect";
import BackendMultipleSelect from "../../../src/backend-components/Selector/BackendMultipleSelect";
import BackendMultiSelectWithTags from "../../../src/backend-components/Selector/BackendMultiSelectWithTags";
import {
	ModelDataTypeBackendMultiSelectRenderer,
	type ModelUnknown,
} from "../../../src/backend-integration";
import FormField from "../../../src/backend-components/Form/Field";
import MockConnector from "../../../src/stories/test-utils/MockConnector";
import type { MultiSelectorData } from "../../../src/standalone";
import { PartialExcept } from "../../../src/utils/distributiveOmit";
import {
	capture,
	editRequired,
	loaded,
	makeModel,
	mountForm,
	recordData,
	setupFormTests,
	type Sink,
	trySubmit,
} from "../Form/formFixture";
import {
	collectUnhandled,
	combobox,
	conv,
	convNamed,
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

type Props = PartialExcept<
	BackendMultiSelectProps<ModelUnknown, MultiSelectorData>,
	"switchFilterName" | "switchLabel" | "defaultSwitchValue"
> & {
	model: ModelUnknown;
};

const field = (props: Props) => (
	<BackendMultiSelect<ModelUnknown, MultiSelectorData>
		modelToSelectorData={conv}
		label={"People"}
		searchDebounceTime={0}
		selected={[]}
		{...props}
	/>
);

const ui = (props: Props) => <Framework>{field(props)}</Framework>;

/** a parent that applies every onSelect to selected; `current` holds the latest value */
const makeParent = () => {
	const state = { current: [] as string[] };
	const Parent = ({
		initial = [],
		onSelect,
		...props
	}: Props & { initial?: string[] }) => {
		const [selected, setSelected] = useState<string[]>(initial);
		state.current = selected;
		return field({
			...props,
			selected,
			onSelect: (ids, raw) => {
				onSelect?.(ids, raw);
				setSelected(ids);
			},
		});
	};
	return { Parent, state };
};

const lookups = (connector: SelectorTestConnector) =>
	connector.log.filter(
		(entry) => entry.startsWith("read:") || entry.includes(":ids="),
	);

/**
 * Alice, Bob and Carol, Bob without his name: convNamed fails for this record of Bob, not
 * for the one the backend has
 */
const initialWithoutBobsName = () => [
	{ id: "1", name: "Alice" },
	{ id: "2" },
	{ id: "3", name: "Carol" },
];

// ---------------------------------------------------------------------------
// Bugs (each test asserts the correct behavior and fails until it is fixed)
// ---------------------------------------------------------------------------

describe("BackendMultiSelect bugs", () => {
	it("[ISSUE-3510-ITEM-2] an id dropped by onLoadError does not undo a pick made while it loaded", async () => {
		const { model, connector } = peopleModel();
		connector.fail["1"] = new Error("gone");
		const release = connector.hold("1");
		const { Parent, state } = makeParent();
		render(
			<Framework>
				<Parent
					model={model}
					initial={["1"]}
					onLoadError={() => null}
					disableRequestBatching
				/>
			</Framework>,
		);
		await flush();
		await openList();
		await typeText("Bo");
		await pickOption("Bob");
		expect(state.current).toEqual(["1", "2"]);
		await release();
		expect(state.current).toEqual(["2"]);
	});

	it("[ISSUE-3510-ITEM-2] an id dropped by onLoadError does not bring back an entry removed while it loaded", async () => {
		const { model, connector } = peopleModel();
		connector.fail["1"] = new Error("gone");
		const release = connector.hold("1");
		const { Parent, state } = makeParent();
		render(
			<Framework>
				<Parent
					model={model}
					initial={["1", "2"]}
					onLoadError={() => null}
					disableRequestBatching
				/>
			</Framework>,
		);
		await flush();
		// the second entry is Bob's (by position: while 1 loads it may read "Loading…" too)
		fireEvent.click(screen.getAllByRole("button", { name: /^Remove / })[1]);
		await flush();
		expect(state.current).toEqual(["1"]);
		await release();
		expect(state.current).toEqual([]);
	});

	it("[ISSUE-3510-ITEM-2] a record picked again while its earlier lookup failed is not dropped", async () => {
		const { model, connector } = peopleModel();
		// reading 1 fails (e.g. modelFetch is another endpoint), the search still lists Alice
		connector.fail["1"] = new Error("gone");
		const release = connector.hold("1");
		const { Parent, state } = makeParent();
		render(
			<Framework>
				<Parent
					model={model}
					initial={["1"]}
					onLoadError={() => null}
					disableRequestBatching
				/>
			</Framework>,
		);
		await flush();
		fireEvent.click(screen.getByRole("button", { name: /^Remove / }));
		await flush();
		expect(state.current).toEqual([]);
		await openList();
		await typeText("Al");
		await pickOption("Alice");
		expect(state.current).toEqual(["1"]);
		await release();
		expect(state.current).toEqual(["1"]);
		expect(removeButtons()).toEqual(["Remove Alice"]);
	});

	it("[ISSUE-3510-ITEM-2] an id that two lookups drop before the parent renders is reported once", async () => {
		const { model, connector } = peopleModel();
		const release = connector.hold("9");
		const onSelect = vi.fn<(ids: string[], raw: MultiSelectorData[]) => void>();
		const props = {
			model,
			onSelect,
			onLoadError: () => null,
			disableRequestBatching: true,
		};
		const { rerender } = render(ui({ ...props, selected: ["9"] }));
		await flush();
		// an outside change while 9 loads: the field looks 9 up for the new selection too
		rerender(ui({ ...props, selected: ["9", "2"] }));
		await flush();
		await release();
		expect(onSelect.mock.calls.map(([ids]) => ids)).toEqual([["2"]]);
	});

	it("[ISSUE-3510-ITEM-2] an id dropped after the field unmounted is not reported", async () => {
		const { model, connector } = peopleModel();
		connector.fail["1"] = new Error("gone");
		const release = connector.hold("1");
		const onSelect = vi.fn();
		const { unmount } = render(
			ui({
				model,
				selected: ["1", "2"],
				onSelect,
				onLoadError: () => null,
				disableRequestBatching: true,
			}),
		);
		await flush();
		unmount();
		await release();
		expect(onSelect).not.toHaveBeenCalled();
	});

	it("[ISSUE-3510-ITEM-5] an entry that cannot be loaded is not named by the developer message", async () => {
		const { model } = peopleModel();
		render(ui({ model, selected: ["9", "2"] }));
		await waitFor(() => expect(removeButtons()).toContain("Remove Bob"));
		removeButtons().forEach((name) =>
			expect(name).not.toMatch(/\[Components-Care\]/),
		);
	});

	it("[ISSUE-3510-ITEM-5] an entry that cannot be loaded marks the field invalid until it is removed", async () => {
		const { model } = peopleModel();
		const { Parent, state } = makeParent();
		render(
			<Framework>
				<Parent model={model} initial={["9", "2"]} />
			</Framework>,
		);
		await waitFor(() =>
			expect(removeButtons()).toEqual(["Remove Unknown entry", "Remove Bob"]),
		);
		expect(combobox()).toHaveAttribute("aria-invalid", "true");
		fireEvent.click(
			screen.getByRole("button", { name: "Remove Unknown entry" }),
		);
		await flush();
		expect(state.current).toEqual(["2"]);
		expect(combobox()).toHaveAttribute("aria-invalid", "false");
	});

	it("[ISSUE-3510-ITEM-5] onSelect's raw reports an entry that cannot be loaded as its id and label", async () => {
		const { model } = peopleModel();
		const onSelect = vi.fn();
		const { Parent } = makeParent();
		render(
			<Framework>
				<Parent model={model} initial={["9", "2"]} onSelect={onSelect} />
			</Framework>,
		);
		await waitFor(() => expect(removeButtons()).toContain("Remove Bob"));
		fireEvent.click(screen.getByRole("button", { name: "Remove Bob" }));
		await flush();
		expect(onSelect.mock.calls).toEqual([
			[["9"], [{ value: "9", label: "Unknown entry" }]],
		]);
		expect(combobox()).toHaveAttribute("aria-invalid", "true");
	});

	it("[ISSUE-3510-ITEM-5] BackendMultipleSelect: an entry that cannot be loaded marks the field invalid", async () => {
		const { model } = peopleModel();
		render(
			<Framework>
				<BackendMultipleSelect<ModelUnknown, MultiSelectorData>
					model={model}
					modelToSelectorData={conv}
					label={"Departments"}
					searchDebounceTime={0}
					selected={["9", "2"]}
				/>
			</Framework>,
		);
		await waitFor(() => expect(combobox().value).toMatch(/Bob/));
		expect(combobox().value.trim()).toBe("Unknown entry, Bob");
		expect(combobox()).toHaveAttribute("aria-invalid", "true");
	});

	it("[ISSUE-3510-ITEM-6] an id that matches an additionalOptions entry is listed from that entry, without a lookup", async () => {
		const { model, connector } = peopleModel();
		render(
			ui({
				model,
				selected: ["none", "2"],
				additionalOptions: [{ value: "none", label: "No department" }],
			}),
		);
		await waitFor(() => expect(removeButtons()).toContain("Remove Bob"));
		expect(removeButtons()).toEqual(["Remove No department", "Remove Bob"]);
		expect(lookups(connector)).toEqual(["index::ids=2"]);
	});

	it("[ISSUE-3510-ITEM-6] an additionalOptions id is not dropped by onLoadError when the field mounts", async () => {
		const { model } = peopleModel();
		const onSelect = vi.fn();
		render(
			ui({
				model,
				selected: ["none", "2"],
				additionalOptions: [{ value: "none", label: "No department" }],
				onLoadError: () => null,
				onSelect,
			}),
		);
		await waitFor(() => expect(removeButtons()).toContain("Remove Bob"));
		expect(onSelect).not.toHaveBeenCalled();
	});

	it("[ISSUE-3510-ITEM-6] a drop by onLoadError keeps an additionalOptions id and reports it with its entry", async () => {
		const { model, connector } = peopleModel();
		const onSelect = vi.fn();
		render(
			ui({
				model,
				selected: ["none", "9"],
				additionalOptions: [{ value: "none", label: "No department" }],
				onLoadError: () => null,
				onSelect,
				disableRequestBatching: true,
			}),
		);
		await waitFor(() => expect(onSelect).toHaveBeenCalled());
		expect(onSelect.mock.calls).toEqual([
			[["none"], [{ value: "none", label: "No department" }]],
		]);
		expect(lookups(connector)).toEqual(["read:9"]);
	});

	it("[ISSUE-3510-ITEM-6] BackendMultipleSelect shows an additionalOptions id from that entry, without a lookup", async () => {
		const { model, connector } = peopleModel();
		render(
			<Framework>
				<BackendMultipleSelect<ModelUnknown, MultiSelectorData>
					model={model}
					modelToSelectorData={conv}
					label={"Departments"}
					searchDebounceTime={0}
					selected={["none", "2"]}
					additionalOptions={[{ value: "none", label: "No department" }]}
				/>
			</Framework>,
		);
		await waitFor(() => expect(combobox().value).toMatch(/Bob/));
		expect(combobox().value.trim()).toBe("No department, Bob");
		expect(lookups(connector)).toEqual(["index::ids=2"]);
	});

	it("[ISSUE-3510-ITEM-7] an id dropped by onLoadError is not listed as 'Loading…' when the selection cannot be updated", async () => {
		const { model, connector } = peopleModel();
		connector.fail["1"] = new Error("gone");
		render(
			ui({
				model,
				selected: ["1", "2"],
				onLoadError: () => null,
				disableRequestBatching: true,
			}),
		);
		await waitFor(() => expect(removeButtons()).toContain("Remove Bob"));
		expect(removeButtons()).toEqual(["Remove Bob"]);
	});

	it("[ISSUE-3510-ITEM-7] a removal after a drop the parent did not apply reports the selection without the dropped id", async () => {
		const { model, connector } = peopleModel();
		connector.fail["1"] = new Error("gone");
		const onSelect = vi.fn();
		render(
			ui({
				model,
				selected: ["1", "2"],
				onLoadError: () => null,
				onSelect,
				disableRequestBatching: true,
			}),
		);
		await waitFor(() => expect(onSelect).toHaveBeenCalled());
		fireEvent.click(screen.getByRole("button", { name: "Remove Bob" }));
		await flush();
		expect(onSelect.mock.calls).toEqual([
			[["2"], [{ value: "2", label: "Bob" }]],
			[[], []],
		]);
	});

	it("[ISSUE-3510-ITEM-7] BackendMultipleSelect: an id dropped by onLoadError is not listed as 'Loading…' when the selection cannot be updated", async () => {
		const { model, connector } = peopleModel();
		connector.fail["1"] = new Error("gone");
		render(
			<Framework>
				<BackendMultipleSelect<ModelUnknown, MultiSelectorData>
					model={model}
					modelToSelectorData={conv}
					label={"Departments"}
					searchDebounceTime={0}
					selected={["1", "2"]}
					onLoadError={() => null}
					disableRequestBatching
				/>
			</Framework>,
		);
		await flush();
		expect(connector.log).toContain("read:1");
		expect(combobox().value.trim()).toBe("Bob");
	});

	it("[ISSUE-3510-ITEM-14] an entry is listed as soon as its own lookup finished, not when the slowest one did", async () => {
		const { model, connector } = peopleModel();
		const release = connector.hold("1");
		render(ui({ model, selected: ["1", "2"], disableRequestBatching: true }));
		await flush();
		expect(connector.log).toContain("read:2");
		expect(removeButtons()).toContain("Remove Bob");
		await release();
		expect(removeButtons()).toEqual(["Remove Alice", "Remove Bob"]);
	});

	it("[ISSUE-3510-ITEM-14] the search field and the list of entries are busy while an entry loads", async () => {
		const { model, connector } = peopleModel();
		const release = connector.hold("1");
		render(ui({ model, selected: ["1", "2"], disableRequestBatching: true }));
		await flush();
		expect(combobox()).toHaveAttribute("aria-busy", "true");
		expect(screen.getByRole("list")).toHaveAttribute("aria-busy", "true");
		await release();
		expect(removeButtons()).toEqual(["Remove Alice", "Remove Bob"]);
		expect(combobox()).not.toHaveAttribute("aria-busy");
		expect(screen.getByRole("list")).not.toHaveAttribute("aria-busy");
	});

	it("[ISSUE-3510-ITEM-14] an id onLoadError drops leaves the list as soon as its lookup failed, and is reported with the entries once every lookup finished", async () => {
		const { model, connector } = peopleModel();
		const release = connector.hold("1");
		const onSelect = vi.fn();
		render(
			ui({
				model,
				selected: ["1", "2", "9"],
				onSelect,
				onLoadError: () => null,
				disableRequestBatching: true,
			}),
		);
		await flush();
		expect(connector.log).toContain("read:9");
		expect(removeButtons()).toEqual(["Remove Loading…", "Remove Bob"]);
		expect(onSelect).not.toHaveBeenCalled();
		await release();
		expect(onSelect.mock.calls).toEqual([
			[
				["1", "2"],
				[
					{ value: "1", label: "Alice" },
					{ value: "2", label: "Bob" },
				],
			],
		]);
		expect(removeButtons()).toEqual(["Remove Alice", "Remove Bob"]);
	});

	it("[ISSUE-3510-ITEM-14] BackendMultipleSelect: an entry is shown as soon as its own lookup finished, and the field is busy until all are", async () => {
		const { model, connector } = peopleModel();
		const release = connector.hold("1");
		render(
			<Framework>
				<BackendMultipleSelect<ModelUnknown, MultiSelectorData>
					model={model}
					modelToSelectorData={conv}
					label={"Departments"}
					searchDebounceTime={0}
					selected={["1", "2"]}
					disableRequestBatching
				/>
			</Framework>,
		);
		await flush();
		expect(combobox().value.trim()).toBe("Loading…, Bob");
		expect(combobox()).toHaveAttribute("aria-busy", "true");
		await release();
		expect(combobox().value.trim()).toBe("Alice, Bob");
		expect(combobox()).not.toHaveAttribute("aria-busy");
	});

	it("[ISSUE-3510-ITEM-14] BackendMultiSelectWithTags: the control is busy while a selected entry loads", async () => {
		const group = peopleModel([{ id: "A", name: "Team A" }]);
		const data = peopleModel();
		const release = data.connector.hold("1");
		render(
			<Framework>
				<BackendMultiSelectWithTags<
					ModelUnknown,
					ModelUnknown,
					MultiSelectorData,
					MultiSelectorData
				>
					title={"Members"}
					searchInputLabel={"Add a person"}
					groupModel={group.model}
					dataModel={data.model}
					convGroup={conv}
					convData={conv}
					getGroupDataEntries={() => []}
					groupSearchDebounceTime={0}
					dataSearchDebounceTime={0}
					selected={["1", "2"]}
				/>
			</Framework>,
		);
		await flush();
		const control = screen.getByRole("group", { name: "Members" });
		expect(control).toHaveAttribute("aria-busy", "true");
		await release();
		await waitFor(() =>
			expect(removeButtons()).toEqual(["Remove Alice", "Remove Bob"]),
		);
		expect(control).toHaveAttribute("aria-busy", "false");
	});

	it("[ISSUE-3510-ITEM-20] onSelect's raw does not pass a 'Loading…' placeholder off as an entry", async () => {
		const { model, connector } = peopleModel();
		const release = connector.hold("1");
		const onSelect = vi.fn();
		const { Parent } = makeParent();
		render(
			<Framework>
				<Parent
					model={model}
					initial={["1"]}
					onSelect={onSelect}
					disableRequestBatching
				/>
			</Framework>,
		);
		await flush();
		await openList();
		await typeText("Bo");
		await pickOption("Bob");
		expect(onSelect.mock.calls[0][0]).toEqual(["1", "2"]);
		const raw = onSelect.mock.calls[0][1] as MultiSelectorData[];
		expect(raw).toContainEqual({ value: "2", label: "Bob" });
		// a still-loading entry is either left out of raw or recognisably marked
		expect(raw).not.toContainEqual({ value: "1", label: "Loading…" });
		await release();
	});

	it("[ISSUE-3510-ITEM-20] a pick and a removal while an entry loads report its id without an entry", async () => {
		const { model, connector } = peopleModel();
		const release = connector.hold("1");
		const onSelect = vi.fn();
		const { Parent } = makeParent();
		render(
			<Framework>
				<Parent
					model={model}
					initial={["1"]}
					onSelect={onSelect}
					disableRequestBatching
				/>
			</Framework>,
		);
		await flush();
		await openList();
		await typeText("Bo");
		await pickOption("Bob");
		fireEvent.click(screen.getByRole("button", { name: "Remove Bob" }));
		await flush();
		await release();
		expect(onSelect.mock.calls).toEqual([
			[["1", "2"], [{ value: "2", label: "Bob" }]],
			[["1"], []],
		]);
		expect(removeButtons()).toEqual(["Remove Alice"]);
	});

	it("[ISSUE-3510-ITEM-20] a drop by onLoadError does not report the 'Loading…' entry a pick handed back", async () => {
		const { model, connector } = peopleModel();
		const release = connector.hold("1");
		const onSelect = vi.fn();
		const props = {
			model,
			onSelect,
			onLoadError: () => null,
			disableRequestBatching: true,
		};
		const { rerender } = render(ui({ ...props, selected: ["1"] }));
		await flush();
		await openList();
		await typeText("Bo");
		await pickOption("Bob");
		rerender(ui({ ...props, selected: ["1", "2"] }));
		await flush();
		// 9 does not exist: onLoadError drops it
		rerender(ui({ ...props, selected: ["1", "2", "9"] }));
		await flush();
		await release();
		expect(onSelect.mock.calls).toEqual([
			[["1", "2"], [{ value: "2", label: "Bob" }]],
			[["1", "2"], [{ value: "2", label: "Bob" }]],
		]);
	});

	it("[ISSUE-3510-ITEM-20] BackendMultiSelectWithTags: a group pick that ends after an entry loaded neither reports nor lists that entry as 'Loading…'", async () => {
		const group = peopleModel([{ id: "A", name: "Team A" }]);
		const data = peopleModel();
		const releaseAlice = data.connector.hold("1");
		const releaseTeam = group.connector.hold("A");
		const onChange = vi.fn();
		const getGroupDataEntries = () => [{ value: "2", label: "Bob" }];
		const Parent = () => {
			const [selected, setSelected] = useState<string[]>(["1"]);
			return (
				<BackendMultiSelectWithTags<
					ModelUnknown,
					ModelUnknown,
					MultiSelectorData,
					MultiSelectorData
				>
					title={"Members"}
					searchInputLabel={"Add a person"}
					groupModel={group.model}
					dataModel={data.model}
					convGroup={conv}
					convData={conv}
					getGroupDataEntries={getGroupDataEntries}
					groupSearchDebounceTime={0}
					dataSearchDebounceTime={0}
					selected={selected}
					onChange={(ids, raw) => {
						onChange(ids, raw);
						setSelected(ids);
					}}
				/>
			);
		};
		render(
			<Framework>
				<Parent />
			</Framework>,
		);
		await flush();
		const groupInput = screen.getAllByRole<HTMLInputElement>("combobox")[0];
		await openList(groupInput);
		await typeText("Team", groupInput);
		// the group's entries load while Alice does, and arrive after her
		await pickOption(/Team A/);
		await releaseAlice();
		expect(removeButtons()).toEqual(["Remove Alice"]);
		await releaseTeam();
		// the group's entries are merged into the selection as it is when they arrive:
		// Alice by then is her entry, not the placeholder listed at the pick
		expect(onChange.mock.calls).toEqual([
			[
				["1", "2"],
				[
					{ value: "1", label: "Alice" },
					{ value: "2", label: "Bob" },
				],
			],
		]);
		expect(removeButtons()).toEqual(["Remove Alice", "Remove Bob"]);
	});

	it("[ISSUE-3510-ITEM-24] an initialData record whose modelToSelectorData rejects gets the load-error label, the others are shown, and nothing is left unhandled", async () => {
		const { model, connector } = peopleModel();
		const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
		const unhandled = await collectUnhandled(async () => {
			render(
				ui({
					model,
					selected: ["1", "2", "3"],
					initialData: initialWithoutBobsName(),
					modelToSelectorData: (record) =>
						Promise.resolve().then(() => convNamed(record)),
				}),
			);
			await flush();
		});
		expect({
			unhandled: unhandled.map(String),
			entries: removeButtons(),
			lookups: lookups(connector),
		}).toEqual({
			unhandled: [],
			entries: [
				"Remove Alice",
				"Remove Error while fetching data",
				"Remove Carol",
			],
			lookups: [],
		});
		expect(warn).toHaveBeenCalledWith(
			expect.stringContaining("record 2"),
			expect.objectContaining({ message: "Record 2 has no name" }),
		);
	});

	it("[ISSUE-3510-ITEM-24] onLoadError gets the conversion error of an initialData record, and its null drops the id without a lookup", async () => {
		const { model, connector } = peopleModel();
		vi.spyOn(console, "warn").mockImplementation(() => {});
		const onLoadError = vi.fn<(error: Error) => string | null>(() => null);
		const { Parent, state } = makeParent();
		render(
			<Framework>
				<Parent
					model={model}
					initial={["1", "2", "3"]}
					initialData={initialWithoutBobsName()}
					modelToSelectorData={convNamed}
					onLoadError={onLoadError}
				/>
			</Framework>,
		);
		await flush();
		expect({
			selection: state.current,
			entries: removeButtons(),
			lookups: lookups(connector),
			errors: onLoadError.mock.calls.map(([error]) => error.message),
		}).toEqual({
			selection: ["1", "3"],
			entries: ["Remove Alice", "Remove Carol"],
			lookups: [],
			errors: ["Record 2 has no name"],
		});
	});

	it("[ISSUE-3510-ITEM-24] an initialData record is converted when its id is selected: one that fails while nobody selected it is not reported", async () => {
		const { model, connector } = peopleModel();
		vi.spyOn(console, "warn").mockImplementation(() => {});
		const onLoadError = vi.fn<(error: Error) => string | null>(
			() => "Bob is unreadable",
		);
		const props = {
			model,
			initialData: initialWithoutBobsName().slice(0, 2),
			modelToSelectorData: convNamed,
			onLoadError,
		};
		const { rerender } = render(ui({ ...props, selected: ["1"] }));
		await flush();
		expect({
			entries: removeButtons(),
			errors: onLoadError.mock.calls.length,
		}).toEqual({ entries: ["Remove Alice"], errors: 0 });
		rerender(ui({ ...props, selected: ["1", "2"] }));
		await flush();
		expect({
			entries: removeButtons(),
			lookups: lookups(connector),
			errors: onLoadError.mock.calls.length,
		}).toEqual({
			entries: ["Remove Alice", "Remove Bob is unreadable"],
			lookups: [],
			errors: 1,
		});
	});

	it("[ISSUE-3510-ITEM-24] BackendMultiSelectWithTags: an initialData record whose convData throws gets the load-error label, the others are shown", async () => {
		const group = peopleModel([{ id: "A", name: "Team A" }]);
		const data = peopleModel();
		vi.spyOn(console, "warn").mockImplementation(() => {});
		render(
			<Framework>
				<BackendMultiSelectWithTags<
					ModelUnknown,
					ModelUnknown,
					MultiSelectorData,
					MultiSelectorData
				>
					title={"Members"}
					searchInputLabel={"Add a person"}
					groupModel={group.model}
					dataModel={data.model}
					convGroup={conv}
					convData={convNamed}
					getGroupDataEntries={() => []}
					groupSearchDebounceTime={0}
					dataSearchDebounceTime={0}
					initialData={initialWithoutBobsName()}
					selected={["1", "2", "3"]}
				/>
			</Framework>,
		);
		await flush();
		expect({
			entries: removeButtons(),
			lookups: lookups(data.connector),
		}).toEqual({
			entries: [
				"Remove Alice",
				"Remove Error while fetching data",
				"Remove Carol",
			],
			lookups: [],
		});
	});
});

describe("BackendMultiSelect: the listed entries follow modelToSelectorData, modelFetch and refreshToken", () => {
	/** conv, but with the name in capitals: a modelToSelectorData for another language */
	const upper = (record: Record<string, unknown>): MultiSelectorData => ({
		value: record.id as string,
		label: (record.name as string).toUpperCase(),
	});

	it("[ISSUE-3510-ITEM-9] a new modelToSelectorData converts the listed entries again, loaded and picked, without a request", async () => {
		const { model, connector } = peopleModel();
		const { Parent } = makeParent();
		const { rerender } = render(
			<Framework>
				<Parent model={model} initial={["1"]} disableRequestBatching />
			</Framework>,
		);
		await waitFor(() => expect(removeButtons()).toEqual(["Remove Alice"]));
		await openList();
		await typeText("Bo");
		await pickOption("Bob");
		expect(removeButtons()).toEqual(["Remove Alice", "Remove Bob"]);
		rerender(
			<Framework>
				<Parent
					model={model}
					initial={["1"]}
					modelToSelectorData={upper}
					disableRequestBatching
				/>
			</Framework>,
		);
		await flush();
		expect(removeButtons()).toEqual(["Remove ALICE", "Remove BOB"]);
		expect(lookups(connector)).toEqual(["read:1"]);
	});

	it("[ISSUE-3510-ITEM-9] an entry still loading when modelToSelectorData changes is listed converted by the new one", async () => {
		const { model, connector } = peopleModel();
		const release = connector.hold("3");
		const { Parent } = makeParent();
		const { rerender } = render(
			<Framework>
				<Parent model={model} initial={["3"]} disableRequestBatching />
			</Framework>,
		);
		await flush();
		// the pick hands Carol's "Loading…" back with Bob
		await openList();
		await typeText("Bo");
		await pickOption("Bob");
		rerender(
			<Framework>
				<Parent
					model={model}
					initial={["3"]}
					modelToSelectorData={upper}
					disableRequestBatching
				/>
			</Framework>,
		);
		await flush();
		expect(removeButtons()).toEqual(["Remove Loading…", "Remove BOB"]);
		await release();
		expect(removeButtons()).toEqual(["Remove CAROL", "Remove BOB"]);
		expect(lookups(connector)).toEqual(["read:3"]);
	});

	it("[ISSUE-3510-ITEM-9] a new refreshToken after a rename loads the listed records again, and they stay listed until they have loaded", async () => {
		const { model, connector } = peopleModel();
		const { rerender } = render(ui({ model, selected: ["1", "2"] }));
		await waitFor(() =>
			expect(removeButtons()).toEqual(["Remove Alice", "Remove Bob"]),
		);
		// renamed in a dialog: the app invalidates the model's queries and refreshes
		connector.rows[1].name = "Bobby";
		await act(() => model.invalidateQueries());
		const release = connector.hold("2");
		rerender(ui({ model, selected: ["1", "2"], refreshToken: "renamed" }));
		// the batch goes out after its debounce
		await waitFor(() =>
			expect(lookups(connector)).toEqual(["index::ids=1,2", "index::ids=1,2"]),
		);
		await flush();
		expect(removeButtons()).toEqual(["Remove Alice", "Remove Bob"]);
		await release();
		await waitFor(() =>
			expect(removeButtons()).toEqual(["Remove Alice", "Remove Bobby"]),
		);
	});

	it("[ISSUE-3510-ITEM-29] BackendMultiSelectWithTags: a new refreshToken after a rename loads the listed records again, and they stay listed until they have loaded", async () => {
		const group = peopleModel([{ id: "A", name: "Team A" }]);
		const data = peopleModel();
		const selected = ["1", "2"];
		const noEntries = () => [];
		const withTags = (refreshToken?: string) => (
			<Framework>
				<BackendMultiSelectWithTags<
					ModelUnknown,
					ModelUnknown,
					MultiSelectorData,
					MultiSelectorData
				>
					title={"Members"}
					searchInputLabel={"Add a person"}
					groupModel={group.model}
					dataModel={data.model}
					convGroup={conv}
					convData={conv}
					getGroupDataEntries={noEntries}
					groupSearchDebounceTime={0}
					dataSearchDebounceTime={0}
					selected={selected}
					refreshToken={refreshToken}
				/>
			</Framework>
		);
		const { rerender } = render(withTags());
		await waitFor(() =>
			expect(removeButtons()).toEqual(["Remove Alice", "Remove Bob"]),
		);
		// renamed in a dialog: the app invalidates the model's queries and refreshes
		data.connector.rows[1].name = "Bobby";
		await act(() => data.model.invalidateQueries());
		const release = data.connector.hold("2");
		rerender(withTags("renamed"));
		// the batch goes out after its debounce
		await waitFor(() =>
			expect(lookups(data.connector)).toEqual([
				"index::ids=1,2",
				"index::ids=1,2",
			]),
		);
		await flush();
		expect(removeButtons()).toEqual(["Remove Alice", "Remove Bob"]);
		await release();
		await waitFor(() =>
			expect(removeButtons()).toEqual(["Remove Alice", "Remove Bobby"]),
		);
	});

	it("[ISSUE-3510-ITEM-9] a record that is gone when the field loads it again is dropped like one that cannot be loaded", async () => {
		const { model, connector } = peopleModel();
		const onSelect = vi.fn();
		const props = {
			model,
			selected: ["1", "2"],
			onSelect,
			onLoadError: () => null,
			disableRequestBatching: true,
		};
		const { rerender } = render(ui(props));
		await waitFor(() =>
			expect(removeButtons()).toEqual(["Remove Alice", "Remove Bob"]),
		);
		connector.rows.splice(1, 1);
		await act(() => model.invalidateQueries());
		rerender(ui({ ...props, refreshToken: "deleted" }));
		await flush();
		expect(onSelect.mock.calls).toEqual([
			[["1"], [{ value: "1", label: "Alice" }]],
		]);
		// the parent keeps "2": Bob is no longer listed
		expect(removeButtons()).toEqual(["Remove Alice"]);
	});

	it("[ISSUE-3510-ITEM-9] an id onLoadError dropped while the parent keeps it is not looked up again for a new modelToSelectorData", async () => {
		const { model, connector } = peopleModel();
		const props = {
			model,
			selected: ["1", "9"],
			onLoadError: () => null,
			disableRequestBatching: true,
		};
		const { rerender } = render(ui(props));
		await waitFor(() => expect(removeButtons()).toEqual(["Remove Alice"]));
		expect(lookups(connector)).toEqual(["read:1", "read:9"]);
		rerender(ui({ ...props, modelToSelectorData: upper }));
		await flush();
		expect(removeButtons()).toEqual(["Remove ALICE"]);
		expect(lookups(connector)).toEqual(["read:1", "read:9"]);
	});

	it("[ISSUE-3510-ITEM-9] BackendMultiSelectWithTags: a new convData converts a picked entry again, without a request; an entry a group pick added for a record the field has not listed stays as it is", async () => {
		const group = peopleModel([{ id: "A", name: "Team A" }]);
		const data = peopleModel();
		// Dave is not among the people the data list shows
		const getGroupDataEntries = () => [{ value: "6", label: "Dave (Team A)" }];
		const Field = ({
			convData,
		}: {
			convData: (record: Record<string, unknown>) => MultiSelectorData;
		}) => {
			const [selected, setSelected] = useState<string[]>([]);
			return (
				<BackendMultiSelectWithTags<
					ModelUnknown,
					ModelUnknown,
					MultiSelectorData,
					MultiSelectorData
				>
					title={"Members"}
					searchInputLabel={"Add a person"}
					groupModel={group.model}
					dataModel={data.model}
					convGroup={conv}
					convData={convData}
					getGroupDataEntries={getGroupDataEntries}
					groupSearchDebounceTime={0}
					dataSearchDebounceTime={0}
					selected={selected}
					onChange={setSelected}
				/>
			);
		};
		const { rerender } = render(
			<Framework>
				<Field convData={conv} />
			</Framework>,
		);
		await flush();
		const [groupInput, dataInput] =
			screen.getAllByRole<HTMLInputElement>("combobox");
		await openList(dataInput);
		await typeText("Bob", dataInput);
		await pickOption("Bob");
		await openList(groupInput);
		await typeText("Team", groupInput);
		await pickOption(/Team A/);
		expect(removeButtons()).toEqual(["Remove Bob", "Remove Dave (Team A)"]);
		rerender(
			<Framework>
				<Field convData={upper} />
			</Framework>,
		);
		await flush();
		expect(removeButtons()).toEqual(["Remove BOB", "Remove Dave (Team A)"]);
		expect(lookups(data.connector)).toEqual([]);
	});
});

describe("BackendMultiSelect: the entries a parent holds (selectedEntries)", () => {
	const alice: MultiSelectorData = { value: "1", label: "Alice (parent)" };
	const bob: MultiSelectorData = { value: "2", label: "Bob (parent)" };

	it("[ISSUE-3509-ITEM-2] lists the parent's entry of a selected id as it is, without a lookup, follows a new one, and hands it back as it is", async () => {
		const { model, connector } = peopleModel();
		const onSelect = vi.fn();
		const props = {
			model,
			selected: ["1", "2", "3"],
			onSelect,
			disableRequestBatching: true,
		};
		const { rerender } = render(
			ui({ ...props, selectedEntries: [alice, bob] }),
		);
		await waitFor(() =>
			expect(removeButtons()).toEqual([
				"Remove Alice (parent)",
				"Remove Bob (parent)",
				"Remove Carol",
			]),
		);
		// only Carol, who has no entry of the parent, is looked up
		expect(lookups(connector)).toEqual(["read:3"]);

		const renamed = { ...alice, label: "Alicia (parent)" };
		rerender(ui({ ...props, selectedEntries: [renamed, bob] }));
		await flush();
		expect(removeButtons()).toEqual([
			"Remove Alicia (parent)",
			"Remove Bob (parent)",
			"Remove Carol",
		]);

		fireEvent.click(
			screen.getByRole("button", { name: "Remove Bob (parent)" }),
		);
		await waitFor(() => expect(onSelect).toHaveBeenCalled());
		const [ids, raw] = onSelect.mock.lastCall as [
			string[],
			MultiSelectorData[],
		];
		expect(ids).toEqual(["1", "3"]);
		expect(raw[0]).toBe(renamed);
		expect(raw[1]).toEqual({ value: "3", label: "Carol" });
		expect(lookups(connector)).toEqual(["read:3"]);

		// a new load key loads the listed records again, but not one of the parent
		rerender(
			ui({
				...props,
				selected: ["1", "3"],
				selectedEntries: [renamed],
				refreshToken: "renamed",
			}),
		);
		await flush();
		expect(removeButtons()).toEqual(["Remove Alicia (parent)", "Remove Carol"]);
		expect(lookups(connector)).not.toContain("read:1");
	});

	it("[ISSUE-3509-ITEM-2] an id whose entry the parent no longer holds is resolved as without it, and an entry of an id that is not selected is not listed", async () => {
		const { model, connector } = peopleModel();
		// the same ids: only the parent's entries change
		const selected = ["1", "2"];
		const props = { model, disableRequestBatching: true };
		const { rerender } = render(
			ui({ ...props, selected, selectedEntries: [alice, bob] }),
		);
		await waitFor(() =>
			expect(removeButtons()).toEqual([
				"Remove Alice (parent)",
				"Remove Bob (parent)",
			]),
		);
		rerender(ui({ ...props, selected, selectedEntries: [alice] }));
		await waitFor(() =>
			expect(removeButtons()).toEqual(["Remove Alice (parent)", "Remove Bob"]),
		);
		expect(lookups(connector)).toEqual(["read:2"]);

		rerender(ui({ ...props, selected: ["2"], selectedEntries: [alice] }));
		await flush();
		expect(removeButtons()).toEqual(["Remove Bob"]);
		expect(lookups(connector)).toEqual(["read:2"]);
	});

	it("[ISSUE-3509-ITEM-2] an id onLoadError dropped is listed again once the parent holds its entry", async () => {
		const { model } = peopleModel();
		// people() has no record 9
		const props = {
			model,
			selected: ["9", "2"],
			onLoadError: () => null,
			disableRequestBatching: true,
		};
		const { rerender } = render(ui(props));
		await waitFor(() => expect(removeButtons()).toEqual(["Remove Bob"]));
		rerender(
			ui({
				...props,
				selectedEntries: [{ value: "9", label: "Nina (parent)" }],
			}),
		);
		await flush();
		expect(removeButtons()).toEqual(["Remove Nina (parent)", "Remove Bob"]);
	});
});

/**
 * A form (formFixture's model) whose record "1" has the field people, a
 * BackendMultiSelect over people() that drops a record it cannot load, set to ["9", "2"]:
 * people() has no record 9
 * @returns the form's model and connector, and the connector of people()
 */
const peopleForm = () => {
	const relation = peopleModel();
	const formConnector = new MockConnector(
		recordData().map((record) => ({ ...record, people: ["9", "2"] })),
	);
	const model = makeModel({}, formConnector, {
		people: {
			type: new ModelDataTypeBackendMultiSelectRenderer({
				modelToSelectorData: conv,
				onLoadError: () => null,
				searchDebounceTime: 0,
				disableRequestBatching: true,
			}),
			getLabel: () => "People",
			getRelationModel: () => relation.model,
			visibility: editRequired,
			customData: null,
		},
	});
	return { model, formConnector, connector: relation.connector };
};

describe("BackendMultiSelect: onLoadError's contract", () => {
	it("[ISSUE-3510-ITEM-21] onLoadError gets the id whose record failed to load, and labels or keeps the default label per id", async () => {
		const { model } = peopleModel();
		const onSelect = vi.fn();
		// an empty label and no label both leave the default one
		const onLoadError = vi.fn((_error: Error, id: string) =>
			id === "8" ? "" : undefined,
		);
		render(ui({ model, selected: ["1", "8", "9"], onSelect, onLoadError }));
		await waitFor(() => expect(onLoadError).toHaveBeenCalledTimes(2));
		expect(onLoadError.mock.calls.map(([, id]) => id).sort()).toEqual([
			"8",
			"9",
		]);
		await waitFor(() =>
			expect(removeButtons()).toEqual([
				"Remove Alice",
				"Remove Unknown entry",
				"Remove Unknown entry",
			]),
		);
		expect(onSelect).not.toHaveBeenCalled();
	});

	it("[ISSUE-3510-ITEM-21] an id dropped while the parent keeps it is looked up and reported once, also when the parent passes a new array on every render; a new refreshToken looks it up again", async () => {
		const { model, connector } = peopleModel();
		const onLoadError = vi.fn(() => null);
		const onSelect = vi.fn();
		/** keeps its ids, passes them as a new array on every render and renders on every onSelect */
		const Keeping = ({ refreshToken }: { refreshToken?: string }) => {
			const [, setReports] = useState(0);
			return field({
				model,
				selected: ["9", "2"],
				onLoadError,
				disableRequestBatching: true,
				refreshToken,
				onSelect: (...args) => {
					onSelect(...args);
					setReports((reports) => reports + 1);
				},
			});
		};
		const { rerender } = render(
			<Framework>
				<Keeping />
			</Framework>,
		);
		await flush();
		expect(lookups(connector)).toEqual(["read:9", "read:2"]);
		expect(onLoadError).toHaveBeenCalledTimes(1);
		expect(onSelect).toHaveBeenCalledTimes(1);
		expect(removeButtons()).toEqual(["Remove Bob"]);
		rerender(
			<Framework>
				<Keeping refreshToken={"again"} />
			</Framework>,
		);
		await flush();
		expect(lookups(connector).filter((entry) => entry === "read:9")).toEqual([
			"read:9",
			"read:9",
		]);
		expect(onLoadError).toHaveBeenCalledTimes(2);
		expect(onSelect).toHaveBeenCalledTimes(2);
		expect(removeButtons()).toEqual(["Remove Bob"]);
	});

	it("[ISSUE-3510-ITEM-21] an id onLoadError dropped is looked up again when selected comes back to it after a new refreshToken", async () => {
		const { model, connector } = peopleModel();
		const onLoadError = vi.fn(() => null);
		const props = { model, onLoadError, disableRequestBatching: true };
		const { rerender } = render(ui({ ...props, selected: ["9", "2"] }));
		await flush();
		rerender(ui({ ...props, selected: ["2"] }));
		await flush();
		rerender(ui({ ...props, selected: ["2"], refreshToken: "again" }));
		await flush();
		// e.g. a form reset brings the stored ids back
		rerender(ui({ ...props, selected: ["9", "2"], refreshToken: "again" }));
		await flush();
		expect(lookups(connector).filter((entry) => entry === "read:9")).toEqual([
			"read:9",
			"read:9",
		]);
		expect(onLoadError).toHaveBeenCalledTimes(2);
	});

	it("[ISSUE-3510-ITEM-21] an id dropped while the form opens is a change of the form: the value loses the id, the form is dirty, and its next save unlinks the reference", async () => {
		const { model, formConnector, connector } = peopleForm();
		const sink: Sink = {};
		mountForm(
			model,
			capture(sink, () => <FormField name={"people"} />),
		);
		await loaded(sink);
		await flush();
		expect(connector.log).toContain("read:9");
		expect(removeButtons()).toEqual(["Remove Bob"]);
		expect(sink.ctx!.values.people).toEqual(["2"]);
		expect(sink.ctx!.dirty).toBe(true);
		expect(await trySubmit(sink)).toBe(null);
		expect(formConnector.read("1")[0].people).toEqual(["2"]);
	});
});
