import React, { useCallback, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
	Box,
	Button,
	createTheme,
	Stack,
	TextField,
	ThemeProvider,
	Typography,
} from "@mui/material";
import { ExpandMore, KeyboardArrowDown } from "@mui/icons-material";
// eslint-disable-next-line import/no-unresolved
import { expect, fn, waitFor } from "storybook/test";
import InfoBox, { InfoBoxProps } from "./index";
import {
	edgesPast,
	pageScrollsSideways,
} from "../../stories/test-utils/hiddenTextLayout";

const meta: Meta<typeof InfoBox> = {
	title: "Standalone/InfoBox",
	component: InfoBox,
	parameters: { layout: "centered", a11y: { test: "error" } },
	args: {
		heading: "InfoBox heading",
		message: "This is the detail message shown when expanded.",
		defaultExpanded: false,
	},
	argTypes: {
		// the Controlled story keeps it in its state; setting it on a box
		// without it switches the box to controlled, which MUI reports as an
		// error
		expanded: { control: false },
		// a React node; the control edits it as text
		heading: { control: "text" },
		status: {
			control: "select",
			options: ["info", "warning", "success", "error"],
		},
		headingVariant: {
			control: "select",
			options: [
				"caption",
				"body1",
				"body2",
				"subtitle1",
				"subtitle2",
				"h6",
				"inherit",
			],
		},
		headingComponent: {
			control: "select",
			options: ["h2", "h3", "h4", "h5", "h6", "div"],
		},
		// a React node: the default chevron, another icon, or none
		expandIcon: {
			control: "radio",
			options: ["ExpandMore", "KeyboardArrowDown", "none"],
			mapping: {
				ExpandMore: <ExpandMore />,
				KeyboardArrowDown: <KeyboardArrowDown />,
				none: null,
			},
		},
	},
};
export default meta;

type Story = StoryObj<typeof InfoBox>;

const MOBILE = { viewport: { value: "mobile1", isRotated: false } };

const WHITE = "rgb(255, 255, 255)";

const elementOf = (el: Element | null): HTMLElement => {
	if (!(el instanceof HTMLElement)) throw new Error("element missing");
	return el;
};

/** the rect of the text itself, not of its (possibly wider or narrower) box */
const textRectOf = (el: Element) => {
	const range = document.createRange();
	range.selectNodeContents(el);
	return range.getBoundingClientRect();
};

/** waits until no CSS transition runs in or below el (the header's colors, the Collapse) */
const transitionsDone = (el: Element) =>
	waitFor(() =>
		expect(
			el
				.getAnimations({ subtree: true })
				.map((a) => (a instanceof CSSTransition ? a.transitionProperty : a.id)),
		).toEqual([]),
	);

export const Info: Story = {
	args: {
		status: "info",
		heading: "Did you know?",
		message: "This panel shows general informational content.",
		defaultExpanded: true,
	},
};

export const Warning: Story = {
	parameters: {
		a11y: {
			config: {
				rules: [
					// the white heading on MUI's default warning orange is 3.11:1, below
					// 4.5:1; drop this once the header's text reaches 4.5:1 there
					{ id: "color-contrast", enabled: false },
				],
			},
		},
	},
	args: {
		status: "warning",
		heading: "Please review",
		message: "Some values may be incorrect. Double-check before saving.",
		defaultExpanded: true,
	},
};

export const Success: Story = {
	args: {
		status: "success",
		heading: "Operation complete",
		message: "Your data has been saved successfully.",
		defaultExpanded: true,
	},
};

export const ErrorStatus: Story = {
	args: {
		status: "error",
		heading: "An error occurred",
		message: "Could not connect to the server. Please try again later.",
		defaultExpanded: true,
	},
};

export const Collapsed: Story = {
	args: {
		status: "info",
		heading: "Click to expand",
		message: "This message is only visible when expanded.",
		defaultExpanded: false,
	},
	play: async ({ canvas, userEvent }) => {
		// Message should not be visible when collapsed
		const heading = canvas.getByText("Click to expand");
		await expect(
			canvas.queryByText("This message is only visible when expanded."),
		).not.toBeVisible();
		// Click heading to expand
		await userEvent.click(heading);
		await expect(
			canvas.getByText("This message is only visible when expanded."),
		).toBeVisible();
	},
};

export const AlwaysExpanded: Story = {
	args: {
		status: "success",
		heading: "Always visible",
		message: "This panel cannot be collapsed by the user.",
		defaultExpanded: true,
		alwaysExpanded: true,
	},
};

export const CustomHeadingVariant: Story = {
	args: {
		status: "info",
		heading: "Large heading",
		message: "Heading uses h6 typography variant.",
		defaultExpanded: true,
		headingVariant: "h6",
	},
};

/**
 * `expanded` controls the box; the story keeps the state. A click on the
 * header calls `onChange` with the requested state, which the story passes
 * back into `expanded`. The buttons below set `expanded` from outside, which
 * does not call `onChange`.
 */
