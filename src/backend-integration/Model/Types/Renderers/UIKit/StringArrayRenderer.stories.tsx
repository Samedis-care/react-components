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
}) => {
	const {
		initial = DEMO_ENTRIES,
		required = false,
		errorMsg = null,
		warningMsg = null,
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
		dirty: false,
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
