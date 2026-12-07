import React, { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
// eslint-disable-next-line import/no-unresolved
import { fn, expect, waitFor, within } from "storybook/test";
import {
	Save as SaveIcon,
	Delete as DeleteIcon,
	Cancel as CancelIcon,
	Home as HomeIcon,
	Add as AddIcon,
	Undo as UndoIcon,
	Redo as RedoIcon,
} from "@mui/icons-material";
import ActionButton from "./ActionButton";
import SubActionButton from "./SubActionButton";
import FormButtons from "./FormButtons";
import IconButtonWithText from "./IconButtonWithText";
import TextFieldWithHelp from "./TextFieldWithHelp";
import NumberFormatter from "./NumberFormatter";
import CenteredTypography from "./CenteredTypography";
import Checkbox from "./Checkbox";
import { TextFieldCC } from "./MuiFieldState";
import {
	Box,
	Button,
	createTheme,
	decomposeColor,
	getContrastRatio,
	getLuminance,
	hexToRgb,
	PaletteColor,
	recomposeColor,
	ThemeProvider,
} from "@mui/material";

// the palette of the Storybook preview theme
const palette = createTheme().palette;

// ---- ActionButton ----

const ActionButtonMeta: Meta<typeof ActionButton> = {
	title: "Standalone/UIKit/ActionButton",
	component: ActionButton,
	parameters: { layout: "centered" },
	args: {
		children: "Save",
		onClick: fn(),
	},
};
export default ActionButtonMeta;

type ActionButtonStory = StoryObj<typeof ActionButton>;

export const Default: ActionButtonStory = {
	args: {
		children: "Save",
		icon: <SaveIcon />,
	},
	play: async ({ canvas, userEvent, args }) => {
		const button = canvas.getByRole("button", { name: "Save" });
		await userEvent.click(button);
		await expect(args.onClick).toHaveBeenCalledOnce();
	},
};

export const ClickDisabled: ActionButtonStory = {
	name: "Disabled",
	args: {
		children: "Save",
		icon: <SaveIcon />,
		disabled: true,
	},
};

export const Small: ActionButtonStory = {
	args: {
		children: "Save",
		icon: <SaveIcon />,
		small: true,
	},
};

export const SmallDisabled: ActionButtonStory = {
	args: {
		children: "Save",
		icon: <SaveIcon />,
		small: true,
		disabled: true,
	},
};

export const NoIcon: ActionButtonStory = {
	args: {
		children: "Continue",
	},
};

export const Issue3482Item1IconOnlyButtonsHaveNames: ActionButtonStory = {
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3482-ITEM-1: icon-only (`small`) buttons are named by their label in every state: with no tooltip open, while disabled, and with a node label (axe `button-name`). The label is visually hidden text inside the button.",
			},
		},
	},
	render: (args) => (
		<Box sx={{ display: "flex", gap: 2 }}>
			<ActionButton small icon={<SaveIcon />} onClick={args.onClick}>
				Save
			</ActionButton>
			<ActionButton small disabled icon={<CancelIcon />}>
				Discard
			</ActionButton>
			<SubActionButton small disabled icon={<DeleteIcon />}>
				Delete
			</SubActionButton>
			<SubActionButton small icon={<HomeIcon />} onClick={args.onClick}>
				<span>Go home</span>
			</SubActionButton>
		</Box>
	),
	play: async ({ canvas, canvasElement, userEvent }) => {
		for (const name of ["Save", "Discard", "Delete", "Go home"]) {
			const button = canvas.getByRole("button", { name });
			// the box that holds the label inside the button shows none of it
			const label = Array.from(button.children).find(
				(child) => child.textContent === name,
			);
			await expect(label, `${name} has no label inside`).toBeDefined();
			const { width, height } = label!.getBoundingClientRect();
			await expect(width * height, `${name}'s label shows`).toBeLessThanOrEqual(
				1,
			);
			await expect(getComputedStyle(label!).overflow).toBe("hidden");
		}
		// the tooltip shows the label on keyboard focus; the name does not change
		const save = canvas.getByRole("button", { name: "Save" });
		const page = within(canvasElement.ownerDocument.body);
		await userEvent.tab();
		await expect(save).toHaveFocus();
		await expect(await page.findByRole("tooltip")).toHaveTextContent("Save");
		await expect(save).toHaveAccessibleName("Save");
		// axe then checks the buttons with no tooltip open
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(page.queryByRole("tooltip")).toBeNull());
		await expect(save).toHaveAccessibleName("Save");
	},
};

// a focus indicator: an outline or a box-shadow on the element or its box
const focusRing = (el: Element | null) => {
	if (!el) return null;
	const style = getComputedStyle(el);
	if (style.outlineStyle !== "none" && parseFloat(style.outlineWidth) > 0)
		return { outline: style.outlineColor };
	if (style.boxShadow !== "none") return { shadow: style.boxShadow };
	return null;
};

// a colour composited over the paper below it, white by default
const overPaper = (color: string, paper = "#fff") => {
	const [r, g, b, a = 1] = decomposeColor(color).values;
	const below = decomposeColor(paper).values;
	const over = (channel: number, index: number) =>
		Math.round(channel * a + below[index] * (1 - a));
	return `rgb(${over(r, 0)}, ${over(g, 1)}, ${over(b, 2)})`;
};

export const Issue3482Item3KeyboardFocusRing: ActionButtonStory = {
	parameters: {
		layout: "padded",
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3482-ITEM-3: keyboard focus on ActionButton, SubActionButton and Checkbox shows only a faint ripple (1.5-1.9:1); there is no outline or ring (WCAG 2.4.7, 1.4.11).",
			},
		},
	},
	render: (args) => (
		<Box sx={{ display: "flex", gap: 3, alignItems: "center" }}>
			<ActionButton
				fullWidth={false}
				icon={<SaveIcon />}
				onClick={args.onClick}
			>
				Save
			</ActionButton>
			<Box sx={{ width: 200 }}>
				<SubActionButton icon={<HomeIcon />} onClick={args.onClick}>
					Go Home
				</SubActionButton>
			</Box>
			<Checkbox slotProps={{ input: { "aria-label": "Accept terms" } }} />
		</Box>
	),
	play: async ({ canvas, userEvent }) => {
		const box = canvas.getByRole("checkbox", {
			name: "Accept terms",
		}).parentElement;
		if (!box) throw new Error("the checkbox input has no box around it");
		const targets: [string, HTMLElement][] = [
			["ActionButton", canvas.getByRole("button", { name: "Save" })],
			["SubActionButton", canvas.getByRole("button", { name: "Go Home" })],
			["Checkbox", box],
		];
		for (const [name, target] of targets) {
			await userEvent.tab();
			// keyboard focus as MUI sees it, so the ring is the only open question
			await waitFor(() => expect(target).toHaveClass("Mui-focusVisible"));
			const ring =
				focusRing(target) ?? focusRing(target.querySelector(":scope > svg"));
			await expect(ring, `${name} shows no focus ring`).not.toBeNull();
			if (ring?.outline)
				await expect(
					getContrastRatio(overPaper(ring.outline), "#fff"),
					`${name}'s focus ring is too faint`,
				).toBeGreaterThanOrEqual(3);
		}
	},
};