export const Controlled: Story = {
	args: {
		status: "info",
		heading: "Opened and closed from outside",
		message: "This box shows what its expanded prop says.",
		onChange: fn(),
	},
	parameters: { a11y: { test: "error" } },
	render: function ControlledInfoBox(args) {
		const { onChange } = args;
		const [expanded, setExpanded] = useState(false);
		const handleChange = useCallback(
			(event: React.SyntheticEvent, next: boolean) => {
				onChange?.(event, next);
				setExpanded(next);
			},
			[onChange],
		);
		const open = useCallback(() => setExpanded(true), []);
		const close = useCallback(() => setExpanded(false), []);
		return (
			<Stack spacing={1}>
				<InfoBox {...args} expanded={expanded} onChange={handleChange} />
				<Stack direction="row" spacing={1}>
					<Button variant="outlined" onClick={open}>
						Open
					</Button>
					<Button variant="outlined" onClick={close}>
						Close
					</Button>
				</Stack>
			</Stack>
		);
	},
	play: async ({ args, canvas, userEvent }) => {
		const header = canvas.getByRole("button", {
			name: "Opened and closed from outside",
		});
		const message = canvas.getByText(
			"This box shows what its expanded prop says.",
		);
		await expect(header).toHaveAttribute("aria-expanded", "false");
		await expect(message).not.toBeVisible();
		await userEvent.click(header);
		await expect(args.onChange).toHaveBeenLastCalledWith(
			expect.anything(),
			true,
		);
		await expect(header).toHaveAttribute("aria-expanded", "true");
		await waitFor(() => expect(message).toBeVisible());
		await userEvent.click(canvas.getByRole("button", { name: "Close" }));
		await expect(header).toHaveAttribute("aria-expanded", "false");
		await waitFor(() => expect(message).not.toBeVisible());
		await userEvent.click(canvas.getByRole("button", { name: "Open" }));
		await expect(header).toHaveAttribute("aria-expanded", "true");
		await waitFor(() => expect(message).toBeVisible());
		await expect(args.onChange).toHaveBeenCalledTimes(1);
	},
};

const BetweenSiblingsDemo = ({ expanded }: { expanded: boolean }) => (
	<div style={{ width: 600 }}>
		<div>Above</div>
		<InfoBox
			heading={"Heading"}
			message={"Message"}
			defaultExpanded={expanded}
		/>
		<div>Below</div>
	</div>
);

export const Issue3464Item3HeaderAndMarginsStayWhenExpanded: StoryObj<
	typeof BetweenSiblingsDemo
> = {
	render: () => <BetweenSiblingsDemo expanded={false} />,
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3464-ITEM-3: opening the box grows the 48px header to 60px and gives the box 16px margins above and below, so it and the content below it jump.",
			},
		},
	},
	play: async ({ canvasElement, canvas }) => {
		const btn = canvas.getByRole("button", { name: /Heading/ });
		const root = elementOf(canvasElement.querySelector(".MuiAccordion-root"));
		const margins = () => {
			const cs = getComputedStyle(root);
			return [cs.marginTop, cs.marginBottom];
		};
		await expect(btn.getBoundingClientRect().height).toBe(48);
		await expect(margins()).toEqual(["0px", "0px"]);
		// a click without moving focus, so no focus styling is involved
		btn.click();
		await waitFor(() =>
			expect(canvasElement.querySelector(".MuiCollapse-root")).toHaveClass(
				"MuiCollapse-entered",
			),
		);
		await transitionsDone(root);
		await expect(btn.getBoundingClientRect().height).toBe(48);
		await expect(margins()).toEqual(["0px", "0px"]);
	},
};

export const Issue3464Item3CornersRoundedBetweenSiblings: StoryObj<
	typeof BetweenSiblingsDemo
> = {
	render: () => <BetweenSiblingsDemo expanded />,
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3464-ITEM-3: the root of a box between two other `div`s has no rounded corners, so its colored header has square top corners. MUI rounds the top of only the first `div` among siblings and the bottom of only the last.",
			},
		},
	},
	play: async ({ canvasElement }) => {
		const cs = getComputedStyle(
			elementOf(canvasElement.querySelector(".MuiAccordion-root")),
		);
		await expect([
			cs.borderTopLeftRadius,
			cs.borderTopRightRadius,
			cs.borderBottomRightRadius,
			cs.borderBottomLeftRadius,
		]).toEqual(["4px", "4px", "4px", "4px"]);
	},
};

export const Issue3464Item3StackedBoxesRoundedWithoutMargins: Story = {
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3464-ITEM-3: three InfoBoxes stacked directly, the middle one open. MUI styles accordions as a group: it rounds only the top of the first and the bottom of the last, and gives an open one a 16px margin. Every InfoBox is rounded on all four corners and has no margin of its own.",
			},
		},
	},
	render: () => (
		<div style={{ width: 600 }}>
			<InfoBox heading={"First"} message={"Message"} />
			<InfoBox heading={"Second"} message={"Message"} defaultExpanded />
			<InfoBox heading={"Third"} message={"Message"} />
		</div>
	),
	play: async ({ canvasElement }) => {
		const roots = canvasElement.querySelectorAll(".MuiAccordion-root");
		await expect(roots).toHaveLength(3);
		for (const root of roots) {
			const cs = getComputedStyle(root);
			await expect([
				cs.borderTopLeftRadius,
				cs.borderTopRightRadius,
				cs.borderBottomRightRadius,
				cs.borderBottomLeftRadius,
				cs.marginTop,
				cs.marginBottom,
			]).toEqual(["4px", "4px", "4px", "4px", "0px", "0px"]);
		}
	},
};

export const Issue3464Item6FocusKeepsStatusColorAndShowsRing: Story = {
	parameters: {
		a11y: {
			test: "error",
			options: { runOnly: { type: "rule", values: ["color-contrast"] } },
		},
		docs: {
			description: {
				story:
					"ISSUE-3464-ITEM-6: keyboard focus replaces the red header with light grey (white text at 1.3:1, axe `color-contrast`), and there is no focus outline. Expected: the focused header keeps its status color and shows a ring inside its edges.",
			},
		},
	},
	decorators: [
		(Story) => (
			<div style={{ width: 600 }}>
				<Story />
			</div>
		),
	],
	args: {
		status: "error",
		heading: "Upload failed",
		message: "The file is too large.",
		defaultExpanded: false,
	},
	play: async ({ canvas, userEvent }) => {
		const btn = canvas.getByRole("button", { name: /Upload failed/ });
		await userEvent.tab();
		await expect(btn).toHaveFocus();
		await expect(btn).toHaveClass("Mui-focusVisible");
		await transitionsDone(btn);
		const cs = getComputedStyle(btn);
		await expect(cs.backgroundColor).toBe("rgb(211, 47, 47)");
		await expect(cs.color).toBe(WHITE);
		// a ring inside the header: the root's overflow: hidden clips one outside it
		const insetRing =
			(cs.outlineStyle !== "none" && parseFloat(cs.outlineOffset) < 0) ||
			cs.boxShadow.includes("inset");
		await expect(insetRing).toBe(true);
	},
};

