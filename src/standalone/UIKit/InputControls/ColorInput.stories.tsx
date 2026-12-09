import React, { useCallback, useId, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Dialog, DialogContent, DialogTitle } from "@mui/material";
// eslint-disable-next-line import/no-unresolved
import { expect, fn, screen, waitFor, within } from "storybook/test";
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
 * A color as a text field, with a color picker (react-color's ChromePicker
 * look) in a popover that the "Choose color" button at the end of the field
 * opens, from the keyboard too, and so does a click anywhere else in the field
 * except on its info and Clear buttons (not while `disabled`). The
 * open picker is a dialog named after the field; it takes focus, and shows a
 * focus ring when the keyboard opened it. Its saturation area, hue track and
 * opacity track are sliders the keyboard reaches and moves, its fields are
 * named in words (Red, Green, …), and a named button switches them between
 * hex, RGB and HSL. Typed text is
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
 * In forced-colors mode (Windows high contrast) the picker keeps its colors,
 * and its markers get a ring in the palette's colors.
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

export const Issue3485Item14PickerByKeyboard: Story = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3485-ITEM-14: inside the picker, the saturation area, the hue track and the alpha track worked by pointer only, and the switch between the hex, rgb and hsl fields was an unnamed image the keyboard could not reach. Expected: the three are sliders that Tab reaches and the arrow keys (Shift for 10), Page Up/Down, Home and End move, named in the library's language and with their values; the switch is a named button. Here: Tab to the area, Right; Tab to the hue, End; Tab to the opacity, Shift+Left; Tab past the fields to the button, Enter.",
			},
		},
	},
	play: async ({ args, canvas, userEvent }) => {
		const opener = canvas.getByRole("button", { name: "Choose color" });
		opener.focus();
		await userEvent.keyboard("{Enter}");
		const dialog = await screen.findByRole("dialog", { name: "Color" });
		await waitFor(() => expect(dialog).toHaveFocus());
		const picker = within(dialog);

		// the area: its ring is drawn inside its edges, over its colors
		const area = picker.getByRole("slider", {
			name: "Saturation and brightness",
		});
		await userEvent.tab();
		await expect(area).toHaveFocus();
		await expect(getComputedStyle(area, "::after").outlineStyle).toBe("solid");
		await userEvent.keyboard("{ArrowRight}");
		await expect(area).toHaveAttribute(
			"aria-valuetext",
			"Saturation 68%, brightness 60%",
		);
		await expect(args.onChange).toHaveBeenLastCalledWith("#316599");

		const hue = picker.getByRole("slider", { name: "Hue" });
		await userEvent.tab();
		await expect(hue).toHaveFocus();
		await expect(getComputedStyle(hue).outlineStyle).toBe("solid");
		await userEvent.keyboard("{End}");
		await expect(hue).toHaveAttribute("aria-valuenow", "359");

		const opacity = picker.getByRole("slider", { name: "Opacity" });
		await userEvent.tab();
		await expect(opacity).toHaveFocus();
		await expect(getComputedStyle(opacity).outlineStyle).toBe("solid");
		await userEvent.keyboard("{Shift>}{ArrowLeft}{/Shift}");
		await expect(opacity).toHaveAttribute("aria-valuetext", "90%");
		await expect(
			(args.onChange as ReturnType<typeof fn>).mock.lastCall?.[0],
		).toMatch(/^#[0-9a-f]{6}e6$/);

		// with an alpha, the fields show rgb; past them, the button shows hsl
		const captions = () =>
			Array.from(dialog.querySelectorAll("label"), (label) =>
				label.textContent?.toLowerCase(),
			);
		await expect(captions()).toEqual(["r", "g", "b", "a"]);
		for (let field = 0; field < 4; field++) await userEvent.tab();
		await userEvent.tab();
		const formats = picker.getByRole("button", { name: "Change color format" });
		await expect(formats).toHaveFocus();
		await userEvent.keyboard("{Enter}");
		await expect(captions()).toEqual(["h", "s", "l", "a"]);
		await expect(formats).toHaveFocus();

		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(opener).toHaveFocus());
	},
};

export const Issue3485Item16PickerTextContrast: Story = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3485-ITEM-16: the captions below the picker's fields were #969696 on white (2.95:1, axe color-contrast), and the fields' only boundary #dadada (1.40:1). Expected: captions at 4.5:1 or more, borders at 3:1 or more. axe checks the open picker.",
			},
		},
	},
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("textbox", { name: "Color" }));
		await screen.findByRole("textbox", { name: /hex/i });
	},
};