const renderFocusTargets: ActionButtonStory["render"] = (args) => (
	<Box sx={{ display: "flex", gap: 3, alignItems: "center" }}>
		<ActionButton fullWidth={false} icon={<SaveIcon />} onClick={args.onClick}>
			Save
		</ActionButton>
		<Box sx={{ width: 200 }}>
			<SubActionButton icon={<HomeIcon />} onClick={args.onClick}>
				Go Home
			</SubActionButton>
		</Box>
		<Checkbox slotProps={{ input: { "aria-label": "Accept terms" } }} />
	</Box>
);

type PlayContext = Parameters<NonNullable<ActionButtonStory["play"]>>[0];

/** Tabs to each control of renderFocusTargets and reads the outline of its ring */
const tabToEachRing = async ({ canvas, userEvent }: PlayContext) => {
	const save = canvas.getByRole("button", { name: "Save" });
	const home = canvas.getByRole("button", { name: "Go Home" });
	const box = canvas.getByRole("checkbox", {
		name: "Accept terms",
	}).parentElement;
	if (!box) throw new Error("the checkbox input has no box around it");
	const checkIcon = box.querySelector(":scope > svg");
	if (!checkIcon) throw new Error("the checkbox box has no icon");
	const targets: [string, HTMLElement, Element][] = [
		["ActionButton", save, save],
		["SubActionButton", home, home],
		["Checkbox", box, checkIcon],
	];
	const rings: { name: string; style: string; width: string; color: string }[] =
		[];
	for (const [name, target, ring] of targets) {
		await userEvent.tab();
		await waitFor(() => expect(target).toHaveClass("Mui-focusVisible"));
		const style = getComputedStyle(ring);
		rings.push({
			name,
			style: style.outlineStyle,
			width: style.outlineWidth,
			color: style.outlineColor,
		});
	}
	return rings;
};

export const Issue3482Item3FocusRingIsAnOutline: ActionButtonStory = {
	parameters: {
		layout: "padded",
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3482-ITEM-3: the focus ring is a 2px outline, which forced colors keep in a system color (they drop box-shadows).",
			},
		},
	},
	render: renderFocusTargets,
	play: async (context) => {
		for (const ring of await tabToEachRing(context))
			await expect(ring, `${ring.name}'s ring`).toMatchObject({
				style: "solid",
				width: "2px",
			});
	},
};

// an app's theme ring, as MUI's createTheme({ focusVisible }) takes it
const GREEN_RING = createTheme({
	focusVisible: { outlineColor: "rgb(0, 128, 0)" },
});

export const Issue3482Item3ThemeFocusVisibleRing: ActionButtonStory = {
	parameters: {
		layout: "padded",
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3482-ITEM-3: a theme that sets MUI's `focusVisible` ring (here `outlineColor: rgb(0, 128, 0)`) styles the ring of all three controls.",
			},
		},
	},
	decorators: [
		(Story) => (
			<ThemeProvider theme={GREEN_RING}>
				<Story />
			</ThemeProvider>
		),
	],
	render: renderFocusTargets,
	play: async (context) => {
		for (const ring of await tabToEachRing(context))
			await expect(ring, `${ring.name}'s ring`).toMatchObject({
				style: "solid",
				color: "rgb(0, 128, 0)",
			});
	},
};

// Synthetic pointer events never set :hover. Copies every :hover rule of the page
// next to itself, with :hover replaced by this class, so a play can read hover styles.
const FORCED_HOVER = "story-forced-hover";
const copyHoverRules = (
	rules: CSSRuleList,
	insert: (rule: string, index: number) => void,
) => {
	for (let index = rules.length - 1; index >= 0; index--) {
		const rule = rules[index];
		if (rule instanceof CSSStyleRule && rule.selectorText.includes(":hover"))
			insert(
				`${rule.selectorText.replaceAll(":hover", `.${FORCED_HOVER}`)}{${rule.style.cssText}}`,
				index + 1,
			);
		else if (rule instanceof CSSGroupingRule)
			copyHoverRules(rule.cssRules, (text, at) => rule.insertRule(text, at));
	}
};
const forceHoverRules = () => {
	for (const sheet of Array.from(document.styleSheets))
		copyHoverRules(sheet.cssRules, (text, at) => sheet.insertRule(text, at));
};

/** The fill and text color an element shows now */
const colorsOf = (element: HTMLElement) => {
	const { backgroundColor, color } = getComputedStyle(element);
	return { backgroundColor, color };
};

/** The fill and text color an element shows under the pointer */
const hoverColors = (element: HTMLElement) => {
	// MUI's transition would report the fill it starts from
	element.style.transition = "none";
	element.classList.add(FORCED_HOVER);
	const hover = colorsOf(element);
	element.classList.remove(FORCED_HOVER);
	colorsOf(element); // back at rest before the transition returns
	element.style.transition = "";
	return hover;
};

// a palette color as getComputedStyle reports it
const computed = (color: string) => recomposeColor(decomposeColor(color));

// the contrast of a text color, also a translucent one, laid over its fill
const textContrast = ({
	color,
	backgroundColor,
}: {
	color: string;
	backgroundColor: string;
}) => {
	const [r, g, b, a = 1] = decomposeColor(color).values;
	const fill = decomposeColor(backgroundColor).values;
	const shown = [r, g, b].map((channel, i) =>
		Math.round(channel * a + fill[i] * (1 - a)),
	);
	return getContrastRatio(`rgb(${shown.join(", ")})`, backgroundColor);
};

// an app theme that recolors every ActionButton, its orange readable in both states
const ORANGE_ACTION_BUTTONS = createTheme({
	palette: { secondary: { main: "#b8501a" }, contrastThreshold: 4.5 },
	components: { CcActionButton: { defaultProps: { color: "secondary" } } },
});