export const Issue3464Item7HeaderStatusIsVisuallyHidden: Story = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3464-ITEM-7: the header and the heading read the status before the heading text, and the prefix is visually hidden, so it takes no room in the header.",
			},
		},
	},
	args: {
		status: "error",
		heading: "Upload finished",
		message: "The file is too large.",
		defaultExpanded: false,
	},
	play: async ({ canvas }) => {
		const header = canvas.getByRole("button", {
			name: "Error: Upload finished",
		});
		await expect(header).toHaveAccessibleName("Error: Upload finished");
		await expect(
			canvas.getByRole("heading", { name: "Error: Upload finished" }),
		).toBeInTheDocument();
		// the prefix is in the DOM but clipped to 1x1, as MUI's visuallyHidden
		const prefix = canvas.getByText("Error:");
		const cs = getComputedStyle(prefix);
		await expect([cs.clipPath, cs.width, cs.height, cs.position]).toEqual([
			"inset(50%)",
			"1px",
			"1px",
			"absolute",
		]);
	},
};

const LONG_URL =
	"https://example.com/download/staff_import.de.xlsx?version=2026-10-17&token=0123456789abcdef";

export const Issue3464Item8LongWordWrapsOnPhone: Story = {
	globals: MOBILE,
	parameters: {
		layout: "fullscreen",
		docs: {
			description: {
				story:
					"ISSUE-3464-ITEM-8: at 320px a long word or URL in the heading or the message is cut off at the box's edge instead of wrapping; the rest cannot be read or scrolled to.",
			},
		},
	},
	decorators: [
		(Story) => (
			<div style={{ padding: "0 16px" }}>
				<Story />
			</div>
		),
	],
	args: {
		heading: "Medizinproduktebetreiberverordnungskonformitätsbescheinigung",
		message: "Template: " + LONG_URL,
		defaultExpanded: true,
	},
	play: async ({ canvasElement }) => {
		const root = elementOf(
			canvasElement.querySelector(".MuiAccordion-root"),
		).getBoundingClientRect();
		await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(320);
		const message = textRectOf(
			elementOf(canvasElement.querySelector("[class*=CcInfoBox-detailsText]")),
		);
		await expect(message.right).toBeLessThanOrEqual(root.right);
		const heading = textRectOf(
			elementOf(canvasElement.querySelector("[class*=CcInfoBox-heading]")),
		);
		await expect(heading.right).toBeLessThanOrEqual(root.right);
	},
};

export const Issue3464Item8LongWordWrapsInFlexRow: Story = {
	globals: MOBILE,
	parameters: {
		layout: "fullscreen",
		docs: {
			description: {
				story:
					"ISSUE-3464-ITEM-8: at 320px, in a flex row whose item keeps the default `min-width: auto`, a long word or URL in the heading and the message still wraps inside the box: the box does not widen the row or the page.",
			},
		},
	},
	decorators: [
		(Story) => (
			<div style={{ display: "flex", padding: "0 16px" }}>
				<div>
					<Story />
				</div>
			</div>
		),
	],
	args: {
		heading: "Medizinproduktebetreiberverordnungskonformitätsbescheinigung",
		message: "Template: " + LONG_URL,
		defaultExpanded: true,
	},
	play: async ({ canvasElement }) => {
		const root = elementOf(
			canvasElement.querySelector(".MuiAccordion-root"),
		).getBoundingClientRect();
		// the box stays inside the row's 16px gutter
		await expect(root.right).toBeLessThanOrEqual(
			document.documentElement.clientWidth - 16,
		);
		await expect(pageScrollsSideways()).toBe(false);
		const message = textRectOf(
			elementOf(canvasElement.querySelector("[class*=CcInfoBox-detailsText]")),
		);
		await expect(message.right).toBeLessThanOrEqual(root.right);
		const heading = textRectOf(
			elementOf(canvasElement.querySelector("[class*=CcInfoBox-heading]")),
		);
		await expect(heading.right).toBeLessThanOrEqual(root.right);
	},
};

export const Issue3464Item8HeadingThatCannotWrapKeepsItsStart: Story = {
	globals: MOBILE,
	parameters: {
		layout: "fullscreen",
		docs: {
			description: {
				story:
					"ISSUE-3464-ITEM-8: at 320px a heading whose content cannot wrap (here a `white-space: nowrap` span) starts next to the icon column and runs past the end of the header only. The header button centers content wider than itself, so such a heading used to stick out on both sides, its start cut off and under the icon column.",
			},
		},
	},
	decorators: [
		(Story) => (
			<div style={{ padding: "0 16px" }}>
				<Story />
			</div>
		),
	],
	args: {
		heading: (
			<span style={{ whiteSpace: "nowrap" }}>
				Medizinproduktebetreiberverordnungskonformitätsbescheinigung
			</span>
		),
		message: "Message",
	},
	play: async ({ canvas, canvasElement }) => {
		const header = canvas.getByRole("button").getBoundingClientRect();
		const icon = elementOf(
			canvasElement.querySelector("[class*=CcInfoBox-iconButton]"),
		).getBoundingClientRect();
		const heading = textRectOf(
			elementOf(canvasElement.querySelector("[class*=CcInfoBox-heading]")),
		);
		await expect(heading.left).toBeGreaterThanOrEqual(icon.right);
		// the header content (summaryRoot slot) stays inside the header
		const content = elementOf(
			canvasElement.querySelector("[class*=CcInfoBox-summaryRoot]"),
		).getBoundingClientRect();
		await expect(content.right).toBeLessThanOrEqual(header.right);
	},
};

const STATUSES: InfoBoxProps["status"][] = [
	undefined,
	"info",
	"warning",
	"success",
	"error",
];

