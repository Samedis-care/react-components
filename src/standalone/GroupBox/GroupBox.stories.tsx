import React from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
	Button,
	createTheme,
	Grid,
	Paper,
	styled,
	TextField,
	ThemeProvider,
	Typography,
} from "@mui/material";
// eslint-disable-next-line import/no-unresolved
import { expect, within } from "storybook/test";
import GroupBox from "./index";
import ImageSelector from "../FileUpload/Image/ImageSelector";
import { FormHelperTextCC, TextFieldCC } from "../UIKit/MuiFieldState";
// the theme augmentation that types components.CcGroupBox
import type {} from "../../theme-def";

const meta: Meta<typeof GroupBox> = {
	title: "Standalone/GroupBox",
	component: GroupBox,
	parameters: { layout: "centered", a11y: { test: "error" } },
	args: {
		label: "Group Label",
		smallLabel: true,
		required: false,
		dirty: false,
		error: false,
		warning: false,
	},
};
export default meta;

type Story = StoryObj<typeof GroupBox>;

const MOBILE = { viewport: { value: "mobile1", isRotated: false } };

const rectOf = (el: Element | null) => {
	if (!el) throw new Error("element missing");
	return el.getBoundingClientRect();
};

/** a and b differ by less than half a pixel */
const expectNear = async (a: number, b: number) =>
	expect(Math.abs(a - b)).toBeLessThan(0.5);

/** the sx that makes a frame fill a parent of definite height */
const FILL = { height: "100%" };

export const Default: Story = {
	args: {
		label: "Personal Information",
		children: (
			<div>
				<p style={{ margin: 0 }}>Name: Alice Müller</p>
				<p style={{ margin: 0 }}>Age: 32</p>
			</div>
		),
	},
};

export const FullSizeLabel: Story = {
	args: {
		label: "Settings",
		smallLabel: false,
		children: <p style={{ margin: 0 }}>Some settings content here.</p>,
	},
};

export const NoLabel: Story = {
	args: {
		label: undefined,
		children: <p style={{ margin: 0 }}>Content without a legend.</p>,
	},
};

export const ReactNodeLabel: Story = {
	args: {
		label: <strong>Rich Label</strong>,
		children: <p style={{ margin: 0 }}>Content with a ReactNode label.</p>,
	},
};

export const Busy: Story = {
	args: {
		label: "Attachments",
		"aria-busy": true,
		children: <p style={{ margin: 0 }}>Loading…</p>,
	},
	parameters: { a11y: { test: "error" } },
	play: async ({ canvas }) => {
		await expect(
			canvas.getByRole("group", { name: "Attachments" }),
		).toHaveAttribute("aria-busy", "true");
	},
};

export const DescribedByErrorText: Story = {
	parameters: {
		docs: {
			description: {
				story:
					"A framed form control in error draws its frame in the error colour and ties the error shown below the frame to its group with `aria-describedby`, so a screen reader reads it when focus enters the group.",
			},
		},
	},
	render: () => (
		<div style={{ width: 400 }}>
			<GroupBox
				label={"Attachments"}
				error
				aria-describedby={"attachments-error"}
			>
				<Button variant={"contained"}>Upload</Button>
			</GroupBox>
			<FormHelperTextCC id={"attachments-error"} error>
				At least one file is required
			</FormHelperTextCC>
		</div>
	),
	play: async ({ canvas }) => {
		await expect(
			canvas.getByRole("group", { name: "Attachments" }),
		).toHaveAccessibleDescription("At least one file is required");
	},
};

export const EqualHeightInGridRow: Story = {
	parameters: {
		docs: {
			description: {
				story:
					'With `sx={{ height: "100%" }}` each frame fills its Grid item, which is stretched to its row, so frames in one row are as tall as the row\'s tallest content (the read-only viewer layout).',
			},
		},
	},
	render: () => (
		<div style={{ width: 600 }}>
			<Grid container spacing={2}>
				<Grid size={6} data-testid={"item-short"}>
					<GroupBox id={"short"} label={"Service information"} sx={FILL}>
						<div style={{ height: 40 }}>Interval: 12 months</div>
					</GroupBox>
				</Grid>
				<Grid size={6} data-testid={"item-tall"}>
					<GroupBox id={"tall"} label={"Videos"} sx={FILL}>
						<div style={{ height: 200 }}>No videos</div>
					</GroupBox>
				</Grid>
			</Grid>
		</div>
	),
	play: async ({ canvasElement }) => {
		const short = rectOf(canvasElement.querySelector("#short"));
		const tall = rectOf(canvasElement.querySelector("#tall"));
		const item = rectOf(
			canvasElement.querySelector("[data-testid=item-short]"),
		);
		await expectNear(short.top, tall.top);
		await expectNear(short.bottom, tall.bottom);
		await expectNear(short.top, item.top);
		await expectNear(short.bottom, item.bottom);
		await expectNear(short.width, item.width);
	},
};