export const Issue3485Item18PickerKeepsItsColorsInForcedColors: Story = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3485-ITEM-18: in forced-colors mode (Windows high contrast) the browser drops the picker's background colors and gradients, so it shows no color. Expected: forced-color-adjust: none on the color surfaces.",
			},
		},
	},
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("textbox", { name: "Color" }));
		await screen.findByRole("textbox", { name: /hex/i });
		for (const selector of [".saturation-white", ".hue-horizontal"]) {
			const surface = document.querySelector(selector)!;
			await expect(getComputedStyle(surface).forcedColorAdjust, selector).toBe(
				"none",
			);
		}
	},
};

/**
 * The declarations of the `@media (forced-colors: active)` rules that style
 * `el`, or its `::after` with `after`
 */
const forcedColorsDeclarations = (el: Element, after = false) => {
	const found: CSSStyleDeclaration[] = [];
	const matches = (selector: string) => {
		if (selector.endsWith("::after") !== after) return false;
		try {
			return el.matches(
				after ? selector.slice(0, -"::after".length) : selector,
			);
		} catch {
			// another pseudo-element
			return false;
		}
	};
	const walk = (rules: CSSRuleList, forced: boolean) => {
		for (const rule of Array.from(rules)) {
			if (rule instanceof CSSMediaRule) {
				walk(
					rule.cssRules,
					forced || rule.conditionText.includes("forced-colors"),
				);
			} else if (rule instanceof CSSStyleRule) {
				if (
					forced &&
					rule.selectorText.split(",").some((s) => matches(s.trim()))
				)
					found.push(rule.style);
				walk(rule.cssRules, forced);
			}
		}
	};
	for (const sheet of Array.from(document.styleSheets)) {
		try {
			walk(sheet.cssRules, false);
		} catch {
			// a cross-origin sheet
		}
	}
	return found;
};

export const Issue3485Item18MarkersAndFocusInForcedColors: Story = {
	args: { value: "#c62828b3" },
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3485-ITEM-18: in forced-colors mode (Windows high contrast) every color the picker paints stays: the saturation area, the hue and opacity tracks, the markers and the swatch. The markers get a ring in the palette's text color with a band of its background color around it, which stands out on any color; the area's focus ring, drawn over its colors, takes the palette's focus color (Highlight) with a band of its background inside. The sliders themselves follow the palette, so the browser draws their focus rings in its focus color. A committed story cannot emulate forced colors: the test reads the computed `forced-color-adjust` and the `@media (forced-colors: active)` rules.",
			},
		},
	},
	play: async ({ canvas, userEvent }) => {
		const opener = canvas.getByRole("button", { name: "Choose color" });
		opener.focus();
		await userEvent.keyboard("{Enter}");
		const dialog = await screen.findByRole("dialog", { name: "Color" });
		await waitFor(() => expect(dialog).toHaveFocus());
		const picker = within(dialog);
		const names = ["Saturation and brightness", "Hue", "Opacity"];
		const sliders = names.map((name) => picker.getByRole("slider", { name }));
		const swatch = dialog.querySelector(".CcColorInputPicker-swatch")!;

		// every element that paints in a slider or the swatch keeps its colors
		for (const surface of [...sliders, swatch]) {
			const painted = Array.from(surface.querySelectorAll("*")).filter((el) => {
				const style = getComputedStyle(el);
				return (
					style.backgroundImage !== "none" ||
					style.backgroundColor !== "rgba(0, 0, 0, 0)" ||
					style.boxShadow !== "none"
				);
			});
			await expect(painted.length, surface.className).toBeGreaterThan(0);
			for (const el of painted)
				await expect(
					getComputedStyle(el).forcedColorAdjust,
					`${surface.className} ${el.className}`,
				).toBe("none");
		}

		for (const [index, slider] of sliders.entries()) {
			const name = names[index];
			// the slider follows the palette, which draws its focus ring
			await expect(getComputedStyle(slider).forcedColorAdjust, name).toBe(
				"auto",
			);
			// its marker gets a ring in system colors
			const marker = slider.querySelector(".CcColorInputPicker-pointer")!;
			await expect(
				forcedColorsDeclarations(marker).map((style) => style.boxShadow),
				name,
			).toContain("canvastext 0px 0px 0px 2px, canvas 0px 0px 0px 4px");
		}

		// the area's ring, over its colors, in the focus color with a band inside
		const [area] = sliders;
		await userEvent.tab();
		await expect(area).toHaveFocus();
		const ring = forcedColorsDeclarations(area, true);
		await expect(ring.map((style) => style.forcedColorAdjust)).toContain(
			"none",
		);
		await expect(ring.map((style) => style.outlineColor)).toContain(
			"highlight",
		);
		await expect(ring.map((style) => style.boxShadow)).toContain(
			"canvas 0px 0px 0px 4px inset",
		);
	},
};