export const Issue3482Item8RecolorWithColor: ActionButtonStory = {
	parameters: {
		layout: "padded",
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3482-ITEM-8: recolor an ActionButton with `color`, or for every ActionButton with the theme's `CcActionButton.defaultProps.color` (right: an orange `secondary` with `contrastThreshold: 4.5`). Fill, text and hover then come from that palette color (`main`, `contrastText`, `dark`), as on MUI's Button, where the text reaches 4.5:1 on them (otherwise see Issue3482Item8ReadableFills). Overriding only the background keeps primary's text color and hover.",
			},
		},
	},
	render: (args) => (
		<Box sx={{ display: "flex", gap: 3, alignItems: "center" }}>
			<ActionButton
				color="error"
				fullWidth={false}
				icon={<DeleteIcon />}
				onClick={args.onClick}
			>
				Delete
			</ActionButton>
			<ThemeProvider theme={ORANGE_ACTION_BUTTONS}>
				<ActionButton
					fullWidth={false}
					icon={<SaveIcon />}
					onClick={args.onClick}
				>
					Save
				</ActionButton>
			</ThemeProvider>
		</Box>
	),
	play: async ({ canvas }) => {
		forceHoverRules();
		const buttons: [HTMLElement, PaletteColor][] = [
			[
				canvas.getByRole("button", { name: "Delete" }),
				createTheme().palette.error,
			],
			[
				canvas.getByRole("button", { name: "Save" }),
				ORANGE_ACTION_BUTTONS.palette.secondary,
			],
		];
		for (const [button, palette] of buttons) {
			const name = button.textContent;
			const rest = colorsOf(button);
			await expect(rest.backgroundColor, `${name}'s fill`).toBe(
				computed(palette.main),
			);
			await expect(rest.color, `${name}'s text`).toBe(
				computed(palette.contrastText),
			);
			const hover = hoverColors(button);
			await expect(hover.backgroundColor, `${name}'s hover fill`).toBe(
				computed(palette.dark),
			);
			await expect(hover.color, `${name}'s hover text`).toBe(
				computed(palette.contrastText),
			);
			for (const [state, colors] of [
				["resting", rest],
				["hovered", hover],
			] as const)
				await expect(
					textContrast(colors),
					`${name}'s text while ${state}`,
				).toBeGreaterThanOrEqual(4.5);
		}
	},
};

// palette colors whose contrastText has less than 4.5:1 on MUI's fills
const LIGHT_GREEN_SUCCESS = createTheme({
	palette: { success: { main: "#4caf50" } },
});
const ORANGE_SECONDARY_ACTION_BUTTONS = createTheme({
	palette: { secondary: { main: "#eb6a28" } },
	components: { CcActionButton: { defaultProps: { color: "secondary" } } },
});
const ORANGE_PRIMARY = createTheme({
	palette: { primary: { main: "#ed6c02" } },
});

export const Issue3482Item8ReadableFills: ActionButtonStory = {
	parameters: {
		layout: "padded",
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3482-ITEM-8: palette colors whose `contrastText` has less than 4.5:1 on MUI's fills: MUI's default warning (on `main` and `dark`) and info (on `main`), a light green success with dark text (on `dark`), an orange secondary set through `defaultProps.color`, and an orange primary without `color`. ActionButton darkens those fills (behind dark text: lightens them) just enough, in their own hue. The text keeps the palette's `contrastText`, and the hover fill stays darker than the resting one.",
			},
		},
	},
	render: (args) => (
		<Box
			sx={{ display: "flex", flexWrap: "wrap", gap: 3, alignItems: "center" }}
		>
			<ActionButton color="warning" fullWidth={false} onClick={args.onClick}>
				Warning
			</ActionButton>
			<ActionButton color="info" fullWidth={false} onClick={args.onClick}>
				Info
			</ActionButton>
			<ThemeProvider theme={LIGHT_GREEN_SUCCESS}>
				<ActionButton color="success" fullWidth={false} onClick={args.onClick}>
					Success
				</ActionButton>
			</ThemeProvider>
			<ThemeProvider theme={ORANGE_SECONDARY_ACTION_BUTTONS}>
				<ActionButton fullWidth={false} onClick={args.onClick}>
					Secondary
				</ActionButton>
			</ThemeProvider>
			<ThemeProvider theme={ORANGE_PRIMARY}>
				<ActionButton fullWidth={false} onClick={args.onClick}>
					Primary
				</ActionButton>
			</ThemeProvider>
		</Box>
	),
	play: async ({ canvas }) => {
		forceHoverRules();
		const defaults = createTheme().palette;
		const buttons: [string, PaletteColor][] = [
			["Warning", defaults.warning],
			["Info", defaults.info],
			["Success", LIGHT_GREEN_SUCCESS.palette.success],
			["Secondary", ORANGE_SECONDARY_ACTION_BUTTONS.palette.secondary],
			["Primary", ORANGE_PRIMARY.palette.primary],
		];
		for (const [name, palette] of buttons) {
			const button = canvas.getByRole("button", { name });
			const rest = colorsOf(button);
			const hover = hoverColors(button);
			for (const [state, colors] of [
				["resting", rest],
				["hovered", hover],
			] as const) {
				await expect(colors.color, `${name}'s text while ${state}`).toBe(
					computed(palette.contrastText),
				);
				await expect(
					textContrast(colors),
					`${name}'s text contrast while ${state}`,
				).toBeGreaterThanOrEqual(4.5);
			}
			await expect(
				getLuminance(hover.backgroundColor),
				`${name}'s hover fill is darker than its resting fill`,
			).toBeLessThan(getLuminance(rest.backgroundColor));
		}
	},
};

const DARK = createTheme({ palette: { mode: "dark" } });
// an app theme that gives disabled ActionButtons a fill of its own
const OWN_DISABLED_FILL = createTheme({
	components: {
		CcActionButton: {
			styleOverrides: {
				button: { "&.Mui-disabled": { backgroundColor: "#bcbdbf" } },
			},
		},
	},
});

/** Disabled ActionButtons without and with a palette color, and a small one */
const DisabledActionButtons = () => (
	<Box
		sx={{
			display: "flex",
			gap: 2,
			alignItems: "center",
			p: 2,
			bgcolor: "background.paper",
		}}
	>
		<ActionButton disabled fullWidth={false} icon={<SaveIcon />}>
			Save
		</ActionButton>
		<ActionButton
			disabled
			fullWidth={false}
			color="error"
			icon={<DeleteIcon />}
		>
			Delete
		</ActionButton>
		<ActionButton disabled small icon={<CancelIcon />}>
			Discard
		</ActionButton>
	</Box>
);

export const Issue3482Item19DisabledFill: ActionButtonStory = {
	parameters: {
		layout: "padded",
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3482-ITEM-19: a disabled ActionButton is filled with `palette.action.disabled` and its label and icon are `background.paper`, with or without `color`, in the light and the dark palette. A theme that sets `&.Mui-disabled` in `CcActionButton.styleOverrides.button` paints its own fill (bottom).",
			},
		},
	},
	render: () => (
		<Box sx={{ display: "grid", gap: 2 }}>
			<Box data-testid="light">
				<DisabledActionButtons />
			</Box>
			<ThemeProvider theme={DARK}>
				<Box data-testid="dark">
					<DisabledActionButtons />
				</Box>
			</ThemeProvider>
			<ThemeProvider theme={OWN_DISABLED_FILL}>
				<Box data-testid="themed">
					<DisabledActionButtons />
				</Box>
			</ThemeProvider>
		</Box>
	),
	play: async ({ canvas }) => {
		const rows = [
			["light", createTheme().palette.action.disabled],
			["dark", DARK.palette.action.disabled],
			["themed", "#bcbdbf"],
		] as const;
		for (const [row, fill] of rows) {
			const paper = (row === "dark" ? DARK : createTheme()).palette.background
				.paper;
			for (const name of ["Save", "Delete", "Discard"]) {
				const button = within(canvas.getByTestId(row)).getByRole("button", {
					name,
				});
				const { backgroundColor, color } = colorsOf(button);
				await expect(backgroundColor, `${row} ${name}'s fill`).toBe(
					computed(fill),
				);
				await expect(color, `${row} ${name}'s text`).toBe(computed(paper));
			}
		}
	},
};