export const FullHeightChild: Story = {
	parameters: {
		docs: {
			description: {
				story:
					'With `sx={{ height: "100%" }}` the frame fills a parent with a definite height, and a child with `height: 100%` fills the space below the legend.',
			},
		},
	},
	render: () => (
		<div data-testid={"parent"} style={{ width: 400, height: 400 }}>
			<GroupBox id={"gb"} label={"Device types"} sx={FILL}>
				<div data-testid={"child"} style={{ height: "100%" }}>
					tree
				</div>
			</GroupBox>
		</div>
	),
	play: async ({ canvasElement }) => {
		const parent = rectOf(canvasElement.querySelector("[data-testid=parent]"));
		const box = rectOf(canvasElement.querySelector("#gb"));
		const legend = rectOf(canvasElement.querySelector("#gb > legend"));
		const child = rectOf(canvasElement.querySelector("[data-testid=child]"));
		await expectNear(box.top, parent.top);
		await expectNear(box.bottom, parent.bottom);
		await expect(child.top).toBeGreaterThanOrEqual(legend.bottom);
		await expect(child.bottom).toBeLessThanOrEqual(box.bottom - 9);
		await expect(child.height).toBeGreaterThan(300);
	},
};

export const Issue3462Item1HelperTextStaysAboveNextField: Story = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3462-ITEM-1: an image field with an error, as the library's image renderer lays it out (ImageSelector, whose root is a GroupBox, followed by its helper text in one Grid item). The frame fills the whole item, so the error text is pushed out of the item and drawn over the next field's label.",
			},
		},
	},
	render: () => (
		<div style={{ width: 600 }}>
			<Grid container spacing={2}>
				<Grid size={12} data-testid={"item"}>
					<ImageSelector
						name={"avatar"}
						value={""}
						label={"Profile picture"}
						alt={"Profile picture"}
						capture={false}
						readOnly={false}
						onChange={() => {}}
					/>
					<FormHelperTextCC error>Image is required</FormHelperTextCC>
				</Grid>
				<Grid size={12} data-testid={"next"}>
					<TextField label={"Serial number"} defaultValue={"SN-1"} fullWidth />
				</Grid>
			</Grid>
		</div>
	),
	play: async ({ canvasElement }) => {
		const helper = rectOf(within(canvasElement).getByText("Image is required"));
		const next = rectOf(canvasElement.querySelector("[data-testid=next]"));
		const item = rectOf(canvasElement.querySelector("[data-testid=item]"));
		await expect(helper.bottom).toBeLessThanOrEqual(next.top);
		await expect(helper.bottom).toBeLessThanOrEqual(item.bottom + 0.5);
	},
};

export const Issue3462Item1HeadingAboveKeepsFrameInGridItem: Story = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3462-ITEM-1: a heading above the frame in the same Grid item. The frame is as tall as the whole item and starts below the heading, so it overlaps the next row by the heading's height.",
			},
		},
	},
	render: () => (
		<div style={{ width: 600 }}>
			<Grid container spacing={2}>
				<Grid size={12} data-testid={"item"}>
					<Typography variant={"subtitle1"} component={"h2"}>
						Conclusion
					</Typography>
					<GroupBox id={"gb"} label={"Details"}>
						<div style={{ height: 80 }}>details</div>
					</GroupBox>
				</Grid>
				<Grid size={12} data-testid={"next"}>
					<p style={{ margin: 0 }}>next row</p>
				</Grid>
			</Grid>
		</div>
	),
	play: async ({ canvasElement }) => {
		const box = rectOf(canvasElement.querySelector("#gb"));
		const item = rectOf(canvasElement.querySelector("[data-testid=item]"));
		const next = rectOf(canvasElement.querySelector("[data-testid=next]"));
		await expect(box.bottom).toBeLessThanOrEqual(item.bottom + 0.5);
		await expect(box.bottom).toBeLessThanOrEqual(next.top);
	},
};

