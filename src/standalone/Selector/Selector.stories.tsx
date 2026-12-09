import React, { useMemo, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
// eslint-disable-next-line import/no-unresolved
import { expect, waitFor, within } from "storybook/test";
import {
	BaseSelector,
	BaseSelectorData,
	BaseSelectorLoadResult,
	MultiSelect,
	MultiSelectWithoutGroup,
	MultiSelectWithTags,
	selectorLocalLoadHandler,
	SelectorLruOptions,
	SingleSelect,
} from "./index";
import type { MultiSelectorData } from "./MultiSelect";
import { Box } from "@mui/material";
import debouncePromise from "../../utils/debouncePromise";
import { PartialExcept } from "../../utils/distributiveOmit";
import {
	edgesPast,
	pageScrollsSideways,
} from "../../stories/test-utils/hiddenTextLayout";

// ---------------------------------------------------------------------------
// Shared sample data
// ---------------------------------------------------------------------------

const COUNTRIES: BaseSelectorData[] = [
	{ value: "de", label: "Germany" },
	{ value: "fr", label: "France" },
	{ value: "gb", label: "United Kingdom" },
	{ value: "us", label: "United States" },
	{ value: "jp", label: "Japan" },
	{ value: "au", label: "Australia" },
	{ value: "ca", label: "Canada" },
	{ value: "br", label: "Brazil" },
];

const FRUITS: MultiSelectorData[] = [
	{ value: "apple", label: "Apple", group: "Pome" },
	{ value: "pear", label: "Pear", group: "Pome" },
	{ value: "banana", label: "Banana", group: "Tropical" },
	{ value: "mango", label: "Mango", group: "Tropical" },
	{ value: "strawberry", label: "Strawberry", group: "Berry" },
	{ value: "blueberry", label: "Blueberry", group: "Berry" },
	{ value: "cherry", label: "Cherry", group: "Drupe" },
];

// ids a caller wants kept out of the options, regardless of what is selected
const FILTERED_FRUIT_IDS = ["mango"];

const CATEGORIES: BaseSelectorData[] = [
	{ value: "pome", label: "Pome fruits" },
	{ value: "tropical", label: "Tropical fruits" },
	{ value: "berry", label: "Berries" },
	{ value: "drupe", label: "Drupes" },
];

// ---------------------------------------------------------------------------
// Meta
// ---------------------------------------------------------------------------
const meta: Meta = {
	title: "standalone/Selector",
	parameters: { layout: "centered" },
};
export default meta;

// ---------------------------------------------------------------------------
// SingleSelect stories
// ---------------------------------------------------------------------------

export const SingleSelectBasic: StoryObj = {
	name: "SingleSelect — basic",
	render: () => {
		const [selected, setSelected] = useState<BaseSelectorData | null>(null);
		const onLoad = selectorLocalLoadHandler(COUNTRIES);
		return (
			<div style={{ width: 300 }}>
				<SingleSelect
					label="Country"
					selected={selected}
					onSelect={(v) => {
						setSelected(v);
					}}
					onLoad={onLoad}
				/>
			</div>
		);
	},
	play: async ({ canvas, userEvent }) => {
		const body = within(document.body);
		// Click the input to open the dropdown
		const input = await canvas.findByRole("combobox");
		await userEvent.click(input);
		// Type to filter
		await userEvent.type(input, "Ger");
		// Germany should appear in the options (dropdown renders in a portal)
		const option = await body.findByText("Germany");
		await expect(option).toBeVisible();
		// Select it
		await userEvent.click(option);
		// Input should now show Germany
		await expect(input).toHaveValue("Germany");
	},
};

export const SingleSelectWithValue: StoryObj = {
	name: "SingleSelect — pre-selected value",
	render: () => {
		const [selected, setSelected] = useState<BaseSelectorData | null>(
			COUNTRIES.find((c) => c.value === "de") ?? null,
		);
		const onLoad = selectorLocalLoadHandler(COUNTRIES);
		return (
			<div style={{ width: 300 }}>
				<SingleSelect
					label="Country"
					selected={selected}
					onSelect={(v) => {
						setSelected(v);
					}}
					onLoad={onLoad}
				/>
			</div>
		);
	},
};

export const SingleSelectDisabled: StoryObj = {
	name: "SingleSelect — disabled",
	render: () => {
		const selected = COUNTRIES.find((c) => c.value === "fr") ?? null;
		const onLoad = selectorLocalLoadHandler(COUNTRIES);
		return (
			<div style={{ width: 300 }}>
				<SingleSelect
					label="Country (disabled)"
					selected={selected}
					onSelect={() => {}}
					onLoad={onLoad}
					disabled
				/>
			</div>
		);
	},
};

export const SingleSelectGrouped: StoryObj = {
	name: "SingleSelect — grouped",
	render: () => {
		const [selected, setSelected] = useState<MultiSelectorData | null>(null);
		const onLoad = selectorLocalLoadHandler(FRUITS);
		return (
			<div style={{ width: 300 }}>
				<SingleSelect<MultiSelectorData>
					label="Fruit"
					selected={selected}
					onSelect={(v) => {
						setSelected(v);
					}}
					onLoad={onLoad}
					grouped
					noGroupLabel="Other"
				/>
			</div>
		);
	},
};

// ---------------------------------------------------------------------------
// MultiSelect stories
// ---------------------------------------------------------------------------

export const MultiSelectBasic: StoryObj = {
	name: "MultiSelect — basic",
	render: () => {
		const [selected, setSelected] = useState<MultiSelectorData[]>([]);
		const onLoad = selectorLocalLoadHandler(FRUITS);
		return (
			<div style={{ width: 350 }}>
				<MultiSelect<MultiSelectorData>
					label="Fruits"
					selected={selected}
					onSelect={(v) => {
						setSelected(v);
					}}
					onLoad={onLoad}
				/>
			</div>
		);
	},
};

export const MultiSelectWithInitialValues: StoryObj = {
	name: "MultiSelect — pre-selected values",
	render: () => {
		const [selected, setSelected] = useState<MultiSelectorData[]>([
			FRUITS.find((f) => f.value === "apple")!,
			FRUITS.find((f) => f.value === "banana")!,
		]);
		const onLoad = selectorLocalLoadHandler(FRUITS);
		return (
			<div style={{ width: 350 }}>
				<MultiSelect<MultiSelectorData>
					label="Fruits"
					selected={selected}
					onSelect={(v) => {
						setSelected(v);
					}}
					onLoad={onLoad}
				/>
			</div>
		);
	},
};

export const MultiSelectDisabled: StoryObj = {
	name: "MultiSelect — disabled",
	render: () => {
		const selected: MultiSelectorData[] = [
			FRUITS.find((f) => f.value === "cherry")!,
		];
		const onLoad = selectorLocalLoadHandler(FRUITS);
		return (
			<div style={{ width: 350 }}>
				<MultiSelect<MultiSelectorData>
					label="Fruits (disabled)"
					selected={selected}
					onSelect={() => {}}
					onLoad={onLoad}
					disabled
				/>
			</div>
		);
	},
};

export const MultiSelectFilterIds: StoryObj = {
	name: "MultiSelect — filterIds on top of the selection",
	render: () => {
		const [selected, setSelected] = useState<MultiSelectorData[]>([
			FRUITS.find((f) => f.value === "apple")!,
		]);
		const onLoad = selectorLocalLoadHandler(FRUITS);
		return (
			<div style={{ width: 350 }}>
				<MultiSelect<MultiSelectorData>
					label="Fruits"
					selected={selected}
					onSelect={(v) => {
						setSelected(v);
					}}
					onLoad={onLoad}
					filterIds={FILTERED_FRUIT_IDS}
				/>
			</div>
		);
	},
	play: async ({ canvas, userEvent }) => {
		const body = within(document.body);
		const input = await canvas.findByRole("combobox");
		await userEvent.click(input);
		await expect(await body.findByText("Pear")).toBeVisible();
		// the caller supplied id is hidden...
		await expect(optionTexts()).not.toContain("Mango");
		// ...and so is the already selected entry
		await expect(optionTexts()).not.toContain("Apple");
		await expect(optionTexts()).toHaveLength(FRUITS.length - 2);
		// picking one reloads the options, and both filters still apply
		await userEvent.click(await body.findByText("Pear"));
		await waitFor(() => expect(canvas.getAllByText("Pear")).toHaveLength(1));
		await userEvent.click(canvas.getByRole("button", { name: /open/i }));
		await waitFor(async () => {
			await expect(optionTexts()).toHaveLength(FRUITS.length - 3);
		});
		await expect(optionTexts()).not.toContain("Pear");
		await expect(optionTexts()).not.toContain("Mango");
		await expect(optionTexts()).not.toContain("Apple");
	},
};

// the selection as saved, for the story of changes that are not saved yet
const SAVED_FRUITS = FRUITS.filter(
	(fruit) => fruit.value === "apple" || fruit.value === "cherry",
);

export const MultiSelectPendingChanges: StoryObj = {
	name: "MultiSelect — changes not saved yet",
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"`added` marks entries of the selection that are not saved yet, and `removed` lists entries removed from it: struck through, after the selection, with a restore button that selects them again. Here the saved selection is Apple and Cherry: Banana was picked and Cherry removed. Remove or restore entries to see the marks follow.",
			},
		},
	},
	render: () => {
		const [selected, setSelected] = useState<MultiSelectorData[]>([
			SAVED_FRUITS[0],
			FRUITS.find((f) => f.value === "banana")!,
		]);
		const onLoad = selectorLocalLoadHandler(FRUITS);
		const isSelected = (fruit: MultiSelectorData) =>
			selected.some((entry) => entry.value === fruit.value);
		const added = selected
			.filter((entry) => !SAVED_FRUITS.some((s) => s.value === entry.value))
			.map((entry) => entry.value);
		const removed = SAVED_FRUITS.filter((fruit) => !isSelected(fruit));
		return (
			<div style={{ width: 350 }}>
				<MultiSelect<MultiSelectorData>
					label="Fruits"
					selected={selected}
					added={added}
					removed={removed}
					onSelect={setSelected}
					onLoad={onLoad}
					dirty={added.length > 0 || removed.length > 0}
				/>
			</div>
		);
	},
};

