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
	BaseSelectorLoadHandler,
	getStringLabel,
	selectorLocalLoadHandler,
} from "../../src/standalone/Selector/BaseSelector";
import { MultiSelectorData } from "../../src/standalone/Selector/MultiSelect";
import MultiSelectWithoutGroup, {
	MultiSelectWithoutGroupProps,
} from "../../src/standalone/Selector/MultiSelectWithoutGroup";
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
	localStorage.clear();
});

/** lets the option loads and async handlers started by the last event settle */
const flush = async () => {
	for (let i = 0; i < 10; i++) await act(() => Promise.resolve());
};

const deferred = <T,>() => {
	let resolve!: (value: T) => void;
	const promise = new Promise<T>((res) => {
		resolve = res;
	});
	return { promise, resolve };
};

const FRUITS: MultiSelectorData[] = [
	{ value: "apple", label: "Apple" },
	{ value: "banana", label: "Banana" },
	{ value: "cherry", label: "Cherry" },
	{ value: "zeta", label: "Zeta" },
];
const [APPLE, BANANA, CHERRY, ZETA] = FRUITS;
const loadFruits = selectorLocalLoadHandler(FRUITS);
const ICON_URL = "https://example.com/apple.png";

const optionTexts = () =>
	screen.queryAllByRole("option").map((option) => option.textContent ?? "");
const values = (spy: { mock: { calls: unknown[][] } }) =>
	spy.mock.calls.map((call) =>
		(call[0] as MultiSelectorData[]).map((entry) => entry.value),
	);

const renderUi = (ui: React.ReactElement) =>
	render(<ThemeProvider theme={createTheme()}>{ui}</ThemeProvider>);

const combobox = () => screen.getByRole<HTMLInputElement>("combobox");
const open = async (input: HTMLElement = combobox()) => {
	act(() => input.focus());
	fireEvent.mouseDown(input);
	await flush();
};
const type = async (input: HTMLElement, text: string) => {
	fireEvent.change(input, { target: { value: text } });
	await flush();
};
const removeButton = (label: string) =>
	screen.getByRole("button", { name: `Remove ${label}` });
const switchInput = (container: HTMLElement) =>
	container.querySelector<HTMLInputElement>("input[type=checkbox]");
/** the labels of the chips, in the order they are shown */
const chipLabels = () =>
	screen
		.getAllByRole("button", { name: /^Remove / })
		.map((button) =>
			(button.getAttribute("aria-label") ?? "").replace(/^Remove /, ""),
		);
const byLabel = (a: MultiSelectorData, b: MultiSelectorData) =>
	getStringLabel(a).localeCompare(getStringLabel(b));

type HostProps = PartialExcept<
	DistributiveOmit<
		MultiSelectWithoutGroupProps<MultiSelectorData>,
		"selected" | "onSelect"
	>,
	"displaySwitch" | "switchLabel" | "defaultSwitchValue"
> & {
	initial?: MultiSelectorData[];
	onSel?: (value: MultiSelectorData[]) => void;
};

/** a controlled MultiSelectWithoutGroup, labelled "Search fruits", over FRUITS */
const Host = ({ initial = [], onSel, ...other }: HostProps) => {
	const [selected, setSelected] = useState<MultiSelectorData[]>(initial);
	return (
		<MultiSelectWithoutGroup
			label="Search fruits"
			loadDataOptions={loadFruits}
			{...other}
			selected={selected}
			onSelect={(value) => {
				onSel?.(value);
				setSelected(value);
			}}
		/>
	);
};