const darkTheme = createTheme({ palette: { mode: "dark" } });

const ringTheme = createTheme({ focusVisible: true });

const FocusColumn = ({ label }: { label: string }) => (
	<div style={{ width: 300 }}>
		{STATUSES.map((status, index) => (
			<InfoBox
				key={String(status)}
				status={status}
				heading={`${label} ${String(status)}`}
				message={"Message"}
				defaultExpanded={index % 2 === 1}
			/>
		))}
	</div>
);

export const Issue3464Item6FocusRingInEveryStatusAndTheme: Story = {
	parameters: {
		a11y: {
			test: "error",
			config: {
				rules: [
					// white on MUI's default warning orange (light) and error red (dark)
					// is below 4.5:1 whether focused or not; the focused header's
					// contrast is checked by Issue3464Item6FocusKeepsStatusColorAndShowsRing
					{ id: "color-contrast", enabled: false },
				],
			},
		},
		docs: {
			description: {
				story:
					"ISSUE-3464-ITEM-6: every status, open and collapsed, in light mode, in dark mode and with MUI's `focusVisible` theme option. A keyboard-focused header keeps its colors and shows a 2px ring in its text color inside its edges, where the box cannot clip it.",
			},
		},
	},
	render: () => (
		<div style={{ display: "flex", gap: 16 }}>
			<FocusColumn label={"Light"} />
			<ThemeProvider theme={darkTheme}>
				<div
					style={{
						color: darkTheme.palette.text.primary,
						background: darkTheme.palette.background.default,
					}}
				>
					<FocusColumn label={"Dark"} />
				</div>
			</ThemeProvider>
			<ThemeProvider theme={ringTheme}>
				<FocusColumn label={"Theme ring"} />
			</ThemeProvider>
		</div>
	),
	play: async ({ canvas, userEvent }) => {
		const headers = canvas.getAllByRole("button");
		await expect(headers).toHaveLength(3 * STATUSES.length);
		for (const btn of headers) {
			const before = getComputedStyle(btn);
			const background = before.backgroundColor;
			const color = before.color;
			await expect(before.outlineStyle).toBe("none");
			await userEvent.tab();
			await expect(btn).toHaveFocus();
			await expect(btn).toHaveClass("Mui-focusVisible");
			await transitionsDone(btn);
			const cs = getComputedStyle(btn);
			await expect([cs.backgroundColor, cs.color]).toEqual([background, color]);
			// a ring in the text color, which contrasts with the header like the
			// heading does; forced colors keep outlines
			await expect([cs.outlineStyle, cs.outlineWidth, cs.outlineColor]).toEqual(
				["solid", "2px", color],
			);
			// inside the header: the box's overflow: hidden clips a ring outside it
			await expect(
				parseFloat(cs.outlineOffset) + parseFloat(cs.outlineWidth),
			).toBeLessThanOrEqual(0);
		}
	},
};

export const Issue3473Item16HiddenStatusNameStaysInside: Story = {
	globals: { viewport: { value: "mobile1", isRotated: false } },
	parameters: {
		layout: "fullscreen",
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3473-ITEM-16: at 320px in a right-to-left part of a left-to-right page, the visually hidden status name read before the heading lies inside the box it is placed in (the nearest positioned ancestor), so it never makes the page scroll sideways. With MUI's visually hidden style, its -1px margin put it 1px past the top and start edges of its container wherever it began the container.",
			},
		},
	},
	// error: white on MUI's warning orange is below 4.5:1 (see
	// Issue3464Item6FocusRingInEveryStatusAndTheme)
	args: { status: "error", heading: "Please review" },
	render: (args) => (
		<Box dir={"rtl"}>
			<InfoBox {...args} />
		</Box>
	),
	play: async ({ canvas }) => {
		await expect(edgesPast(canvas.getByText("Error:"))).toEqual([]);
		await expect(pageScrollsSideways()).toBe(false);
	},
};

/** the computed form of a CSS color, e.g. rgb(25, 118, 210) for #1976d2 */
const cssColor = (color: string) => {
	const el = document.createElement("div");
	el.style.color = color;
	document.body.append(el);
	const computed = getComputedStyle(el).color;
	el.remove();
	return computed;
};

const defaultTheme = createTheme();

/** each status, the palette color of its header and its state class */
const STATUS_STATES = [
	[undefined, "primary", "CcInfoBox-statusInfo"],
	["info", "primary", "CcInfoBox-statusInfo"],
	["warning", "warning", "CcInfoBox-statusWarning"],
	["success", "success", "CcInfoBox-statusSuccess"],
	["error", "error", "CcInfoBox-statusError"],
] as const;

export const Issue3464Item4StatusStateClasses: Story = {
	parameters: {
		a11y: {
			test: "error",
			config: {
				rules: [
					// white on MUI's default warning orange is below 4.5:1 (see
					// Issue3464Item6FocusRingInEveryStatusAndTheme); this story is
					// about the state classes and the colors they select
					{ id: "color-contrast", enabled: false },
				],
			},
		},
		docs: {
			description: {
				story:
					"ISSUE-3464-ITEM-4: the box and its header carry the state class of the status (`CcInfoBox-statusInfo` also for an unset status), and of `alwaysExpanded` (`CcInfoBox-alwaysExpanded`). The header takes its colors from its status class: the palette color's main and contrast text.",
			},
		},
	},
	render: () => (
		<ThemeProvider theme={defaultTheme}>
			<div style={{ width: 400 }}>
				{STATUS_STATES.map(([status]) => (
					<InfoBox
						key={String(status)}
						status={status}
						heading={`Status ${String(status)}`}
						message={"Message"}
					/>
				))}
				<InfoBox
					status={"success"}
					heading={"Forced open"}
					message={"Message"}
					alwaysExpanded
				/>
			</div>
		</ThemeProvider>
	),
	play: async ({ canvas }) => {
		for (const [status, color, statusClass] of STATUS_STATES) {
			const header = canvas.getByRole("button", {
				name: new RegExp(`Status ${String(status)}$`),
			});
			const box = header.closest(".MuiAccordion-root");
			await expect(header).toHaveClass(statusClass);
			await expect(box).toHaveClass(statusClass);
			await expect(header).not.toHaveClass("CcInfoBox-alwaysExpanded");
			await expect(box).not.toHaveClass("CcInfoBox-alwaysExpanded");
			const cs = getComputedStyle(header);
			await expect([cs.backgroundColor, cs.color, cs.cursor]).toEqual([
				cssColor(defaultTheme.palette[color].main),
				cssColor(defaultTheme.palette[color].contrastText),
				"pointer",
			]);
		}
		// a forced box's header is static: in its heading, without a button
		const forced = elementOf(
			canvas.getByRole("heading", { name: /Forced open$/ }).firstElementChild,
		);
		await expect(forced).toHaveClass(
			"CcInfoBox-statusSuccess",
			"CcInfoBox-alwaysExpanded",
		);
		await expect(forced.closest(".MuiAccordion-root")).toHaveClass(
			"CcInfoBox-statusSuccess",
			"CcInfoBox-alwaysExpanded",
		);
		await expect(getComputedStyle(forced).cursor).toBe("auto");
	},
};