// ---------------------------------------------------------------------------
// MultiSelectWithoutGroup stories
// ---------------------------------------------------------------------------

export const MultiSelectWithoutGroupBasic: StoryObj = {
	name: "MultiSelectWithoutGroup — basic",
	render: () => {
		const [selected, setSelected] = useState<MultiSelectorData[]>([]);
		const loadDataOptions = selectorLocalLoadHandler(FRUITS);
		return (
			<div style={{ width: 350 }}>
				<MultiSelectWithoutGroup<MultiSelectorData>
					label="Search fruits"
					selected={selected}
					onSelect={(v) => {
						setSelected(v);
					}}
					loadDataOptions={loadDataOptions}
				/>
			</div>
		);
	},
};

export const MultiSelectWithoutGroupWithValues: StoryObj = {
	name: "MultiSelectWithoutGroup — with values",
	render: () => {
		const [selected, setSelected] = useState<MultiSelectorData[]>([
			FRUITS.find((f) => f.value === "strawberry")!,
			FRUITS.find((f) => f.value === "blueberry")!,
		]);
		const loadDataOptions = selectorLocalLoadHandler(FRUITS);
		return (
			<div style={{ width: 350 }}>
				<MultiSelectWithoutGroup<MultiSelectorData>
					label="Search fruits"
					selected={selected}
					onSelect={(v) => {
						setSelected(v);
					}}
					loadDataOptions={loadDataOptions}
				/>
			</div>
		);
	},
};

export const MultiSelectWithoutGroupFilterIds: StoryObj = {
	name: "MultiSelectWithoutGroup — filterIds on top of the selection",
	render: () => {
		const [selected, setSelected] = useState<MultiSelectorData[]>([
			FRUITS.find((f) => f.value === "apple")!,
		]);
		const loadDataOptions = selectorLocalLoadHandler(FRUITS);
		return (
			<div style={{ width: 350 }}>
				<MultiSelectWithoutGroup<MultiSelectorData>
					label="Search fruits"
					selected={selected}
					onSelect={(v) => {
						setSelected(v);
					}}
					loadDataOptions={loadDataOptions}
					filterIds={FILTERED_FRUIT_IDS}
				/>
			</div>
		);
	},
	play: async ({ canvas, userEvent }) => {
		const body = within(document.body);
		const input = await canvas.findByRole("combobox");
		await userEvent.click(input);
		await expect(await body.findByText("Pear")).toBeVisible();
		await expect(optionTexts()).not.toContain("Mango");
		await expect(optionTexts()).not.toContain("Apple");
		await expect(optionTexts()).toHaveLength(FRUITS.length - 2);
	},
};

// ---------------------------------------------------------------------------
// MultiSelectWithTags stories
// ---------------------------------------------------------------------------

export const MultiSelectWithTagsBasic: StoryObj = {
	name: "MultiSelectWithTags — basic",
	render: () => {
		const [selected, setSelected] = useState<MultiSelectorData[]>([]);

		const loadGroupOptions = selectorLocalLoadHandler(CATEGORIES);
		const loadDataOptions = selectorLocalLoadHandler(FRUITS);

		const loadGroupEntries = (group: BaseSelectorData): MultiSelectorData[] => {
			const groupMap: Record<string, string> = {
				pome: "Pome",
				tropical: "Tropical",
				berry: "Berry",
				drupe: "Drupe",
			};
			return FRUITS.filter((f) => f.group === groupMap[group.value]);
		};

		return (
			<div style={{ width: 400 }}>
				<MultiSelectWithTags<MultiSelectorData, BaseSelectorData>
					title="Fruits by category"
					selected={selected}
					onChange={(v) => {
						setSelected(v);
					}}
					loadGroupOptions={loadGroupOptions}
					loadDataOptions={loadDataOptions}
					loadGroupEntries={loadGroupEntries}
					searchInputLabel="Search individual fruits"
				/>
			</div>
		);
	},
};

/**
 * MultiSelectWithTags titles itself with a Typography rather than a MUI FormLabel, so
 * unlike every other selector it renders the dirty marker as an element instead of
 * getting it from the label pseudo element.
 */
export const MultiSelectWithTagsDirty: StoryObj = {
	name: "MultiSelectWithTags — dirty marker",
	render: () => {
		const [selected, setSelected] = useState<MultiSelectorData[]>([]);
		return (
			<div style={{ width: 400 }}>
				<MultiSelectWithTags<MultiSelectorData, BaseSelectorData>
					title="Fruits by category"
					selected={selected}
					onChange={setSelected}
					loadGroupOptions={selectorLocalLoadHandler(CATEGORIES)}
					loadDataOptions={selectorLocalLoadHandler(FRUITS)}
					loadGroupEntries={() => []}
					searchInputLabel="Search individual fruits"
					dirty
				/>
			</div>
		);
	},
	play: async ({ canvas }) => {
		const marker = canvas
			.getByText("Fruits by category")
			.querySelector("span")!;
		await expect(marker).not.toBe(null);
		await expect(getComputedStyle(marker).width).toBe("6px");
	},
};

export const MultiSelectWithTagsWithInitialValues: StoryObj = {
	name: "MultiSelectWithTags — pre-selected values",
	render: () => {
		const [selected, setSelected] = useState<MultiSelectorData[]>([
			FRUITS.find((f) => f.value === "mango")!,
			FRUITS.find((f) => f.value === "banana")!,
		]);

		const loadGroupOptions = selectorLocalLoadHandler(CATEGORIES);
		const loadDataOptions = selectorLocalLoadHandler(FRUITS);
		const loadGroupEntries = (group: BaseSelectorData): MultiSelectorData[] => {
			const groupMap: Record<string, string> = {
				pome: "Pome",
				tropical: "Tropical",
				berry: "Berry",
				drupe: "Drupe",
			};
			return FRUITS.filter((f) => f.group === groupMap[group.value]);
		};

		return (
			<div style={{ width: 400 }}>
				<MultiSelectWithTags<MultiSelectorData, BaseSelectorData>
					title="Fruits by category"
					selected={selected}
					onChange={(v) => {
						setSelected(v);
					}}
					loadGroupOptions={loadGroupOptions}
					loadDataOptions={loadDataOptions}
					loadGroupEntries={loadGroupEntries}
					searchInputLabel="Search individual fruits"
				/>
			</div>
		);
	},
};