// how far the centre of a button's icon is from the button's centre, in px
const iconOffset = (button: HTMLElement) => {
	const icon = button.querySelector("svg");
	if (!icon) throw new Error(`${button.textContent} has no icon`);
	const box = button.getBoundingClientRect();
	const glyph = icon.getBoundingClientRect();
	return {
		x: (glyph.left + glyph.right - box.left - box.right) / 2,
		y: (glyph.top + glyph.bottom - box.top - box.bottom) / 2,
	};
};

export const Issue3482Item20SmallIconCentred: ActionButtonStory = {
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3482-ITEM-20: the icon of a `small` button is centred in the button, with as much space on its left as on its right.",
			},
		},
	},
	args: {
		children: "Save",
		icon: <SaveIcon />,
		small: true,
	},
	play: async ({ canvas }) => {
		const button = canvas.getByRole("button", { name: "Save" });
		await expect(Math.abs(iconOffset(button).x)).toBeLessThanOrEqual(1);
	},
};

export const Issue3482Item20SmallIconCentredInEveryState: ActionButtonStory = {
	parameters: {
		layout: "padded",
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3482-ITEM-20: the icon of a `small` button is centred in every state: disabled, in a palette `color`, in MUI's `size`s, and stretched by `fullWidth`. A small SubActionButton for comparison.",
			},
		},
	},
	render: (args) => (
		<Box
			sx={{ display: "flex", flexWrap: "wrap", gap: 2, alignItems: "center" }}
		>
			<ActionButton small icon={<SaveIcon />} onClick={args.onClick}>
				Save
			</ActionButton>
			<ActionButton small disabled icon={<CancelIcon />}>
				Discard
			</ActionButton>
			<ActionButton
				small
				color="error"
				icon={<DeleteIcon />}
				onClick={args.onClick}
			>
				Delete
			</ActionButton>
			<ActionButton
				small
				size="small"
				icon={<UndoIcon />}
				onClick={args.onClick}
			>
				Undo
			</ActionButton>
			<ActionButton
				small
				size="large"
				icon={<RedoIcon />}
				onClick={args.onClick}
			>
				Redo
			</ActionButton>
			<Box sx={{ width: 200 }}>
				<ActionButton small fullWidth icon={<AddIcon />} onClick={args.onClick}>
					Add
				</ActionButton>
			</Box>
			<SubActionButton small icon={<HomeIcon />} onClick={args.onClick}>
				Go home
			</SubActionButton>
		</Box>
	),
	play: async ({ canvas }) => {
		for (const name of [
			"Save",
			"Discard",
			"Delete",
			"Undo",
			"Redo",
			"Add",
			"Go home",
		]) {
			const offset = iconOffset(canvas.getByRole("button", { name }));
			await expect(
				Math.abs(offset.x),
				`${name}'s icon is off centre sideways`,
			).toBeLessThanOrEqual(1);
			await expect(
				Math.abs(offset.y),
				`${name}'s icon is off centre vertically`,
			).toBeLessThanOrEqual(1);
		}
	},
};

export const Issue3482Item21OutlinedAndTextVariants: ActionButtonStory = {
	parameters: {
		docs: {
			description: {
				story:
					'ISSUE-3482-ITEM-21: `variant="outlined"` and `variant="text"` have no fill of their own, as on MUI\'s Button.',
			},
		},
	},
	render: (args) => (
		<Box sx={{ display: "flex", gap: 2 }}>
			<ActionButton
				variant={"outlined"}
				fullWidth={false}
				onClick={args.onClick}
			>
				Outlined
			</ActionButton>
			<ActionButton variant={"text"} fullWidth={false} onClick={args.onClick}>
				Text
			</ActionButton>
		</Box>
	),
	play: async ({ canvas }) => {
		for (const name of ["Outlined", "Text"]) {
			await expect(
				getComputedStyle(canvas.getByRole("button", { name })).backgroundColor,
				`the ${name} button is painted like a contained one`,
			).toBe("rgba(0, 0, 0, 0)");
		}
	},
};

// the variants and states Issue3482Item21VariantsLookLikeMui compares
const LOOK_ROWS = (["outlined", "text"] as const).flatMap((variant) =>
	([undefined, "secondary"] as const).flatMap((color) =>
		[false, true].map((disabled) => ({ variant, color, disabled })),
	),
);
const lookRowName = ({
	variant,
	color,
	disabled,
}: (typeof LOOK_ROWS)[number]) =>
	[variant, color ?? "no color", disabled && "disabled"]
		.filter(Boolean)
		.join(", ");

/** The fill, text and border of a button */
const looksOf = (element: HTMLElement) => {
	const style = getComputedStyle(element);
	return {
		backgroundColor: style.backgroundColor,
		color: style.color,
		border: `${style.borderTopWidth} ${style.borderTopStyle} ${style.borderTopColor}`,
	};
};

/** The fill, text and border of a button under the pointer */
const hoverLooksOf = (element: HTMLElement) => {
	// MUI's transition would report the look it starts from
	element.style.transition = "none";
	element.classList.add(FORCED_HOVER);
	const hover = looksOf(element);
	element.classList.remove(FORCED_HOVER);
	looksOf(element); // back at rest before the transition returns
	element.style.transition = "";
	return hover;
};

export const Issue3482Item21VariantsLookLikeMui: ActionButtonStory = {
	parameters: {
		layout: "padded",
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3482-ITEM-21: an outlined or text ActionButton (left of each pair) looks like MUI's Button in that variant (right), at rest, under the pointer and disabled, without and with `color`: no fill of its own, the label in the palette color, and an outlined one's border in it.",
			},
		},
	},
	render: (args) => (
		<Box
			sx={{
				display: "grid",
				gridTemplateColumns: "repeat(2, max-content)",
				gap: 2,
			}}
		>
			{LOOK_ROWS.map((row) => (
				<Box
					key={lookRowName(row)}
					data-testid={lookRowName(row)}
					sx={{ display: "flex", gap: 1 }}
				>
					<ActionButton {...row} fullWidth={false} onClick={args.onClick}>
						ActionButton
					</ActionButton>
					<Button {...row} disableElevation onClick={args.onClick}>
						Button
					</Button>
				</Box>
			))}
		</Box>
	),
	play: async ({ canvas }) => {
		forceHoverRules();
		for (const row of LOOK_ROWS) {
			const name = lookRowName(row);
			const pair = within(canvas.getByTestId(name));
			const action = pair.getByRole("button", { name: "ActionButton" });
			const mui = pair.getByRole("button", { name: "Button" });
			await expect(looksOf(action), `${name} at rest`).toEqual(looksOf(mui));
			// a disabled button gets no pointer events, so it is never hovered
			if (!row.disabled)
				await expect(hoverLooksOf(action), `${name} under the pointer`).toEqual(
					hoverLooksOf(mui),
				);
		}
	},
};