const PURPLE = "rgb(106, 27, 154)";

/** a theme that recolors the error header, and styles every message panel */
const errorRecolorTheme = createTheme({
	components: {
		CcInfoBox: {
			styleOverrides: {
				summary: {
					"&.CcInfoBox-statusError": { backgroundColor: PURPLE },
				},
				details: ({ theme }) => ({ borderColor: theme.palette.divider }),
			},
		},
	},
});

export const Issue3464Item4ThemeRecolorsOneStatus: Story = {
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					'ISSUE-3464-ITEM-4: a theme recolors the error header through its state class (`summary: { "&.CcInfoBox-statusError": { backgroundColor } }`), and the header keeps that color while it has keyboard focus. The info header keeps its palette color, and a function override of the theme styles every message panel.',
			},
		},
	},
	render: () => (
		<ThemeProvider theme={errorRecolorTheme}>
			<div style={{ width: 400 }}>
				<InfoBox status={"error"} heading={"Upload failed"} message={"M"} />
				<InfoBox status={"info"} heading={"Did you know?"} message={"M"} />
			</div>
		</ThemeProvider>
	),
	play: async ({ canvas, userEvent }) => {
		const error = canvas.getByRole("button", { name: /Upload failed/ });
		const info = canvas.getByRole("button", { name: /Did you know/ });
		await expect(getComputedStyle(error).backgroundColor).toBe(PURPLE);
		await expect(getComputedStyle(info).backgroundColor).toBe(
			cssColor(errorRecolorTheme.palette.primary.main),
		);
		await expect(
			getComputedStyle(elementOf(canvas.getAllByText("M")[0].parentElement))
				.borderTopColor,
		).toBe(cssColor(errorRecolorTheme.palette.divider));

		await userEvent.tab();
		await expect(error).toHaveFocus();
		await expect(error).toHaveClass("Mui-focusVisible");
		await transitionsDone(error);
		const cs = getComputedStyle(error);
		await expect([cs.backgroundColor, cs.outlineStyle]).toEqual([
			PURPLE,
			"solid",
		]);
	},
};

/** where the parts of a header sit, relative to the header */
const headerLayoutOf = (header: HTMLElement) => {
	const box = header.getBoundingClientRect();
	const icon = elementOf(
		header.querySelector("[class*=CcInfoBox-iconButton]"),
	).getBoundingClientRect();
	const text = textRectOf(
		elementOf(header.querySelector("[class*=CcInfoBox-heading]")),
	);
	const cs = getComputedStyle(header);
	return {
		height: box.height,
		width: box.width,
		icon: [icon.left - box.left, icon.top - box.top],
		text: [text.left - box.left, text.top - box.top, text.height],
		colors: [cs.backgroundColor, cs.color],
	};
};

const FORCED_HEADING = "The import failed";

export const Issue3464Item9ForcedHeaderIsStatic: Story = {
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3464-ITEM-9: a forced box (`alwaysExpanded`, top) has a static header: its heading, in the box's `<h3>`, without a button. It is no tab stop, its text can be selected, and a click on it calls no `onChange`. It looks like the header of a box the user toggles (bottom), also with a heading of two lines.",
			},
		},
	},
	args: { onChange: fn() },
	render: function ForcedAndToggled(args) {
		const { onChange } = args;
		return (
			<Stack spacing={1} style={{ width: 360 }}>
				<Button variant="outlined">Before</Button>
				<InfoBox
					heading={FORCED_HEADING}
					message={"The file has no header row."}
					alwaysExpanded
					onChange={onChange}
				/>
				<InfoBox
					heading={"The import failed: toggled"}
					message={"The file has no header row."}
				/>
				<InfoBox
					heading={"A heading long enough to wrap onto a second line here"}
					message={"Message"}
					alwaysExpanded
				/>
				<InfoBox
					heading={"A heading long enough to wrap onto a second line, too"}
					message={"Message"}
				/>
			</Stack>
		);
	},
	play: async ({ args, canvas, userEvent }) => {
		await expect(
			canvas.queryByRole("button", { name: FORCED_HEADING }),
		).toBeNull();
		const forced = elementOf(
			canvas.getByRole("heading", { name: FORCED_HEADING }).firstElementChild,
		);
		const toggle = canvas.getByRole("button", {
			name: "The import failed: toggled",
		});
		// it looks like the toggle, also with two lines
		await expect(headerLayoutOf(forced)).toEqual(headerLayoutOf(toggle));
		const forcedTwoLines = headerLayoutOf(
			elementOf(
				canvas.getByRole("heading", { name: /second line here/ })
					.firstElementChild,
			),
		);
		const toggleTwoLines = headerLayoutOf(
			canvas.getByRole("button", { name: /second line, too/ }),
		);
		await expect(forcedTwoLines.height).toBeGreaterThan(48);
		await expect(forcedTwoLines).toEqual(toggleTwoLines);
		// static text: no pointer, and it can be selected
		const cs = getComputedStyle(forced);
		await expect([cs.cursor, cs.userSelect]).toEqual(["auto", "auto"]);
		// no tab stop: Tab goes from the button before it to the toggle
		canvas.getByRole("button", { name: "Before" }).focus();
		await userEvent.tab();
		await expect(toggle).toHaveFocus();
		// a click changes nothing and reports nothing
		await userEvent.click(canvas.getByText(FORCED_HEADING));
		await expect(args.onChange).not.toHaveBeenCalled();
		await expect(
			canvas.getAllByText("The file has no header row.")[0],
		).toBeVisible();
	},
};