export const MultiSelectWithTagsPendingChanges: StoryObj = {
	name: "MultiSelectWithTags — changes not saved yet",
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"`added` marks chips of the selection that are not saved yet, and `removed` lists entries removed from it: struck through, after the selection, with a restore button that selects them again. A group pick selects a removed entry of the group again as that entry. Here the saved selection is Apple and Cherry: Banana was picked and Cherry removed. Remove or restore entries to see the marks follow.",
			},
		},
	},
	render: () => {
		const [selected, setSelected] = useState<MultiSelectorData[]>([
			SAVED_FRUITS[0],
			FRUITS.find((f) => f.value === "banana")!,
		]);
		const isSelected = (fruit: MultiSelectorData) =>
			selected.some((entry) => entry.value === fruit.value);
		const added = selected
			.filter((entry) => !SAVED_FRUITS.some((s) => s.value === entry.value))
			.map((entry) => entry.value);
		const removed = SAVED_FRUITS.filter((fruit) => !isSelected(fruit));
		return (
			<div style={{ width: 400 }}>
				<MultiSelectWithTags<MultiSelectorData, BaseSelectorData>
					title="Fruits by category"
					searchInputLabel="Search individual fruits"
					selected={selected}
					added={added}
					removed={removed}
					onChange={setSelected}
					loadGroupOptions={selectorLocalLoadHandler(CATEGORIES)}
					loadDataOptions={selectorLocalLoadHandler(FRUITS)}
					loadGroupEntries={(group) =>
						FRUITS.filter((fruit) => fruit.group?.toLowerCase() === group.value)
					}
					dirty={added.length > 0 || removed.length > 0}
				/>
			</div>
		);
	},
};

// ---------------------------------------------------------------------------
// MultiSelect family: keyboard, removal and the entry renderer
// ---------------------------------------------------------------------------

const APPLE = FRUITS[0];

const BANANA = FRUITS[2];

const loadFruitOptions = selectorLocalLoadHandler(FRUITS);

/** a controlled MultiSelect over FRUITS between two buttons, for tab order */
const MultiBetweenButtons = ({
	initial = [],
	...other
}: PartialExcept<
	React.ComponentProps<typeof MultiSelect<MultiSelectorData>>,
	"displaySwitch" | "switchLabel" | "defaultSwitchValue"
> & {
	initial?: MultiSelectorData[];
}) => {
	const [selected, setSelected] = useState<MultiSelectorData[]>(initial);
	return (
		<div style={{ width: 350 }}>
			<button type="button">before</button>
			<MultiSelect<MultiSelectorData>
				label="Fruits"
				onLoad={loadFruitOptions}
				{...other}
				selected={selected}
				onSelect={setSelected}
			/>
			<button type="button">after</button>
		</div>
	);
};

/** a controlled MultiSelectWithoutGroup over FRUITS */
const ChipsHost = ({ initial = [] }: { initial?: MultiSelectorData[] }) => {
	const [selected, setSelected] = useState<MultiSelectorData[]>(initial);
	return (
		<div style={{ width: 350 }}>
			<MultiSelectWithoutGroup<MultiSelectorData>
				label="Search fruits"
				selected={selected}
				onSelect={setSelected}
				loadDataOptions={loadFruitOptions}
			/>
		</div>
	);
};

// ---------------------------------------------------------------------------
// Truncated result sets
// ---------------------------------------------------------------------------

const TRUNCATED_TOTAL = 312;

const CUSTOM_TRUNCATED_LABEL = "Too many matches";

const ADD_NEW_LABEL = "Add a country";

const loadTruncated = (
	search: string,
): BaseSelectorLoadResult<BaseSelectorData> => ({
	...selectorLocalLoadHandler(COUNTRIES)(search),
	total: TRUNCATED_TOTAL,
});

const loadComplete = (
	search: string,
): BaseSelectorLoadResult<BaseSelectorData> => {
	const { options } = selectorLocalLoadHandler(COUNTRIES)(search);
	return { options, total: options.length };
};

const optionTexts = () =>
	within(document.body)
		.getAllByRole("option")
		.map((option) => option.textContent ?? "");

export const SingleSelectTruncated: StoryObj = {
	name: "SingleSelect — truncated result set",
	render: () => {
		const [selected, setSelected] = useState<BaseSelectorData | null>(null);
		return (
			<div style={{ width: 300 }}>
				<SingleSelect
					label="Country"
					selected={selected}
					onSelect={(v) => {
						setSelected(v);
					}}
					onLoad={loadTruncated}
				/>
			</div>
		);
	},
	play: async ({ canvas, userEvent }) => {
		const body = within(document.body);
		const input = await canvas.findByRole("combobox");
		await userEvent.click(input);
		// options are rendered...
		await expect(await body.findByText("Germany")).toBeVisible();
		// ...and the last entry of the list tells the user the set is incomplete
		const texts = optionTexts();
		await expect(texts).toHaveLength(COUNTRIES.length + 1);
		await expect(texts[texts.length - 1]).toContain(String(TRUNCATED_TOTAL));
	},
};

export const SingleSelectComplete: StoryObj = {
	name: "SingleSelect — complete result set (no notice)",
	render: () => {
		const [selected, setSelected] = useState<BaseSelectorData | null>(null);
		return (
			<div style={{ width: 300 }}>
				<SingleSelect
					label="Country"
					selected={selected}
					onSelect={(v) => {
						setSelected(v);
					}}
					onLoad={loadComplete}
				/>
			</div>
		);
	},
	play: async ({ canvas, userEvent }) => {
		const body = within(document.body);
		const input = await canvas.findByRole("combobox");
		await userEvent.click(input);
		await expect(await body.findByText("Germany")).toBeVisible();
		// nothing was truncated, so no extra entry is added
		await expect(optionTexts()).toHaveLength(COUNTRIES.length);
	},
};

export const SingleSelectDefaultQuery: StoryObj = {
	name: "SingleSelect — opens with a default query",
	render: () => {
		const [selected, setSelected] = useState<BaseSelectorData | null>(null);
		const onLoad = selectorLocalLoadHandler(COUNTRIES);
		return (
			<div style={{ width: 300 }}>
				<SingleSelect
					label="Country"
					selected={selected}
					onSelect={(v) => {
						setSelected(v);
					}}
					onLoad={onLoad}
					defaultQuery="United"
				/>
			</div>
		);
	},
	play: async ({ canvas, userEvent }) => {
		const body = within(document.body);
		const input = await canvas.findByRole("combobox");
		await expect(input).toHaveValue("");
		await userEvent.click(input);
		// opening searches with the default query...
		await expect(input).toHaveValue("United");
		await waitFor(() =>
			expect(optionTexts()).toEqual(["United Kingdom", "United States"]),
		);
		// ...without selecting anything
		await expect(body.queryByRole("option", { selected: true })).toBeNull();
		// it is selected text, so typing replaces it
		await userEvent.keyboard("Ger");
		await expect(input).toHaveValue("Ger");
		await waitFor(() => expect(optionTexts()).toEqual(["Germany"]));
		// leaving clears the search like typed text
		await userEvent.click(document.body);
		await expect(input).toHaveValue("");
		// typing opens the selector too, and then the typed text wins
		input.focus();
		await userEvent.keyboard("Fra");
		await expect(input).toHaveValue("Fra");
		await waitFor(() => expect(optionTexts()).toEqual(["France"]));
	},
};

export const SingleSelectTruncatedWithAddNew: StoryObj = {
	name: "SingleSelect — truncation entry sits above add new",
	render: () => {
		const [selected, setSelected] = useState<BaseSelectorData | null>(null);
		return (
			<div style={{ width: 300 }}>
				<SingleSelect<BaseSelectorData>
					label="Country"
					selected={selected}
					onSelect={(v) => {
						setSelected(v);
					}}
					onLoad={loadTruncated}
					truncatedLabel={() => CUSTOM_TRUNCATED_LABEL}
					addNewLabel={ADD_NEW_LABEL}
					onAddNew={() => null}
				/>
			</div>
		);
	},
	play: async ({ canvas, userEvent }) => {
		const body = within(document.body);
		const input = await canvas.findByRole("combobox");
		await userEvent.click(input);
		await expect(await body.findByText("Germany")).toBeVisible();
		const texts = optionTexts();
		// truncatedLabel overrides the translated default
		const truncationIdx = texts.indexOf(CUSTOM_TRUNCATED_LABEL);
		const addNewIdx = texts.indexOf(ADD_NEW_LABEL);
		await expect(truncationIdx).toBeGreaterThan(-1);
		await expect(addNewIdx).toBeGreaterThan(-1);
		// after the options...
		await expect(truncationIdx).toBe(COUNTRIES.length);
		// ...and before the add new button
		await expect(addNewIdx).toBeGreaterThan(truncationIdx);
	},
};