// a theme that paints the fill of every ActionButton itself
const GREEN_ACTION_BUTTONS = createTheme({
	components: {
		CcActionButton: {
			styleOverrides: { button: { backgroundColor: "rgb(0, 128, 0)" } },
		},
	},
});

export const Issue3482Item21OwnFillStillWins: ActionButtonStory = {
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3482-ITEM-21: a `backgroundColor` set for a contained ActionButton in the theme's `CcActionButton.styleOverrides.button` (left) or in `sx` (right) still replaces its fill.",
			},
		},
	},
	render: (args) => (
		<Box sx={{ display: "flex", gap: 2 }}>
			<ThemeProvider theme={GREEN_ACTION_BUTTONS}>
				<ActionButton fullWidth={false} onClick={args.onClick}>
					Theme
				</ActionButton>
			</ThemeProvider>
			<ActionButton
				fullWidth={false}
				sx={{ backgroundColor: "rgb(0, 128, 0)" }}
				onClick={args.onClick}
			>
				Sx
			</ActionButton>
		</Box>
	),
	play: async ({ canvas }) => {
		for (const name of ["Theme", "Sx"])
			await expect(
				getComputedStyle(canvas.getByRole("button", { name })).backgroundColor,
				`the fill ${name} sets`,
			).toBe("rgb(0, 128, 0)");
	},
};

/** The glyph of a button's start icon */
const startIconOf = (button: HTMLElement) => {
	const icon = button.querySelector(".MuiButton-startIcon svg");
	if (!icon) throw new Error(`${button.textContent} has no start icon`);
	return icon;
};

export const Issue3482Item22LoadingHidesLabel: ActionButtonStory = {
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3482-ITEM-22: while `loading`, the label and the start icon are hidden under the spinner, as on MUI's Button; the spinner is named by the button.",
			},
		},
	},
	args: {
		children: "Save changes",
		icon: <SaveIcon />,
		loading: true,
		fullWidth: false,
	},
	play: async ({ canvas }) => {
		const button = canvas.getByRole("button", { name: "Save changes" });
		await expect(canvas.getByRole("progressbar")).toBeInTheDocument();
		// MUI hides label and icons under a centred spinner by making them transparent
		await expect(getComputedStyle(button).color).toBe("rgba(0, 0, 0, 0)");
		await expect(
			getComputedStyle(startIconOf(button)).color,
			"the icon's color",
		).toBe("rgba(0, 0, 0, 0)");
		await expect(canvas.getByRole("progressbar")).toHaveAccessibleName(
			"Save changes",
		);
	},
};

export const Issue3482Item22LoadingInEveryState: ActionButtonStory = {
	parameters: {
		layout: "padded",
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3482-ITEM-22: while `loading`, the label and the icon are hidden under the centred spinner with `color`, `small`, outlined, and under a theme that fills disabled ActionButtons itself; the button names the spinner. With `loadingPosition` `start` (last) the spinner takes the icon's place beside the label, which keeps the disabled `background.paper`.",
			},
		},
	},
	render: () => (
		<Box
			sx={{ display: "flex", flexWrap: "wrap", gap: 2, alignItems: "center" }}
		>
			<ActionButton
				loading
				fullWidth={false}
				color="error"
				icon={<DeleteIcon />}
			>
				Delete
			</ActionButton>
			<ActionButton loading small icon={<CancelIcon />}>
				Discard
			</ActionButton>
			<ActionButton
				loading
				variant="outlined"
				fullWidth={false}
				icon={<AddIcon />}
			>
				Add
			</ActionButton>
			<ThemeProvider theme={OWN_DISABLED_FILL}>
				<ActionButton loading fullWidth={false} icon={<UndoIcon />}>
					Undo
				</ActionButton>
			</ThemeProvider>
			<ActionButton
				loading
				loadingPosition="start"
				fullWidth={false}
				icon={<SaveIcon />}
			>
				Save
			</ActionButton>
		</Box>
	),
	play: async ({ canvas }) => {
		for (const name of ["Delete", "Discard", "Add", "Undo", "Save"]) {
			const button = canvas.getByRole("button", { name });
			await expect(
				within(button).getByRole("progressbar"),
				`${name}'s spinner`,
			).toHaveAccessibleName(name);
			if (name === "Save") continue;
			await expect(getComputedStyle(button).color, `${name}'s label`).toBe(
				"rgba(0, 0, 0, 0)",
			);
			await expect(
				getComputedStyle(startIconOf(button)).color,
				`${name}'s icon`,
			).toBe("rgba(0, 0, 0, 0)");
		}
		await expect(
			getComputedStyle(canvas.getByRole("button", { name: "Save" })).color,
			"the label beside a spinner at the start",
		).toBe(computed(palette.background.paper));
	},
};

export const SubActionButtonDefault: ActionButtonStory = {
	render: () => (
		<SubActionButton icon={<HomeIcon />} onClick={() => {}}>
			Go Home
		</SubActionButton>
	),
};

export const SubActionButtonSmall: ActionButtonStory = {
	render: () => (
		<SubActionButton icon={<HomeIcon />} small onClick={() => {}}>
			Go Home
		</SubActionButton>
	),
};

export const SubActionButtonDisabled: ActionButtonStory = {
	render: () => (
		<SubActionButton icon={<DeleteIcon />} disabled onClick={() => {}}>
			Delete
		</SubActionButton>
	),
};

/**
 * Shows the `:hover` style of `element` without a pointer: userEvent.hover is
 * synthetic and never matches `:hover`. Every `:hover` rule of the page is
 * copied right after itself, with `:hover` replaced by a class that `element`
 * then gets, so the cascade stays as it is. Returns the cleanup.
 */
