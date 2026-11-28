import React, { useCallback, useId, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Dialog, DialogContent, DialogTitle } from "@mui/material";
// eslint-disable-next-line import/no-unresolved
import { expect, fn, screen, waitFor } from "storybook/test";
import ColorInput from "./ColorInput";

type Props = React.ComponentProps<typeof ColorInput>;

/** Holds the value the way a form does, so a report shows in the field */
const StatefulColorInput = function StatefulColorInput(props: Props) {
	const { value: initial, onChange, ...other } = props;
	const [value, setValue] = useState(initial);
	return (
		<ColorInput
			{...other}
			value={value}
			onChange={(next) => {
				onChange?.(next);
				setValue(next);
			}}
		/>
	);
};

/**
 * A ColorInput whose info button opens a help dialog, as an app's `openInfo`
 * would; the `openInfo` of the args records the calls
 */
const ColorInputWithHelp = function ColorInputWithHelp(props: Props) {
	const { openInfo, ...other } = props;
	const [helpOpen, setHelpOpen] = useState(false);
	const titleId = useId();
	const showHelp = useCallback(() => {
		openInfo?.();
		setHelpOpen(true);
	}, [openInfo]);
	const closeHelp = useCallback(() => setHelpOpen(false), []);
	return (
		<>
			<StatefulColorInput {...other} openInfo={showHelp} />
			<Dialog open={helpOpen} onClose={closeHelp} aria-labelledby={titleId}>
				<DialogTitle id={titleId}>About the color</DialogTitle>
				<DialogContent>
					A hex code such as #336699, or a color name.
				</DialogContent>
			</Dialog>
		</>
	);
};

/**
 * A color as a text field, with react-color's ChromePicker in a popover that
 * the "Choose color" button at the end of the field opens, from the keyboard
 * too, and so does a click anywhere else in the field except on its info and
 * Clear buttons (not while `disabled`). The
 * open picker is a dialog named after the field; it takes focus, and shows a
 * focus ring when the keyboard opened it. Typed text is
 * reported as typed, on every keystroke; the picker reports lowercase
 * `#rrggbb`, or `#rrggbbaa` for a color with an alpha below 1 (`disableAlpha`
 * hides the picker's alpha slider and field). ColorInput checks nothing (a
 * model form's color field does). A
 * blur is reported once focus leaves the field, the open picker counting as
 * part of it. The stories hold the value in
 * state, as a form would; `value` in the controls sets the starting color.
 *
 * A read-only field (`readOnly` in `slotProps.htmlInput` or `slotProps.input`)
 * opens no picker, and its palette button is disabled.
 *
 * Apps render TextFieldWithHelp with `variant="standard"` (theme default in SCF
 * and IMF); the stories pass it.
 */
const meta: Meta<typeof ColorInput> = {
	title: "Standalone/UIKit/InputControls/ColorInput",
	component: ColorInput,
	parameters: {
		layout: "padded",
		// every story of this file must pass axe
		a11y: { test: "error" },
	},
	args: {
		label: "Color",
		value: "#336699",
		variant: "standard",
		onChange: fn(),
		onBlur: fn(),
	},
	argTypes: {
		value: {
			description:
				'The color text the field shows: "" for none, never null. Not validated',
			control: "text",
		},
		onChange: {
			description:
				'(color) per keystroke with the text as typed, per picker change with lowercase "#rrggbb" or, with an alpha below 1, "#rrggbbaa", "" from the touch Clear',
		},
		disableAlpha: {
			description:
				"Hides the picker's alpha slider and field; a value's own alpha is kept",
			control: "boolean",
		},
		onBlur: {
			description:
				"Called once focus leaves the field (the input, its buttons and the open picker), with a blur event of the field's input root",
		},
		disabled: {
			description: "Disables the field; the picker does not open and closes",
			control: "boolean",
		},
		openInfo: {
			description:
				'Renders a "More information" button and calls this without arguments when it is clicked; the picker stays closed',
		},
	},
	render: (args) => <StatefulColorInput key={args.value} {...args} />,
};
export default meta;

type Story = StoryObj<typeof ColorInput>;