// ---------------------------------------------------------------------------
// additionalOptions are independent of the data source
// ---------------------------------------------------------------------------

const ADDITIONAL_OPTIONS: BaseSelectorData[] = [
	{ value: "any", label: "Any country" },
	{ value: "none", label: "No country" },
];

const ADDITIONAL_LABELS = ["Any country", "No country"];

const LRU_FORCE_QUERY: SelectorLruOptions<BaseSelectorData> = {
	count: 5,
	storageKey: "cc-story-lru-additional-options",
	forceQuery: true,
	loadData: (id) =>
		COUNTRIES.find((entry) => entry.value === id) ?? { value: id, label: id },
};

export const SingleSelectForceQueryAdditionalOptions: StoryObj = {
	name: "SingleSelect — additionalOptions survive forceQuery",
	render: () => {
		const [selected, setSelected] = useState<BaseSelectorData | null>(null);
		return (
			<div style={{ width: 300 }}>
				<SingleSelect
					label="Country"
					selected={selected}
					onSelect={(v) => {
						setSelected(v);
					}}
					onLoad={loadTruncated}
					forceQuery
					additionalOptions={ADDITIONAL_OPTIONS}
				/>
			</div>
		);
	},
	play: async ({ canvas, userEvent }) => {
		const body = within(document.body);
		const input = await canvas.findByRole("combobox");
		await userEvent.click(input);
		// the data source stays suppressed until something is typed...
		await expect(body.queryByText("Germany")).toBeNull();
		// ...but the local entries need no request, so they are offered
		await expect(optionTexts()).toEqual(ADDITIONAL_LABELS);
	},
};

export const SingleSelectLruAdditionalOptions: StoryObj = {
	name: "SingleSelect — additionalOptions survive lru",
	render: () => {
		const [selected, setSelected] = useState<BaseSelectorData | null>(null);
		return (
			<div style={{ width: 300 }}>
				<SingleSelect
					label="Country"
					selected={selected}
					onSelect={(v) => {
						setSelected(v);
					}}
					onLoad={loadTruncated}
					additionalOptions={ADDITIONAL_OPTIONS}
					lru={LRU_FORCE_QUERY}
				/>
			</div>
		);
	},
	play: async ({ canvas, userEvent }) => {
		const body = within(document.body);
		const input = await canvas.findByRole("combobox");
		await userEvent.click(input);
		// the lru branch also skips onLoad, yet the local entries survive it
		await expect(body.queryByText("Germany")).toBeNull();
		await expect(optionTexts()).toEqual(ADDITIONAL_LABELS);
	},
};

// ---------------------------------------------------------------------------
// lru mode "prepend": recently used on top of the full list
// ---------------------------------------------------------------------------

const LRU_PREPEND_STORAGE_KEY = "cc-story-lru-prepend";

const LRU_PREPEND: SelectorLruOptions<BaseSelectorData> = {
	mode: "prepend",
	count: 3,
	storageKey: LRU_PREPEND_STORAGE_KEY,
	forceQuery: false,
	// unknown ids are skipped (and kept), not shown as raw ids
	loadData: (id) => COUNTRIES.find((entry) => entry.value === id),
};

const loadCountries = selectorLocalLoadHandler(COUNTRIES);

export const SingleSelectLruPrepend: StoryObj = {
	name: "SingleSelect — lru mode prepend",
	render: () => {
		const [selected, setSelected] = useState<BaseSelectorData | null>(null);
		return (
			<div style={{ width: 300 }}>
				<SingleSelect
					label="Country"
					selected={selected}
					onSelect={setSelected}
					onLoad={loadCountries}
					lru={LRU_PREPEND}
				/>
			</div>
		);
	},
	beforeEach: () => {
		// "xx" is unknown to the data set, so loadData skips it
		localStorage.setItem(
			LRU_PREPEND_STORAGE_KEY,
			JSON.stringify(["jp", "xx", "fr"]),
		);
		return () => localStorage.removeItem(LRU_PREPEND_STORAGE_KEY);
	},
	play: async ({ canvas, userEvent }) => {
		const body = within(document.body);
		const input = await canvas.findByRole("combobox");
		await userEvent.click(input);
		// empty query: label, the resolved LRU entries, divider, then the rest without repeats
		await waitFor(() =>
			expect(optionTexts()).toEqual([
				"Last recently used",
				"Japan",
				"France",
				"",
				"Germany",
				"United Kingdom",
				"United States",
				"Australia",
				"Canada",
				"Brazil",
			]),
		);
		// a query filters both parts
		await userEvent.type(input, "an");
		await waitFor(() =>
			expect(optionTexts()).toEqual([
				"Last recently used",
				"Japan",
				"France",
				"",
				"Germany",
				"Canada",
			]),
		);
		// selecting moves the entry to the front of the LRU, capped at count; the skipped
		// id keeps its slot
		await userEvent.click(await body.findByText("Canada"));
		await waitFor(() =>
			expect(
				JSON.parse(localStorage.getItem(LRU_PREPEND_STORAGE_KEY) ?? "[]"),
			).toEqual(["ca", "jp", "xx"]),
		);
	},
};

const LRU_SKIPPED_STORAGE_KEY = "cc-story-lru-skipped";

const LRU_SKIPPED: SelectorLruOptions<BaseSelectorData> = {
	count: 3,
	storageKey: LRU_SKIPPED_STORAGE_KEY,
	forceQuery: false,
	loadData: (id) => COUNTRIES.find((entry) => entry.value === id),
};

export const SingleSelectLruNothingResolved: StoryObj = {
	name: "SingleSelect — lru falls back to the list when nothing resolves",
	render: () => {
		const [selected, setSelected] = useState<BaseSelectorData | null>(null);
		return (
			<div style={{ width: 300 }}>
				<SingleSelect
					label="Country"
					selected={selected}
					onSelect={setSelected}
					onLoad={loadCountries}
					lru={LRU_SKIPPED}
				/>
			</div>
		);
	},
	beforeEach: () => {
		// both ids are unknown to the data set, so loadData skips them
		localStorage.setItem(LRU_SKIPPED_STORAGE_KEY, JSON.stringify(["xx", "yy"]));
		return () => localStorage.removeItem(LRU_SKIPPED_STORAGE_KEY);
	},
	play: async ({ canvas, userEvent }) => {
		const input = await canvas.findByRole("combobox");
		await userEvent.click(input);
		// no bare LRU label: the data source is shown as if there was no LRU
		await waitFor(() =>
			expect(optionTexts()).toEqual(COUNTRIES.map((entry) => entry.label)),
		);
		// the skipped ids stay in the LRU
		await expect(
			JSON.parse(localStorage.getItem(LRU_SKIPPED_STORAGE_KEY) ?? "[]"),
		).toEqual(["xx", "yy"]);
	},
};

// ---------------------------------------------------------------------------
// multi select (BaseSelector multiple) keeps the search query
// ---------------------------------------------------------------------------

export const BaseSelectorMultiple: StoryObj = {
	name: "BaseSelector — multiple keeps the search",
	render: () => {
		const [selected, setSelected] = useState<BaseSelectorData[]>([]);
		const onLoad = selectorLocalLoadHandler(FRUITS);
		return (
			<div style={{ width: 350 }}>
				<BaseSelector<BaseSelectorData, true>
					multiple
					label="Fruits"
					selected={selected}
					onSelect={(v) => {
						setSelected(v);
					}}
					onLoad={onLoad}
				/>
			</div>
		);
	},
	play: async ({ canvas, userEvent }) => {
		const body = within(document.body);
		const input = await canvas.findByRole("combobox");
		await userEvent.click(input);
		await userEvent.type(input, "berry");
		// only the berries match
		await expect(await body.findByText("Strawberry")).toBeVisible();
		await expect(optionTexts()).toEqual(["Strawberry", "Blueberry"]);
		// selecting keeps both the query and the options matching it, so the
		// remaining matches can be picked without searching again
		await userEvent.click(body.getByText("Strawberry"));
		await expect(optionTexts()).toEqual(["Strawberry", "Blueberry"]);
		await expect(input).toHaveValue("Strawberry berry");
		await userEvent.click(body.getByText("Blueberry"));
		await expect(input).toHaveValue("Strawberry, Blueberry berry");
	},
};