const FullHeightGroupBox = styled(GroupBox)({ height: "100%" });
const fullHeightTheme = createTheme({
	components: { CcGroupBox: { styleOverrides: { root: { height: "100%" } } } },
});

export const Issue3462Item1HeightOverrideWinsAsOnlyChild: Story = {
	parameters: {
		docs: {
			description: {
				story:
					"A height from a `styled(GroupBox)` wrapper or from the theme's `styleOverrides.root` applies to the frame: with `height: 100%` from either, each frame fills its 200px tall parent.",
			},
		},
	},
	render: () => (
		<div style={{ width: 400 }}>
			<div data-testid={"styled-parent"} style={{ height: 200 }}>
				<FullHeightGroupBox id={"styled"} label={"Styled"}>
					<div style={{ height: 40 }}>content</div>
				</FullHeightGroupBox>
			</div>
			<ThemeProvider theme={fullHeightTheme}>
				<div data-testid={"themed-parent"} style={{ height: 200 }}>
					<GroupBox id={"themed"} label={"Themed"}>
						<div style={{ height: 40 }}>content</div>
					</GroupBox>
				</div>
			</ThemeProvider>
		</div>
	),
	play: async ({ canvasElement }) => {
		for (const name of ["styled", "themed"]) {
			const box = rectOf(canvasElement.querySelector("#" + name));
			const parent = rectOf(
				canvasElement.querySelector(`[data-testid=${name}-parent]`),
			);
			await expectNear(box.top, parent.top);
			await expectNear(box.bottom, parent.bottom);
		}
	},
};

export const Issue3462Item6EnclosesContentInMaxHeightParent: Story = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3462-ITEM-6: in a scrolling parent with `max-height: 200px`, the frame inherits the max-height and stays 200px tall while its 400px content runs out of it; the paragraph after the frame is drawn over the content.",
			},
		},
	},
	render: () => (
		<div
			role={"region"}
			aria-label={"Scrolling panel"}
			tabIndex={0}
			style={{ width: 300, maxHeight: 200, overflow: "auto" }}
		>
			<GroupBox id={"gb"} label={"Label"}>
				<div data-testid={"content"} style={{ height: 400 }}>
					tall
				</div>
			</GroupBox>
			<p data-testid={"after"} style={{ margin: 0 }}>
				after
			</p>
		</div>
	),
	play: async ({ canvasElement }) => {
		const box = rectOf(canvasElement.querySelector("#gb"));
		const content = rectOf(
			canvasElement.querySelector("[data-testid=content]"),
		);
		const after = rectOf(canvasElement.querySelector("[data-testid=after]"));
		await expect(box.bottom).toBeGreaterThanOrEqual(content.bottom);
		await expect(after.top).toBeGreaterThanOrEqual(content.bottom);
	},
};

export const Issue3462Item7WidthWithoutBorderBox: Story = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3462-ITEM-7: where `box-sizing` is `content-box` (a page without MUI's CssBaseline), the frame is its parent's width plus 18px of padding and border, and sticks out on the right.",
			},
		},
	},
	render: () => (
		<div
			data-testid={"parent"}
			style={{ width: 300, boxSizing: "content-box" }}
		>
			<GroupBox id={"gb"} label={"Label"}>
				<span>content</span>
			</GroupBox>
		</div>
	),
	play: async ({ canvasElement }) => {
		const parent = rectOf(canvasElement.querySelector("[data-testid=parent]"));
		const box = rectOf(canvasElement.querySelector("#gb"));
		await expect(box.right).toBeLessThanOrEqual(parent.right + 0.5);
		await expectNear(box.width, parent.width);
	},
};