/**
 * A box whose first opening locks it open: the toggle that the user pressed
 * becomes the static header
 */
const LocksWhenOpened = () => {
	const [locked, setLocked] = useState(false);
	const lock = useCallback(() => setLocked(true), []);
	return (
		<div style={{ width: 360 }}>
			<InfoBox
				status={"error"}
				heading={"Upload failed"}
				message={"The file is too large."}
				alwaysExpanded={locked}
				onChange={lock}
			/>
		</div>
	);
};

export const Issue3464Item9FocusStaysWhenTheBoxBecomesForced: Story = {
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3464-ITEM-9: Enter on the header of this box opens it and makes it forced (`alwaysExpanded`). The static header that replaces the toggle takes over the keyboard focus, so it does not fall to the page, and shows the toggle's focus ring.",
			},
		},
	},
	render: () => <LocksWhenOpened />,
	play: async ({ canvas, userEvent }) => {
		await userEvent.tab();
		await expect(
			canvas.getByRole("button", { name: /Upload failed/ }),
		).toHaveFocus();
		await userEvent.keyboard("{Enter}");
		await waitFor(() =>
			expect(
				canvas.queryByRole("button", { name: /Upload failed/ }),
			).toBeNull(),
		);
		const forced = elementOf(
			canvas.getByRole("heading", { name: /Upload failed/ }).firstElementChild,
		);
		await expect(forced).toHaveFocus();
		await expect(forced.matches(":focus-visible")).toBe(true);
		const cs = getComputedStyle(forced);
		await expect([cs.outlineStyle, cs.outlineWidth, cs.outlineColor]).toEqual([
			"solid",
			"2px",
			cs.color,
		]);
		await expect(parseFloat(cs.outlineOffset)).toBe(-4);
	},
};

export const Issue3464Item11HeadingVariantAddsNoHeading: Story = {
	parameters: {
		a11y: {
			test: "error",
			options: { runOnly: { type: "rule", values: ["heading-order"] } },
		},
		docs: {
			description: {
				story:
					'ISSUE-3464-ITEM-11: `headingVariant="h6"` renders an `<h6>` inside the button inside the box\'s `<h3>`: the outline jumps from level 3 to 6 and lists the heading twice (axe `heading-order`).',
			},
		},
	},
	render: () => (
		<div style={{ width: 600 }}>
			<Typography variant={"h5"} component={"h2"}>
				Device
			</Typography>
			<InfoBox
				heading={"Maintenance due"}
				message={"The next inspection is due in March."}
				expanded
				headingVariant={"h6"}
			/>
		</div>
	),
};

export const Issue3464Item11HeadingLevelFitsThePage: Story = {
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					'ISSUE-3464-ITEM-11: right below the page\'s `<h1>`, `headingComponent="h2"` makes the box a heading of level 2, so the outline skips no level (axe `heading-order`). The forced box below uses `"div"`: it is no heading, so it does not appear in the outline.',
			},
		},
	},
	render: () => (
		<Stack spacing={1} style={{ width: 600 }}>
			<Typography variant={"h4"} component={"h1"}>
				Import
			</Typography>
			<InfoBox
				heading={"File format"}
				message={"Upload a CSV file with a header row."}
				headingComponent={"h2"}
			/>
			<InfoBox
				heading={"Existing devices are kept"}
				message={"The import only adds devices."}
				alwaysExpanded
				headingComponent={"div"}
			/>
		</Stack>
	),
	play: async ({ canvas }) => {
		await expect(canvas.getAllByRole("heading").map((h) => h.tagName)).toEqual([
			"H1",
			"H2",
		]);
		await expect(
			canvas.getByRole("heading", { level: 2, name: "File format" }),
		).toBeVisible();
	},
};

export const Issue3464Item12TwoExpandedBoxesHaveDistinctRegions: Story = {
	parameters: {
		a11y: {
			test: "error",
			options: { runOnly: { type: "rule", values: ["landmark-unique"] } },
		},
		docs: {
			description: {
				story:
					"ISSUE-3464-ITEM-12: each open message is an unnamed `region`, not linked to its header; with two open boxes there are two indistinguishable regions (axe `landmark-unique`).",
			},
		},
	},
	render: () => (
		<div style={{ width: 600 }}>
			<InfoBox heading={"First notice"} message={"First message"} expanded />
			<InfoBox
				heading={"Second notice"}
				message={"Second message"}
				expanded
				status={"success"}
			/>
		</div>
	),
};

