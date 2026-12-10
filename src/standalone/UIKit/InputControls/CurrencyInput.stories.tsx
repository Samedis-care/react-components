import React, { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
// eslint-disable-next-line import/no-unresolved
import { expect, fn } from "storybook/test";
import CurrencyInput from "./CurrencyInput";
import ccI18n from "../../../i18n";
import getCurrentLocale from "../../../utils/getCurrentLocale";

type Props = React.ComponentProps<typeof CurrencyInput>;

/** Holds the value the way a form does, so a commit shows in the field */
const StatefulCurrencyInput = function StatefulCurrencyInput(props: Props) {
	const { value: initial, onChange, ...other } = props;
	const [value, setValue] = useState(initial);
	return (
		<CurrencyInput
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
 * An amount of money as a text field. It shows `value` in the currency format
 * of the components-care language, keeps what the user types while the field
 * is edited, and reports the amount on blur, rounded to the currency's minor
 * units. The stories hold the value in state, as a form would; `value` and
 * `currency` in the controls set the starting amount.
 *
 * Apps usually render TextFieldWithHelp with `variant="standard"` (as their theme
 * default); the stories pass it.
 */
const meta: Meta<typeof CurrencyInput> = {
	title: "Standalone/UIKit/InputControls/CurrencyInput",
	component: CurrencyInput,
	parameters: {
		layout: "padded",
		// every story of this file must pass axe
		a11y: { test: "error" },
	},
	args: {
		label: "Price",
		currency: "EUR",
		value: 19.99,
		variant: "standard",
		onChange: fn(),
		onBlur: fn(),
		onError: fn(),
	},
	argTypes: {
		currency: {
			description:
				'ISO 4217 code ("EUR", "JPY"): sets the symbol and the decimals the amount is rounded to',
			control: "text",
		},
		value: {
			description: "Amount in major units (19.99 for €19.99), or null",
			control: "number",
		},
		onChange: {
			description:
				"(event, amount) on blur after an edit, rounded to the currency's minor units; null at once when emptied",
		},
		onBlur: { description: "Called on blur, before onChange" },
		onError: {
			description:
				"(message) once the field flags its text as no amount, with the message it shows; null once the message goes",
		},
	},
	render: (args) => (
		<StatefulCurrencyInput key={`${args.currency}:${args.value}`} {...args} />
	),
};
export default meta;

type Story = StoryObj<typeof CurrencyInput>;

/** expected text in the language the stories run in */
const money = (amount: number, currency = "EUR") =>
	amount.toLocaleString(getCurrentLocale(ccI18n), {
		style: "currency",
		currency,
	});

/**
 * ISSUE-3484-ITEM-24: an empty field shows its currency beside the input, before the number
 * in en, and names it in the input's description; the committed amount then shows it in
 * its text
 */
export const Issue3484Item24CurrencyBesideAnEmptyField: Story = {
	args: { value: null, helperText: "Net of tax" },
	play: async ({ args, canvas, userEvent }) => {
		const input = canvas.getByRole("textbox", { name: "Price" });
		await expect(input).toHaveAccessibleDescription("Net of tax €");
		const currency = canvas.getByText("€");
		await expect(currency).toBeVisible();
		await expect(currency.getBoundingClientRect().right).toBeLessThanOrEqual(
			input.getBoundingClientRect().left,
		);
		await userEvent.click(input);
		await userEvent.keyboard("5");
		// the currency stays beside the typed text until the commit
		await expect(canvas.getByText("€")).toBeVisible();
		await userEvent.tab();
		await expect(args.onChange).toHaveBeenCalledWith(expect.anything(), 5);
		await expect(input).toHaveValue(money(5));
		await expect(canvas.queryByText("€")).toBeNull();
		await expect(input).toHaveAccessibleDescription("Net of tax");
	},
};

/** ISSUE-3484-ITEM-24: in German, the currency of an empty field follows the input */
export const Issue3484Item24CurrencyAfterAnEmptyFieldInGerman: Story = {
	args: { value: null },
	beforeEach: async () => {
		await ccI18n.changeLanguage("de");
		return async () => {
			await ccI18n.changeLanguage("en");
		};
	},
	play: async ({ canvas }) => {
		const input = canvas.getByRole("textbox", { name: "Price" });
		await expect(input).toHaveAccessibleDescription("€");
		await expect(
			canvas.getByText("€").getBoundingClientRect().left,
		).toBeGreaterThanOrEqual(input.getBoundingClientRect().right);
	},
};