export const Issue3462Item7HeightWithoutBorderBox: Story = {
	parameters: {
		docs: {
			description: {
				story:
					'ISSUE-3462-ITEM-7: where `box-sizing` is `content-box`, a frame with `sx={{ height: "100%" }}` in a 200px tall parent is as tall as the parent: its height includes its padding and border.',
			},
		},
	},
	render: () => (
		<div
			data-testid={"parent"}
			style={{ width: 300, height: 200, boxSizing: "content-box" }}
		>
			<GroupBox id={"gb"} label={"Label"} sx={FILL}>
				<span>content</span>
			</GroupBox>
		</div>
	),
	play: async ({ canvasElement }) => {
		const parent = rectOf(canvasElement.querySelector("[data-testid=parent]"));
		const box = rectOf(canvasElement.querySelector("#gb"));
		await expectNear(box.top, parent.top);
		await expectNear(box.bottom, parent.bottom);
	},
};

export const Issue3462Item9LongWordLabelWrapsOnPhone: Story = {
	globals: MOBILE,
	parameters: {
		layout: "fullscreen",
		docs: {
			description: {
				story:
					"ISSUE-3462-ITEM-9: at 320px a title with a long compound word does not wrap: it runs over the frame's right border and the page scrolls sideways.",
			},
		},
	},
	render: () => (
		<div style={{ padding: "0 16px" }}>
			<GroupBox
				id={"gb"}
				label={"Medizinproduktebetreiberverordnungsanforderungen"}
			>
				<span>content</span>
			</GroupBox>
		</div>
	),
	play: async ({ canvasElement }) => {
		const box = rectOf(canvasElement.querySelector("#gb"));
		const legend = rectOf(canvasElement.querySelector("#gb > legend"));
		await expect(legend.right).toBeLessThanOrEqual(box.right);
		await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
			document.documentElement.clientWidth,
		);
	},
};

export const Issue3462Item9LongWordLabelWrapsInFlexRow: Story = {
	globals: MOBILE,
	parameters: {
		layout: "fullscreen",
		docs: {
			description: {
				story:
					"ISSUE-3462-ITEM-9: at 320px, in a flex row whose item keeps the default `min-width: auto`, a title with a long compound word or a file name still wraps inside the frame: the frame does not widen the row or the page.",
			},
		},
	},
	render: () => (
		<div style={{ display: "flex", padding: "0 16px" }}>
			<div>
				<GroupBox
					id={"gb"}
					smallLabel
					label={"Konformitätserklärung_Medizinproduktebetreiber.pdf"}
				>
					<span>content</span>
				</GroupBox>
			</div>
		</div>
	),
	play: async ({ canvasElement }) => {
		const viewport = document.documentElement.clientWidth;
		const box = rectOf(canvasElement.querySelector("#gb"));
		const legend = rectOf(canvasElement.querySelector("#gb > legend"));
		// the frame stays inside the row's 16px gutter
		await expect(box.right).toBeLessThanOrEqual(viewport - 16);
		await expect(legend.right).toBeLessThanOrEqual(box.right);
		await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
			viewport,
		);
	},
};

/**
 * the rows of Issue3462Item10SectionTitlesAreHeadings: in each, a frame
 * without and one with headingComponent side by side
 */
const ITEM_10_ROWS = [
	{ id: "normal", label: "Service information" },
	{ id: "marked", label: "Attachments", required: true, dirty: true },
	{ id: "large", label: "Videos", smallLabel: false },
	{ id: "long", label: "Medizinproduktebetreiberverordnungsanforderungen" },
];