// ---------------------------------------------------------------------------
// a slow load must not overwrite the results of a newer search
// ---------------------------------------------------------------------------

interface PendingLoad {
	query: string;
	/** answers the load with the results for its own query */
	release: () => void;
}

/** loads which reached the data source and are waiting to be answered */
const pendingLoads: PendingLoad[] = [];

const deferredLoad = (
	query: string,
): Promise<BaseSelectorLoadResult<BaseSelectorData>> =>
	new Promise((resolve) => {
		pendingLoads.push({
			query,
			release: () => {
				resolve(selectorLocalLoadHandler(FRUITS)(query));
			},
		});
	});

export const BaseSelectorMultipleSlowLoad: StoryObj = {
	name: "BaseSelector — slow load doesn't reset the search",
	beforeEach: () => {
		pendingLoads.length = 0;
	},
	render: () => {
		const [selected, setSelected] = useState<BaseSelectorData[]>([]);
		// same setup the backend selectors use: a debounced, asynchronous data source
		const onLoad = useMemo(() => debouncePromise(deferredLoad, 50), []);
		return (
			<div style={{ width: 350 }}>
				<BaseSelector<BaseSelectorData, true>
					multiple
					label="Fruits"
					selected={selected}
					onSelect={(v) => {
						setSelected(v);
					}}
					onLoad={onLoad}
				/>
			</div>
		);
	},
	play: async ({ canvas, userEvent }) => {
		const input = await canvas.findByRole("combobox");
		await userEvent.click(input);
		await userEvent.type(input, "berry");
		// the search reached the data source while the initial load is still running
		await waitFor(() =>
			expect(pendingLoads.some((load) => load.query === "berry")).toBe(true),
		);
		// the initial load answers first, which must not take the search back
		pendingLoads
			.filter((load) => load.query !== "berry")
			.forEach((load) => {
				load.release();
			});
		pendingLoads
			.filter((load) => load.query === "berry")
			.forEach((load) => {
				load.release();
			});
		await waitFor(() =>
			expect(optionTexts()).toEqual(["Strawberry", "Blueberry"]),
		);
	},
};

// ---------------------------------------------------------------------------
// known bugs (see BUGS.md)
// ---------------------------------------------------------------------------

export const Issue3488Item22EntriesAreOneList: StoryObj = {
	parameters: {
		a11y: {
			test: "error",
			options: {
				runOnly: {
					type: "rule",
					values: ["list", "listitem", "nested-interactive"],
				},
			},
		},
		docs: {
			description: {
				story:
					'ISSUE-3488-ITEM-22: every selected entry of MultiSelect is its own `<ul>` holding a `role="button"` row (no `<li>`), with the remove button nested inside that row.',
			},
		},
	},
	render: () => <MultiBetweenButtons initial={[APPLE, BANANA]} />,
	play: async ({ canvas }) => {
		await expect(
			canvas.getAllByRole("button", { name: /^Remove/ }),
		).toHaveLength(2);
	},
};

export const Issue3488Item23KeepsFocusAfterKeyboardPick: StoryObj = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3488-ITEM-23: picking an entry with Enter replaces the search input (the selection is part of its key), so focus falls to the page.",
			},
		},
	},
	render: () => <MultiBetweenButtons />,
	play: async ({ canvas, userEvent }) => {
		canvas.getByRole("button", { name: "before" }).focus();
		await userEvent.tab();
		await userEvent.keyboard("{ArrowDown}");
		await waitFor(() =>
			expect(canvas.getByRole("combobox")).toHaveAttribute(
				"aria-expanded",
				"true",
			),
		);
		await userEvent.keyboard("{ArrowDown}{Enter}");
		await expect(
			await canvas.findByRole("button", { name: "Remove Apple" }),
		).toBeVisible();
		await expect(canvas.getByRole("combobox")).toHaveFocus();
	},
};

export const Issue3488Item23KeepsFocusAfterRemoval: StoryObj = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3488-ITEM-23: removing an entry with its remove button unmounts the focused button, so focus falls to the page instead of moving to a neighbouring entry or the input.",
			},
		},
	},
	render: () => <MultiBetweenButtons initial={[APPLE, BANANA]} />,
	play: async ({ canvas, userEvent }) => {
		canvas.getByRole("button", { name: "Remove Apple" }).focus();
		await userEvent.keyboard("{Enter}");
		await waitFor(() =>
			expect(canvas.queryByRole("button", { name: "Remove Apple" })).toBeNull(),
		);
		await expect([
			canvas.getByRole("button", { name: "Remove Banana" }),
			canvas.getByRole("combobox"),
		]).toContain(document.activeElement);
	},
};

export const Issue3488Item23ChipKeepsFocusAfterRemoval: StoryObj = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3488-ITEM-23: removing the last chip of MultiSelectWithoutGroup with Enter drops focus to the page (the chips are keyed by position, so removing another one leaves focus on a button that now removes the next chip).",
			},
		},
	},
	render: () => <ChipsHost initial={[APPLE, BANANA]} />,
	play: async ({ canvas, userEvent }) => {
		canvas.getByRole("button", { name: "Remove Banana" }).focus();
		await userEvent.keyboard("{Enter}");
		await waitFor(() =>
			expect(
				canvas.queryByRole("button", { name: "Remove Banana" }),
			).toBeNull(),
		);
		await expect([
			canvas.getByRole("button", { name: "Remove Apple" }),
			canvas.getByRole("combobox"),
		]).toContain(document.activeElement);
	},
};

const CHERRY = FRUITS[6];

type PlayContext = Parameters<NonNullable<StoryObj["play"]>>[0];

/** the accessible name of the focused element */
const focusedName = () =>
	document.activeElement?.getAttribute("aria-label") ??
	document.activeElement?.getAttribute("role");

/**
 * Removes the entries Banana, Cherry and Apple of a selection of Apple, Banana and Cherry
 * with Enter on their remove buttons, one after the other, and checks where the focus goes:
 * to the entry that took the removed one's place, else the one before it, else the search
 * field. Each time a new element takes the focus (a screen reader announces it), not the
 * removed entry's button with another entry's name.
 */
const removeOneByOne = async (
	canvas: PlayContext["canvas"],
	userEvent: PlayContext["userEvent"],
) => {
	const steps: [string, string][] = [
		["Remove Banana", "Remove Cherry"],
		["Remove Cherry", "Remove Apple"],
		["Remove Apple", "combobox"],
	];
	canvas.getByRole("button", { name: steps[0][0] }).focus();
	for (const [remove, next] of steps) {
		const button = canvas.getByRole("button", { name: remove });
		await expect(button).toHaveFocus();
		await userEvent.keyboard("{Enter}");
		await waitFor(() => expect(button).not.toBeInTheDocument());
		await expect(focusedName()).toBe(next);
	}
};

export const Issue3488Item23RemovalFocusesNextEntry: StoryObj = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3488-ITEM-23: after a removal the focus goes to the remove button of the entry that took the removed one's place, else to the one before it, else to the search field.",
			},
		},
	},
	render: () => <MultiBetweenButtons initial={[APPLE, BANANA, CHERRY]} />,
	play: async ({ canvas, userEvent }) => {
		await removeOneByOne(canvas, userEvent);
	},
};

export const Issue3488Item23ChipRemovalFocusesNextChip: StoryObj = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3488-ITEM-23: MultiSelectWithoutGroup moves the focus as MultiSelect does after a removal. The focus moves to another chip's button, so it is announced, rather than staying on the removed chip's button, which now removes the next chip.",
			},
		},
	},
	render: () => <ChipsHost initial={[APPLE, BANANA, CHERRY]} />,
	play: async ({ canvas, userEvent }) => {
		await removeOneByOne(canvas, userEvent);
	},
};

/**
 * MultiSelect, or MultiSelectWithoutGroup with `chips`, over Apple and Banana with pending
 * changes: a removed entry stays listed as removed until it is restored
 */