const forceHover = (element: Element) => {
	const copies: [CSSStyleSheet | CSSGroupingRule, CSSRule][] = [];
	const copyHoverRules = (parent: CSSStyleSheet | CSSGroupingRule) => {
		for (let index = parent.cssRules.length - 1; index >= 0; index--) {
			const rule = parent.cssRules[index];
			if (
				rule instanceof CSSStyleRule &&
				rule.selectorText.includes(":hover")
			) {
				parent.insertRule(
					rule.cssText.replaceAll(":hover", `.${FORCED_HOVER}`),
					index + 1,
				);
				copies.push([parent, parent.cssRules[index + 1]]);
			} else if (rule instanceof CSSGroupingRule) copyHoverRules(rule);
		}
	};
	for (const sheet of Array.from(document.styleSheets)) copyHoverRules(sheet);
	element.classList.add(FORCED_HOVER);
	return () => {
		element.classList.remove(FORCED_HOVER);
		for (const [parent, copy] of copies)
			parent.deleteRule(Array.from(parent.cssRules).indexOf(copy));
	};
};

export const Issue3482Item12SmallSubActionButtonHoverContrast: ActionButtonStory =
	{
		parameters: {
			a11y: { test: "error" },
			docs: {
				description: {
					story:
						"ISSUE-3482-ITEM-12: hovering a `small` SubActionButton fills it `primary.light` and paints its icon white, 2.65:1 (WCAG 1.4.11).",
				},
			},
		},
		render: (args) => (
			<Box sx={{ display: "flex" }}>
				<SubActionButton small icon={<HomeIcon />} onClick={args.onClick}>
					Home
				</SubActionButton>
				<SubActionButton small icon={<SaveIcon />} onClick={args.onClick}>
					Save
				</SubActionButton>
			</Box>
		),
		play: async ({ canvas }) => {
			const home = canvas.getByRole("button", { name: "Home" });
			const icon = home.querySelector("svg");
			if (!icon) throw new Error("the button has no icon");
			const unhover = forceHover(home);
			try {
				// the fill and the background colour fade in
				await Promise.all(
					home
						.getAnimations({ subtree: true })
						.map((animation) => animation.finished),
				);
				const background = getComputedStyle(home).backgroundColor;
				await expect(background, "the hover fills the cell primary.light").toBe(
					"rgb(66, 165, 245)",
				);
				await expect(
					getContrastRatio(
						overPaper(getComputedStyle(icon).fill, background),
						background,
					),
					"the hovered icon is too faint on the hover fill",
				).toBeGreaterThanOrEqual(3);
			} finally {
				unhover();
			}
		},
	};

export const Issue3482Item23SubActionButtonColor: ActionButtonStory = {
	parameters: {
		docs: {
			description: {
				story:
					'ISSUE-3482-ITEM-23: `color="error"` changes nothing, and an icon\'s own color is repainted primary.',
			},
		},
	},
	render: (args) => (
		<Box sx={{ width: 300 }}>
			<SubActionButton
				color={"error"}
				icon={<DeleteIcon />}
				onClick={args.onClick}
			>
				Delete
			</SubActionButton>
			<SubActionButton
				icon={<DeleteIcon color={"error"} />}
				onClick={args.onClick}
			>
				Remove
			</SubActionButton>
		</Box>
	),
	play: async ({ canvas }) => {
		const error = hexToRgb(palette.error.main);
		const remove = canvas.getByRole("button", { name: "Remove" });
		const icon = remove.querySelector("svg");
		if (!icon) throw new Error("the button has no icon");
		await expect(
			getComputedStyle(icon).fill,
			"the icon's own color is repainted",
		).toBe(error);
		const del = canvas.getByRole("button", { name: "Delete" });
		await expect(
			getComputedStyle(del).color,
			'color="error" does not reach the label',
		).toBe(error);
	},
};

// an app theme that gives every SubActionButton a color
const SECONDARY_SUB_ACTION_BUTTONS = createTheme({
	components: { CcSubActionButton: { defaultProps: { color: "secondary" } } },
});

export const Issue3482Item23SubActionButtonColorStates: ActionButtonStory = {
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3482-ITEM-23: without `color` the label is `text.primary` and the icon `primary.main`; a disabled button is `text.disabled` with or without `color`; the hover of a `small` button fills the cell with the light shade of its color; the theme's `CcSubActionButton.defaultProps.color` colors every SubActionButton.",
			},
		},
	},
	render: (args) => (
		// the test browser's pointer rests on the page's top-left corner, where it
		// hovers the first button shortly after the render and turns its label
		// primary: the padding keeps the buttons off that corner
		<Box sx={{ width: 300, p: 1 }}>
			<SubActionButton icon={<HomeIcon />} onClick={args.onClick}>
				Home
			</SubActionButton>
			<SubActionButton
				color={"error"}
				disabled
				icon={<DeleteIcon />}
				onClick={args.onClick}
			>
				Retire
			</SubActionButton>
			<SubActionButton
				small
				color={"error"}
				icon={<DeleteIcon />}
				onClick={args.onClick}
			>
				Delete
			</SubActionButton>
			<ThemeProvider theme={SECONDARY_SUB_ACTION_BUTTONS}>
				<SubActionButton icon={<SaveIcon />} onClick={args.onClick}>
					Save
				</SubActionButton>
			</ThemeProvider>
		</Box>
	),
	play: async ({ canvas }) => {
		const colors = (name: string) => {
			const button = canvas.getByRole("button", { name });
			const icon = button.querySelector("svg");
			if (!icon) throw new Error(`${name} has no icon`);
			return {
				label: getComputedStyle(button).color,
				icon: getComputedStyle(icon).fill,
			};
		};
		await expect(colors("Home"), "the colors without color").toEqual({
			label: computed(palette.text.primary),
			icon: computed(palette.primary.main),
		});
		await expect(colors("Retire"), "the colors while disabled").toEqual({
			label: computed(palette.text.disabled),
			icon: computed(palette.text.disabled),
		});
		const secondary = computed(palette.secondary.main);
		await expect(colors("Save"), "the theme's default color").toEqual({
			label: secondary,
			icon: secondary,
		});
		const del = canvas.getByRole("button", { name: "Delete" });
		const unhover = forceHover(del);
		try {
			await Promise.all(
				del
					.getAnimations({ subtree: true })
					.map((animation) => animation.finished),
			);
			const background = getComputedStyle(del).backgroundColor;
			await expect(background, "the hover fill of a small button").toBe(
				computed(palette.error.light),
			);
			await expect(
				colors("Delete").icon,
				"the icon on the hover fill of a small button",
			).toBe(computed(palette.getContrastText(palette.error.light)));
		} finally {
			unhover();
		}
	},
};

export const FormButtonsSaveCancelDelete: ActionButtonStory = {
	render: () => (
		<FormButtons>
			<Button variant="contained" startIcon={<SaveIcon />} onClick={() => {}}>
				Save
			</Button>
			<Button variant="outlined" startIcon={<CancelIcon />} onClick={() => {}}>
				Cancel
			</Button>
			<Button
				variant="outlined"
				color="error"
				startIcon={<DeleteIcon />}
				onClick={() => {}}
			>
				Delete
			</Button>
		</FormButtons>
	),
};