export const Issue3462Item10SectionTitlesAreHeadings: Story = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3462-ITEM-10: frames that divide a read-only screen into sections expose their titles as headings with `headingComponent`, here `\"h3\"` below the screen's `<h2>`, so heading navigation (a screen reader's H key or rotor) finds them. The group keeps the title as its name. In each row the left frame has a plain title and the right one a heading, which looks the same: also at full size, required and modified, and a long word still wraps.",
			},
		},
	},
	render: () => (
		<div style={{ width: 640 }}>
			<Typography variant={"h5"} component={"h2"} gutterBottom>
				Device model
			</Typography>
			<Grid container spacing={2}>
				{ITEM_10_ROWS.map(({ id, ...row }) => (
					<React.Fragment key={id}>
						<Grid size={6}>
							<GroupBox id={`${id}-plain`} {...row}>
								<p style={{ margin: 0 }}>Interval: 12 months</p>
							</GroupBox>
						</Grid>
						<Grid size={6}>
							<GroupBox id={`${id}-heading`} headingComponent={"h3"} {...row}>
								<p style={{ margin: 0 }}>Interval: 12 months</p>
							</GroupBox>
						</Grid>
					</React.Fragment>
				))}
			</Grid>
		</div>
	),
	play: async ({ canvas, canvasElement }) => {
		const section = canvasElement.querySelector<HTMLElement>("#normal-heading");
		if (!section) throw new Error("frame missing");
		await expect(section).toHaveRole("group");
		await expect(section).toHaveAccessibleName("Service information");
		await expect(
			canvas.getAllByRole("heading", { level: 3 }).map((h) => h.textContent),
		).toEqual(ITEM_10_ROWS.map((row) => row.label));
		for (const { id, label } of ITEM_10_ROWS) {
			const plain = canvasElement.querySelector(`#${id}-plain > legend`);
			const legend = canvasElement.querySelector(`#${id}-heading > legend`);
			const heading = legend?.firstElementChild ?? null;
			await expect(heading).toHaveRole("heading");
			await expect(heading).toHaveAccessibleName(label);
			// the heading has the plain title's font, and its legend the plain
			// legend's size
			for (const prop of [
				"fontFamily",
				"fontSize",
				"fontWeight",
				"lineHeight",
				"letterSpacing",
				"color",
			] as const) {
				await expect(getComputedStyle(heading as Element)[prop]).toBe(
					getComputedStyle(plain as Element)[prop],
				);
			}
			await expectNear(rectOf(legend).width, rectOf(plain).width);
			await expectNear(rectOf(legend).height, rectOf(plain).height);
			// a long word wraps inside the frame
			await expect(rectOf(legend).right).toBeLessThanOrEqual(
				rectOf(legend?.parentElement ?? null).right,
			);
			// the asterisk and the dot follow the title on its line
			const mark = heading?.nextElementSibling ?? null;
			if (mark) {
				await expect(rectOf(mark).top).toBeLessThan(rectOf(heading).bottom);
				await expect(rectOf(mark).left).toBeGreaterThanOrEqual(
					rectOf(heading).right - 0.5,
				);
			}
		}
		await expect(
			within(section).getByRole("heading", {
				level: 3,
				name: "Service information",
			}),
		).toBeInTheDocument();
	},
};

export const Issue3462Item11RequiredAndModified: Story = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3462-ITEM-11: a required frame shows MUI's asterisk after its title, and its group is described as required before its error. A modified one shows the dirty marker's dot after the asterisk, as the outlined field above it does.",
			},
		},
	},
	render: () => (
		<div style={{ width: 400, display: "grid", gap: 16 }}>
			<TextFieldCC label={"Title"} required dirty fullWidth />
			<div>
				<GroupBox
					label={"Attachments"}
					required
					dirty
					aria-describedby={"attachments-error"}
				>
					<Button variant={"contained"}>Upload</Button>
				</GroupBox>
				<FormHelperTextCC id={"attachments-error"} error>
					At least one file is required
				</FormHelperTextCC>
			</div>
		</div>
	),
	play: async ({ canvas }) => {
		const group = await canvas.findByRole("group", {
			name: "Attachments (modified)",
		});
		await expect(group).toHaveAccessibleDescription(
			"Required At least one file is required",
		);
		const asterisk = group.querySelector("legend > .CcGroupBox-asterisk");
		await expect(asterisk).toBeVisible();
		await expect(asterisk).toHaveAttribute("aria-hidden", "true");
		// the dot follows the asterisk on the title's line, as on the text field
		const dot = asterisk?.nextElementSibling ?? null;
		await expect(dot).toBeVisible();
		await expect(rectOf(dot).left).toBeGreaterThanOrEqual(
			rectOf(asterisk).right,
		);
		await expect(rectOf(dot).top).toBeLessThan(rectOf(asterisk).bottom);
	},
};