export const Issue3485Item11PickerOpensFromTheKeyboard: Story = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3485-ITEM-11: only a click opens the picker. Expected: a control in the field that says it opens a popup (aria-haspopup, aria-expanded), opens it from the keyboard, and a popup that is a dialog named after the field.",
			},
		},
		a11y: {
			// the open picker's labels fail text contrast (ISSUE-3485-ITEM-16); every other rule runs
			config: { rules: [{ id: "color-contrast", enabled: false }] },
		},
	},
	play: async ({ canvasElement, userEvent }) => {
		const opener = canvasElement.querySelector<HTMLElement>("[aria-haspopup]");
		await expect(opener, "a control that announces the picker").not.toBeNull();
		await expect(opener).toHaveAttribute("aria-expanded", "false");
		opener?.focus();
		await userEvent.keyboard(
			opener?.tagName === "INPUT" ? "{Alt>}{ArrowDown}{/Alt}" : "{Enter}",
		);
		await screen.findByRole("dialog", { name: "Color" });
		await expect(opener).toHaveAttribute("aria-expanded", "true");
	},
};

export const Issue3485Item12BlurAfterThePick: Story = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3485-ITEM-12: the picker took focus when it opened, so onBlur fired before a color was picked, and the open picker showed no focus. Expected: onBlur fires once focus leaves the field and its picker, after the pick; the picker shows a focus ring when the keyboard opened it, and none when a click did.",
			},
		},
	},
	play: async ({ args, canvas, canvasElement, userEvent }) => {
		const input = canvas.getByRole("textbox", { name: "Color" });
		const opener = canvas.getByRole("button", { name: "Choose color" });

		// a click into the text opens the picker, which takes focus without a ring
		await userEvent.click(input);
		let dialog = await screen.findByRole("dialog", { name: "Color" });
		await waitFor(() => expect(dialog).toHaveFocus());
		await expect(
			getComputedStyle(dialog).outlineStyle,
			"no ring after a click",
		).toBe("none");
		const hex = dialog.querySelector("input") as HTMLInputElement;
		await userEvent.clear(hex);
		await userEvent.type(hex, "#ff0000");
		await expect(args.onChange).toHaveBeenLastCalledWith("#ff0000");
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(input).toHaveFocus());
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

		// on to the picker button, which opens the picker from the keyboard
		await userEvent.tab();
		await expect(opener).toHaveFocus();
		await userEvent.keyboard("{Enter}");
		dialog = await screen.findByRole("dialog", { name: "Color" });
		await waitFor(() => expect(dialog).toHaveFocus());
		await expect(
			getComputedStyle(dialog).outlineStyle,
			"the ring after the keyboard opened it",
		).toBe("solid");
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(opener).toHaveFocus());
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
		await expect(args.onBlur).not.toHaveBeenCalled();

		// out of the field, with a click beside it (Tab would wrap to its input)
		await userEvent.click(canvasElement);
		await expect(opener).not.toHaveFocus();
		await expect(args.onBlur).toHaveBeenCalledTimes(1);
	},
};

export const Issue3485Item8InfoButtonOnlyOpensInfo: Story = {
	args: { openInfo: fn() },
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3485-ITEM-8: a click on the info button, or Enter on it, also opened the color picker, so a help dialog opened over a second modal layer, and when it closed focus landed on the picker instead of the button. Expected: the info button only calls openInfo, and focus returns to it when the help closes.",
			},
		},
	},
	render: (args) => <ColorInputWithHelp key={args.value} {...args} />,
	play: async ({ args, canvas, userEvent }) => {
		const input = canvas.getByRole("textbox", { name: "Color" });
		const opener = canvas.getByRole("button", { name: "Choose color" });
		const info = canvas.getByRole("button", { name: "More information" });
		// the picker, also while an open help dialog hides it from the a11y tree
		const picker = () =>
			screen.queryByRole("dialog", { name: "Color", hidden: true });

		// from the keyboard: Tab from the input past "Choose color", then Enter
		input.focus();
		await userEvent.tab();
		await userEvent.tab();
		await expect(info).toHaveFocus();
		await userEvent.keyboard("{Enter}");
		await screen.findByRole("dialog", { name: "About the color" });
		await expect(args.openInfo).toHaveBeenCalledTimes(1);
		await expect(picker(), "no picker beside the help").toBeNull();
		await expect(opener).toHaveAttribute("aria-expanded", "false");
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(info).toHaveFocus());
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

		// a click does the same
		await userEvent.click(info);
		await screen.findByRole("dialog", { name: "About the color" });
		await expect(args.openInfo).toHaveBeenCalledTimes(2);
		await expect(picker(), "no picker beside the help").toBeNull();
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(info).toHaveFocus());
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
		await expect(picker()).toBeNull();
	},
};