describe("MultiSelectWithoutGroup bugs", () => {
	it("[ISSUE-3488-ITEM-1] does not add the typed search text to the selection when the field is left", async () => {
		const onSel = vi.fn();
		renderUi(<Host onSel={onSel} />);
		await flush();
		const input = combobox();
		await open(input);
		await type(input, "App");
		act(() => input.blur());
		await flush();
		expect(onSel).not.toHaveBeenCalled();
	});

	it("[ISSUE-3488-ITEM-1] does not add text that matches no option when Enter is pressed", async () => {
		const onSel = vi.fn();
		renderUi(<Host onSel={onSel} />);
		await flush();
		const input = combobox();
		await open(input);
		await type(input, "xyz");
		fireEvent.keyDown(input, { key: "Enter" });
		await flush();
		expect(onSel).not.toHaveBeenCalled();
	});

	it("[ISSUE-3488-ITEM-1] adds nothing when Enter is pressed on an option's exact label that is not highlighted, and the option once it is", async () => {
		const onSel = vi.fn();
		renderUi(<Host onSel={onSel} />);
		await flush();
		const input = combobox();
		await open(input);
		await type(input, "Apple");
		fireEvent.keyDown(input, { key: "Enter" });
		await flush();
		expect(onSel).not.toHaveBeenCalled();
		fireEvent.keyDown(input, { key: "ArrowDown" });
		fireEvent.keyDown(input, { key: "Enter" });
		await flush();
		expect(onSel).toHaveBeenCalledTimes(1);
		expect(onSel.mock.calls[0][0]).toEqual([APPLE]);
	});

	it("[ISSUE-3488-ITEM-1] reports a clicked option once, although the click takes the focus out of the field", async () => {
		const onSel = vi.fn();
		renderUi(<Host onSel={onSel} />);
		await flush();
		const input = combobox();
		await open(input);
		const option = screen.getByRole("option", { name: "Banana" });
		// a mouse highlights the option it is over before it clicks it
		fireEvent.mouseMove(option);
		fireEvent.click(option);
		await flush();
		expect(values(onSel)).toEqual([["banana"]]);
	});

	it("[ISSUE-3488-ITEM-1] adds the typed text as an entry when the field is left, with freeSolo", async () => {
		const onSel = vi.fn();
		renderUi(<Host freeSolo onSel={onSel} />);
		await flush();
		const input = combobox();
		await open(input);
		await type(input, "Kiwi");
		act(() => input.blur());
		await flush();
		expect(values(onSel).at(-1)).toEqual(["Kiwi"]);
		expect(chipLabels()).toEqual(["Kiwi"]);
	});

	it("[ISSUE-3488-ITEM-3] applies two quick removals with async canUnselect to the current selection", async () => {
		const gates: Record<string, ReturnType<typeof deferred<boolean>>> = {};
		const withCheck = (entry: MultiSelectorData): MultiSelectorData => ({
			...entry,
			canUnselect: (data) => (gates[data.value] = deferred<boolean>()).promise,
		});
		const onSel = vi.fn();
		renderUi(
			<Host
				initial={[withCheck(APPLE), withCheck(BANANA), withCheck(CHERRY)]}
				onSel={onSel}
			/>,
		);
		await flush();
		fireEvent.click(removeButton("Apple"));
		fireEvent.click(removeButton("Banana"));
		await flush();
		act(() => {
			gates.apple.resolve(true);
		});
		await flush();
		act(() => {
			gates.banana.resolve(true);
		});
		await flush();
		expect(values(onSel)).toEqual([["banana", "cherry"], ["cherry"]]);
	});

	it("[ISSUE-3488-ITEM-3] applies a removal to the selection and onSelect of the render in which its canUnselect answers, finding the entry by its value", async () => {
		const gate = deferred<boolean>();
		const first = vi.fn();
		const second = vi.fn();
		const { rerender } = renderUi(
			<MultiSelectWithoutGroup
				selected={[{ ...APPLE, canUnselect: () => gate.promise }, BANANA]}
				onSelect={first}
				loadDataOptions={loadFruits}
			/>,
		);
		await flush();
		fireEvent.click(removeButton("Apple"));
		await flush();
		// meanwhile the app adds an entry, hands its entries as new objects and passes
		// another handler
		rerender(
			<ThemeProvider theme={createTheme()}>
				<MultiSelectWithoutGroup
					selected={[{ ...APPLE }, { ...BANANA }, CHERRY]}
					onSelect={second}
					loadDataOptions={loadFruits}
				/>
			</ThemeProvider>,
		);
		act(() => {
			gate.resolve(true);
		});
		await flush();
		expect(first).not.toHaveBeenCalled();
		expect(values(second)).toEqual([["banana", "cherry"]]);
	});

	it("[ISSUE-3488-ITEM-3] reports nothing for a removal whose entry left the selection before its canUnselect answered", async () => {
		const gates: ReturnType<typeof deferred<boolean>>[] = [];
		const apple: MultiSelectorData = {
			...APPLE,
			canUnselect: () => {
				const gate = deferred<boolean>();
				gates.push(gate);
				return gate.promise;
			},
		};
		const onSel = vi.fn();
		renderUi(<Host initial={[apple, BANANA]} onSel={onSel} />);
		await flush();
		// a double click on the remove button asks twice
		fireEvent.click(removeButton("Apple"));
		fireEvent.click(removeButton("Apple"));
		await flush();
		act(() => {
			gates[0].resolve(true);
		});
		await flush();
		act(() => {
			gates[1].resolve(true);
		});
		await flush();
		expect(values(onSel)).toEqual([["banana"]]);
	});

	it("[ISSUE-3488-ITEM-5] does not add an entry twice when it is picked again before the options reloaded", async () => {
		// BackendMultiSelectWithTags debounces its loads by 500 ms, plus the request
		let gate: ReturnType<typeof deferred<void>> | null = null;
		const loadDataOptions: BaseSelectorLoadHandler<MultiSelectorData> = async (
			query,
		) => {
			if (gate) await gate.promise;
			return loadFruits(query);
		};
		const onSel = vi.fn();
		renderUi(<Host loadDataOptions={loadDataOptions} onSel={onSel} />);
		await flush();
		await open();
		gate = deferred<void>();
		fireEvent.click(screen.getByRole("option", { name: "Apple" }));
		await flush();
		await open();
		fireEvent.click(screen.getByRole("option", { name: "Apple" }));
		await flush();
		expect(values(onSel)).toEqual([["apple"]]);
		expect(chipLabels()).toEqual(["Apple"]);
	});

	it("[ISSUE-3488-ITEM-5] does not add free text again that is already selected", async () => {
		const onSel = vi.fn();
		renderUi(<Host freeSolo onSel={onSel} />);
		await flush();
		for (let i = 0; i < 2; i++) {
			await open();
			fireEvent.change(combobox(), { target: { value: "Kiwi" } });
			await flush();
			fireEvent.keyDown(combobox(), { key: "Enter" });
			await flush();
		}
		expect(values(onSel).at(-1)).toEqual(["Kiwi"]);
		expect(chipLabels()).toEqual(["Kiwi"]);
	});

	it("[ISSUE-3488-ITEM-5] adds different free text when getIdOfData gives free text no id, and the same text once", async () => {
		// records carry their id in a field of their own, free text has none
		const idOf = (data: MultiSelectorData) =>
			(data as MultiSelectorData & { id?: string }).id as string;
		const onSel = vi.fn();
		renderUi(<Host freeSolo getIdOfData={idOf} onSel={onSel} />);
		await flush();
		for (const text of ["Kiwi", "Pear", "Kiwi"]) {
			await open();
			fireEvent.change(combobox(), { target: { value: text } });
			await flush();
			fireEvent.keyDown(combobox(), { key: "Enter" });
			await flush();
		}
		expect(values(onSel).at(-1)).toEqual(["Kiwi", "Pear"]);
		expect(chipLabels()).toEqual(["Kiwi", "Pear"]);
	});

	it("[ISSUE-3488-ITEM-2] does not reorder the caller's selected array when sortCompareFn is set", async () => {
		const initial = [ZETA, APPLE];
		renderUi(
			<Host
				initial={initial}
				sortCompareFn={(a, b) =>
					getStringLabel(a).localeCompare(getStringLabel(b))
				}
			/>,
		);
		await flush();
		expect(initial.map((entry) => entry.value)).toEqual(["zeta", "apple"]);
	});

	it("[ISSUE-3488-ITEM-2] shows the chips in sortCompareFn order, and onSelect keeps the caller's order", async () => {
		const onSel = vi.fn();
		renderUi(
			<Host initial={[ZETA, APPLE]} sortCompareFn={byLabel} onSel={onSel} />,
		);
		await flush();
		expect(chipLabels()).toEqual(["Apple", "Zeta"]);
		await open();
		fireEvent.click(screen.getByRole("option", { name: "Banana" }));
		await flush();
		expect(chipLabels()).toEqual(["Apple", "Banana", "Zeta"]);
		fireEvent.click(removeButton("Banana"));
		await flush();
		expect(values(onSel)).toEqual([
			["zeta", "apple", "banana"],
			["zeta", "apple"],
		]);
	});

	it("[ISSUE-3488-ITEM-2] renders a frozen selected array with sortCompareFn", () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		expect(() =>
			renderUi(
				<MultiSelectWithoutGroup
					selected={Object.freeze([ZETA, APPLE]) as MultiSelectorData[]}
					onSelect={() => {}}
					loadDataOptions={loadFruits}
					sortCompareFn={byLabel}
				/>,
			),
		).not.toThrow();
	});

	it("[ISSUE-3488-ITEM-6] disables the search field while disabled", async () => {
		const onSel = vi.fn();
		renderUi(<Host initial={[APPLE]} disabled onSel={onSel} />);
		await flush();
		expect(combobox()).toBeDisabled();
	});

	it("[ISSUE-3488-ITEM-6] disables the switch while disabled", async () => {
		const setSwitchValue = vi.fn();
		const { container } = renderUi(
			<Host
				initial={[APPLE]}
				disabled
				displaySwitch
				switchLabel="Show inactive"
				switchValue={false}
				setSwitchValue={setSwitchValue}
			/>,
		);
		await flush();
		const checkbox = switchInput(container);
		if (!checkbox) throw new Error("no switch");
		fireEvent.click(checkbox);
		expect(setSwitchValue).not.toHaveBeenCalled();
	});

	it("[ISSUE-3488-ITEM-6] disables the switch input, also for clicks on its label, and enables the search field and the switch again when disabled is turned off", async () => {
		const setSwitchValue = vi.fn();
		const ui = (disabled: boolean) => (
			<ThemeProvider theme={createTheme()}>
				<MultiSelectWithoutGroup
					label="Search fruits"
					selected={[APPLE]}
					onSelect={() => {}}
					loadDataOptions={loadFruits}
					disabled={disabled}
					displaySwitch
					switchLabel="Show inactive"
					switchValue={false}
					setSwitchValue={setSwitchValue}
				/>
			</ThemeProvider>
		);
		const { rerender } = render(ui(true));
		await flush();
		const sw = screen.getByRole("switch", { name: "Show inactive" });
		expect(sw).toBeDisabled();
		fireEvent.click(screen.getByText("Show inactive"));
		expect(setSwitchValue).not.toHaveBeenCalled();
		rerender(ui(false));
		await flush();
		expect(combobox()).not.toBeDisabled();
		expect(
			screen.getByRole("switch", { name: "Show inactive" }),
		).not.toBeDisabled();
		fireEvent.click(screen.getByText("Show inactive"));
		expect(setSwitchValue).toHaveBeenCalledWith(true);
	});

	it("[ISSUE-3488-ITEM-7] compares the options with the selection and filterIds by getIdOfData", async () => {
		// the CrudMultiSelectWithGroups shape: value is a temporary id, getIdOfData the record id
		const data = FRUITS.map((fruit) => ({
			...fruit,
			value: "to-create-" + fruit.value,
			id: fruit.value,
		}));
		const getId = (entry: MultiSelectorData) =>
			(entry as unknown as { id: string }).id;
		renderUi(
			<Host
				initial={[data[0]]}
				getIdOfData={getId}
				filterIds={["banana"]}
				loadDataOptions={selectorLocalLoadHandler(data)}
			/>,
		);
		await flush();
		await open();
		expect(optionTexts()).toEqual(["Cherry", "Zeta"]);
	});

	it("[ISSUE-3488-ITEM-7] stores getIdOfData of a pick in the LRU", async () => {
		const data = FRUITS.map((fruit) => ({
			...fruit,
			value: "to-create-" + fruit.value,
			id: fruit.value,
		}));
		const getId = (entry: MultiSelectorData) =>
			(entry as unknown as { id: string }).id;
		renderUi(
			<Host
				getIdOfData={getId}
				loadDataOptions={selectorLocalLoadHandler(data)}
				lru={{
					storageKey: "u30-without-group-lru",
					count: 5,
					forceQuery: false,
					mode: "prepend",
					loadData: (id) => data.find((entry) => getId(entry) === id),
				}}
			/>,
		);
		await flush();
		await open();
		fireEvent.click(screen.getByRole("option", { name: "Cherry" }));
		await flush();
		expect(localStorage.getItem("u30-without-group-lru")).toBe('["cherry"]');
	});

	it("[ISSUE-3488-ITEM-7] shows the option icons with enableIcons", async () => {
		renderUi(
			<Host
				enableIcons
				loadDataOptions={selectorLocalLoadHandler(
					FRUITS.map((fruit) => ({ ...fruit, icon: ICON_URL })),
				)}
			/>,
		);
		await flush();
		await open();
		expect(
			screen.getByRole("listbox").querySelectorAll(`img[src='${ICON_URL}']`),
		).toHaveLength(FRUITS.length);
	});

	it("[ISSUE-3488-ITEM-7] leaves a removed entry out of the options by getIdOfData", async () => {
		const data = FRUITS.map((fruit) => ({
			...fruit,
			value: "to-create-" + fruit.value,
			id: fruit.value,
		}));
		const getId = (entry: MultiSelectorData) =>
			(entry as unknown as { id: string }).id;
		renderUi(
			<Host
				initial={[data[0]]}
				removed={[data[2]]}
				getIdOfData={getId}
				loadDataOptions={selectorLocalLoadHandler(data)}
			/>,
		);
		await flush();
		await open();
		expect(optionTexts()).toEqual(["Banana", "Zeta"]);
	});

	it("[ISSUE-3488-ITEM-7] keeps the search icon in the field with enableIcons", async () => {
		const { container } = renderUi(<Host enableIcons />);
		await flush();
		expect(
			container.querySelector(".MuiInput-root [data-testid='SearchIcon']"),
		).not.toBeNull();
	});

	it("[ISSUE-3488-ITEM-24] exposes the chips as a list named after the field", async () => {
		renderUi(<Host initial={[APPLE, BANANA, CHERRY]} />);
		await flush();
		const list = screen.getByRole("list", { name: /Search fruits/ });
		expect(within(list).getAllByRole("listitem")).toHaveLength(3);
	});

	it("[ISSUE-3488-ITEM-24] keeps each chip's text, mark and button in its list item", async () => {
		renderUi(
			<Host initial={[APPLE, ZETA]} added={["zeta"]} removed={[CHERRY]} />,
		);
		await flush();
		const items = within(
			screen.getByRole("list", { name: "Search fruits" }),
		).getAllByRole("listitem");
		expect(items.map((item) => item.textContent)).toEqual([
			"Apple",
			"ZetaAdded",
			"CherryRemoved",
		]);
		expect(items[0]).toContainElement(removeButton("Apple"));
		expect(items[1]).toContainElement(removeButton("Zeta"));
		expect(items[2]).toContainElement(
			screen.getByRole("button", { name: "Restore Cherry" }),
		);
	});

	it("[ISSUE-3488-ITEM-24] shows no list without chips, and the list once an entry is picked", async () => {
		renderUi(<Host />);
		await flush();
		expect(screen.queryByRole("list")).toBeNull();

		await open();
		fireEvent.click(screen.getByRole("option", { name: "Banana" }));
		await flush();
		const list = screen.getByRole("list", { name: "Search fruits" });
		expect(within(list).getByRole("listitem")).toContainElement(
			removeButton("Banana"),
		);
	});
});