const PendingHost = ({ chips }: { chips?: boolean }) => {
	const [selected, setSelected] = useState<MultiSelectorData[]>([
		APPLE,
		BANANA,
	]);
	const removed = [APPLE, BANANA].filter(
		(entry) => !selected.some((other) => other.value === entry.value),
	);
	return (
		<div style={{ width: 350 }}>
			{chips ? (
				<MultiSelectWithoutGroup<MultiSelectorData>
					label="Search fruits"
					selected={selected}
					removed={removed}
					onSelect={setSelected}
					loadDataOptions={loadFruitOptions}
				/>
			) : (
				<MultiSelect<MultiSelectorData>
					label="Fruits"
					onLoad={loadFruitOptions}
					selected={selected}
					removed={removed}
					onSelect={setSelected}
				/>
			)}
		</div>
	);
};

/** removes Apple and restores it with Enter: the focus stays with Apple's button */
const removeAndRestore = async (
	canvas: PlayContext["canvas"],
	userEvent: PlayContext["userEvent"],
) => {
	canvas.getByRole("button", { name: "Remove Apple" }).focus();
	await userEvent.keyboard("{Enter}");
	await expect(
		await canvas.findByRole("button", { name: "Restore Apple" }),
	).toHaveFocus();
	await userEvent.keyboard("{Enter}");
	await expect(
		await canvas.findByRole("button", { name: "Remove Apple" }),
	).toHaveFocus();
};

export const Issue3488Item23PendingRemovalKeepsFocus: StoryObj = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3488-ITEM-23: with pending changes (`removed`) a removed entry stays listed, after the selected ones, and keeps the focus on its button, which restores it.",
			},
		},
	},
	render: () => <PendingHost />,
	play: async ({ canvas, userEvent }) => {
		await removeAndRestore(canvas, userEvent);
	},
};

export const Issue3488Item23PendingChipRemovalKeepsFocus: StoryObj = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3488-ITEM-23: MultiSelectWithoutGroup with pending changes (`removed`): a removed entry's chip keeps the focus on its button, which restores it.",
			},
		},
	},
	render: () => <PendingHost chips />,
	play: async ({ canvas, userEvent }) => {
		await removeAndRestore(canvas, userEvent);
	},
};

export const Issue3488Item24ChipsAreANamedList: StoryObj = {
	parameters: {
		a11y: {
			test: "error",
			options: {
				runOnly: { type: "rule", values: ["list", "listitem"] },
			},
		},
		docs: {
			description: {
				story:
					"ISSUE-3488-ITEM-24: the chips of MultiSelectWithoutGroup are the items of one list, named by the search field's label. They look as before: side by side from the left edge of the field, without list markers.",
			},
		},
	},
	render: () => <ChipsHost initial={[APPLE, BANANA]} />,
	play: async ({ canvas }) => {
		const list = canvas.getByRole("list", { name: "Search fruits" });
		const [apple, banana] = within(list).getAllByRole("listitem");
		const field = canvas.getByRole("combobox").closest(".MuiInputBase-root");
		if (!field) throw new Error("no search field");
		const appleBox = apple.getBoundingClientRect();
		// each chip has a 5px margin
		await expect(appleBox.left - field.getBoundingClientRect().left).toBe(5);
		await expect(banana.getBoundingClientRect().top).toBe(appleBox.top);
		await expect(getComputedStyle(apple).listStyleType).toBe("none");
	},
};

export const Issue3487Item17ComboboxIsNamedByItsLabel: StoryObj = {
	parameters: {
		a11y: {
			test: "error",
			options: {
				runOnly: { type: "rule", values: ["label", "label-title-only"] },
			},
		},
		docs: {
			description: {
				story:
					"ISSUE-3487-ITEM-17: the visible label is tied to the input, so the combobox is named by its label with and without a selection (axe `label`, `label-title-only`), and a click on the label focuses the input.",
			},
		},
	},
	render: () => (
		<div style={{ width: 300 }}>
			<SingleSelect
				label="Country"
				selected={null}
				onSelect={() => {}}
				onLoad={loadCountries}
			/>
			<SingleSelect
				label="Country of birth"
				selected={COUNTRIES[0]}
				onSelect={() => {}}
				onLoad={loadCountries}
			/>
		</div>
	),
	play: async ({ canvas, userEvent }) => {
		await expect(canvas.getAllByRole("combobox")).toHaveLength(2);
		// [ISSUE-3487-ITEM-17] a click on the label focuses its input
		const input = canvas.getByRole("combobox", { name: "Country of birth" });
		await userEvent.click(canvas.getByText("Country of birth"));
		await expect(input).toHaveFocus();
	},
};

/** set once the pending group load of Issue3488Item27KeepsFocusDuringGroupLoad has started */
let groupLoadStarted = false;

export const Issue3488Item27KeepsFocusDuringGroupLoad: StoryObj = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3488-ITEM-27: picking a group with Enter blurs the group field and disables it while the entries load, so focus falls to the page.",
			},
		},
	},
	beforeEach: () => {
		groupLoadStarted = false;
	},
	render: () => {
		const [selected, setSelected] = useState<MultiSelectorData[]>([]);
		return (
			<div style={{ width: 400 }}>
				<MultiSelectWithTags<MultiSelectorData, BaseSelectorData>
					title="Fruits by category"
					searchInputLabel="Search individual fruits"
					selected={selected}
					onChange={setSelected}
					loadGroupOptions={selectorLocalLoadHandler(CATEGORIES)}
					loadDataOptions={selectorLocalLoadHandler(FRUITS)}
					loadGroupEntries={() => {
						groupLoadStarted = true;
						// stays pending: the story looks at the loading state
						return new Promise<MultiSelectorData[]>(() => {});
					}}
				/>
			</div>
		);
	},
	play: async ({ canvas, userEvent }) => {
		const groupField = canvas.getAllByRole("combobox")[0];
		groupField.focus();
		await userEvent.keyboard("{ArrowDown}");
		await waitFor(() =>
			expect(groupField).toHaveAttribute("aria-expanded", "true"),
		);
		await userEvent.keyboard("{ArrowDown}{Enter}");
		await waitFor(() => expect(groupLoadStarted).toBe(true));
		await expect(canvas.getAllByRole("combobox")[0]).toHaveFocus();
	},
};

/** answers the pending group load of Issue3488Item27KeepsFocusAfterGroupLoad */
let releaseGroupLoad: (() => void) | undefined;

export const Issue3488Item27KeepsFocusAfterGroupLoad: StoryObj = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3488-ITEM-27: after a pick with the mouse, too, the group field keeps focus while the group's entries load and after the field reloaded without the picked group; the control is busy only during the load.",
			},
		},
	},
	beforeEach: () => {
		releaseGroupLoad = undefined;
	},
	render: () => {
		const [selected, setSelected] = useState<MultiSelectorData[]>([]);
		return (
			<div style={{ width: 400 }}>
				<MultiSelectWithTags<MultiSelectorData, BaseSelectorData>
					title="Fruits by category"
					searchInputLabel="Search individual fruits"
					selected={selected}
					onChange={setSelected}
					loadGroupOptions={selectorLocalLoadHandler(CATEGORIES)}
					loadDataOptions={selectorLocalLoadHandler(FRUITS)}
					loadGroupEntries={(group) =>
						new Promise<MultiSelectorData[]>((resolve) => {
							releaseGroupLoad = () => {
								resolve(
									FRUITS.filter(
										(fruit) => fruit.group?.toLowerCase() === group.value,
									),
								);
							};
						})
					}
				/>
			</div>
		);
	},
	play: async ({ canvas, userEvent }) => {
		const control = canvas.getByRole("group", { name: "Fruits by category" });
		await userEvent.click(canvas.getAllByRole("combobox")[0]);
		await userEvent.click(
			await within(document.body).findByRole("option", { name: "Berries" }),
		);
		await waitFor(() => expect(releaseGroupLoad).toBeDefined());
		await expect(control).toHaveAttribute("aria-busy", "true");
		await expect(canvas.getAllByRole("combobox")[0]).toHaveFocus();
		releaseGroupLoad?.();
		await canvas.findByRole("button", { name: "Remove Strawberry" });
		await expect(control).toHaveAttribute("aria-busy", "false");
		await expect(canvas.getAllByRole("combobox")[0]).toHaveFocus();
	},
};