export const Issue3462Item12SizesToContentInTallParent: Story = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3462-ITEM-12: a frame is as tall as its content in every parent, as MUI's `Card` and `Paper` are: in a side panel stretched to the height of a 400px tall form (left) and as the only child of a 300px tall parent (right).",
			},
		},
	},
	render: () => (
		<div style={{ width: 800, display: "flex", gap: 16 }}>
			<Grid container spacing={2} sx={{ flex: 1 }}>
				<Grid size={8}>
					<div style={{ height: 400 }}>form</div>
				</Grid>
				<Grid size={4}>
					<Paper
						data-testid={"panel"}
						sx={{ height: "100%", display: "flex", flexDirection: "column" }}
					>
						<GroupBox id={"side"} label={"Information"}>
							<div data-testid={"side-content"} style={{ height: 60 }}>
								Created yesterday
							</div>
						</GroupBox>
					</Paper>
				</Grid>
			</Grid>
			<div style={{ width: 200, height: 300 }}>
				<GroupBox id={"alone"} label={"Notes"}>
					<div data-testid={"alone-content"} style={{ height: 60 }}>
						none
					</div>
				</GroupBox>
			</div>
		</div>
	),
	play: async ({ canvasElement }) => {
		// the panel is stretched to the form's height
		const panel = rectOf(canvasElement.querySelector("[data-testid=panel]"));
		await expect(panel.height).toBeGreaterThan(390);
		for (const name of ["side", "alone"]) {
			const box = rectOf(canvasElement.querySelector("#" + name));
			const content = rectOf(
				canvasElement.querySelector(`[data-testid=${name}-content]`),
			);
			// 8px padding and the 1px border below the content
			await expectNear(box.bottom - content.bottom, 9);
		}
	},
};

export const Issue3462Item12EqualHeightInFlexGridItems: Story = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3462-ITEM-12: frames in Grid items with `display: flex` stretch to the row as flex items, so they are equally tall without a height of their own.",
			},
		},
	},
	render: () => (
		<div style={{ width: 600 }}>
			<Grid container spacing={2}>
				<Grid size={6} sx={{ display: "flex" }} data-testid={"item-short"}>
					<GroupBox id={"short"} label={"Password"}>
						<div style={{ height: 40 }}>Changed a year ago</div>
					</GroupBox>
				</Grid>
				<Grid size={6} sx={{ display: "flex" }}>
					<GroupBox id={"tall"} label={"Two-factor authentication"}>
						<div style={{ height: 200 }}>Not set up</div>
					</GroupBox>
				</Grid>
			</Grid>
		</div>
	),
	play: async ({ canvasElement }) => {
		const short = rectOf(canvasElement.querySelector("#short"));
		const tall = rectOf(canvasElement.querySelector("#tall"));
		const item = rectOf(
			canvasElement.querySelector("[data-testid=item-short]"),
		);
		await expectNear(short.top, tall.top);
		await expectNear(short.bottom, tall.bottom);
		await expectNear(short.bottom, item.bottom);
		await expectNear(short.width, item.width);
	},
};

/**
 * An outlined field and a frame with the same state, the message below each
 */
const StatePair = (props: { state: "error" | "warning" }) => {
	const { state } = props;
	const error = state === "error";
	const warning = state === "warning";
	const message = error ? "At least one file is required" : "No invoice yet";
	return (
		<div style={{ display: "grid", gap: 16 }} data-testid={state}>
			<TextFieldCC
				label={"Title"}
				error={error}
				warning={warning}
				helperText={error ? "Title is required" : "Title is short"}
				fullWidth
			/>
			<div>
				<GroupBox
					label={"Attachments"}
					required
					error={error}
					warning={warning}
					aria-describedby={`attachments-${state}`}
				>
					<Button variant={"contained"}>Upload</Button>
				</GroupBox>
				<FormHelperTextCC
					id={`attachments-${state}`}
					error={error}
					warning={warning}
				>
					{message}
				</FormHelperTextCC>
			</div>
		</div>
	);
};

export const Issue3462Item13ErrorAndWarningLikeOutlinedFields: Story = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3462-ITEM-13: a frame in error or with a warning draws its border and its title in the colours an outlined field draws its outline and label in, with `error` and `warning`. The message goes below the frame, as below the outlined field, and is the group's description.",
			},
		},
	},
	render: () => (
		<div style={{ width: 400, display: "grid", gap: 32 }}>
			<StatePair state={"error"} />
			<StatePair state={"warning"} />
		</div>
	),
	play: async ({ canvasElement }) => {
		for (const state of ["error", "warning"]) {
			const pair = within(
				canvasElement.querySelector<HTMLElement>(`[data-testid=${state}]`)!,
			);
			const field = pair
				.getByRole("textbox", { name: "Title" })
				.closest(".MuiFormControl-root")!;
			const outline = field.querySelector(".MuiOutlinedInput-notchedOutline")!;
			const label = field.querySelector("label")!;
			const group = pair.getByRole("group", { name: "Attachments" });
			const legend = group.querySelector("legend")!;
			const frame = getComputedStyle(group);
			await expect(frame.borderTopColor).toBe(
				getComputedStyle(outline).borderTopColor,
			);
			await expect(frame.borderBottomColor).toBe(frame.borderTopColor);
			await expect(getComputedStyle(legend).color).toBe(
				getComputedStyle(label).color,
			);
			// the asterisk is part of the title, in its colour
			await expect(
				getComputedStyle(legend.querySelector(".CcGroupBox-asterisk")!).color,
			).toBe(getComputedStyle(label).color);
			await expect(group).toHaveAccessibleDescription(
				`Required ${state === "error" ? "At least one file is required" : "No invoice yet"}`,
			);
		}
	},
};