export const FormButtonsSaveCancel: ActionButtonStory = {
	render: () => (
		<FormButtons>
			<Button variant="contained" startIcon={<SaveIcon />} onClick={() => {}}>
				Save
			</Button>
			<Button variant="outlined" startIcon={<CancelIcon />} onClick={() => {}}>
				Cancel
			</Button>
		</FormButtons>
	),
};

export const FormButtonsEmpty: ActionButtonStory = {
	render: () => (
		<FormButtons>
			{null}
			{false}
		</FormButtons>
	),
};

export const IconButtonWithTextStory: ActionButtonStory = {
	render: () => (
		<IconButtonWithText icon={<HomeIcon />} text="Home" onClick={() => {}} />
	),
};

export const TextFieldWithHelpBasic: ActionButtonStory = {
	render: () => <TextFieldWithHelp label="Name" placeholder="Enter name" />,
};

export const TextFieldWithHelpWithInfo: ActionButtonStory = {
	render: () => (
		<TextFieldWithHelp
			label="Email"
			placeholder="user@example.com"
			openInfo={() => alert("This is the email field")}
		/>
	),
};

export const TextFieldWithHelpError: ActionButtonStory = {
	render: () => (
		<TextFieldWithHelp
			label="Username"
			value="bad value"
			error
			helperText="Username already taken"
		/>
	),
};

export const TextFieldWithHelpDisabled: ActionButtonStory = {
	render: () => (
		<TextFieldWithHelp label="Read Only" value="fixed value" disabled />
	),
};

export const NumberFormatterBasic: ActionButtonStory = {
	render: () => <NumberFormatter value={1234567.89} />,
};

export const NumberFormatterNull: ActionButtonStory = {
	render: () => <NumberFormatter value={null} />,
};

export const NumberFormatterCurrency: ActionButtonStory = {
	render: () => (
		<NumberFormatter
			value={9999.5}
			options={{ style: "currency", currency: "USD" }}
		/>
	),
};

/**
 * A currency that is not three letters (`"EURO"`) is printed as if it were a
 * code, a missing one (`""`) leaves the currency out. Both are reported once,
 * unless `disableErrorReporting` is set (the third).
 */
export const NumberFormatterInvalidCurrency: ActionButtonStory = {
	render: () => (
		<ul>
			<li>
				<NumberFormatter
					value={9999.5}
					options={{ style: "currency", currency: "EURO" }}
				/>
			</li>
			<li>
				<NumberFormatter
					value={9999.5}
					options={{ style: "currency", currency: "" }}
				/>
			</li>
			<li>
				<NumberFormatter
					value={9999.5}
					options={{ style: "currency", currency: "" }}
					disableErrorReporting
				/>
			</li>
		</ul>
	),
	parameters: {
		a11y: { test: "error" },
	},
	play: async ({ canvasElement }) => {
		const items = canvasElement.querySelectorAll("li");
		// "EURO 9,999.50" in en, "9.999,50 EURO" in de
		await expect(items[0]).toHaveTextContent(
			/^(EURO\s9[.,]?999[.,]50|9[.,]?999[.,]50\sEURO)$/,
		);
		await expect(items[1]).toHaveTextContent(/^9[.,]?999[.,]50$/);
		await expect(items[2]).toHaveTextContent(/^9[.,]?999[.,]50$/);
	},
};

export const NumberFormatterPercent: ActionButtonStory = {
	render: () => <NumberFormatter value={0.75} options={{ style: "percent" }} />,
};

export const CenteredTypographyStory: ActionButtonStory = {
	render: () => (
		<div style={{ width: 400, height: 200, border: "1px dashed #ccc" }}>
			<CenteredTypography variant="h5">Centered Text</CenteredTypography>
		</div>
	),
};

const centre = (rect: DOMRect) => ({
	x: (rect.left + rect.right) / 2,
	y: (rect.top + rect.bottom) / 2,
});

// the box the glyphs of an element's text take
const textRect = (el: Element) => {
	const range = document.createRange();
	range.selectNodeContents(el);
	return range.getBoundingClientRect();
};

export const CenteredHorizontally: ActionButtonStory = {
	parameters: {
		docs: {
			description: {
				story:
					"The parent has a definite height; the text is centred horizontally and stays inside the parent.",
			},
		},
	},
	render: () => (
		<Box data-testid={"box"} sx={{ width: 400, height: 200 }}>
			<CenteredTypography variant={"h5"}>Nothing found</CenteredTypography>
		</Box>
	),
	play: async ({ canvas }) => {
		const box = canvas.getByTestId("box").getBoundingClientRect();
		const text = textRect(canvas.getByText("Nothing found"));
		await expect(Math.abs(centre(text).x - centre(box).x)).toBeLessThanOrEqual(
			1,
		);
		await expect(text.top).toBeGreaterThanOrEqual(box.top);
		await expect(text.bottom).toBeLessThanOrEqual(box.bottom);
	},
};

export const Issue3482Item25CentresText: ActionButtonStory = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3482-ITEM-25: a fixed 70px box is centred, not the text, so a one-line h5 sits 19px above the centre of its parent.",
			},
		},
	},
	render: () => (
		<Box data-testid={"box"} sx={{ width: 400, height: 200 }}>
			<CenteredTypography variant={"h5"}>Nothing found</CenteredTypography>
		</Box>
	),
	play: async ({ canvas }) => {
		const box = canvas.getByTestId("box").getBoundingClientRect();
		const text = textRect(canvas.getByText("Nothing found"));
		await expect(Math.abs(centre(text).y - centre(box).y)).toBeLessThanOrEqual(
			2,
		);
	},
};

export const Issue3482Item25TakesSpaceInAutoHeightParent: ActionButtonStory = {
	parameters: {
		layout: "padded",
		docs: {
			description: {
				story:
					"ISSUE-3482-ITEM-25: in a parent without a height the component is 0px tall, and its text is painted over the content above it.",
			},
		},
	},
	render: () => (
		<div>
			<p data-testid={"above"} style={{ margin: 0 }}>
				Above
			</p>
			<CenteredTypography>Nothing found</CenteredTypography>
			<p data-testid={"below"} style={{ margin: 0 }}>
				Below
			</p>
		</div>
	),
	play: async ({ canvas }) => {
		const above = canvas.getByTestId("above").getBoundingClientRect();
		const below = canvas.getByTestId("below").getBoundingClientRect();
		const text = textRect(canvas.getByText("Nothing found"));
		await expect(text.top).toBeGreaterThanOrEqual(above.bottom);
		await expect(text.bottom).toBeLessThanOrEqual(below.top);
	},
};

