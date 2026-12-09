import React, { useCallback, useMemo, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
// eslint-disable-next-line import/no-unresolved
import { expect } from "storybook/test";
import RendererStringArray from "./RendererStringArray";
import RenderParams from "../../../RenderParams";

const meta: Meta = {
	title: "Backend-Integration/Renderers/UIKit/StringArrayRenderer",
};

export default meta;

const noop = () => {
	/* noop */
};

/**
 * The entries a demo list starts with
 */
const DEMO_ENTRIES = ["Red", "Blue"];

/**
 * Whether two lists hold the same entries in the same order
 */
const sameEntries = (a: string[], b: string[]) =>
	a.length === b.length && a.every((entry, idx) => entry === b[idx]);

/**
 * A string list field, editable, as a form renders it: by default holding two
 * entries and optional
 */
const StringListDemo = (props: {
	/**
	 * The entries the list starts with
	 * @default ["Red", "Blue"]
	 */
	initial?: string[];
	/**
	 * The field's visibility is required
	 * @default false
	 */
	required?: boolean;
	/**
	 * The field's error message
	 * @default null
	 */
	errorMsg?: string | null;
	/**
	 * The field's warning message
	 * @default null
	 */
	warningMsg?: string | null;
	/**
	 * Marks the list as modified while its entries differ from the ones it
	 * started with, as a form with `showDirtyState` does
	 * @default false
	 */
	showDirtyState?: boolean;
}) => {
	const {
		initial = DEMO_ENTRIES,
		required = false,
		errorMsg = null,
		warningMsg = null,
		showDirtyState = false,
	} = props;
	const [value, setValue] = useState(initial);
	const renderer = useMemo(() => new RendererStringArray(), []);
	const handleChange = useCallback(
		(_field: string, next: string[]) => setValue(next),
		[],
	);
	const params: RenderParams<string[]> = {
		field: "colors",
		id: "colors",
		messageId: "colors-message",
		describedBy: errorMsg || warningMsg ? "colors-message" : undefined,
		value,
		initialValue: value,
		label: "Colors",
		touched: false,
		dirty: showDirtyState && !sameEntries(value, initial),
		autoFocus: false,
		visibility: {
			disabled: false,
			hidden: false,
			editable: true,
			readOnly: false,
			required,
			grid: false,
		},
		handleChange,
		handleBlur: noop,
		errorMsg,
		warningMsg,
		setError: noop,
		setFieldTouched: noop,
		setFieldValue: noop,
		values: {},
	};
	return renderer.render(params);
};

export const Issue3501Item43EntriesNamed: StoryObj = {
	render: () => <StringListDemo />,
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3501-ITEM-43: every entry of a string list, and the empty one at the end for a new entry, is named by the field's label and its position. Fails the axe rule `label` while they have no name.",
			},
		},
		a11y: { test: "error" },
	},
	play: async ({ canvas, userEvent }) => {
		await expect(
			await canvas.findByRole("textbox", { name: "Colors 1" }),
		).toHaveValue("Red");
		await expect(canvas.getByRole("textbox", { name: "Colors 2" })).toHaveValue(
			"Blue",
		);
		await userEvent.type(
			canvas.getByRole("textbox", { name: "Colors: new entry" }),
			"Green",
		);
		await expect(canvas.getByRole("textbox", { name: "Colors 3" })).toHaveValue(
			"Green",
		);
		await expect(
			canvas.getByRole("textbox", { name: "Colors: new entry" }),
		).toHaveValue("");
	},
};

/**
 * No entries yet: a required list starts empty
 */
const NO_ENTRIES: string[] = [];

export const Issue3501Item45RequiredOnlyWhileEmpty: StoryObj = {
	render: () => <StringListDemo initial={NO_ENTRIES} required />,
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3501-ITEM-45: a required string list needs at least one entry. While it is empty, its new entry is required; once it has an entry, no input is required, the empty one for the next entry neither.",
			},
		},
		a11y: { test: "error" },
	},
	play: async ({ canvas, userEvent }) => {
		const newEntry = await canvas.findByRole("textbox", {
			name: "Colors: new entry",
		});
		await expect(newEntry).toBeRequired();
		await userEvent.type(newEntry, "Green");
		await expect(
			canvas.getByRole("textbox", { name: "Colors 1" }),
		).not.toBeRequired();
		await expect(
			canvas.getByRole("textbox", { name: "Colors: new entry" }),
		).not.toBeRequired();
	},
};