export const Issue3464Item13FieldDescribedAndErrorAnnounced: Story = {
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					'ISSUE-3464-ITEM-13: the hint box has the `id` the name field\'s `aria-describedby` points at, so a screen reader reads the hint when the field gets focus. Save shows an error box with `role="alert"` while the focus stays on the button: screen readers announce it as it appears.',
			},
		},
	},
	render: function SaveWithNotices() {
		const [failed, setFailed] = useState(false);
		const save = useCallback(() => setFailed(true), []);
		return (
			<Stack spacing={1} style={{ width: 400 }}>
				<InfoBox
					id={"name-hint"}
					heading={"Names are unique"}
					message={"Use a name no other device has."}
					alwaysExpanded
				/>
				<TextField
					label={"Name"}
					slotProps={{ htmlInput: { "aria-describedby": "name-hint" } }}
				/>
				<Button variant={"contained"} onClick={save}>
					Save
				</Button>
				{failed && (
					<InfoBox
						role={"alert"}
						status={"error"}
						heading={"Saving failed"}
						message={"The name is taken."}
						alwaysExpanded
					/>
				)}
			</Stack>
		);
	},
	play: async ({ canvas, userEvent }) => {
		await expect(
			canvas.getByRole("textbox", { name: "Name" }),
		).toHaveAccessibleDescription(
			"Names are unique Use a name no other device has.",
		);
		await expect(canvas.queryByRole("alert")).toBeNull();
		const save = canvas.getByRole("button", { name: "Save" });
		await userEvent.click(save);
		const alert = await canvas.findByRole("alert");
		await expect(alert).toHaveTextContent(
			/^Error: Saving failed\s*The name is taken\.$/,
		);
		await expect(save).toHaveFocus();
	},
};

/** the turn of an element and its ancestors up to `until`, in degrees */
const turnOf = (el: Element, until: Element) => {
	let matrix = new DOMMatrix();
	for (let node: Element | null = el; node && node !== until;) {
		const { transform } = getComputedStyle(node);
		if (transform !== "none")
			matrix = new DOMMatrix(transform).multiply(matrix);
		node = node.parentElement;
	}
	return Math.round((Math.atan2(matrix.b, matrix.a) * 180) / Math.PI);
};

/** the center of a rect, from the top left corner of another (its header) */
const centerIn = (rect: DOMRect, outer: DOMRect) => ({
	x: rect.left + rect.width / 2 - outer.left,
	y: rect.top + rect.height / 2 - outer.top,
});

/** the chevron of a toggle header: its second icon, after the status icon */
const chevronOf = (header: HTMLElement) => {
	const chevron = header.querySelectorAll("svg")[1];
	if (!chevron) throw new Error("chevron missing");
	return chevron;
};

export const Issue3464Item14ToggleShowsChevron: Story = {
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3464-ITEM-14: a box the user can toggle (top two) shows the chevron of MUI's Accordion at its header's end, in the heading's color. It points down while the box is closed and turns in place to point up while it is open: the same spot at the header's end, on the heading's line. A long heading wraps 8px before it. A forced box (`alwaysExpanded`, bottom) has nothing to toggle and shows none.",
			},
		},
	},
	render: () => (
		<Stack spacing={1} style={{ width: 360 }}>
			<InfoBox
				heading={"Note on the serial number"}
				message={"The serial number is on the type plate."}
			/>
			<InfoBox
				status={"error"}
				heading={
					"Unreadable serial number SN-47110000000000000000000000000000000"
				}
				message={"Message"}
			/>
			<InfoBox
				status={"success"}
				heading={"Saved"}
				message={"The device was saved."}
				alwaysExpanded
			/>
		</Stack>
	),
	play: async ({ canvas, userEvent }) => {
		const toggle = canvas.getByRole("button", {
			name: "Note on the serial number",
		});
		const chevron = chevronOf(toggle);
		const box = toggle.getBoundingClientRect();
		const rect = chevron.getBoundingClientRect();
		// at the header's end, 16px inside it, centered in the 48px header
		await expect(box.height).toBe(48);
		await expect([rect.width, rect.height]).toEqual([24, 24]);
		await expect(box.right - rect.right).toBe(16);
		await expect(rect.top - box.top).toBe(box.bottom - rect.bottom);
		// on the heading's line: the same vertical center
		const closed = centerIn(rect, box);
		const heading = elementOf(
			toggle.querySelector("[class*=CcInfoBox-heading]"),
		);
		await expect(closed.y).toBeCloseTo(
			centerIn(heading.getBoundingClientRect(), box).y,
			1,
		);
		// the heading's color, which contrasts with the status color
		await expect(getComputedStyle(chevron).color).toBe(WHITE);
		await expect(getComputedStyle(toggle).color).toBe(WHITE);
		// down while closed, up while open
		await expect(turnOf(chevron, toggle)).toBe(0);
		await userEvent.click(toggle);
		await expect(toggle).toHaveAttribute("aria-expanded", "true");
		await transitionsDone(toggle);
		await expect(turnOf(chevron, toggle)).toBe(180);
		// it turns in place: the same center as while closed, so it stays 16px
		// inside the header's end and on the heading's line
		const openBox = toggle.getBoundingClientRect();
		const openRect = chevron.getBoundingClientRect();
		const open = centerIn(openRect, openBox);
		await expect(open.x).toBeCloseTo(closed.x, 1);
		await expect(open.y).toBeCloseTo(closed.y, 1);
		await expect(openBox.right - openRect.right).toBeCloseTo(16, 1);
		// a long heading wraps before the chevron, 8px away from it, also a
		// word that fills the line (it breaks anywhere)
		const wrapping = canvas.getByRole("button", { name: /SN-4711/ });
		const text = textRectOf(
			elementOf(wrapping.querySelector("[class*=CcInfoBox-heading]")),
		);
		await expect(text.height).toBeGreaterThan(20);
		await expect(
			chevronOf(wrapping).getBoundingClientRect().left - text.right,
		).toBeGreaterThanOrEqual(8);
		// a forced box: the status icon only, its heading on the same line as
		// the toggle's
		const forced = canvas.getByRole("heading", { name: "Success: Saved" });
		await expect(forced.querySelectorAll("svg")).toHaveLength(1);
		await expect(
			centerIn(
				elementOf(
					forced.querySelector("[class*=CcInfoBox-heading]"),
				).getBoundingClientRect(),
				elementOf(forced.firstElementChild).getBoundingClientRect(),
			).y,
		).toBeCloseTo(closed.y, 1);
	},
};