export const Issue3482Item25CentresTallText: ActionButtonStory = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3482-ITEM-25: text of several lines, taller than 70px, is centred in its parent as one line is.",
			},
		},
	},
	render: () => (
		<Box data-testid={"box"} sx={{ width: 300, height: 400 }}>
			<CenteredTypography variant={"h3"} component={"p"}>
				The page you are looking for is no longer here
			</CenteredTypography>
		</Box>
	),
	play: async ({ canvas }) => {
		const box = canvas.getByTestId("box").getBoundingClientRect();
		const text = textRect(canvas.getByText(/no longer here/));
		await expect(text.height).toBeGreaterThan(70);
		await expect(Math.abs(centre(text).y - centre(box).y)).toBeLessThanOrEqual(
			2,
		);
	},
};

export const Issue3482Item25GrowsPastAShortParent: ActionButtonStory = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3482-ITEM-25: text taller than its parent makes the component taller; it starts at the parent's top, so a scrolling parent shows all of it.",
			},
		},
	},
	render: () => (
		<Box
			data-testid={"box"}
			sx={{ width: 300, height: 100, overflow: "auto" }}
			tabIndex={0}
			aria-label={"Message"}
			role={"region"}
		>
			<CenteredTypography variant={"h4"} component={"p"}>
				The page you are looking for is no longer here
			</CenteredTypography>
		</Box>
	),
	play: async ({ canvas }) => {
		const box = canvas.getByTestId("box");
		const text = textRect(canvas.getByText(/no longer here/));
		await expect(text.height).toBeGreaterThan(100);
		await expect(text.top).toBeGreaterThanOrEqual(
			box.getBoundingClientRect().top,
		);
		await expect(
			box.firstElementChild!.getBoundingClientRect().height,
		).toBeGreaterThanOrEqual(text.height);
	},
};

// an enabled box's border reaches WCAG 1.4.11's 3:1 against the box
const expectBoxBoundaryContrast: ActionButtonStory["play"] = async ({
	canvas,
}) => {
	const root = canvas.getByRole("checkbox").parentElement!;
	const { borderTopColor, backgroundColor } = getComputedStyle(
		root.querySelector(":scope > svg")!,
	);
	const [r, g, b, a = 1] = decomposeColor(borderTopColor).values;
	const background = decomposeColor(backgroundColor).values;
	const over = (channel: number, i: number) =>
		Math.round(channel * a + background[i] * (1 - a));
	const border = `rgb(${over(r, 0)}, ${over(g, 1)}, ${over(b, 2)})`;
	await expect(
		getContrastRatio(border, backgroundColor),
	).toBeGreaterThanOrEqual(3);
};

export const CheckboxUnchecked: ActionButtonStory = {
	render: () => <Checkbox />,
	play: expectBoxBoundaryContrast,
};

export const CheckboxChecked: ActionButtonStory = {
	render: () => <Checkbox checked />,
	play: expectBoxBoundaryContrast,
};

export const CheckboxIndeterminate: ActionButtonStory = {
	render: () => <Checkbox indeterminate />,
	play: expectBoxBoundaryContrast,
};

export const Issue3482Item2IndeterminateCheckboxIsMixed: ActionButtonStory = {
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					'ISSUE-3482-ITEM-2: an indeterminate Checkbox is announced as "not checked": only `aria-checked="mixed"` is set, which browsers ignore on a native checkbox (axe `aria-conditional-attr`).',
			},
		},
	},
	render: () => (
		<Checkbox
			indeterminate
			slotProps={{ input: { "aria-label": "Select all rows" } }}
		/>
	),
};

// the icon next to a checkbox's input, which the box is drawn on
const checkboxIcon = (input: HTMLElement) => {
	const icon = input.parentElement?.querySelector(":scope > svg");
	if (!icon) throw new Error("the checkbox has no icon next to its input");
	return icon;
};

export const Issue3482Item18IndeterminateCheckboxDrawsADash: ActionButtonStory =
	{
		parameters: {
			a11y: { test: "error" },
			docs: {
				description: {
					story:
						"ISSUE-3482-ITEM-18: an indeterminate Checkbox draws a dash in the tick's stroke, centred in the same box as the tick, instead of MUI's filled icon with its own frame.",
				},
			},
		},
		render: () => (
			<>
				<Checkbox
					checked
					readOnly
					slotProps={{ input: { "aria-label": "All rows" } }}
				/>
				<Checkbox
					indeterminate
					slotProps={{ input: { "aria-label": "Some rows" } }}
				/>
			</>
		),
		play: async ({ canvas }) => {
			const tickBox = checkboxIcon(
				canvas.getByRole("checkbox", { name: "All rows" }),
			);
			const dashBox = checkboxIcon(
				canvas.getByRole("checkbox", { name: "Some rows" }),
			);
			const boxLook = (box: Element) => {
				const { width, height } = box.getBoundingClientRect();
				const style = getComputedStyle(box);
				return {
					width,
					height,
					border: style.borderTopColor,
					background: style.backgroundColor,
					color: style.color,
				};
			};
			await expect(boxLook(dashBox)).toEqual(boxLook(tickBox));

			const shapes = dashBox.querySelectorAll(
				"path, polyline, polygon, line, rect, circle, ellipse",
			);
			await expect(shapes).toHaveLength(1);
			const [dash] = shapes;
			const tick = tickBox.querySelector("polyline")!;
			const strokeLook = (shape: Element) => {
				const style = getComputedStyle(shape);
				return {
					fill: style.fill,
					stroke: style.stroke,
					width: style.strokeWidth,
				};
			};
			await expect(strokeLook(dash)).toEqual(strokeLook(tick));

			// a horizontal dash in the middle of the box
			const box = dashBox.getBoundingClientRect();
			const line = dash.getBoundingClientRect();
			await expect(line.width).toBeGreaterThan(box.width / 3);
			await expect(line.height).toBeLessThan(line.width / 3);
			await expect(line.left + line.width / 2).toBeCloseTo(
				box.left + box.width / 2,
				0,
			);
			await expect(line.top + line.height / 2).toBeCloseTo(
				box.top + box.height / 2,
				0,
			);
		},
	};

export const CheckboxDisabled: ActionButtonStory = {
	render: () => <Checkbox disabled />,
};

export const CheckboxCheckedDisabled: ActionButtonStory = {
	render: () => <Checkbox checked disabled />,
};

export const CheckboxControlled: ActionButtonStory = {
	render: () => {
		const [checked, setChecked] = useState(false);
		return (
			<Checkbox
				checked={checked}
				onChange={(e) => setChecked(e.target.checked)}
			/>
		);
	},
};

export const FieldStateNormal: ActionButtonStory = {
	render: () => <TextFieldCC label="Normal field" />,
};

export const FieldStateWarning: ActionButtonStory = {
	render: () => <TextFieldCC label="Warning field" warning />,
};

export const FieldStateWithError: ActionButtonStory = {
	render: () => (
		<TextFieldCC
			label="Error overrides warning"
			warning
			error
			helperText="Error message"
		/>
	),
};
