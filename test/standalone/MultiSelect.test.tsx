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
import { Chip, createTheme, List, Theme, ThemeProvider } from "@mui/material";
import {
	BaseSelectorLoadHandler,
	getStringLabel,
	selectorLocalLoadHandler,
} from "../../src/standalone/Selector/BaseSelector";
import MultiSelect, {
	MultiSelectorData,
	MultiSelectProps,
} from "../../src/standalone/Selector/MultiSelect";
import ccI18n from "../../src/i18n";
import DialogContextProvider from "../../src/framework/DialogContextProvider";
import { setFrameworkHistory } from "../../src/framework/History";
import { createMemoryHistory } from "history";
import MultiSelectEntry, {
	MultiSelectEntryProps,
} from "../../src/standalone/Selector/MultiSelectEntry";
import {
	DistributiveOmit,
	PartialExcept,
} from "../../src/utils/distributiveOmit";

// jsdom has "ontouchstart" on window, so TextFieldWithHelp would add its touch
// Clear button next to Autocomplete's own one
vi.mock("../../src/utils/isTouchDevice", () => ({ default: () => false }));

afterEach(async () => {
	cleanup();
	vi.restoreAllMocks();
	if (ccI18n.language !== "en") {
		await act(async () => {
			await ccI18n.changeLanguage("en");
		});
	}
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

const byLabel = (a: MultiSelectorData, b: MultiSelectorData) =>
	getStringLabel(a).localeCompare(getStringLabel(b));

const optionTexts = () =>
	screen.queryAllByRole("option").map((option) => option.textContent ?? "");

/** the values of every array onSelect was called with */
const values = (spy: { mock: { calls: unknown[][] } }) =>
	spy.mock.calls.map((call) =>
		(call[0] as MultiSelectorData[]).map((entry) => entry.value),
	);

const renderUi = (ui: React.ReactElement, theme: Theme = createTheme()) =>
	render(<ThemeProvider theme={theme}>{ui}</ThemeProvider>);

const rerenderUi = (
	rerender: (ui: React.ReactElement) => void,
	ui: React.ReactElement,
	theme: Theme = createTheme(),
) => rerender(<ThemeProvider theme={theme}>{ui}</ThemeProvider>);

const combobox = () => screen.getByRole<HTMLInputElement>("combobox");

/** focuses the input (typing needs focus) and opens the list */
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

/** the labels of the selected entries, in the order they are listed */
const entryLabels = () =>
	screen
		.getAllByRole("button", { name: /^Remove / })
		.map((button) =>
			(button.getAttribute("aria-label") ?? "").replace(/^Remove /, ""),
		);

/** a row's left and right padding in px */
const rowGutters = (row: Element) => {
	const style = getComputedStyle(row);
	return [parseFloat(style.paddingLeft), parseFloat(style.paddingRight)];
};

type HostProps = PartialExcept<
	DistributiveOmit<
		MultiSelectProps<MultiSelectorData>,
		"selected" | "onSelect"
	>,
	"displaySwitch" | "switchLabel" | "defaultSwitchValue"
> & {
	initial?: MultiSelectorData[];
	onSel?: (value: MultiSelectorData[]) => void;
};

/** a controlled MultiSelect, labelled "Fruits", over FRUITS */
const Host = ({ initial = [], onSel, ...other }: HostProps) => {
	const [selected, setSelected] = useState<MultiSelectorData[]>(initial);
	return (
		<MultiSelect
			label="Fruits"
			onLoad={loadFruits}
			{...other}
			selected={selected}
			onSelect={(value) => {
				onSel?.(value);
				setSelected(value);
			}}
		/>
	);
};

describe("MultiSelect bugs", () => {
	it("[ISSUE-3488-ITEM-2] does not reorder the caller's selected array, and onSelect keeps the caller's order", async () => {
		// SCF sets selectedSort for every MultiSelect through its theme
		const onSel = vi.fn();
		const initial = [ZETA, APPLE];
		renderUi(<Host initial={initial} selectedSort={byLabel} onSel={onSel} />);
		await flush();
		expect(initial.map((entry) => entry.value)).toEqual(["zeta", "apple"]);
		await open();
		fireEvent.click(screen.getByRole("option", { name: "Banana" }));
		await flush();
		fireEvent.click(removeButton("Banana"));
		await flush();
		// add, then remove: back to the stored order, so a form compares clean
		expect(values(onSel)).toEqual([
			["zeta", "apple", "banana"],
			["zeta", "apple"],
		]);
	});

	it("[ISSUE-3488-ITEM-2] renders a frozen selected array with selectedSort", () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		expect(() =>
			renderUi(
				<MultiSelect
					selected={Object.freeze([ZETA, APPLE]) as MultiSelectorData[]}
					onSelect={() => {}}
					onLoad={loadFruits}
					selectedSort={byLabel}
				/>,
			),
		).not.toThrow();
	});

	it("[ISSUE-3488-ITEM-2] lists the entries in selectedSort order, also after a pick and when selectedSort changes", async () => {
		const initial = [ZETA, CHERRY, APPLE];
		const ui = (
			selectedSort?: MultiSelectProps<MultiSelectorData>["selectedSort"],
		) => <Host initial={initial} selectedSort={selectedSort} />;
		const { rerender } = renderUi(ui(byLabel));
		await flush();
		expect(entryLabels()).toEqual(["Apple", "Cherry", "Zeta"]);
		await open();
		fireEvent.click(screen.getByRole("option", { name: "Banana" }));
		await flush();
		expect(entryLabels()).toEqual(["Apple", "Banana", "Cherry", "Zeta"]);
		// a new comparison function takes effect, and without one the caller's order shows
		rerenderUi(
			rerender,
			ui((a, b) => byLabel(b, a)),
		);
		expect(entryLabels()).toEqual(["Zeta", "Cherry", "Banana", "Apple"]);
		rerenderUi(rerender, ui(undefined));
		expect(entryLabels()).toEqual(["Zeta", "Cherry", "Apple", "Banana"]);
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
		expect(values(onSel).at(-1)).toEqual(["cherry"]);
	});

	it("[ISSUE-3488-ITEM-3] applies a removal to the selection and onSelect of the render in which its canUnselect answers", async () => {
		const gate = deferred<boolean>();
		const apple: MultiSelectorData = {
			...APPLE,
			canUnselect: () => gate.promise,
		};
		const first = vi.fn();
		const second = vi.fn();
		const { rerender } = renderUi(
			<MultiSelect
				selected={[apple, BANANA]}
				onSelect={first}
				onLoad={loadFruits}
			/>,
		);
		await flush();
		fireEvent.click(removeButton("Apple"));
		await flush();
		// meanwhile the app adds an entry and passes another handler
		rerenderUi(
			rerender,
			<MultiSelect
				selected={[apple, BANANA, CHERRY]}
				onSelect={second}
				onLoad={loadFruits}
			/>,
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
		// BackendMultiSelect debounces its loads by 500 ms, plus the request
		let gate: ReturnType<typeof deferred<void>> | null = null;
		const onLoad: BaseSelectorLoadHandler<MultiSelectorData> = async (
			query,
		) => {
			if (gate) await gate.promise;
			return loadFruits(query);
		};
		const onSel = vi.fn();
		renderUi(<Host onLoad={onLoad} onSel={onSel} />);
		await flush();
		await open();
		gate = deferred<void>();
		fireEvent.click(screen.getByRole("option", { name: "Apple" }));
		await flush();
		await open();
		fireEvent.click(screen.getByRole("option", { name: "Apple" }));
		await flush();
		expect(values(onSel).at(-1)).toEqual(["apple"]);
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
		expect(entryLabels()).toEqual(["Kiwi", "Pear"]);
	});

	it("[ISSUE-3488-ITEM-8] applies autoFocus once, at mount, and not after a selection change", async () => {
		let setOther: (value: string) => void = () => {};
		const Parent = () => {
			const [selected, setSelected] = useState<MultiSelectorData[]>([]);
			const [text, setText] = useState("");
			setOther = (value: string) => {
				setText(value);
				// a dependent field: the other input changes the selection
				if (value.includes("a")) setSelected([BANANA]);
			};
			return (
				<>
					<MultiSelect
						label="Fruits"
						autoFocus
						selected={selected}
						onSelect={setSelected}
						onLoad={loadFruits}
					/>
					<input
						aria-label="other"
						value={text}
						onChange={(evt) => {
							setOther(evt.target.value);
						}}
					/>
				</>
			);
		};
		renderUi(<Parent />);
		await flush();
		expect(combobox()).toHaveFocus();
		const other = screen.getByRole("textbox", { name: "other" });
		act(() => other.focus());
		fireEvent.change(other, { target: { value: "xa" } });
		await flush();
		expect(other).toHaveFocus();
	});

	it("[ISSUE-3488-ITEM-9] removes an entry through a selectedEntryRenderer built on Chip", async () => {
		const ChipEntry = (props: MultiSelectEntryProps<MultiSelectorData>) => (
			<Chip label={props.data.label as string} onDelete={props.handleDelete} />
		);
		const errors: unknown[] = [];
		const onError = (evt: ErrorEvent) => {
			errors.push(evt.error);
			evt.preventDefault();
		};
		window.addEventListener("error", onError);
		vi.spyOn(console, "error").mockImplementation(() => {});
		const onSel = vi.fn();
		const { container } = renderUi(
			<Host
				initial={[APPLE, BANANA]}
				onSel={onSel}
				selectedEntryRenderer={ChipEntry}
			/>,
		);
		await flush();
		const deleteIcon = container.querySelector(".MuiChip-deleteIcon");
		if (!deleteIcon) throw new Error("no delete icon");
		fireEvent.click(deleteIcon);
		await flush();
		window.removeEventListener("error", onError);
		expect(errors).toEqual([]);
		expect(values(onSel)).toEqual([["banana"]]);
	});
	it("[ISSUE-3488-ITEM-9] removes an entry by a Chip's Delete key, and passes the key event to canUnselect", async () => {
		const ChipEntry = (props: MultiSelectEntryProps<MultiSelectorData>) => (
			<Chip label={props.data.label as string} onDelete={props.handleDelete} />
		);
		const canUnselect = vi.fn(() => true);
		const onSel = vi.fn();
		renderUi(
			<Host
				initial={[{ ...APPLE, canUnselect }, BANANA]}
				onSel={onSel}
				selectedEntryRenderer={ChipEntry}
			/>,
		);
		await flush();
		const chip = screen.getByRole("button", { name: "Apple" });
		fireEvent.keyDown(chip, { key: "Delete" });
		fireEvent.keyUp(chip, { key: "Delete" });
		await flush();
		expect(canUnselect).toHaveBeenCalledWith(
			expect.objectContaining({ value: "apple" }),
			expect.objectContaining({ type: "keyup", key: "Delete" }),
		);
		expect(values(onSel)).toEqual([["banana"]]);
	});
	it("[ISSUE-3488-ITEM-9] restores a removed entry through a selectedEntryRenderer built on Chip", async () => {
		const ChipEntry = (props: MultiSelectEntryProps<MultiSelectorData>) => (
			<Chip
				label={props.data.label as string}
				onDelete={
					props.changeState === "removed"
						? props.handleRestore
						: props.handleDelete
				}
			/>
		);
		const onSel = vi.fn();
		renderUi(
			<Host
				initial={[APPLE]}
				removed={[CHERRY]}
				onSel={onSel}
				selectedEntryRenderer={ChipEntry}
			/>,
		);
		await flush();
		const cherry = screen.getByRole("button", { name: "Cherry" });
		const restoreIcon = cherry.querySelector(".MuiChip-deleteIcon");
		if (!restoreIcon) throw new Error("no delete icon");
		fireEvent.click(restoreIcon);
		await flush();
		expect(values(onSel)).toEqual([["apple", "cherry"]]);
	});

	it("[ISSUE-3488-ITEM-10] leaves no open list without a focused input when the selection changes from outside", async () => {
		let setFromOutside: (value: MultiSelectorData[]) => void = () => {};
		const Parent = () => {
			const [selected, setSelected] = useState<MultiSelectorData[]>([]);
			setFromOutside = setSelected;
			return (
				<MultiSelect
					label="Fruits"
					selected={selected}
					onSelect={setSelected}
					onLoad={loadFruits}
				/>
			);
		};
		renderUi(<Parent />);
		await flush();
		await open();
		await type(combobox(), "Ba");
		// e.g. a CRUD select's write finishing while the user searches
		act(() => setFromOutside([CHERRY]));
		await flush();
		// either the field keeps focus with its list, or the list closes: an open
		// list whose input lost focus cannot be closed with Escape or a click outside
		const listOpen = screen.queryByRole("listbox") !== null;
		const inputFocused = document.activeElement === combobox();
		expect({ listOpen, inputFocused }).not.toEqual({
			listOpen: true,
			inputFocused: false,
		});
	});

	describe("[ISSUE-3488-ITEM-10] a selection change while the user searches", () => {
		let setFromOutside: (value: MultiSelectorData[]) => void = () => {};
		/** a MultiSelect whose selection its parent can change */
		const Parent = ({
			initial = [],
			removed,
		}: {
			initial?: MultiSelectorData[];
			removed?: MultiSelectorData[];
		}) => {
			const [selected, setSelected] = useState<MultiSelectorData[]>(initial);
			setFromOutside = setSelected;
			return (
				<MultiSelect
					label="Fruits"
					selected={selected}
					onSelect={setSelected}
					onLoad={loadFruits}
					removed={removed}
				/>
			);
		};

		it("[ISSUE-3488-ITEM-10] keeps the search field, its focus and the search when an entry is selected from outside, and lists the matches without it", async () => {
			renderUi(<Parent />);
			await flush();
			await open();
			const input = combobox();
			await type(input, "a");
			expect(optionTexts()).toEqual(["Apple", "Banana", "Zeta"]);

			act(() => setFromOutside([BANANA]));
			await flush();

			expect(combobox()).toBe(input);
			expect(input).toHaveFocus();
			expect(input).toHaveValue("a");
			expect(optionTexts()).toEqual(["Apple", "Zeta"]);
			// the list belongs to the focused field: Escape closes it
			fireEvent.keyDown(input, { key: "Escape" });
			await flush();
			expect(screen.queryByRole("listbox")).toBeNull();
		});

		it("[ISSUE-3488-ITEM-10] keeps the search field, its focus and the search when an entry leaves the selection from outside, and offers it again", async () => {
			renderUi(<Parent initial={[APPLE, BANANA]} />);
			await flush();
			await open();
			const input = combobox();
			await type(input, "a");
			expect(optionTexts()).toEqual(["Zeta"]);

			// e.g. a BackendMultiSelect dropping an id it cannot resolve
			act(() => setFromOutside([BANANA]));
			await flush();

			expect(combobox()).toBe(input);
			expect(input).toHaveFocus();
			expect(input).toHaveValue("a");
			expect(optionTexts()).toEqual(["Apple", "Zeta"]);
		});

		it("[ISSUE-3488-ITEM-10] keeps the search field, its focus and the search when a removal is saved, and offers the entry again", async () => {
			const { rerender } = renderUi(
				<Parent initial={[BANANA]} removed={[APPLE]} />,
			);
			await flush();
			await open();
			const input = combobox();
			await type(input, "a");
			expect(optionTexts()).toEqual(["Zeta"]);

			rerenderUi(rerender, <Parent initial={[BANANA]} removed={[]} />);
			await flush();

			expect(combobox()).toBe(input);
			expect(input).toHaveFocus();
			expect(input).toHaveValue("a");
			expect(optionTexts()).toEqual(["Apple", "Zeta"]);
		});

		it("[ISSUE-3488-ITEM-10] no longer offers a picked entry, in the same search field", async () => {
			renderUi(<Parent />);
			await flush();
			await open();
			const input = combobox();
			fireEvent.click(screen.getByRole("option", { name: "Banana" }));
			await flush();
			await open();

			expect(combobox()).toBe(input);
			expect(optionTexts()).toEqual(["Apple", "Cherry", "Zeta"]);
		});
	});

	it("[ISSUE-3488-ITEM-22] exposes the selected entries as one list with an item per entry", async () => {
		renderUi(
			<Host
				initial={[APPLE, BANANA, CHERRY]}
				classes={{ selectedEntry: "entries" }}
			/>,
		);
		await flush();
		const box = document.querySelector(".entries");
		if (!(box instanceof HTMLElement)) throw new Error("no entries box");
		expect(within(box).getAllByRole("list")).toHaveLength(1);
		expect(within(box).getAllByRole("listitem")).toHaveLength(3);
	});
	it("[ISSUE-3488-ITEM-22] makes no control of an entry without onClick, also while disabled", async () => {
		const ui = (disabled: boolean) => (
			<MultiSelect
				selected={[APPLE, BANANA]}
				onSelect={() => {}}
				onLoad={loadFruits}
				disabled={disabled}
				classes={{ selectedEntry: "entries" }}
			/>
		);
		const { rerender } = renderUi(ui(false));
		await flush();
		const box = () => {
			const element = document.querySelector(".entries");
			if (!(element instanceof HTMLElement)) throw new Error("no entries box");
			return element;
		};
		// only the remove buttons are controls
		expect(
			within(box())
				.getAllByRole("button")
				.map((button) => button.getAttribute("aria-label")),
		).toEqual(["Remove Apple", "Remove Banana"]);
		rerenderUi(rerender, ui(true));
		await flush();
		expect(box().querySelectorAll("[tabindex='0']")).toHaveLength(0);
	});
	it("[ISSUE-3488-ITEM-22] makes the row of an entry with onClick a button beside its remove button, inside the entry's list item", async () => {
		const onClick = vi.fn();
		renderUi(
			<Host
				initial={[{ ...APPLE, onClick }, BANANA]}
				classes={{ selectedEntry: "entries" }}
			/>,
		);
		await flush();
		const box = document.querySelector(".entries");
		if (!(box instanceof HTMLElement)) throw new Error("no entries box");
		const [appleItem, bananaItem] = within(box).getAllByRole("listitem");
		const row = within(appleItem).getByRole("button", { name: "Apple" });
		// one stop for the row, one per remove button, in reading order
		expect(within(box).getAllByRole("button")).toEqual([
			row,
			removeButton("Apple"),
			removeButton("Banana"),
		]);
		expect(row.contains(removeButton("Apple"))).toBe(false);
		expect(appleItem.contains(removeButton("Apple"))).toBe(true);
		expect(bananaItem.contains(removeButton("Banana"))).toBe(true);
		fireEvent.click(row);
		expect(onClick).toHaveBeenCalledTimes(1);
		fireEvent.click(removeButton("Apple"));
		await flush();
		expect(onClick).toHaveBeenCalledTimes(1);
		expect(within(box).getAllByRole("listitem")).toHaveLength(1);
	});
	it("[ISSUE-3488-ITEM-22] keeps an entry's divider inside its list item", () => {
		const { container } = renderUi(
			<List>
				<MultiSelectEntry enableDivider setData={() => {}} data={APPLE} />
				<MultiSelectEntry
					enableDivider={false}
					setData={() => {}}
					data={BANANA}
				/>
			</List>,
		);
		const list = container.querySelector("ul");
		if (!list) throw new Error("no list");
		expect(Array.from(list.children).map((child) => child.tagName)).toEqual([
			"LI",
			"LI",
		]);
		expect(list.querySelectorAll("li > hr")).toHaveLength(1);
	});
	it("[ISSUE-3459-ITEM-1] gives the rows of entries with and without onClick the same 8px gutters", async () => {
		renderUi(
			<Host
				initial={[{ ...APPLE, onClick: () => {} }, BANANA]}
				classes={{ selectedEntry: "entries" }}
			/>,
		);
		await flush();
		const box = document.querySelector(".entries");
		if (!(box instanceof HTMLElement)) throw new Error("no entries box");
		const rows = within(box)
			.getAllByRole("listitem")
			.map((item) => item.firstElementChild!);
		expect(rows[0]).toHaveRole("button");
		expect(rows[1]).not.toHaveRole("button");
		expect(rows.map(rowGutters)).toEqual([
			[8, 8],
			[8, 8],
		]);
	});
	it("[ISSUE-3459-ITEM-1] lets a theme override of the selected slot set the row's gutters", async () => {
		const theme = createTheme({
			components: {
				CcMultiSelectEntry: {
					styleOverrides: { selected: { paddingLeft: 24, paddingRight: 24 } },
				},
			},
		});
		renderUi(
			<Host
				initial={[{ ...APPLE, onClick: () => {} }, BANANA]}
				classes={{ selectedEntry: "entries" }}
			/>,
			theme,
		);
		await flush();
		const box = document.querySelector(".entries");
		if (!(box instanceof HTMLElement)) throw new Error("no entries box");
		const rows = within(box)
			.getAllByRole("listitem")
			.map((item) => item.firstElementChild!);
		expect(rows.map(rowGutters)).toEqual([
			[24, 24],
			[24, 24],
		]);
	});

	it("[ISSUE-3488-ITEM-24] names the list of selected entries after the field", async () => {
		renderUi(<Host initial={[APPLE, BANANA]} />);
		await flush();
		const list = screen.getByRole("list", { name: "Fruits" });
		expect(within(list).getAllByRole("listitem")).toHaveLength(2);
	});

	it("[ISSUE-3488-ITEM-24] names the list after the field's label also with an autocompleteId", async () => {
		renderUi(<Host initial={[APPLE]} autocompleteId="fruit-field" />);
		await flush();
		expect(screen.getByRole("combobox", { name: "Fruits" })).toHaveAttribute(
			"id",
			"fruit-field",
		);
		expect(screen.getByRole("list", { name: "Fruits" })).toBeInTheDocument();
	});
});

describe("MultiSelect: read-only", () => {
	it("[ISSUE-3505-ITEM-16] lists the entries under the label, without search field or remove buttons, and nothing in it is disabled", async () => {
		const onSel = vi.fn();
		const { container } = renderUi(
			<Host initial={[APPLE, BANANA]} readOnly onSel={onSel} />,
		);
		await flush();

		expect(screen.queryByRole("combobox")).toBeNull();
		const list = screen.getByRole("list", { name: "Fruits" });
		expect(
			within(list)
				.getAllByRole("listitem")
				.map((item) => item.textContent),
		).toEqual(["Apple", "Banana"]);
		expect(screen.queryByRole("button", { name: /^Remove / })).toBeNull();
		expect(container.querySelector(":disabled, .Mui-disabled")).toBeNull();
		expect(onSel).not.toHaveBeenCalled();
	});

	it("[ISSUE-3505-ITEM-16] says so when nothing is selected", async () => {
		renderUi(<Host readOnly />);
		await flush();

		expect(screen.getByText("No entries")).toBeInTheDocument();
		expect(screen.queryByRole("list")).toBeNull();
		expect(screen.queryByRole("combobox")).toBeNull();
	});

	it("[ISSUE-3505-ITEM-16] keeps an entry's onClick and the dirty marker of its label", async () => {
		const onClick = vi.fn();
		renderUi(<Host initial={[{ ...APPLE, onClick }]} readOnly dirty />);
		await flush();

		fireEvent.click(screen.getByRole("button", { name: "Apple" }));
		expect(onClick).toHaveBeenCalledTimes(1);
		expect(screen.getByText("Fruits")).toHaveAttribute("data-cc-dirty", "true");
	});

	it("[ISSUE-3505-ITEM-16] takes precedence over disabled", async () => {
		renderUi(<Host initial={[APPLE]} readOnly disabled />);
		await flush();

		expect(screen.queryByRole("combobox")).toBeNull();
		expect(screen.getByRole("list", { name: "Fruits" })).toBeInTheDocument();
	});

	it("[ISSUE-3505-ITEM-16] shows the search field and the remove buttons again once it is no longer read-only", async () => {
		const ui = (readOnly: boolean) => (
			<MultiSelect
				label={"Fruits"}
				selected={[APPLE]}
				onSelect={() => {}}
				onLoad={loadFruits}
				readOnly={readOnly}
			/>
		);
		const { rerender } = renderUi(ui(true));
		await flush();
		rerenderUi(rerender, ui(false));
		await flush();

		expect(removeButton("Apple")).toBeInTheDocument();
		expect(combobox()).toBeEnabled();
		expect(screen.getByRole("combobox", { name: "Fruits" })).toBe(combobox());
	});
});

describe("MultiSelect: changes that are not saved yet", () => {
	/** the list items' texts, in the order they are listed */
	const listed = () =>
		within(screen.getByRole("list"))
			.getAllByRole("listitem")
			.map((item) => item.textContent);

	it("[ISSUE-3505-ITEM-12] marks an added entry and lists a removed one after the selection, both in text", async () => {
		renderUi(
			<Host initial={[APPLE, BANANA]} added={["banana"]} removed={[CHERRY]} />,
		);
		await flush();

		expect(listed()).toEqual(["Apple", "BananaAdded", "CherryRemoved"]);
		expect(
			screen.getByText("Cherry").closest(".CcMultiSelectEntry-removed"),
		).not.toBeNull();
		expect(
			screen.getByText("Banana").closest(".CcMultiSelectEntry-added"),
		).not.toBeNull();
		expect(
			screen.getByText("Apple").closest(".CcMultiSelectEntry-added"),
		).toBeNull();
	});

	it("[ISSUE-3505-ITEM-12] gives a removed entry a restore button instead of the remove button, which selects it again", async () => {
		const onSel = vi.fn();
		renderUi(<Host initial={[APPLE]} removed={[CHERRY]} onSel={onSel} />);
		await flush();

		expect(screen.queryByRole("button", { name: "Remove Cherry" })).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: "Restore Cherry" }));

		expect(values(onSel)).toEqual([["apple", "cherry"]]);
	});

	it("[ISSUE-3505-ITEM-12] sorts the removed entries with the selected ones by selectedSort", async () => {
		renderUi(
			<Host
				initial={[ZETA, APPLE]}
				removed={[CHERRY]}
				selectedSort={byLabel}
			/>,
		);
		await flush();

		expect(listed()).toEqual(["Apple", "CherryRemoved", "Zeta"]);
	});

	it("[ISSUE-3505-ITEM-12] does not offer a removed entry as an option", async () => {
		renderUi(<Host initial={[APPLE]} removed={[CHERRY]} />);
		await flush();
		await open();

		expect(
			screen.getAllByRole("option").map((option) => option.textContent),
		).toEqual(["Banana", "Zeta"]);
	});

	it("[ISSUE-3505-ITEM-12] has no restore button while disabled or read-only, and still lists the removed entry", async () => {
		const { rerender } = renderUi(
			<Host initial={[APPLE]} removed={[CHERRY]} disabled />,
		);
		await flush();
		const whileDisabled = {
			restore: !!screen.queryByRole("button", { name: "Restore Cherry" }),
			listed: listed(),
		};
		rerenderUi(
			rerender,
			<Host initial={[APPLE]} removed={[CHERRY]} readOnly />,
		);
		await flush();
		const whileReadOnly = {
			restore: !!screen.queryByRole("button", { name: "Restore Cherry" }),
			listed: listed(),
		};

		expect({ whileDisabled, whileReadOnly }).toEqual({
			whileDisabled: { restore: false, listed: ["Apple", "CherryRemoved"] },
			whileReadOnly: { restore: false, listed: ["Apple", "CherryRemoved"] },
		});
	});

	it("[ISSUE-3505-ITEM-12] translates the marks and the restore button", async () => {
		await act(async () => {
			await ccI18n.changeLanguage("de");
		});
		renderUi(<Host initial={[APPLE]} added={["apple"]} removed={[CHERRY]} />);
		await flush();

		expect(listed()).toEqual(["AppleHinzugefügt", "CherryEntfernt"]);
		expect(
			screen.getByRole("button", { name: "Cherry wiederherstellen" }),
		).toBeInTheDocument();
	});
});