export const Issue3464Item15HeadingOnlyNoticeHasNoPanel: Story = {
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					'ISSUE-3464-ITEM-15: a box without a message (`null`, `undefined`, `""` or `false`) is a heading-only notice: its header alone, without a panel below it, and static (no button, no chevron), also when `expanded` or `alwaysExpanded` is set (top three). It looks like the header of a closed box with a message (bottom), but for the chevron.',
			},
		},
	},
	render: () => (
		<Stack spacing={1} style={{ width: 360 }}>
			<InfoBox status={"success"} heading={"Saved"} message={null} expanded />
			<InfoBox
				status={"error"}
				heading={"Loading failed"}
				message={""}
				alwaysExpanded
			/>
			<InfoBox heading={"No details"} />
			<InfoBox heading={"With details"} message={"The details."} />
		</Stack>
	),
	play: async ({ canvas }) => {
		for (const name of [
			"Success: Saved",
			"Error: Loading failed",
			"No details",
		]) {
			const heading = canvas.getByRole("heading", { name });
			const header = elementOf(heading.firstElementChild);
			const box = elementOf(heading.closest(".MuiAccordion-root"));
			await expect(canvas.queryByRole("button", { name })).toBeNull();
			// the header alone: no strip below it
			await expect(header.getBoundingClientRect().height).toBe(48);
			await expect(box.getBoundingClientRect().height).toBe(48);
			// the status icon, no chevron
			await expect(header.querySelectorAll("svg")).toHaveLength(1);
		}
		// it looks like the header of a closed box with a message
		await expect(
			headerLayoutOf(
				elementOf(
					canvas.getByRole("heading", { name: "No details" }).firstElementChild,
				),
			),
		).toEqual(
			headerLayoutOf(canvas.getByRole("button", { name: "With details" })),
		);
	},
};

/**
 * Where the icon column and the heading of a header sit: the distances of
 * their start and end edges from the header's start edge (the left, the right
 * in right-to-left text) and end edge, so a right-to-left header can be
 * compared with its left-to-right mirror image
 */
const inlineLayoutOf = (header: HTMLElement) => {
	const rtl = getComputedStyle(header).direction === "rtl";
	const box = header.getBoundingClientRect();
	const fromStartAndEnd = (el: Element | null) => {
		const rect = elementOf(el).getBoundingClientRect();
		return rtl
			? [box.right - rect.right, rect.left - box.left]
			: [rect.left - box.left, box.right - rect.right];
	};
	return {
		icon: fromStartAndEnd(
			header.querySelector("[class*=CcInfoBox-iconButton]"),
		),
		heading: fromStartAndEnd(
			header.querySelector("[class*=CcInfoBox-heading]"),
		),
	};
};

// "The device could not be saved: the serial number is already used by
// another device" and "The import failed: the file has no header row in the
// first sheet", in Arabic, long enough to wrap at 320px
const RTL_HEADING = "تعذّر حفظ الجهاز: الرقم التسلسلي مستخدم بالفعل لجهاز آخر";
const RTL_FORCED_HEADING =
	"فشل الاستيراد: لا يحتوي الملف على صف عناوين في الورقة الأولى";
const LTR_HEADING =
	"The device could not be saved: the serial number is already used by another device";
const LTR_FORCED_HEADING =
	"The import failed: the file has no header row in the first sheet";

export const Issue3464Item20IconColumnOnTheStartSideInRtl: Story = {
	globals: MOBILE,
	parameters: {
		layout: "fullscreen",
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3464-ITEM-20: at 320px, in right-to-left text (top two, Arabic), the icon column sits at the header's start, its right edge, and the heading starts left of it: the mirror image of a left-to-right box (bottom two), for a box the user toggles and for a forced one.",
			},
		},
	},
	render: () => (
		<Stack spacing={1} style={{ padding: "0 16px" }}>
			<Stack spacing={1} dir="rtl" lang="ar">
				<InfoBox status={"error"} heading={RTL_HEADING} message={"الرسالة"} />
				<InfoBox
					status={"error"}
					heading={RTL_FORCED_HEADING}
					message={"الرسالة"}
					alwaysExpanded
				/>
			</Stack>
			<InfoBox status={"error"} heading={LTR_HEADING} message={"Message"} />
			<InfoBox
				status={"error"}
				heading={LTR_FORCED_HEADING}
				message={"Message"}
				alwaysExpanded
			/>
		</Stack>
	),
	play: async ({ canvas }) => {
		const rtlToggle = canvas.getByRole("button", {
			name: `Error: ${RTL_HEADING}`,
		});
		const rtlForced = elementOf(
			canvas.getByRole("heading", { name: `Error: ${RTL_FORCED_HEADING}` })
				.firstElementChild,
		);
		for (const header of [rtlToggle, rtlForced]) {
			const box = header.getBoundingClientRect();
			const icon = elementOf(
				header.querySelector("[class*=CcInfoBox-iconButton]"),
			).getBoundingClientRect();
			const text = textRectOf(
				elementOf(header.querySelector("[class*=CcInfoBox-heading]")),
			);
			// a heading of two lines or more, so it fills the space it has
			await expect(text.height).toBeGreaterThan(20);
			// the icon column at the header's right edge, its start
			await expect(icon.right).toBe(box.right);
			// the heading starts left of it
			await expect(text.right).toBeLessThanOrEqual(icon.left);
		}
		// the mirror image of the left-to-right box: the same distances from the
		// header's start and end
		await expect(inlineLayoutOf(rtlToggle)).toEqual(
			inlineLayoutOf(
				canvas.getByRole("button", { name: `Error: ${LTR_HEADING}` }),
			),
		);
		await expect(inlineLayoutOf(rtlForced)).toEqual(
			inlineLayoutOf(
				elementOf(
					canvas.getByRole("heading", {
						name: `Error: ${LTR_FORCED_HEADING}`,
					}).firstElementChild,
				),
			),
		);
	},
};