export const Issue3485Item9ReadOnlyOpensNoPicker: Story = {
	args: {
		helperText: "Read-only",
		slotProps: { htmlInput: { readOnly: true } },
	},
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3485-ITEM-9: a read-only field (readOnly in slotProps.htmlInput or slotProps.input) opened the picker on a click, and a color picked in it was reported. Expected: no click in the field opens the picker, and its palette button is disabled, as in MUI's date pickers.",
			},
		},
	},
	play: async ({ args, canvas, userEvent }) => {
		const input = canvas.getByRole("textbox", { name: "Color" });
		const opener = canvas.getByRole("button", { name: "Choose color" });
		await expect(input).toHaveAttribute("readonly");
		await expect(opener).toBeDisabled();

		await userEvent.click(input);
		await expect(input).toHaveFocus();
		await userEvent.click(canvas.getByText("Color", { selector: "label" }));
		await userEvent.click(canvas.getByText("Read-only"));
		await expect(screen.queryByRole("dialog")).toBeNull();
		await expect(opener).toHaveAttribute("aria-expanded", "false");
		await expect(args.onChange).not.toHaveBeenCalled();
	},
};

export const Issue3485Item10AlphaSliderKeepsAlpha: Story = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3485-ITEM-10: the picker offers an alpha slider and field, but reported the color without the alpha, and the slider jumped back to opaque. Expected: the picker reports lowercase #rrggbbaa for a color with an alpha below 1, and stays on that alpha.",
			},
		},
		a11y: {
			// the open picker's labels fail text contrast (ISSUE-3485-ITEM-16); every other rule runs
			config: { rules: [{ id: "color-contrast", enabled: false }] },
		},
	},
	play: async ({ args, canvas, userEvent }) => {
		const input = canvas.getByRole("textbox", { name: "Color" });
		await userEvent.click(canvas.getByRole("button", { name: "Choose color" }));
		const dialog = await screen.findByRole("dialog", { name: "Color" });
		// the popover grows in: measure the track once it has its full size
		await waitFor(() =>
			expect(getComputedStyle(dialog).transform).toMatch(
				/^(none|matrix\(1, 0, 0, 1,)/,
			),
		);
		// react-color's alpha slider: the track after the hue track, whose last
		// element takes the press
		const hue = dialog.querySelector(".hue-horizontal") as HTMLElement;
		const alphaTrack = hue.parentElement?.parentElement?.nextElementSibling
			?.firstElementChild?.lastElementChild as HTMLElement;
		const track = alphaTrack.getBoundingClientRect();
		await expect(track.width, "a visible alpha slider").toBeGreaterThan(0);

		// a press in the middle of the track: about half opaque. react-color
		// reads pageX, which user-event sets to 0 unless given
		const clientX = track.left + track.width / 2;
		const clientY = track.top + track.height / 2;
		await userEvent.pointer([
			{
				keys: "[MouseLeft>]",
				target: alphaTrack,
				coords: {
					clientX,
					clientY,
					pageX: clientX + window.scrollX,
					pageY: clientY + window.scrollY,
				},
			},
			{ keys: "[/MouseLeft]" },
		]);
		await expect(args.onChange).toHaveBeenCalledTimes(1);
		const reported = (args.onChange as ReturnType<typeof fn>).mock
			.lastCall?.[0] as string;
		await expect(reported).toMatch(/^#336699[0-9a-f]{2}$/);
		const alpha = parseInt(reported.slice(7), 16) / 255;
		await expect(alpha).toBeGreaterThan(0.4);
		await expect(alpha).toBeLessThan(0.6);
		await expect(input).toHaveValue(reported);
		// the picker stays on that alpha: its rgb view shows it as the fourth field
		const fields = Array.from(dialog.querySelectorAll("input"));
		await expect(fields).toHaveLength(4);
		await expect(Number(fields[3].value)).toBeCloseTo(alpha, 2);
	},
};