describe("MultiSelect: focus after the selection changed", () => {
	/** picks an option with a press of the given pointer type */
	const pick = async (label: string, pointerType: "mouse" | "touch") => {
		await open();
		const option = screen.getByRole("option", { name: label });
		if (pointerType === "touch") fireEvent.touchStart(option);
		fireEvent.pointerDown(option, { pointerType });
		fireEvent.click(option);
		await flush();
	};

	/** an entry that is a Chip while selected, and a restore button once removed */
	const ChipOrRestore = (props: MultiSelectEntryProps<MultiSelectorData>) => (
		<li>
			{props.changeState === "removed" ? (
				<button type="button" onClick={props.handleRestore}>
					Restore {getStringLabel(props.data)}
				</button>
			) : (
				<Chip
					label={getStringLabel(props.data)}
					onDelete={props.handleDelete}
				/>
			)}
		</li>
	);

	/** a MultiSelect whose removed entries stay listed as removed, as with pending changes */
	const PendingHost = ({ all }: { all: MultiSelectorData[] }) => {
		const [selected, setSelected] = useState(all);
		return (
			<MultiSelect
				label="Fruits"
				onLoad={loadFruits}
				selected={selected}
				removed={all.filter((entry) => !selected.includes(entry))}
				onSelect={setSelected}
				selectedEntryRenderer={ChipOrRestore}
			/>
		);
	};

	it("[ISSUE-3488-ITEM-23] gives focus back to the search field after a pick, but not after a touch", async () => {
		renderUi(<Host />);
		await flush();

		await pick("Apple", "mouse");
		expect(removeButton("Apple")).toBeVisible();
		expect(combobox()).toHaveFocus();

		// a touch pick blurs the field to close the on-screen keyboard
		await pick("Banana", "touch");
		expect(removeButton("Banana")).toBeVisible();
		expect(combobox()).not.toHaveFocus();
	});

	it("[ISSUE-3488-ITEM-23] moves focus to the next entry once the confirmDelete question allowed the removal", async () => {
		setFrameworkHistory(createMemoryHistory());
		renderUi(
			<DialogContextProvider>
				<Host initial={[APPLE, BANANA]} confirmDelete />
			</DialogContextProvider>,
		);
		await flush();
		act(() => removeButton("Apple").focus());
		fireEvent.click(removeButton("Apple"));
		await flush();
		fireEvent.click(
			within(screen.getByRole("dialog")).getByRole("button", { name: "Yes" }),
		);
		await flush();

		expect(screen.queryByRole("button", { name: "Remove Apple" })).toBeNull();
		expect(removeButton("Banana")).toHaveFocus();
	});

	it("[ISSUE-3488-ITEM-23] leaves focus where the user moved it while canUnselect was pending", async () => {
		const gate = deferred<boolean>();
		renderUi(
			<>
				<Host
					initial={[{ ...APPLE, canUnselect: () => gate.promise }, BANANA]}
				/>
				<button type="button">after</button>
			</>,
		);
		await flush();
		act(() => removeButton("Apple").focus());
		fireEvent.click(removeButton("Apple"));
		const after = screen.getByRole("button", { name: "after" });
		act(() => after.focus());
		await act(async () => {
			gate.resolve(true);
			await gate.promise;
		});
		await flush();

		expect(screen.queryByRole("button", { name: "Remove Apple" })).toBeNull();
		expect(after).toHaveFocus();
	});

	it("[ISSUE-3488-ITEM-23] gives focus to the control that replaces the focused one of an entry that stays listed as removed", async () => {
		renderUi(<PendingHost all={[APPLE, BANANA]} />);
		await flush();
		const chip = screen.getByRole("button", { name: "Apple" });
		act(() => chip.focus());
		fireEvent.keyDown(chip, { key: "Delete" });
		fireEvent.keyUp(chip, { key: "Delete" });
		await flush();

		expect(chip).not.toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Restore Apple" })).toHaveFocus();
	});
});