export const Issue3462Item20RequiredFrame: StoryObj = {
	render: () => <StringListDemo required />,
	parameters: {
		docs: {
			description: {
				story:
					'ISSUE-3462-ITEM-20: a required string list shows an asterisk after its frame\'s title, and its group is described as "Required", also while it has entries and none of its inputs is required.',
			},
		},
		a11y: { test: "error" },
	},
	play: async ({ canvas }) => {
		const group = await canvas.findByRole("group", { name: "Colors" });
		await expect(group.querySelector("legend")?.textContent).toBe(
			"Colors\u2009*",
		);
		await expect(group).toHaveAccessibleDescription("Required");
		for (const input of canvas.getAllByRole("textbox")) {
			await expect(input).not.toBeRequired();
		}
	},
};

export const Issue3462Item13ErrorOnFrameMessageBelow: StoryObj = {
	render: () => (
		<div style={{ width: 400 }}>
			<StringListDemo required errorMsg={"Red is not allowed"} />
		</div>
	),
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3462-ITEM-13: a string list with an error draws its frame and title in the error colour, as the outlined entries inside it, and shows its message below the frame, as a files or image field does. The message is still the group's description.",
			},
		},
		a11y: { test: "error" },
	},
	play: async ({ canvas }) => {
		const group = await canvas.findByRole("group", { name: "Colors" });
		const message = canvas.getByText("Red is not allowed");
		await expect(group).not.toContainElement(message);
		await expect(message.getBoundingClientRect().top).toBeGreaterThanOrEqual(
			group.getBoundingClientRect().bottom,
		);
		await expect(group).toHaveAccessibleDescription(
			"Required Red is not allowed",
		);
		const entryOutline = canvas
			.getByRole("textbox", { name: "Colors 1" })
			.parentElement!.querySelector(".MuiOutlinedInput-notchedOutline")!;
		const frame = getComputedStyle(group);
		await expect(frame.borderTopColor).toBe(
			getComputedStyle(entryOutline).borderTopColor,
		);
		await expect(getComputedStyle(group.querySelector("legend")!).color).toBe(
			getComputedStyle(message).color,
		);
	},
};

export const Issue3501Item51ModifiedListMarkedOnFrame: StoryObj = {
	render: () => <StringListDemo showDirtyState />,
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3501-ITEM-51: in a form that shows dirty state, a modified string list shows the dirty marker's dot after its frame's title, and its group's name ends in \"(modified)\". The list is marked once, on its frame: its entries have no label of their own and show no marker. The starting entries again remove the marker.",
			},
		},
		a11y: { test: "error" },
	},
	play: async ({ canvas, userEvent }) => {
		await canvas.findByRole("group", { name: "Colors" });
		await userEvent.type(
			canvas.getByRole("textbox", { name: "Colors: new entry" }),
			"Green",
		);
		const group = await canvas.findByRole("group", {
			name: "Colors (modified)",
		});
		const legend = group.querySelector(":scope > legend")!;
		// the dot, hidden from assistive technology, follows the title in the legend
		const dot = legend.querySelector("[aria-hidden='true']")!;
		const title = document.createRange();
		title.selectNodeContents(legend.firstChild!);
		const dotBox = dot.getBoundingClientRect();
		const legendBox = legend.getBoundingClientRect();
		await expect(dotBox.width).toBe(6);
		await expect(dotBox.height).toBe(6);
		await expect(dotBox.left).toBeGreaterThanOrEqual(
			title.getBoundingClientRect().right,
		);
		await expect(dotBox.right).toBeLessThanOrEqual(legendBox.right);
		await expect(dotBox.top).toBeGreaterThanOrEqual(legendBox.top);
		await expect(dotBox.bottom).toBeLessThanOrEqual(legendBox.bottom);
		await expect(group.querySelector("[data-cc-dirty]")).toBeNull();
		// remove the added entry: the list holds its starting entries again
		await userEvent.clear(canvas.getByRole("textbox", { name: "Colors 3" }));
		await userEvent.tab();
		const restored = await canvas.findByRole("group", { name: "Colors" });
		await expect(
			restored.querySelector(":scope > legend [aria-hidden='true']"),
		).toBeNull();
	},
};