describe("MultiSelectWithoutGroup: changes that are not saved yet", () => {
	const [, , CHERRY] = FRUITS;

	/** each chip's text with its mark ("ZetaAdded"), in the order shown */
	const chips = () =>
		screen
			.queryAllByRole("button", { name: /^(Remove|Restore) / })
			.map((button) => button.parentElement!.textContent);

	it("[ISSUE-3505-ITEM-23] marks the added entries, and lists the removed ones after the selection with a restore button instead of the remove button", async () => {
		const onSel = vi.fn<(value: MultiSelectorData[]) => void>();
		renderUi(
			<Host
				initial={[APPLE, ZETA]}
				added={["zeta"]}
				removed={[CHERRY]}
				onSel={onSel}
			/>,
		);
		await flush();

		expect(chips()).toEqual(["Apple", "ZetaAdded", "CherryRemoved"]);
		expect(screen.queryByRole("button", { name: "Remove Cherry" })).toBeNull();
		expect(
			screen.getByText("Cherry").closest(".CcMultiSelectWithoutGroup-removed"),
		).not.toBeNull();

		fireEvent.click(screen.getByRole("button", { name: "Restore Cherry" }));
		expect(values(onSel)).toEqual([["apple", "zeta", "cherry"]]);
		expect(onSel.mock.calls[0][0][2]).toBe(CHERRY);
	});

	it("[ISSUE-3505-ITEM-23] sorts the removed entries in with sortCompareFn", async () => {
		renderUi(
			<Host
				initial={[ZETA, APPLE]}
				removed={[CHERRY]}
				sortCompareFn={byLabel}
			/>,
		);
		await flush();

		expect(chips()).toEqual(["Apple", "CherryRemoved", "Zeta"]);
	});

	it("[ISSUE-3505-ITEM-23] does not offer a removed entry, and has no restore button while disabled", async () => {
		const { rerender } = renderUi(
			<Host initial={[APPLE]} removed={[CHERRY]} />,
		);
		await flush();
		await open();
		const offered = screen
			.getAllByRole("option")
			.map((option) => option.textContent);

		rerender(
			<ThemeProvider theme={createTheme()}>
				<Host initial={[APPLE]} removed={[CHERRY]} disabled />
			</ThemeProvider>,
		);
		await flush();

		expect(offered).toContain("Banana");
		expect(offered).not.toContain("Cherry");
		expect(screen.getByText("Cherry")).toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "Restore Cherry" })).toBeNull();
	});
});

describe("MultiSelectWithoutGroup: focus after the selection changed", () => {
	it("[ISSUE-3488-ITEM-23] gives focus back to the search field after a pick, but not after a touch", async () => {
		renderUi(<Host />);
		await flush();
		const pick = async (label: string, pointerType: "mouse" | "touch") => {
			await open();
			const option = screen.getByRole("option", { name: label });
			if (pointerType === "touch") fireEvent.touchStart(option);
			fireEvent.pointerDown(option, { pointerType });
			fireEvent.click(option);
			await flush();
		};

		await pick("Apple", "mouse");
		expect(removeButton("Apple")).toBeVisible();
		expect(combobox()).toHaveFocus();

		// a touch pick blurs the field to close the on-screen keyboard
		await pick("Banana", "touch");
		expect(removeButton("Banana")).toBeVisible();
		expect(combobox()).not.toHaveFocus();
	});
});
