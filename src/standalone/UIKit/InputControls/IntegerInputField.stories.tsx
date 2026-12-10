import React, { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
// eslint-disable-next-line import/no-unresolved
import { expect, fn } from "storybook/test";
import { InputAdornment, Stack } from "@mui/material";
import IntegerInputField from "./IntegerInputField";

type Props = React.ComponentProps<typeof IntegerInputField>;

/** Holds the value the way a form does, so a committed edit shows in the field */
const StatefulIntegerInputField = function StatefulIntegerInputField(
	props: Props,
) {
	const { value: initial, onChange, ...other } = props;
	const [value, setValue] = useState(initial);
	return (
		<IntegerInputField
			{...other}
			value={value}
			onChange={(evt, next) => {
				onChange?.(evt, next);
				setValue(next);
			}}
		/>
	);
};

/**
 * A whole number as a text field, grouped for the components-care language
 * unless `noFormat`. It reports the typed number once the user is done with
 * an edit: on leaving the field, on Enter, or when it unmounts. Without
 * `onChange` it is read-only. The stories hold the value in state, as a form
 * would; `value` in the controls sets the starting number.
 *
 * Apps usually render TextFieldWithHelp with `variant="standard"` (as their theme
 * default); the stories pass it.
 */
const meta: Meta<typeof IntegerInputField> = {
	title: "Standalone/UIKit/InputControls/IntegerInputField",
	component: IntegerInputField,
	parameters: {
		layout: "padded",
		// every story of this file must pass axe
		a11y: { test: "error" },
	},
	args: {
		label: "Count",
		value: 1234,
		variant: "standard",
		onChange: fn(),
		onError: fn(),
	},
	argTypes: {
		value: { description: "The whole number, or null", control: "number" },
		noFormat: {
			description: "Shows the digits without grouping (2026, not 2,026)",
			control: "boolean",
		},
		onChange: {
			description:
				"(event, number) once an edit is done (blur, Enter, unmount) with the digits of the text; null when there are none. Without it the field is read-only",
		},
		onError: {
			description:
				"(message) as soon as the typed number is out of range, with the message the field shows; null once the message goes",
		},
	},
	render: (args) => (
		<StatefulIntegerInputField key={`${args.value}`} {...args} />
	),
};
export default meta;

type Story = StoryObj<typeof IntegerInputField>;

/** ISSUE-3484-ITEM-18: a fullWidth field fills a flex row, as its root is the TextField itself */
export const Issue3484Item18FullWidthInARow: Story = {
	render: (args) => (
		<Stack direction="row" sx={{ width: 400 }} data-testid="row">
			<StatefulIntegerInputField {...args} fullWidth />
		</Stack>
	),
	play: async ({ canvas }) => {
		const input = canvas.getByRole("textbox", { name: "Count" });
		const field = input.closest(".MuiFormControl-root")!;
		await expect(field.getBoundingClientRect().width).toBe(
			canvas.getByTestId("row").getBoundingClientRect().width,
		);
	},
};

/**
 * A unit in the end adornment, with an `id` on an element inside it, and that id in
 * `slotProps.htmlInput["aria-describedby"]`: the field keeps its helper text and adds the unit
 * to the input's description
 */
const unitSlotProps: Props["slotProps"] = {
	input: {
		endAdornment: (
			<InputAdornment position="end">
				<span id="timeout-unit">s</span>
			</InputAdornment>
		),
	},
	htmlInput: { "aria-describedby": "timeout-unit" },
};

/** ISSUE-3484-ITEM-24: a unit beside the field, which a screen reader names with the number */
export const Issue3484Item24UnitInTheDescription: Story = {
	args: {
		label: "Timeout",
		value: 30,
		helperText: "At least 1",
		slotProps: unitSlotProps,
	},
	play: async ({ canvas }) => {
		const input = canvas.getByRole("textbox", { name: "Timeout" });
		await expect(input).toHaveAccessibleDescription("At least 1 s");
		const unit = canvas.getByText("s");
		await expect(unit).toBeVisible();
		await expect(unit.getBoundingClientRect().left).toBeGreaterThanOrEqual(
			input.getBoundingClientRect().right,
		);
	},
};