export const Issue3488Item28EntryRowShowsFocusRing: StoryObj = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3488-ITEM-28: keyboard focus on a clickable entry row is shown only by MUI's `action.focus` tint (1.32:1), with no outline.",
			},
		},
	},
	render: () => (
		<MultiBetweenButtons initial={[{ ...APPLE, onClick: () => {} }]} />
	),
	play: async ({ canvas, userEvent }) => {
		canvas.getByRole("combobox").focus();
		await userEvent.tab();
		const row = document.activeElement;
		if (!(row instanceof HTMLElement)) throw new Error("nothing focused");
		await expect(row).toHaveTextContent("Apple");
		// keyboard focus as MUI sees it, so the ring is the only open question
		await waitFor(() => expect(row).toHaveClass("Mui-focusVisible"));
		const style = getComputedStyle(row);
		await expect(
			style.outlineStyle !== "none" || style.boxShadow !== "none",
		).toBe(true);
	},
};

/** `[r, g, b, alpha]` of a computed `rgb()` or `rgba()` color */
const rgba = (color: string) => {
	const [r, g, b, alpha = 1] = (color.match(/[\d.]+/g) ?? []).map(Number);
	return [r, g, b, alpha];
};

/** WCAG contrast ratio of two opaque colors, given as `[r, g, b]` */
const contrast = (a: number[], b: number[]) => {
	const luminance = (color: number[]) => {
		const [r, g, bl] = color.slice(0, 3).map((value) => {
			const c = value / 255;
			return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
		});
		return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
	};
	const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return (light + 0.05) / (dark + 0.05);
};

export const Issue3488Item28EntryRowFocusRingContrast: StoryObj = {
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3488-ITEM-28: the keyboard-focused entry row's ring is a solid outline of at least 2px, which forced-colors mode keeps (it drops background tints and box shadows), drawn inside the row so a scrolling container cannot clip it, and at least 3:1 against the row's focus background.",
			},
		},
	},
	render: () => (
		<MultiBetweenButtons initial={[{ ...APPLE, onClick: () => {} }]} />
	),
	play: async ({ canvas, userEvent }) => {
		canvas.getByRole("combobox").focus();
		await userEvent.tab();
		const row = canvas.getByRole("button", { name: "Apple" });
		await expect(row).toHaveFocus();
		await waitFor(() => expect(row).toHaveClass("Mui-focusVisible"));
		// the focus background fades in
		await Promise.all(row.getAnimations().map((anim) => anim.finished));
		const style = getComputedStyle(row);
		await expect(style.outlineStyle).toBe("solid");
		const width = parseFloat(style.outlineWidth);
		await expect(width).toBeGreaterThanOrEqual(2);
		await expect(parseFloat(style.outlineOffset)).toBeLessThanOrEqual(-width);
		const page = rgba(getComputedStyle(document.body).backgroundColor);
		const tint = rgba(style.backgroundColor);
		const behind = page.map(
			(value, i) => tint[3] * tint[i] + (1 - tint[3]) * value,
		);
		await expect(
			contrast(rgba(style.outlineColor), behind),
			`${style.outlineColor} on ${style.backgroundColor} over ${getComputedStyle(document.body).backgroundColor}`,
		).toBeGreaterThanOrEqual(3);
	},
};

export const Issue3465Item1DisabledSelectorDisablesItsSwitch: StoryObj = {
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3465-ITEM-1: a disabled selector disables its switch too, as it does its combobox: Tab goes past both, and a click on the switch's label does not turn the switch on, so the options are not reloaded with the switch filter.",
			},
		},
	},
	render: () => (
		<div style={{ width: 300 }}>
			<button type="button">Before</button>
			<BaseSelector
				label="Country"
				selected={null}
				onSelect={() => {}}
				onLoad={loadCountries}
				disabled
				displaySwitch
				switchLabel="Show inactive"
			/>
			<button type="button">After</button>
		</div>
	),
	play: async ({ canvas, userEvent }) => {
		const sw = canvas.getByRole("switch", { name: "Show inactive" });
		await expect(sw).toBeDisabled();
		canvas.getByRole("button", { name: "Before" }).focus();
		await userEvent.tab();
		await expect(canvas.getByRole("button", { name: "After" })).toHaveFocus();
		await userEvent.click(canvas.getByText("Show inactive"));
		await expect(sw).not.toBeChecked();
	},
};

export const Issue3473Item16HiddenGroupLabelStaysInside: StoryObj = {
	name: "MultiSelectWithTags — ISSUE-3473-ITEM-16 hidden group label, right to left",
	globals: { viewport: { value: "mobile1", isRotated: false } },
	parameters: {
		layout: "fullscreen",
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3473-ITEM-16: at 320px in a right-to-left part of a left-to-right page, the visually hidden label of the group field lies inside the box it is placed in (the nearest positioned ancestor), so it never makes the page scroll sideways. With MUI's visually hidden style, its -1px margin put it 1px past the top and start edges of its container wherever it began the container.",
			},
		},
	},
	render: () => {
		const [selected, setSelected] = useState<MultiSelectorData[]>([]);
		const loadGroupOptions = useMemo(
			() => selectorLocalLoadHandler(CATEGORIES),
			[],
		);
		const loadDataOptions = useMemo(() => selectorLocalLoadHandler(FRUITS), []);
		const loadGroupEntries = (group: BaseSelectorData) =>
			FRUITS.filter((fruit) => fruit.group?.toLowerCase() === group.value);
		return (
			<Box dir={"rtl"}>
				<MultiSelectWithTags<MultiSelectorData, BaseSelectorData>
					title="Fruits by category"
					selected={selected}
					onChange={setSelected}
					loadGroupOptions={loadGroupOptions}
					loadDataOptions={loadDataOptions}
					loadGroupEntries={loadGroupEntries}
					searchInputLabel="Search individual fruits"
				/>
			</Box>
		);
	},
	play: async ({ canvasElement }) => {
		const label = within(canvasElement).getByText("Add all entries of a group");
		await expect(edgesPast(label)).toEqual([]);
		await expect(pageScrollsSideways()).toBe(false);
	},
};

/** a MultiSelectWithoutGroup over three chips with a switch, filling a phone's width */
const MultiWithoutGroupWithSwitch = () => {
	const [selected, setSelected] = useState<MultiSelectorData[]>(
		FRUITS.slice(0, 3),
	);
	const [inactive, setInactive] = useState(false);
	return (
		<div style={{ padding: "16px 16px 0" }}>
			<MultiSelectWithoutGroup<MultiSelectorData>
				label="Fruits"
				selected={selected}
				onSelect={setSelected}
				loadDataOptions={loadFruitOptions}
				displaySwitch
				switchLabel="Show inactive fruits?"
				switchValue={inactive}
				setSwitchValue={setInactive}
			/>
		</div>
	);
};

export const Issue3465Item2MultiSelectWithoutGroupSwitchRow: StoryObj = {
	globals: { viewport: { value: "mobile1", isRotated: false } },
	parameters: {
		layout: "fullscreen",
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3465-ITEM-2: MultiSelectWithoutGroup's switch has a row of its own above the chips, at the right end, with its label before it. The label reads in the direction of its own words, so the question mark stays at its end. At 320px nothing scrolls sideways.",
			},
		},
	},
	render: () => <MultiWithoutGroupWithSwitch />,
	play: async ({ canvas, canvasElement }) => {
		const sw = canvas.getByRole("switch", { name: "Show inactive fruits?" });
		const rectOf = (el: Element | null | undefined) => {
			if (!el) throw new Error("element missing");
			return el.getBoundingClientRect();
		};
		const selector = rectOf(canvasElement.firstElementChild?.firstElementChild);
		const track = rectOf(sw.closest(".MuiSwitch-root"));
		const labelText = canvas.getByText("Show inactive fruits?");
		const label = rectOf(labelText);
		const switchRow = rectOf(sw.closest("label"));
		for (const fruit of ["Apple", "Pear", "Banana"]) {
			await expect(
				rectOf(canvas.getByText(fruit).parentElement).top,
				`${fruit}'s chip below the switch's row`,
			).toBeGreaterThanOrEqual(switchRow.bottom);
		}
		await expect(
			Math.abs(track.right - selector.right),
			"switch at the right end",
		).toBeLessThan(1);
		await expect(label.right, "label before the switch").toBeLessThanOrEqual(
			track.left,
		);
		await expect(
			Math.abs((label.top + label.bottom) / 2 - (track.top + track.bottom) / 2),
			"label on the switch's row",
		).toBeLessThan(4);
		const text = labelText.firstChild;
		if (!(text instanceof Text)) throw new Error("label text missing");
		const charRect = (index: number) => {
			const range = document.createRange();
			range.setStart(text, index);
			range.setEnd(text, index + 1);
			return range.getBoundingClientRect();
		};
		await expect(
			charRect(text.length - 1).left,
			"question mark after the words",
		).toBeGreaterThan(charRect(0).right);
		const page = canvasElement.ownerDocument.documentElement;
		await expect(page.scrollWidth, "no sideways scroll").toBeLessThanOrEqual(
			page.clientWidth,
		);
	},
};

