import React, { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	within,
} from "@testing-library/react";
import { createTheme, ThemeProvider } from "@mui/material";
import {
	BaseSelectorData,
	BaseSelectorLoadHandler,
	getStringLabel,
	selectorLocalLoadHandler,
} from "../../src/standalone/Selector/BaseSelector";
import { MultiSelectorData } from "../../src/standalone/Selector/MultiSelect";
import MultiSelectWithTags, {
	MultiSelectWithTagsProps,
} from "../../src/standalone/Selector/MultiSelectWithTags";
import {
	DistributiveOmit,
	PartialExcept,
} from "../../src/utils/distributiveOmit";

// jsdom has "ontouchstart" on window, so TextFieldWithHelp would add its touch
// Clear button next to Autocomplete's own one
vi.mock("../../src/utils/isTouchDevice", () => ({ default: () => false }));

afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
});

/** lets the option loads and async handlers started by the last event settle */
const flush = async () => {
	for (let i = 0; i < 10; i++) await act(() => Promise.resolve());
};

const deferred = <T,>() => {
	let resolve!: (value: T) => void;
	let reject!: (reason: unknown) => void;
	const promise = new Promise<T>((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
};

const FRUITS: MultiSelectorData[] = [
	{ value: "apple", label: "Apple" },
	{ value: "banana", label: "Banana" },
	{ value: "cherry", label: "Cherry" },
	{ value: "zeta", label: "Zeta" },
];
const [APPLE, BANANA, CHERRY] = FRUITS;

const loadFruits = selectorLocalLoadHandler(FRUITS);

const GROUPS: BaseSelectorData[] = [
	{ value: "g-red", label: "Red fruits" },
	{ value: "g-yellow", label: "Yellow fruits" },
];

const groupEntries = (group: BaseSelectorData) =>
	group.value === "g-red" ? [APPLE, CHERRY] : [BANANA];

const optionTexts = () =>
	screen.queryAllByRole("option").map((option) => option.textContent ?? "");
const values = (spy: { mock: { calls: unknown[][] } }) =>
	spy.mock.calls.map((call) =>
		(call[0] as MultiSelectorData[]).map((entry) => entry.value),
	);

const renderUi = (ui: React.ReactElement) =>
	render(<ThemeProvider theme={createTheme()}>{ui}</ThemeProvider>);

const groupField = () => screen.getAllByRole<HTMLInputElement>("combobox")[0];

const dataField = () => screen.getAllByRole<HTMLInputElement>("combobox")[1];

const open = async (input: HTMLElement) => {
	act(() => input.focus());
	fireEvent.mouseDown(input);
	await flush();
};

const pickGroup = async (label: string) => {
	await open(groupField());
	fireEvent.click(screen.getByRole("option", { name: label }));
	await flush();
};

const removeButton = (label: string) =>
	screen.getByRole("button", { name: `Remove ${label}` });

type HostProps = PartialExcept<
	DistributiveOmit<
		MultiSelectWithTagsProps<MultiSelectorData, BaseSelectorData>,
		"selected" | "onChange"
	>,
	"displaySwitch" | "switchLabel" | "defaultSwitchValue"
> & {
	initial?: MultiSelectorData[];
	onChg?: (value: MultiSelectorData[]) => void;
	/** false: the parent ignores the change */
	apply?: boolean;
};

/** a controlled MultiSelectWithTags titled "Fruits" over GROUPS and FRUITS */
const Host = ({ initial = [], onChg, apply = true, ...other }: HostProps) => {
	const [selected, setSelected] = useState<MultiSelectorData[]>(initial);
	return (
		<MultiSelectWithTags<MultiSelectorData, BaseSelectorData>
			title="Fruits"
			searchInputLabel="Search fruits"
			loadGroupEntries={groupEntries}
			loadGroupOptions={selectorLocalLoadHandler(GROUPS)}
			loadDataOptions={loadFruits}
			{...other}
			selected={selected}
			onChange={(value) => {
				onChg?.(value);
				if (apply) setSelected(value);
			}}
		/>
	);
};

describe("MultiSelectWithTags bugs", () => {
	it("[ISSUE-3488-ITEM-2] a group pick keeps the caller's order when sortCompareFn is set", async () => {
		const onChg = vi.fn();
		const initial = [CHERRY, BANANA];
		renderUi(
			<Host
				initial={initial}
				sortCompareFn={(a, b) =>
					getStringLabel(a).localeCompare(getStringLabel(b))
				}
				onChg={onChg}
			/>,
		);
		await flush();
		expect(initial.map((entry) => entry.value)).toEqual(["cherry", "banana"]);
		await pickGroup("Red fruits");
		expect(values(onChg)).toEqual([["cherry", "banana", "apple"]]);
	});
	it("[ISSUE-3488-ITEM-26] groups both fields under the title and names the group field", async () => {
		renderUi(<Host />);
		await flush();
		const group = screen.getByRole("group", { name: "Fruits" });
		expect(within(group).getAllByRole("combobox")).toHaveLength(2);
		expect(groupField()).toHaveAccessibleName();
	});
	it("[ISSUE-3488-ITEM-26] names the group field with a translated default, or with groupInputLabel, and its listbox likewise", async () => {
		renderUi(<Host dirty />);
		await flush();
		// the dirty marker's dot adds nothing to the group's name, its hidden text the
		// state
		expect(
			screen.getByRole("group", { name: "Fruits (modified)" }),
		).toBeInTheDocument();
		expect(groupField()).toHaveAccessibleName("Add all entries of a group");
		cleanup();
		renderUi(<Host groupInputLabel="Add a fruit family" />);
		await flush();
		expect(groupField()).toHaveAccessibleName("Add a fruit family");
		await open(groupField());
		expect(screen.getByRole("listbox")).toHaveAccessibleName(
			"Add a fruit family",
		);
	});
	it("[ISSUE-3488-ITEM-26] names the fields of each of two controls on a page after their own title", async () => {
		renderUi(
			<>
				<Host title="Fruits" groupInputLabel="Add a fruit family" />
				<Host title="Vegetables" groupInputLabel="Add a vegetable family" />
			</>,
		);
		await flush();
		const fruits = screen.getByRole("group", { name: "Fruits" });
		const vegetables = screen.getByRole("group", { name: "Vegetables" });
		expect(within(fruits).getAllByRole("combobox")[0]).toHaveAccessibleName(
			"Add a fruit family",
		);
		expect(within(vegetables).getAllByRole("combobox")[0]).toHaveAccessibleName(
			"Add a vegetable family",
		);
	});
	it("[ISSUE-3488-ITEM-6] disables the data field while disabled", async () => {
		renderUi(<Host initial={[APPLE]} disabled />);
		await flush();
		expect(groupField()).toBeDisabled();
		expect(dataField()).toBeDisabled();
	});
	it("[ISSUE-3488-ITEM-12] reloads the group options when the switch is toggled", async () => {
		const loadGroupOptions = vi.fn<BaseSelectorLoadHandler<BaseSelectorData>>(
			(_query, switchValue) => ({
				options: switchValue ? GROUPS : GROUPS.slice(0, 1),
			}),
		);
		const { container } = renderUi(
			<Host
				displaySwitch
				switchLabel="Show all groups"
				loadGroupOptions={loadGroupOptions}
			/>,
		);
		await flush();
		const checkbox = container.querySelector("input[type=checkbox]");
		if (!checkbox) throw new Error("no switch");
		fireEvent.click(checkbox);
		await flush();
		await open(groupField());
		expect(optionTexts()).toEqual(["Red fruits", "Yellow fruits"]);
	});
	it("[ISSUE-3488-ITEM-12] reloads the group options without the switch's filter when the switch is hidden", async () => {
		const loadGroupOptions = vi.fn<BaseSelectorLoadHandler<BaseSelectorData>>(
			(_query, switchValue) => ({
				options: switchValue ? GROUPS : GROUPS.slice(0, 1),
			}),
		);
		const ui = (show: boolean) => (
			<ThemeProvider theme={createTheme()}>
				<Host
					{...(show
						? { displaySwitch: true as const, switchLabel: "Show all groups" }
						: { displaySwitch: false as const })}
					loadGroupOptions={loadGroupOptions}
				/>
			</ThemeProvider>
		);
		const { rerender } = render(ui(true));
		await flush();
		fireEvent.click(screen.getByRole("switch", { name: "Show all groups" }));
		await flush();
		expect(loadGroupOptions).toHaveBeenLastCalledWith("", true);

		rerender(ui(false));
		await flush();

		expect(loadGroupOptions).toHaveBeenLastCalledWith("", false);
		await open(groupField());
		expect(optionTexts()).toEqual(["Red fruits"]);
	});
	it("[ISSUE-3488-ITEM-12] with autoFocus, focuses the group field at mount and leaves focus on the switch when it is toggled", async () => {
		renderUi(<Host autoFocus displaySwitch switchLabel="Show all groups" />);
		await flush();
		expect(groupField()).toHaveFocus();

		const toggle = screen.getByRole("switch", { name: "Show all groups" });
		act(() => toggle.focus());
		fireEvent.click(toggle);
		await flush();

		expect(toggle).toBeChecked();
		expect(toggle).toHaveFocus();
	});
	it("[ISSUE-3488-ITEM-27] marks the control busy while a group loads", async () => {
		const gate = deferred<MultiSelectorData[]>();
		const { container } = renderUi(
			<Host loadGroupEntries={() => gate.promise} />,
		);
		await flush();
		await pickGroup("Red fruits");
		expect(container.firstElementChild).toHaveAttribute("aria-busy", "true");
		act(() => {
			gate.resolve([APPLE]);
		});
		await flush();
	});
	it("[ISSUE-3488-ITEM-27] keeps the group field focusable but read-only while a group loads", async () => {
		const gate = deferred<MultiSelectorData[]>();
		const { container } = renderUi(
			<Host loadGroupEntries={() => gate.promise} />,
		);
		await flush();
		await pickGroup("Red fruits");
		expect(groupField()).toBeEnabled();
		expect(groupField()).toHaveAttribute("readonly");
		// no key opens the list while the entries load
		fireEvent.keyDown(groupField(), { key: "ArrowDown" });
		await flush();
		expect(screen.queryByRole("listbox")).toBeNull();
		act(() => {
			gate.resolve([APPLE, CHERRY]);
		});
		await flush();
		expect(container.firstElementChild).toHaveAttribute("aria-busy", "false");
		expect(groupField()).not.toHaveAttribute("readonly");
		fireEvent.keyDown(groupField(), { key: "ArrowDown" });
		await flush();
		expect(
			within(screen.getByRole("listbox"))
				.getAllByRole("option")
				.map((option) => option.textContent),
		).toEqual(["Yellow fruits"]);
	});
	it("[ISSUE-3488-ITEM-27] gives focus back to the group field after a pick, but not after a touch", async () => {
		renderUi(<Host />);
		await flush();
		await open(groupField());
		const red = screen.getByRole("option", { name: "Red fruits" });
		fireEvent.pointerDown(red, { pointerType: "mouse" });
		fireEvent.click(red);
		await flush();
		expect(screen.getByRole("button", { name: "Remove Cherry" })).toBeVisible();
		expect(groupField()).toHaveFocus();
		await open(groupField());
		const yellow = screen.getByRole("option", { name: "Yellow fruits" });
		// a touch pick blurs the field to close the on-screen keyboard
		fireEvent.touchStart(yellow);
		fireEvent.pointerDown(yellow, { pointerType: "touch" });
		fireEvent.click(yellow);
		await flush();
		expect(screen.getByRole("button", { name: "Remove Banana" })).toBeVisible();
		expect(groupField()).not.toHaveFocus();
	});
	it("[ISSUE-3488-ITEM-27] leaves focus where the user moved it during the load", async () => {
		const gate = deferred<MultiSelectorData[]>();
		renderUi(
			<>
				<Host loadGroupEntries={() => gate.promise} />
				<button type="button">after</button>
			</>,
		);
		await flush();
		await pickGroup("Red fruits");
		expect(groupField()).toHaveFocus();
		const after = screen.getByRole("button", { name: "after" });
		act(() => after.focus());
		act(() => {
			gate.resolve([APPLE]);
		});
		await flush();
		expect(after).toHaveFocus();
	});
	it("[ISSUE-3488-ITEM-27] takes focus back only until the picked group has loaded", async () => {
		const { rerender } = renderUi(<Host />);
		await flush();
		await pickGroup("Red fruits");
		expect(groupField()).toHaveFocus();
		act(() => groupField().blur());
		rerender(
			<ThemeProvider theme={createTheme()}>
				<Host title="Fruit" />
			</ThemeProvider>,
		);
		await flush();
		expect(document.body).toHaveFocus();
	});
});

describe("MultiSelectWithTags: a group's entries arrive after the selection changed", () => {
	it("[ISSUE-3488-ITEM-4] merges a group's entries into the selection current when they arrive", async () => {
		const gate = deferred<MultiSelectorData[]>();
		const onChg = vi.fn();
		renderUi(
			<Host
				initial={[APPLE]}
				onChg={onChg}
				loadGroupEntries={() => gate.promise}
			/>,
		);
		await flush();
		await pickGroup("Yellow fruits");
		// the chips stay clickable during the load
		fireEvent.click(removeButton("Apple"));
		await flush();
		act(() => {
			gate.resolve([BANANA]);
		});
		await flush();
		expect(values(onChg)).toEqual([[], ["banana"]]);
	});

	it("[ISSUE-3488-ITEM-4] keeps a pick made in the data field while a group's entries load", async () => {
		const gate = deferred<MultiSelectorData[]>();
		const onChg = vi.fn();
		renderUi(
			<Host
				initial={[APPLE]}
				onChg={onChg}
				loadGroupEntries={() => gate.promise}
			/>,
		);
		await flush();
		await pickGroup("Yellow fruits");
		await open(dataField());
		fireEvent.click(screen.getByRole("option", { name: "Zeta" }));
		await flush();
		act(() => {
			gate.resolve([BANANA]);
		});
		await flush();
		expect(values(onChg)).toEqual([
			["apple", "zeta"],
			["apple", "zeta", "banana"],
		]);
	});

	it("[ISSUE-3488-ITEM-4] selects an entry of the group removed during its load again as the entry the caller lists in removed by then", async () => {
		const gate = deferred<MultiSelectorData[]>();
		const onChg = vi.fn<(value: MultiSelectorData[]) => void>();
		// as a CRUD caller lists it once the user removed Apple
		const removedApple: MultiSelectorData = { ...APPLE };
		const ui = (removed?: MultiSelectorData[]) => (
			<ThemeProvider theme={createTheme()}>
				<Host
					initial={[APPLE, BANANA]}
					removed={removed}
					onChg={onChg}
					loadGroupEntries={() => gate.promise}
				/>
			</ThemeProvider>
		);
		const { rerender } = render(ui());
		await flush();
		await pickGroup("Red fruits");
		fireEvent.click(removeButton("Apple"));
		await flush();
		rerender(ui([removedApple]));
		await flush();
		act(() => {
			gate.resolve([APPLE, CHERRY]);
		});
		await flush();
		expect(values(onChg)).toEqual([["banana"], ["banana", "apple", "cherry"]]);
		expect(onChg.mock.calls[1][0][1]).toBe(removedApple);
	});
});

describe("MultiSelectWithTags: a group pick and filterIds", () => {
	it("[ISSUE-3488-ITEM-13] keeps entries listed in filterIds out of a group pick", async () => {
		const onChg = vi.fn();
		renderUi(<Host onChg={onChg} filterIds={["cherry"]} />);
		await flush();
		await pickGroup("Red fruits");
		expect(values(onChg)).toEqual([["apple"]]);
	});

	it("[ISSUE-3488-ITEM-13] counts a group as fully selected without its entries listed in filterIds", async () => {
		renderUi(<Host filterIds={["cherry"]} />);
		await flush();
		await pickGroup("Red fruits");
		await open(groupField());
		expect(optionTexts()).toEqual(["Yellow fruits"]);
	});

	it("[ISSUE-3488-ITEM-13] keeps a selected entry listed in filterIds when its group is picked", async () => {
		const onChg = vi.fn();
		renderUi(<Host initial={[CHERRY]} onChg={onChg} filterIds={["cherry"]} />);
		await flush();
		await pickGroup("Red fruits");
		expect(values(onChg)).toEqual([["cherry", "apple"]]);
	});

	it("[ISSUE-3488-ITEM-13] leaves out the entries listed in filterIds when the group's entries arrive", async () => {
		const gate = deferred<MultiSelectorData[]>();
		const onChg = vi.fn();
		const ui = (filterIds?: string[]) => (
			<ThemeProvider theme={createTheme()}>
				<Host
					onChg={onChg}
					filterIds={filterIds}
					loadGroupEntries={() => gate.promise}
				/>
			</ThemeProvider>
		);
		const { rerender } = render(ui());
		await flush();
		await pickGroup("Red fruits");
		rerender(ui(["cherry"]));
		await flush();
		act(() => {
			gate.resolve([APPLE, CHERRY]);
		});
		await flush();
		expect(values(onChg)).toEqual([["apple"]]);
	});
});

describe("MultiSelectWithTags: which groups the group field hides", () => {
	it("[ISSUE-3488-ITEM-14] offers a group again when the parent did not apply its pick", async () => {
		renderUi(<Host apply={false} />);
		await flush();
		await pickGroup("Red fruits");
		await open(groupField());
		expect(optionTexts()).toEqual(["Red fruits", "Yellow fruits"]);
	});

	it("[ISSUE-3488-ITEM-14] keeps offering a group that has no entries", async () => {
		renderUi(
			<Host
				loadGroupEntries={(group) =>
					group.value === "g-red" ? [] : groupEntries(group)
				}
			/>,
		);
		await flush();
		await pickGroup("Red fruits");
		await open(groupField());
		expect(optionTexts()).toEqual(["Red fruits", "Yellow fruits"]);
	});

	it("[ISSUE-3488-ITEM-14] keeps offering a group whose entries are all listed in filterIds", async () => {
		const onChg = vi.fn();
		renderUi(<Host onChg={onChg} filterIds={["apple", "cherry"]} />);
		await flush();
		await pickGroup("Red fruits");
		expect(values(onChg)).toEqual([[]]);
		await open(groupField());
		expect(optionTexts()).toEqual(["Red fruits", "Yellow fruits"]);
	});

	it("[ISSUE-3488-ITEM-14] decides again whether a picked group is hidden when filterIds changes", async () => {
		const ui = (filterIds?: string[]) => (
			<ThemeProvider theme={createTheme()}>
				<Host filterIds={filterIds} />
			</ThemeProvider>
		);
		const { rerender } = render(ui(["cherry"]));
		await flush();
		await pickGroup("Red fruits");
		const offeredWith = async (filterIds?: string[]) => {
			act(() => groupField().blur());
			rerender(ui(filterIds));
			await flush();
			await open(groupField());
			return optionTexts();
		};
		// Cherry, which the pick left out, counts again and is not selected
		expect(await offeredWith(undefined)).toEqual([
			"Red fruits",
			"Yellow fruits",
		]);
		expect(await offeredWith(["cherry"])).toEqual(["Yellow fruits"]);
		// with all of its entries kept out, the group counts as one without entries
		expect(await offeredWith(["apple", "cherry"])).toEqual([
			"Red fruits",
			"Yellow fruits",
		]);
	});

	it("[ISSUE-3488-ITEM-14] hides a picked group again once all of its entries are selected again", async () => {
		renderUi(<Host />);
		await flush();
		await pickGroup("Red fruits");
		fireEvent.click(removeButton("Apple"));
		await flush();
		await open(dataField());
		fireEvent.click(screen.getByRole("option", { name: "Apple" }));
		await flush();
		act(() => dataField().blur());
		await open(groupField());
		expect(optionTexts()).toEqual(["Yellow fruits"]);
	});

	it("[ISSUE-3488-ITEM-14] leaves a hidden group out of the last used groups too", async () => {
		const storageKey = "u-3488-14-group-lru";
		localStorage.removeItem(storageKey);
		renderUi(
			<Host
				lruGroup={{
					storageKey,
					count: 5,
					forceQuery: false,
					loadData: (id) => GROUPS.find((group) => group.value === id),
				}}
			/>,
		);
		await flush();
		await pickGroup("Red fruits");
		expect(localStorage.getItem(storageKey)).toBe('["g-red"]');
		// no last used group is left to show, so the group options are
		await open(groupField());
		expect(optionTexts()).toEqual(["Yellow fruits"]);
		act(() => groupField().blur());
		fireEvent.click(removeButton("Apple"));
		await flush();
		await open(groupField());
		expect(optionTexts()).toEqual(["Last recently used", "Red fruits"]);
		localStorage.removeItem(storageKey);
	});
});

describe("MultiSelectWithTags: changes that are not saved yet", () => {
	it("[ISSUE-3505-ITEM-23] a group pick selects a removed entry of the group again as the removed entry, not as the group's copy of it", async () => {
		// as a CRUD caller lists it: its own object, which it restores rather than adds
		const removedApple: MultiSelectorData = { ...APPLE };
		const onChg = vi.fn<(value: MultiSelectorData[]) => void>();
		renderUi(
			<Host initial={[BANANA]} removed={[removedApple]} onChg={onChg} />,
		);
		await flush();

		await pickGroup("Red fruits");

		expect(values(onChg)).toEqual([["banana", "apple", "cherry"]]);
		expect(onChg.mock.calls[0][0][1]).toBe(removedApple);
	});

	it("[ISSUE-3505-ITEM-23] shows the added and removed entries in its data field", async () => {
		renderUi(<Host initial={[BANANA]} added={["banana"]} removed={[APPLE]} />);
		await flush();

		expect(
			screen
				.getAllByRole("button", { name: /^(Remove|Restore) / })
				.map((button) => button.parentElement!.textContent),
		).toEqual(["BananaAdded", "AppleRemoved"]);
	});
});

describe("MultiSelectWithTags: the switch", () => {
	const ui = (
		loadDataOptions: BaseSelectorLoadHandler<MultiSelectorData>,
		show: boolean,
		selected: MultiSelectorData[],
		defaultOn?: boolean,
	) => (
		<ThemeProvider theme={createTheme()}>
			<MultiSelectWithTags<MultiSelectorData, BaseSelectorData>
				title="Fruits"
				searchInputLabel="Search fruits"
				loadGroupEntries={groupEntries}
				loadGroupOptions={selectorLocalLoadHandler(GROUPS)}
				loadDataOptions={loadDataOptions}
				selected={selected}
				onChange={() => {}}
				defaultSwitchValue={defaultOn}
				{...(show
					? { displaySwitch: true as const, switchLabel: "Show inactive" }
					: { displaySwitch: false as const })}
			/>
		</ThemeProvider>
	);

	it("[ISSUE-3465-ITEM-20] hiding the switch in the render that changes the selection loads nothing with the switch on", async () => {
		const loadDataOptions =
			vi.fn<BaseSelectorLoadHandler<MultiSelectorData>>(loadFruits);
		const { rerender } = render(ui(loadDataOptions, true, []));
		fireEvent.click(screen.getByRole("switch", { name: "Show inactive" }));
		await flush();
		expect(loadDataOptions).toHaveBeenLastCalledWith("", true);
		loadDataOptions.mockClear();

		rerender(ui(loadDataOptions, false, [APPLE]));
		await flush();

		expect(screen.queryByRole("switch")).toBeNull();
		expect(loadDataOptions).toHaveBeenCalled();
		expect(
			loadDataOptions.mock.calls.filter(([, switchValue]) => switchValue),
			"loads that still ask for the switched-on options",
		).toEqual([]);
	});

	it("[ISSUE-3465-ITEM-20] showing the switch (defaultSwitchValue on) in the render that changes the selection loads nothing with the switch off", async () => {
		const loadDataOptions =
			vi.fn<BaseSelectorLoadHandler<MultiSelectorData>>(loadFruits);
		const { rerender } = render(ui(loadDataOptions, false, [], true));
		await flush();
		expect(loadDataOptions).toHaveBeenLastCalledWith("", false);
		loadDataOptions.mockClear();

		rerender(ui(loadDataOptions, true, [APPLE], true));
		await flush();

		expect(screen.getByRole("switch", { name: "Show inactive" })).toBeChecked();
		expect(loadDataOptions).toHaveBeenCalled();
		expect(
			loadDataOptions.mock.calls.filter(([, switchValue]) => !switchValue),
			"loads that ignore the switch shown on",
		).toEqual([]);
	});
});