const DARK_THEME = createTheme({ palette: { mode: "dark" } });
/**
 * A theme of CSS variables with both color schemes, the light one first: an
 * element with the class `scheme-dark` gives its subtree the dark one, while
 * the theme's `palette.mode` stays `"light"`
 */
const SCHEMES_THEME = createTheme({
	cssVariables: { colorSchemeSelector: ".scheme-%s" },
	colorSchemes: { light: true, dark: true },
});
// keep the provider's color scheme off the page and out of the storage; MUI
// types colorSchemeNode only for apps that declare their CSS variables in its
// types
const SCHEME_IN_STORY_ONLY = { colorSchemeNode: null, storageManager: null };

/**
 * An outlined field with a value, so its label is shrunk into the outline,
 * above a framed field, on the palette's paper
 */
const OutlinedFieldAndFrame = (props: { testId: string }) => (
	<Paper
		data-testid={props.testId}
		elevation={0}
		sx={{ padding: 2, display: "grid", gap: 2 }}
	>
		<TextField label={"Title"} defaultValue={"Annual report"} />
		<GroupBox label={"Attachments"}>
			<Typography variant={"body2"}>report.pdf</Typography>
		</GroupBox>
	</Paper>
);

export const Issue3462Item14LooksLikeOutlinedFields: Story = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3462-ITEM-14: a frame draws its border in the colour of an outlined field's outline and its title like the outlined field's shrunk label: in `text.secondary`, at three quarters of the text's size. Both follow the palette: a light one, a dark one, and the dark color scheme of a theme of CSS variables whose default scheme is light.",
			},
		},
	},
	render: () => (
		<div style={{ width: 400, display: "grid", gap: 16 }}>
			<OutlinedFieldAndFrame testId={"light"} />
			<ThemeProvider theme={DARK_THEME}>
				<OutlinedFieldAndFrame testId={"dark"} />
			</ThemeProvider>
			<ThemeProvider theme={SCHEMES_THEME} {...SCHEME_IN_STORY_ONLY}>
				<div className={"scheme-dark"}>
					<OutlinedFieldAndFrame testId={"dark-scheme"} />
				</div>
			</ThemeProvider>
		</div>
	),
	play: async ({ canvasElement }) => {
		const borders: string[] = [];
		for (const id of ["light", "dark", "dark-scheme"]) {
			const panel = canvasElement.querySelector<HTMLElement>(
				`[data-testid=${id}]`,
			)!;
			const outline = getComputedStyle(
				panel.querySelector(".MuiOutlinedInput-notchedOutline")!,
			);
			const label = getComputedStyle(panel.querySelector("label")!);
			const group = within(panel).getByRole("group", { name: "Attachments" });
			const frame = getComputedStyle(group);
			const legend = getComputedStyle(group.querySelector("legend")!);
			await expect(frame.borderTopColor).toBe(outline.borderTopColor);
			await expect(frame.borderBottomColor).toBe(outline.borderTopColor);
			await expect(legend.color).toBe(label.color);
			// MUI shrinks the label with transform: scale(0.75); the title is set
			// in that size
			await expect(new DOMMatrix(label.transform).a).toBe(0.75);
			await expect(parseFloat(legend.fontSize)).toBe(
				0.75 * parseFloat(label.fontSize),
			);
			borders.push(frame.borderTopColor);
		}
		// the frame follows the palette's mode, and the color scheme in effect
		await expect(borders[0]).not.toBe(borders[1]);
		await expect(borders[0]).not.toBe(borders[2]);
	},
};