// ---------------------------------------------------------------------------
// ISSUE-3487-ITEM-18: the options of a grouped selector
// ---------------------------------------------------------------------------

const PEAR = FRUITS[1];

/** the elements from `element` up to its entry's list item, both included */
const upToEntry = (element: HTMLElement) => {
	const elements: HTMLElement[] = [];
	for (
		let current: HTMLElement | null = element;
		current;
		current = current.parentElement
	) {
		elements.push(current);
		if (current.tagName === "LI") return elements;
	}
	throw new Error("not inside an entry");
};

/**
 * Is the text of `element` struck through: by its own style, or by an element around it in
 * its entry, whose decoration the browser draws through the text of its children too?
 */
const struckThrough = (element: HTMLElement) =>
	upToEntry(element).some((current) =>
		getComputedStyle(current).textDecorationLine.includes("line-through"),
	);

export const Issue3488Item31IgnoredEntriesSayInactive: StoryObj = {
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					'ISSUE-3488-ITEM-31: an entry flagged `ignore` (Pear, Cherry) is struck through, and screen readers read ", inactive" after its label: visually hidden text, so nothing changes on screen, also in a narrow field. Cherry was also removed and is not saved yet; Banana was added.',
			},
		},
	},
	render: () => {
		const [selected, setSelected] = useState<MultiSelectorData[]>([
			APPLE,
			{ ...PEAR, ignore: true, onClick: () => {} },
			BANANA,
		]);
		const removed = [{ ...CHERRY, ignore: true }].filter(
			(fruit) => !selected.some((entry) => entry.value === fruit.value),
		);
		return (
			<div style={{ width: 260 }}>
				<MultiSelect<MultiSelectorData>
					label="Fruits"
					selected={selected}
					added={[BANANA.value]}
					removed={removed}
					onSelect={setSelected}
					onLoad={loadFruitOptions}
				/>
			</div>
		);
	},
	play: async ({ canvas }) => {
		const entryOf = (fruit: string) => {
			const entry = canvas.getByText(fruit).closest("li");
			if (!entry) throw new Error(`no entry for ${fruit}`);
			return entry;
		};
		const rowHeight = (fruit: string) =>
			entryOf(fruit).getBoundingClientRect().height;
		await expect(entryOf("Pear")).toHaveTextContent(/^Pear, inactive$/);
		await expect(entryOf("Cherry")).toHaveTextContent(
			/^Cherry, inactiveRemoved$/,
		);
		await expect(entryOf("Apple")).toHaveTextContent(/^Apple$/);
		await expect(entryOf("Banana")).toHaveTextContent(/^BananaAdded$/);
		// a clickable row is named by it; browsers put a space before the comma, as the
		// hidden text is a box of its own
		await expect(
			canvas.getByRole("button", { name: /^Pear\s?, inactive$/ }),
		).toBeVisible();
		for (const fruit of ["Pear", "Cherry"]) {
			const hidden = within(entryOf(fruit)).getByText(", inactive");
			const box = hidden.getBoundingClientRect();
			// out of sight: a clipped 1px box, out of the flow of the label's text
			await expect(getComputedStyle(hidden).clipPath, fruit).toBe("inset(50%)");
			await expect(getComputedStyle(hidden).position, fruit).toBe("absolute");
			await expect(box.width, fruit).toBeLessThanOrEqual(1);
			await expect(box.height, fruit).toBeLessThanOrEqual(1);
			await expect(edgesPast(hidden), fruit).toEqual([]);
			// the label is shown in full, on one line, and still struck through
			const label = canvas.getByText(fruit);
			await expect(label.scrollWidth, fruit).toBeLessThanOrEqual(
				label.clientWidth,
			);
			await expect(rowHeight(fruit), fruit).toBe(rowHeight("Apple"));
			await expect(struckThrough(label), fruit).toBe(true);
		}
		await expect(struckThrough(canvas.getByText("Apple")), "Apple").toBe(false);
		await expect(pageScrollsSideways()).toBe(false);
	},
};

export const Issue3487Item18GroupedOptionsAreExposed: StoryObj = {
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3487-ITEM-18: with `grouped`, the listbox holds a group per header, named by it, with the group's options inside (the grouped listbox of the WAI-ARIA Authoring Practices), so assistive technology gets the options, their names and their group. ArrowDown makes an option the active descendant. The list stays open, so axe checks it.",
			},
		},
	},
	render: () => (
		<div style={{ width: 300 }}>
			<SingleSelect<MultiSelectorData>
				label="Fruit"
				selected={null}
				onSelect={() => {}}
				onLoad={selectorLocalLoadHandler(FRUITS)}
				grouped
			/>
		</div>
	),
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("combobox"));
		await expect(await within(document.body).findByText("Apple")).toBeVisible();
		// [ISSUE-3487-ITEM-18] each group is named by its header and holds its options
		const pome = within(document.body).getByRole("group", { name: "Pome" });
		await expect(
			within(pome)
				.getAllByRole("option")
				.map((option) => option.textContent),
		).toEqual(["Apple", "Pear"]);
		// the groups are sorted by name: Berry comes first
		await userEvent.keyboard("{ArrowDown}");
		const input = canvas.getByRole("combobox");
		const active = document.getElementById(
			input.getAttribute("aria-activedescendant") ?? "",
		);
		await expect(active).toHaveAttribute("role", "option");
		await expect(active).toHaveAccessibleName("Strawberry");
		await expect(active?.closest('[role="group"]')).toHaveAccessibleName(
			"Berry",
		);
	},
};

// a data source that is not reachable
const failingLoad = () =>
	Promise.reject(new Error("The server could not be reached"));

export const Issue3487Item3FailedLoadIsSaid: StoryObj = {
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					'ISSUE-3487-ITEM-3: `onLoad` rejects every time. Loading ends, and the status of the list says that the options could not be loaded, in place of "No options". The error is logged to the console.',
			},
		},
	},
	render: () => (
		<div style={{ width: 300 }}>
			<SingleSelect<BaseSelectorData>
				label="Country"
				selected={null}
				onSelect={() => {}}
				onLoad={failingLoad}
			/>
		</div>
	),
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("combobox"));
		const body = within(document.body);
		// [ISSUE-3487-ITEM-3] the list's status (role="status") says it
		await expect(await body.findByRole("status")).toHaveTextContent(
			"The options could not be loaded.",
		);
		await expect(body.queryByText("Loading…")).toBeNull();
	},
};

export const Issue3487Item3FailedLoadAboveCreate: StoryObj = {
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					'ISSUE-3487-ITEM-3: `onLoad` rejects every time, and the field has `onAddNew`. The list says that the options could not be loaded above "Create", in a disabled entry like the truncation notice, and "Create" still works.',
			},
		},
	},
	render: () => {
		const [selected, setSelected] = useState<BaseSelectorData | null>(null);
		return (
			<div style={{ width: 300 }}>
				<SingleSelect<BaseSelectorData>
					label="Country"
					selected={selected}
					onSelect={setSelected}
					onLoad={failingLoad}
					onAddNew={() => ({ value: "nr", label: "Narnia" })}
				/>
			</div>
		);
	},
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("combobox"));
		const body = within(document.body);
		// [ISSUE-3487-ITEM-3] a disabled entry above Create says it
		const notice = await body.findByRole("option", {
			name: "The options could not be loaded.",
		});
		await expect(notice).toHaveAttribute("aria-disabled", "true");
		await expect(optionTexts()).toEqual([
			"The options could not be loaded.",
			"Create",
		]);
		await userEvent.click(body.getByRole("option", { name: "Create" }));
		await expect(canvas.getByRole("combobox")).toHaveValue("Narnia");
	},
};
