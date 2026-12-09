import React, { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
// eslint-disable-next-line import/no-unresolved
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { createTheme, styled, ThemeProvider } from "@mui/material";
import MultiImage, { MultiImageImage, MultiImageProps } from "./MultiImage";
import ImageBox from "./ImageBox";
import {
	edgesPast,
	pageScrollsSideways,
} from "../../../stories/test-utils/hiddenTextLayout";

const svg = (width: number, height: number, body: string) =>
	"data:image/svg+xml;base64," +
	btoa(
		`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${body}</svg>`,
	);

const solid = (color: string, width = 160, height = 120) =>
	svg(
		width,
		height,
		`<rect width="${width}" height="${height}" fill="${color}"/>`,
	);

// graphics of the add and camera tiles: the library ships none, apps pass their own
const ADD_TILE = svg(
	64,
	64,
	'<rect width="64" height="64" fill="#eeeeee"/><path d="M32 16v32M16 32h32" stroke="#616161" stroke-width="6"/>',
);

const CAMERA_TILE = svg(
	64,
	64,
	'<rect width="64" height="64" fill="#eeeeee"/><circle cx="32" cy="34" r="12" fill="#616161"/>',
);

const COLORS = ["#e53935", "#43a047", "#1e88e5", "#fdd835", "#8e24aa"];

const makeImages = (count: number): MultiImageImage[] =>
	Array.from({ length: count }, (_, i) => ({
		id: `img-${i}`,
		image: solid(COLORS[i % COLORS.length]),
		name: `photo-${i + 1}.png`,
	}));

type OwnerArgs = Omit<MultiImageProps, "images" | "primary"> & {
	/** the images the owner starts with */
	initialImages: MultiImageImage[];
	/** the primary image id the owner starts with */
	initialPrimary: string | null;
	/** style of the box around the field */
	box?: React.CSSProperties;
};

/**
 * Holds images and primary like a form does: what the callbacks deliver is passed back
 */
const Owner = (args: OwnerArgs) => {
	const {
		initialImages,
		initialPrimary,
		box,
		onChange,
		onPrimaryChange,
		...rest
	} = args;
	const [images, setImages] = useState(initialImages);
	const [primary, setPrimary] = useState(initialPrimary);
	return (
		<div style={box ?? { width: 300 }}>
			<MultiImage
				{...rest}
				images={images}
				primary={primary}
				onChange={(name, list) => {
					onChange?.(name, list);
					setImages(list);
				}}
				onPrimaryChange={(name, id) => {
					onPrimaryChange?.(name, id);
					setPrimary(id);
				}}
			/>
		</div>
	);
};

// Every ImageBox image is alt="" but gets an aria-label from its file-name Tooltip, which
// axe reports as presentation-role-conflict (ISSUE-3491-ITEM-27, pinned by Issue3491Item27ImagesHaveNoRoleConflict).
// The other rules gate these stories.
const AXE_GATE = {
	a11y: {
		test: "error",
		config: { rules: [{ id: "presentation-role-conflict", enabled: false }] },
	},
} as const;

const pageBox = (canvasElement: HTMLElement) => {
	const box = canvasElement.querySelector<HTMLElement>(
		'[class*="CcMultiImage-root"] [class*="CcImageBox-root"]',
	);
	if (!box) throw new Error("no page preview");
	return box;
};

const openFullScreen = async (canvasElement: HTMLElement) => {
	pageBox(canvasElement).click();
	return within(document.body).findByRole("dialog");
};

const openEditDialog = async (canvasElement: HTMLElement) => {
	within(canvasElement).getByText("Edit").click();
	return within(document.body).findByRole("dialog");
};

const rectOf = (element: Element | null) => {
	if (!element) throw new Error("element not found");
	return element.getBoundingClientRect();
};

const activeDot = (root: HTMLElement) =>
	Array.from(
		root.querySelectorAll('[class*="CcImageDots-imageDot"]'),
	).findIndex((dot) => dot.classList.contains("Mui-active"));

/**
 * Reads back what the zoom hook wrote into the image's transform. Browsers may shorten
 * `translate(x, 0px)` to `translate(x)`.
 */
const readScale = (image: HTMLImageElement) => {
	const match = /scale\(([-\d.e]+)\)/.exec(image.style.transform);
	return match ? parseFloat(match[1]) : 1;
};

type Rgba = { r: number; g: number; b: number; a: number };
const parseColor = (color: string): Rgba => {
	const [r, g, b, a = 1] = (color.match(/[\d.]+/g) ?? []).map(Number);
	return { r, g, b, a };
};
const over = (fg: Rgba, bg: Rgba): Rgba => ({
	r: fg.r * fg.a + bg.r * (1 - fg.a),
	g: fg.g * fg.a + bg.g * (1 - fg.a),
	b: fg.b * fg.a + bg.b * (1 - fg.a),
	a: 1,
});
const luminance = (c: Rgba) => {
	const channel = (v: number) => {
		const s = v / 255;
		return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
	};
	return 0.2126 * channel(c.r) + 0.7152 * channel(c.g) + 0.0722 * channel(c.b);
};
const contrast = (a: Rgba, b: Rgba) => {
	const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return (hi + 0.05) / (lo + 0.05);
};

const meta: Meta<OwnerArgs> = {
	title: "Standalone/FileUpload/MultiImage",
	parameters: {
		docs: {
			description: {
				component:
					"A gallery field: the page shows one image at a time (the primary one first) with Previous/Next, swipe and dots, and a click opens a full-screen view with zoom and rotation. When editable, Edit opens a dialog to add, remove, replace (Replace, or drop a file onto an image) and choose the primary image. Fully controlled: every change goes through onChange/onPrimaryChange. The stories hold the images in state, like a form.",
			},
		},
	},
	args: {
		label: "Device photos",
		name: "photos",
		uploadImage: ADD_TILE,
		captureImage: CAMERA_TILE,
		initialImages: makeImages(3),
		initialPrimary: "img-0",
		previewSize: 256,
		readOnly: false,
		disableRotation: false,
		onChange: fn(),
		onPrimaryChange: fn(),
		onError: fn(),
	},
	argTypes: {
		label: {
			control: "text",
			description:
				'Frame title and group name, and part of the edit dialog\'s title ("<label>: edit images")',
		},
		editLabel: {
			control: "text",
			description:
				'Text of the control that opens the edit dialog. Default "Edit"',
		},
		previewSize: {
			control: "number",
			description:
				"Width and height in px of each tile in the edit dialog (not the page preview). Default 256",
		},
		maxImages: {
			control: "number",
			description:
				"Maximum number of images; unset or 0 is no limit. At the limit the edit dialog hides its add and camera tiles, and a pick or drop with more images than may still be added is refused through onError or an error dialog",
		},
		capture: {
			control: "inline-radio",
			options: [false, "user", "environment"],
			description:
				"Adds a camera tile to the edit dialog on devices that support capture. Desktop browsers (and this Storybook) never show it.",
		},
		convertImagesTo: { control: "text" },
		readOnly: {
			control: "boolean",
			description: "Hides Edit and the edit dialog and ignores drops",
		},
		disableRotation: {
			control: "boolean",
			description: "Hides the rotate buttons of the full-screen views",
		},
		uploadImage: {
			control: false,
			description:
				"URL of the add tile's graphic; also the empty field's picture",
		},
		captureImage: {
			control: false,
			description: "URL of the camera tile's graphic",
		},
		placeholderImage: { control: "text" },
		initialImages: { control: false },
		initialPrimary: { control: "text" },
		onChange: {
			description:
				"Called with the field name and the whole new list after an add, remove or replace",
		},
		onPrimaryChange: {
			description: "Called with the field name and the new primary image id",
		},
		onError: {
			description:
				"Called when a picked image cannot be decoded or encoded, or a selection would take the field beyond maxImages; replaces the error dialog",
		},
		onDelete: { control: false },
		additionalDialogContent: { control: false },
		classes: { control: false },
		subClasses: { control: false },
	},
	render: (args) => <Owner {...args} />,
};
export default meta;

type Story = StoryObj<OwnerArgs>;

// ---------------------------------------------------------------------------
// Bug stories: each asserts the expected behavior and fails until its BUGS.md entry is fixed
// ---------------------------------------------------------------------------

export const Issue3491Item1EditDialogIsKeyboardOperable: Story = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3491-ITEM-1: in the edit dialog the Remove buttons are visibility: hidden until the mouse hovers the tile, the add and camera tiles are images in divs, and make primary is a clickable div. Keyboard and screen-reader users can only close the dialog. Expected: a visible, focusable Remove button per image that works with Enter.",
			},
		},
	},
	play: async ({ canvasElement, args }) => {
		const dialog = await openEditDialog(canvasElement);
		const remove = within(dialog).getAllByLabelText("Remove image")[1];
		// the dialog fades in
		await waitFor(() => expect(remove).toBeVisible());
		remove.focus();
		await expect(remove).toHaveFocus();
		await userEvent.keyboard("{Enter}");
		await waitFor(() => expect(args.onChange).toHaveBeenCalledTimes(1));
	},
};

export const Issue3491Item2PageIsKeyboardOperable: Story = {
	args: { readOnly: true, initialPrimary: "img-1" },
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3491-ITEM-2: the page preview opens the full-screen view on click only (a div), Previous and Next are hidden until hovered, and the dots are divs. Expected: a button named after the shown image opens the view with Enter, and focus returns to it on close.",
			},
		},
	},
	play: async ({ canvas }) => {
		const opener = canvas.getByRole("button", { name: /photo-2\.png/ });
		opener.focus();
		await userEvent.keyboard("{Enter}");
		await within(document.body).findByRole("dialog");
		await userEvent.keyboard("{Escape}");
		await waitFor(() =>
			expect(within(document.body).queryByRole("dialog")).toBeNull(),
		);
		await expect(opener).toHaveFocus();
		await expect(
			canvas.getByRole("button", { name: "Next image" }),
		).toBeVisible();
	},
};

/** The edit dialog's actions, in tab order, as their visible text or aria-label reads */
/**
 * Width in px of the focus ring a control shows: its outline, or a border or outline drawn
 * by its ::after over what the control contains
 */
const focusRingWidth = (element: Element) => {
	const own = getComputedStyle(element);
	const after = getComputedStyle(element, "::after");
	return Math.max(
		own.outlineStyle === "none" ? 0 : parseFloat(own.outlineWidth),
		after.outlineStyle === "none" ? 0 : parseFloat(after.outlineWidth),
		after.borderTopStyle === "none" ? 0 : parseFloat(after.borderTopWidth),
	);
};

const EDIT_DIALOG_STOPS = [
	"Close",
	...["Primary image", "Replace image", "Remove image"],
	...["Set as primary image", "Replace image", "Remove image"],
	...["Set as primary image", "Replace image", "Remove image"],
	"Add image",
];

export const Issue3491Item1EveryActionIsATabStop: Story = {
	parameters: {
		...AXE_GATE,
		docs: {
			description: {
				story:
					"ISSUE-3491-ITEM-1: Tab reaches every action of the edit dialog, each one visible and with a focus outline: per image make primary, Replace and Remove, then the add tile. Space on another image's star makes that image primary, and focus stays on the star.",
			},
		},
	},
	play: async ({ canvasElement, args }) => {
		const dialog = await openEditDialog(canvasElement);
		// the dialog fades in and takes focus
		await waitFor(() =>
			expect(
				within(dialog).getByRole("button", { name: "Close" }),
			).toBeVisible(),
		);
		await waitFor(() =>
			expect(dialog.parentElement?.contains(document.activeElement)).toBe(true),
		);
		const reached: string[] = [];
		for (let step = 0; step < 30; step++) {
			await userEvent.tab();
			const focused = document.activeElement as HTMLElement;
			await expect(dialog.contains(focused)).toBe(true);
			await expect(focused).toBeVisible();
			const text = focused.getAttribute("aria-label") ?? focused.textContent;
			if (!text || !EDIT_DIALOG_STOPS.includes(text)) continue;
			reached.push(text);
			if (text !== "Close") {
				await expect(
					focusRingWidth(focused),
					`${text}: focus ring`,
				).toBeGreaterThanOrEqual(2);
			}
			if (text === "Add image") break;
		}
		await expect(reached).toEqual(EDIT_DIALOG_STOPS);

		const star = within(dialog).getAllByRole("button", { name: /primary/i })[1];
		await expect(star).toHaveAttribute("aria-pressed", "false");
		star.focus();
		await userEvent.keyboard(" ");
		await waitFor(() =>
			expect(args.onPrimaryChange).toHaveBeenCalledWith("photos", "img-1"),
		);
		await expect(star).toHaveAttribute("aria-pressed", "true");
		await expect(star).toHaveFocus();
	},
};

/** The element a pointer at the centre of the given element would hit */
const hitAtCentre = (element: Element) => {
	const rect = element.getBoundingClientRect();
	return document.elementFromPoint(
		rect.left + rect.width / 2,
		rect.top + rect.height / 2,
	);
};

const PAGE_STOPS = [
	"Open photo-2.png in full screen",
	"Previous image",
	"Next image",
	"Image 1 of 3",
	"Image 2 of 3",
	"Image 3 of 3",
	"Edit",
];

export const Issue3491Item2EveryViewingControlIsATabStop: Story = {
	args: { initialPrimary: "img-1" },
	parameters: {
		...AXE_GATE,
		docs: {
			description: {
				story:
					"ISSUE-3491-ITEM-2: Tab reaches every viewing control of the page, each one visible: the button that opens the shown image in full screen, Previous, Next and a dot per image. The open button and the dots show a focus ring. Enter on a dot shows its image. In the full-screen view the dots are buttons too, and Escape gives focus back to the open button.",
			},
		},
	},
	play: async ({ canvas, canvasElement }) => {
		const root = canvasElement.querySelector<HTMLElement>(
			'[class*="CcMultiImage-root"]',
		);
		if (!root) throw new Error("no field");
		// Previous and Next lie over the open button, so a click on them reaches them
		for (const name of ["Previous image", "Next image"]) {
			const button = canvas.getByRole("button", { name });
			await expect(button.contains(hitAtCentre(button))).toBe(true);
		}
		const reached: string[] = [];
		for (let step = 0; step < PAGE_STOPS.length; step++) {
			await userEvent.tab();
			const focused = document.activeElement as HTMLElement;
			await expect(root.contains(focused)).toBe(true);
			await expect(focused).toBeVisible();
			const text = focused.getAttribute("aria-label") ?? focused.textContent;
			reached.push(text ?? "");
			if (text?.startsWith("Open") || text?.startsWith("Image")) {
				await expect(
					focusRingWidth(focused),
					`${text}: focus ring`,
				).toBeGreaterThanOrEqual(2);
			}
		}
		await expect(reached).toEqual(PAGE_STOPS);

		const lastDot = canvas.getByRole("button", { name: "Image 3 of 3" });
		lastDot.focus();
		await userEvent.keyboard("{Enter}");
		await expect(lastDot).toHaveAttribute("aria-current", "true");
		const opener = canvas.getByRole("button", {
			name: "Open photo-3.png in full screen",
		});

		opener.focus();
		await userEvent.keyboard("{Enter}");
		const view = await within(document.body).findByRole("dialog");
		const dot = within(view).getByRole("button", { name: "Image 1 of 3" });
		// the dialog fades in
		await waitFor(() => expect(dot).toBeVisible());
		dot.focus();
		await userEvent.keyboard("{Enter}");
		await expect(dot).toHaveAttribute("aria-current", "true");
		await userEvent.keyboard("{Escape}");
		await waitFor(() =>
			expect(within(document.body).queryByRole("dialog")).toBeNull(),
		);
		await expect(
			canvas.getByRole("button", { name: "Open photo-1.png in full screen" }),
		).toHaveFocus();
	},
};

export const Issue3491Item2ImageBoxOpensByKeyboard: StoryObj = {
	parameters: {
		...AXE_GATE,
		docs: {
			description: {
				story:
					"ISSUE-3491-ITEM-2: ImageBox on its own, as SCF shows a walk photo, is a button named after the image: Tab shows its focus ring, Enter opens the full-screen view, and Escape gives focus back to it.",
			},
		},
	},
	render: () => (
		<ImageBox
			image={solid("#43a047")}
			fileName={"Type plate"}
			width={96}
			height={96}
		/>
	),
	play: async ({ canvas }) => {
		await userEvent.tab();
		const opener = canvas.getByRole("button", {
			name: "Open Type plate in full screen",
		});
		await expect(opener).toHaveFocus();
		await expect(focusRingWidth(opener)).toBeGreaterThanOrEqual(2);
		await userEvent.keyboard("{Enter}");
		await within(document.body).findByRole("dialog");
		await userEvent.keyboard("{Escape}");
		await waitFor(() =>
			expect(within(document.body).queryByRole("dialog")).toBeNull(),
		);
		await expect(opener).toHaveFocus();
	},
};

export const Issue3491Item7SwipesThroughAllImages: Story = {
	args: { readOnly: true, initialImages: makeImages(5) },
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3491-ITEM-7: a horizontal swipe (trackpad, shift+wheel, arrow keys on the pane) scrolls the pane to its edge, which switches the image. From the third image on the pane is no longer re-centred, so further swipes do nothing and the picture stays shifted by 30px. Expected: one image per swipe, through all images, with the picture centred after each.",
			},
		},
	},
	play: async ({ canvasElement }) => {
		const pane = canvasElement.querySelector<HTMLElement>(
			'[class*="CcImageBox-swipeListener"]',
		);
		if (!pane) throw new Error("no swipe pane");
		for (let shown = 1; shown <= 4; shown++) {
			pane.scrollTo(pane.scrollWidth, 0);
			await waitFor(() => expect(activeDot(canvasElement)).toBe(shown));
			// re-centred: the 30px swipe margin on the left is scrolled away again
			await waitFor(() => expect(pane.scrollLeft).toBe(30));
		}
	},
};

export const Issue3491Item9FullScreenViewHasAName: Story = {
	args: { readOnly: true },
	parameters: {
		a11y: {
			test: "error",
			options: { runOnly: { type: "rule", values: ["aria-dialog-name"] } },
		},
		docs: {
			description: {
				story:
					'ISSUE-3491-ITEM-9: the full-screen view points aria-labelledby at an id no element carries, so it is an unnamed dialog (axe aria-dialog-name), and its image is alt="". Expected: the dialog and its image are named after the shown file.',
			},
		},
	},
	play: async ({ canvasElement }) => {
		await openFullScreen(canvasElement);
	},
};

const LONG_LABEL = "Type plate and Seriennummernschildbeschriftungen";

export const Issue3491Item9EditDialogTitleFitsAPhone: Story = {
	args: { label: LONG_LABEL },
	globals: { viewport: { value: "mobile1", isRotated: false } },
	parameters: {
		...AXE_GATE,
		docs: {
			description: {
				story:
					'ISSUE-3491-ITEM-9: the edit dialog is titled after the field ("<label>: edit images"), in an h2 that names it, with Close beside the title, not in it. On a phone a long title wraps, a word too long for a line breaks, and Close stays in the dialog, at the top beside the title.',
			},
		},
	},
	play: async ({ canvasElement }) => {
		const dialog = await openEditDialog(canvasElement);
		const title = within(dialog).getByRole("heading", { level: 2 });
		const close = within(dialog).getByRole("button", { name: "Close" });
		// the dialog fades in
		await waitFor(() => expect(close).toBeVisible());
		await expect(title).toBeVisible();
		await expect(title).toHaveTextContent(`${LONG_LABEL}: edit images`);
		await expect(dialog).toHaveAccessibleName(`${LONG_LABEL}: edit images`);
		await expect(title.contains(close)).toBe(false);
		// the title's text, which can run past its box
		const text = document.createRange();
		text.selectNodeContents(title);
		const textBox = text.getBoundingClientRect();
		const paper = dialog.getBoundingClientRect();
		await expect(textBox.left).toBeGreaterThanOrEqual(paper.left);
		await expect(edgesPast(close, dialog)).toEqual([]);
		// beside the title, not over it
		const closeBox = close.getBoundingClientRect();
		await expect(closeBox.left).toBeGreaterThanOrEqual(
			Math.max(title.getBoundingClientRect().right, textBox.right),
		);
		// precondition: the title wraps onto more lines than Close is high
		await expect(textBox.height).toBeGreaterThan(closeBox.height);
		await expect(closeBox.top).toBeLessThanOrEqual(textBox.top + 1);
		await expect(pageScrollsSideways()).toBe(false);
	},
};

export const Issue3491Item37ActiveDotStaysVisible: Story = {
	args: {
		readOnly: true,
		initialImages: makeImages(30),
		initialPrimary: "img-25",
	},
	parameters: {
		...AXE_GATE,
		docs: {
			description: {
				story:
					'ISSUE-3491-ITEM-37: with 30 images in a 300px field the dots do not fit in one row, so a counter shows the position of the shown image instead ("26 / 30", read as "Image 26 of 30") and Next moves it on. In a field wide enough for all of them the dots come back, the shown image\'s dot filled and in view.',
			},
		},
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const dots = () =>
			Array.from(
				canvasElement.querySelectorAll('[class*="CcImageDots-imageDot"]'),
			);
		const root = () =>
			rectOf(canvasElement.querySelector('[class*="CcImageDots-root"]'));
		await expect(dots()).toHaveLength(30);
		for (const dot of dots()) await expect(dot).not.toBeVisible();
		await expect(canvas.queryAllByRole("button", { name: /^Image / })).toEqual(
			[],
		);
		const counter = canvas.getByText("26 / 30");
		await expect(counter).toBeVisible();
		await expect(counter).toHaveAttribute("aria-hidden", "true");
		await expect(canvas.getByText("Image 26 of 30")).toBeInTheDocument();
		const text = rectOf(counter);
		await expect(text.left).toBeGreaterThanOrEqual(root().left);
		await expect(text.right).toBeLessThanOrEqual(root().right);

		await userEvent.click(canvas.getByRole("button", { name: "Next image" }));
		await expect(await canvas.findByText("27 / 30")).toBeVisible();
		await expect(canvas.getByText("Image 27 of 30")).toBeInTheDocument();

		// a field wide enough for 30 dots shows them again
		const field = canvasElement.querySelector<HTMLElement>(
			'[class*="CcMultiImage-root"]',
		)?.parentElement;
		if (!field) throw new Error("no field box");
		field.style.width = "900px";
		await waitFor(() => expect(dots()[26]).toBeVisible());
		await expect(canvas.queryByText("27 / 30")).toBeNull();
		await expect(
			canvas.getByRole("button", { name: "Image 27 of 30" }),
		).toHaveAttribute("aria-current", "true");
		const active = rectOf(dots()[26]);
		await expect(active.left).toBeGreaterThanOrEqual(root().left);
		await expect(active.right).toBeLessThanOrEqual(root().right);
		const last = rectOf(dots()[29]);
		await expect(last.right).toBeLessThanOrEqual(root().right);

		// and narrowed again, the counter
		field.style.width = "300px";
		await expect(await canvas.findByText("27 / 30")).toBeVisible();
		await expect(dots()[26]).not.toBeVisible();
	},
};

/** The full-screen view the page preview opens */
const openPageFullScreen = async (canvasElement: HTMLElement) => {
	await userEvent.click(
		within(canvasElement).getByRole("button", { name: /in full screen$/ }),
	);
	return within(document.body).findByRole("dialog");
};

export const Issue3491Item37FullScreenDotsFitTheView: Story = {
	args: {
		readOnly: true,
		initialImages: makeImages(30),
		initialPrimary: "img-25",
	},
	parameters: {
		// the full-screen view fails scrollable-region-focusable (ISSUE-3491-ITEM-30)
		a11y: { test: "todo" },
		docs: {
			description: {
				story:
					"ISSUE-3491-ITEM-37: the full-screen view is wider than the field: the 30 dots fit in it, all inside the view, the shown image's filled.",
			},
		},
	},
	play: async ({ canvasElement }) => {
		const dialog = await openPageFullScreen(canvasElement);
		const view = rectOf(
			dialog.querySelector('[class*="CcImageBox-fullScreenImageWrapper"]'),
		);
		const dots = Array.from(
			dialog.querySelectorAll('[class*="CcImageDots-imageDot"]'),
		);
		await expect(dots).toHaveLength(30);
		await waitFor(() => expect(dots[25]).toBeVisible());
		await expect(dots[25]).toHaveAttribute("aria-current", "true");
		await expect(rectOf(dots[0]).left).toBeGreaterThanOrEqual(view.left);
		await expect(rectOf(dots[29]).right).toBeLessThanOrEqual(view.right);
		await expect(within(dialog).queryByText("26 / 30")).toBeNull();
		// the row spans the view, but beside the dots the pointer reaches the image's pane
		const dot = rectOf(dots[0]);
		const y = (dot.top + dot.bottom) / 2;
		const beside = document.elementFromPoint(view.left + 8, y);
		await expect(
			beside?.closest('[class*="CcImageBox-imageDotsWrapper"]'),
		).toBeNull();
		await expect(document.elementFromPoint((dot.left + dot.right) / 2, y)).toBe(
			dots[0],
		);
	},
};

export const Issue3491Item37FullScreenCounterWhenDotsDoNotFit: Story = {
	args: {
		readOnly: true,
		initialImages: makeImages(80),
		initialPrimary: "img-25",
	},
	parameters: {
		// the full-screen view fails scrollable-region-focusable (ISSUE-3491-ITEM-30)
		a11y: { test: "todo" },
		docs: {
			description: {
				story:
					'ISSUE-3491-ITEM-37: 80 dots do not fit in the full-screen view either: its counter, centred under the image, shows "26 / 80", and the hidden dots do not make the view scroll sideways.',
			},
		},
	},
	play: async ({ canvasElement }) => {
		const dialog = await openPageFullScreen(canvasElement);
		const view = rectOf(
			dialog.querySelector('[class*="CcImageBox-fullScreenImageWrapper"]'),
		);
		const counter = await within(dialog).findByText("26 / 80");
		// the dialog fades in
		await waitFor(() => expect(counter).toBeVisible());
		await expect(
			within(dialog).getByText("Image 26 of 80"),
		).toBeInTheDocument();
		const text = rectOf(counter);
		const centre = (text.left + text.right) / 2;
		await expect(
			Math.abs(centre - (view.left + view.width / 2)),
		).toBeLessThanOrEqual(1);
		for (const dot of dialog.querySelectorAll(
			'[class*="CcImageDots-imageDot"]',
		))
			await expect(dot).not.toBeVisible();
		const content = dialog.querySelector<HTMLElement>(
			'[class*="MuiDialogContent-root"]',
		);
		if (!content) throw new Error("no dialog content");
		await expect(content.scrollWidth).toBeLessThanOrEqual(content.clientWidth);
		await userEvent.click(
			within(dialog).getByRole("button", { name: "Next image" }),
		);
		await expect(await within(dialog).findByText("27 / 80")).toBeVisible();
	},
};

export const Issue3491Item12ZoomsByKeyboard: Story = {
	args: { readOnly: true },
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3491-ITEM-12: the full-screen view zooms and pans by wheel, pinch and drag only. A keyboard user can rotate the image but never enlarge it, e.g. to read a type plate. Expected: a zoom-in button, or the + key, zooms in.",
			},
		},
	},
	play: async ({ canvasElement }) => {
		const dialog = await openFullScreen(canvasElement);
		const image = dialog.querySelector("img");
		if (!image) throw new Error("no image");
		const zoomIn = within(dialog).queryByRole("button", { name: /zoom in/i });
		if (zoomIn) {
			zoomIn.focus();
			await userEvent.keyboard("{Enter}");
		} else {
			within(dialog).getByRole("button", { name: "Close" }).focus();
			await userEvent.keyboard("+");
		}
		await expect(readScale(image)).toBeGreaterThan(1);
	},
};

const FULL_SCREEN_TOOLBAR = [
	"Rotate left",
	"Rotate right",
	"Zoom in",
	"Zoom out",
	"Reset zoom",
];

/** The full-screen toolbar's buttons sit in one row, apart from each other and from Close */
const expectFullScreenToolbarRow = async (dialog: HTMLElement) => {
	const view = within(dialog);
	const boxes = FULL_SCREEN_TOOLBAR.map((name) =>
		view.getByRole("button", { name }).getBoundingClientRect(),
	);
	const close = view
		.getByRole("button", { name: "Close" })
		.getBoundingClientRect();
	for (let i = 1; i < boxes.length; i++) {
		await expect(boxes[i].top, FULL_SCREEN_TOOLBAR[i]).toBeCloseTo(
			boxes[0].top,
		);
		await expect(boxes[i].left, FULL_SCREEN_TOOLBAR[i]).toBeGreaterThanOrEqual(
			boxes[i - 1].right,
		);
	}
	await expect(boxes[0].left).toBeGreaterThanOrEqual(0);
	await expect(boxes[boxes.length - 1].right).toBeLessThanOrEqual(close.left);
	await expect(close.right).toBeLessThanOrEqual(window.innerWidth);
};

const readTranslateX = (image: HTMLImageElement) => {
	const match = /translate\(([-\d.e]+)px/.exec(image.style.transform);
	return match ? parseFloat(match[1]) : 0;
};

/**
 * The full-screen view zooms and pans like the image preview: Zoom in, Zoom out and Reset
 * zoom right of the rotate buttons, + and - zoom, the arrow keys pan while zoomed in (and
 * leave the shown image alone), 0 resets. The grab cursor shows only while zoomed in, and
 * the next image starts at 1× again.
 */
export const Issue3490Item8FullScreenZoomsAndPansByKeyboard: Story = {
	args: { readOnly: true },
	parameters: {
		a11y: {
			test: "error",
			options: { runOnly: { type: "rule", values: ["button-name"] } },
		},
	},
	play: async ({ canvasElement }) => {
		const dialog = await openFullScreen(canvasElement);
		const view = within(dialog);
		const image = dialog.querySelector("img");
		if (!image?.parentElement) throw new Error("no image");
		const container = image.parentElement;
		// the dialog fades in and takes focus
		await waitFor(() =>
			expect(dialog.parentElement?.contains(document.activeElement)).toBe(true),
		);
		await expectFullScreenToolbarRow(dialog);
		await expect(getComputedStyle(container).cursor).not.toBe("grab");

		await userEvent.keyboard("+");
		await expect(readScale(image)).toBeCloseTo(1.5);
		await expect(getComputedStyle(container).cursor).toBe("grab");
		await userEvent.keyboard("{ArrowRight}");
		await expect(readTranslateX(image)).toBeLessThan(0);
		await expect(
			view.getByRole("button", { name: "Image 1 of 3" }),
		).toHaveAttribute("aria-current", "true");
		await userEvent.keyboard("-");
		await expect(readScale(image)).toBe(1);
		await expect(getComputedStyle(container).cursor).not.toBe("grab");

		await userEvent.click(view.getByRole("button", { name: "Zoom in" }));
		await userEvent.click(view.getByRole("button", { name: "Zoom in" }));
		await expect(readScale(image)).toBeCloseTo(2.25);
		await userEvent.click(view.getByRole("button", { name: "Zoom out" }));
		await expect(readScale(image)).toBeCloseTo(1.5);
		await userEvent.click(view.getByRole("button", { name: "Reset zoom" }));
		await expect(readScale(image)).toBe(1);

		await userEvent.keyboard("+");
		await userEvent.click(view.getByRole("button", { name: "Next image" }));
		await waitFor(() =>
			expect(
				view.getByRole("button", { name: "Image 2 of 3" }),
			).toHaveAttribute("aria-current", "true"),
		);
		const next = dialog.querySelector("img");
		if (!next?.parentElement) throw new Error("no image");
		await expect(readScale(next)).toBe(1);
		await expect(getComputedStyle(next.parentElement).cursor).not.toBe("grab");
	},
};

/** At phone width the full-screen toolbar fits in one row left of Close */
export const Issue3490Item8FullScreenToolbarFitsAPhone: Story = {
	globals: { viewport: { value: "mobile1", isRotated: false } },
	args: { readOnly: true },
	play: async ({ canvasElement }) => {
		const dialog = await openFullScreen(canvasElement);
		await expect(window.innerWidth).toBe(320);
		await expectFullScreenToolbarRow(dialog);
	},
};

/**
 * In the full-screen view the browser may pan from the image at 1×, so one finger still swipes
 * to the next image, but never pinch-zooms the page over it; zoomed in, it does neither and
 * one finger pans the image.
 */
export const Issue3490Item19FullScreenPinchLeavesPageZoomAlone: Story = {
	args: { readOnly: true },
	play: async ({ canvasElement }) => {
		const dialog = await openFullScreen(canvasElement);
		const view = within(dialog);
		const image = dialog.querySelector("img");
		if (!image?.parentElement) throw new Error("no image");
		const container = image.parentElement;
		await expect(getComputedStyle(container).touchAction).toBe("pan-x pan-y");
		await userEvent.click(view.getByRole("button", { name: "Zoom in" }));
		await expect(getComputedStyle(container).touchAction).toBe("none");
		await userEvent.click(view.getByRole("button", { name: "Reset zoom" }));
		await expect(getComputedStyle(container).touchAction).toBe("pan-x pan-y");
	},
};

// AXE_GATE for stories that open the full-screen view, whose swipe pane fails
// scrollable-region-focusable (ISSUE-3491-ITEM-30)
const FULL_SCREEN_AXE_GATE = {
	a11y: {
		test: "error",
		config: {
			rules: [
				{ id: "presentation-role-conflict", enabled: false },
				{ id: "scrollable-region-focusable", enabled: false },
			],
		},
	},
} as const;

// a dark photo with the full-screen view's aspect ratio, so the buttons sit on it
const DARK_PHOTO = solid("#000000", 1200, 900);

/**
 * The button lies on the photo, and its icon over its backing over a photo of the given
 * colour measures 3:1 or more
 */
const expectIconOverPhoto = async (
	button: HTMLElement,
	image: Element,
	photoColor: string,
	name: string,
) => {
	const box = button.getBoundingClientRect();
	const imageBox = image.getBoundingClientRect();
	// precondition: the button sits on the photo
	await expect(
		box.left < imageBox.right &&
			box.right > imageBox.left &&
			box.top < imageBox.bottom &&
			box.bottom > imageBox.top,
		`${name}: on the photo`,
	).toBe(true);
	const backing = over(
		parseColor(getComputedStyle(button).backgroundColor),
		parseColor(photoColor),
	);
	const icon = over(parseColor(getComputedStyle(button).color), backing);
	const ratio = contrast(icon, backing);
	await expect(ratio, `${name}: ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(
		3,
	);
};

export const Issue3491Item11OverlayButtonsHaveBacking: Story = {
	args: {
		readOnly: true,
		initialImages: [{ id: "dark", image: DARK_PHOTO, name: "dark.png" }],
		initialPrimary: "dark",
	},
	parameters: {
		...FULL_SCREEN_AXE_GATE,
		docs: {
			description: {
				story:
					"ISSUE-3491-ITEM-11: Close and the rotate and zoom buttons of the full-screen view (and Previous and Next, see the next story) are default IconButtons with a transparent background, placed over the photo: on a dark photo the icon measures about 1:1. Expected: a backing that keeps the icon at 3:1 or more over any photo.",
			},
		},
	},
	play: async ({ canvasElement }) => {
		const dialog = await openFullScreen(canvasElement);
		const image = dialog.querySelector("img");
		if (!image) throw new Error("no image");
		for (const name of ["Close", ...FULL_SCREEN_TOOLBAR]) {
			await expectIconOverPhoto(
				within(dialog).getByRole("button", { name }),
				image,
				"rgb(0, 0, 0)",
				name,
			);
		}
	},
};

/**
 * Previous and Next of the page and of the full-screen view keep their icons at 3:1 or more
 * over a photo of the given colour; on the page, while they show (the field holds the focus).
 * Leaves the full-screen view open and returns it.
 */
const expectPrevNextOverPhoto = async (
	canvasElement: HTMLElement,
	photoColor: string,
) => {
	const box = pageBox(canvasElement);
	const pageImage = box.querySelector("img");
	if (!pageImage) throw new Error("no image");
	for (const name of ["Previous image", "Next image"]) {
		const button = within(box).getByRole("button", { name });
		button.focus();
		// shown while the field holds the focus
		await expect(getComputedStyle(button).opacity).toBe("1");
		await expectIconOverPhoto(button, pageImage, photoColor, `page: ${name}`);
	}
	const dialog = await openPageFullScreen(canvasElement);
	const image = dialog.querySelector("img");
	if (!image) throw new Error("no image");
	for (const name of ["Previous image", "Next image"]) {
		await expectIconOverPhoto(
			within(dialog).getByRole("button", { name }),
			image,
			photoColor,
			`full screen: ${name}`,
		);
	}
	return dialog;
};

const DARK_PHOTOS: MultiImageImage[] = ["front", "type-plate", "back"].map(
	(name) => ({ id: name, image: DARK_PHOTO, name: `${name}.png` }),
);

export const Issue3491Item11PreviousAndNextHaveBacking: Story = {
	args: {
		readOnly: true,
		initialImages: DARK_PHOTOS,
		initialPrimary: "type-plate",
	},
	parameters: {
		...FULL_SCREEN_AXE_GATE,
		docs: {
			description: {
				story:
					"ISSUE-3491-ITEM-11: Previous and Next lie over the photo, on the page and in the full-screen view, each on a backing that keeps its icon at 3:1 or more over a black photo.",
			},
		},
	},
	play: async ({ canvasElement }) => {
		await expectPrevNextOverPhoto(canvasElement, "rgb(0, 0, 0)");
	},
};

const LIGHT_PHOTOS: MultiImageImage[] = ["front", "type-plate", "back"].map(
	(name) => ({
		id: name,
		image: solid("#ffffff", 1200, 900),
		name: `${name}.png`,
	}),
);

const darkTheme = createTheme({ palette: { mode: "dark" } });

export const Issue3491Item11BackingInDarkTheme: Story = {
	args: {
		readOnly: true,
		initialImages: LIGHT_PHOTOS,
		initialPrimary: "type-plate",
	},
	decorators: [
		(Story) => (
			<ThemeProvider theme={darkTheme}>
				<Story />
			</ThemeProvider>
		),
	],
	parameters: {
		...FULL_SCREEN_AXE_GATE,
		docs: {
			description: {
				story:
					"ISSUE-3491-ITEM-11: in a dark theme the icons are white and the backing is the dark paper, so a white photo is the hardest case: every button over the photo, on the page and in the full-screen view, keeps its icon at 3:1 or more over it.",
			},
		},
	},
	play: async ({ canvasElement }) => {
		const dialog = await expectPrevNextOverPhoto(
			canvasElement,
			"rgb(255, 255, 255)",
		);
		const image = dialog.querySelector("img");
		if (!image) throw new Error("no image");
		for (const name of ["Close", ...FULL_SCREEN_TOOLBAR]) {
			await expectIconOverPhoto(
				within(dialog).getByRole("button", { name }),
				image,
				"rgb(255, 255, 255)",
				name,
			);
		}
	},
};

export const Issue3491Item19FullScreenDotsAreCentred: Story = {
	args: { readOnly: true },
	parameters: {
		...FULL_SCREEN_AXE_GATE,
		docs: {
			description: {
				story:
					"ISSUE-3491-ITEM-19: in the full-screen view the dots should sit centred under the image, but the style that centres them targets a class that is never rendered, so the row starts at the centre and runs to the right. Expected: the dots' centre within a dot of the view's centre.",
			},
		},
	},
	play: async ({ canvasElement }) => {
		const dialog = await openFullScreen(canvasElement);
		const wrapper = rectOf(
			dialog.querySelector('[class*="CcImageBox-fullScreenImageWrapper"]'),
		);
		const dots = Array.from(
			dialog.querySelectorAll('[class*="CcImageDots-imageDot"]'),
		).map((dot) => dot.getBoundingClientRect());
		await expect(dots).toHaveLength(3);
		const dotsCentre = (dots[0].left + dots[dots.length - 1].right) / 2;
		const viewCentre = wrapper.left + wrapper.width / 2;
		await expect(Math.abs(dotsCentre - viewCentre)).toBeLessThanOrEqual(12);
	},
};

export const Issue3491Item19FullScreenImageLeavesRoomForDots: Story = {
	args: { readOnly: true },
	parameters: {
		...FULL_SCREEN_AXE_GATE,
		docs: {
			description: {
				story:
					"ISSUE-3491-ITEM-19: the full-screen image is meant to leave 48px for the dots below it, but the condition is inverted: with dots the image takes the full height and the dots paint over it. Expected: the image ends above the dots.",
			},
		},
	},
	play: async ({ canvasElement }) => {
		const dialog = await openFullScreen(canvasElement);
		const image = rectOf(dialog.querySelector("img"));
		const dot = rectOf(dialog.querySelector('[class*="CcImageDots-imageDot"]'));
		await expect(image.bottom).toBeLessThanOrEqual(dot.top);
	},
};

export const Issue3491Item19FullScreenWithoutDotsUsesFullHeight: StoryObj = {
	parameters: {
		...FULL_SCREEN_AXE_GATE,
		docs: {
			description: {
				story:
					"ISSUE-3491-ITEM-19: an ImageBox without imageDots (a dialog entry, a photo an app shows on its own) reserves 48px for dots it does not show. Expected: the image takes the full height of the view.",
			},
		},
	},
	render: () => (
		<ImageBox
			image={solid("#43a047")}
			fileName={"walk.png"}
			width={200}
			height={200}
		/>
	),
	play: async ({ canvasElement }) => {
		const box = canvasElement.querySelector<HTMLElement>(
			'[class*="CcImageBox-root"]',
		);
		if (!box) throw new Error("no box");
		box.click();
		const dialog = await within(document.body).findByRole("dialog");
		const wrapper = rectOf(
			dialog.querySelector('[class*="CcImageBox-fullScreenImageWrapper"]'),
		);
		const image = rectOf(dialog.querySelector("img"));
		await expect(Math.round(wrapper.height - image.height)).toBe(0);
	},
};

export const Issue3491Item19FullScreenOneImageUsesFullHeight: Story = {
	args: { readOnly: true, initialImages: makeImages(1) },
	parameters: {
		...FULL_SCREEN_AXE_GATE,
		docs: {
			description: {
				story:
					"ISSUE-3491-ITEM-19: a field with one image shows no dots, in the full-screen view either, so its image takes the full height of the view.",
			},
		},
	},
	play: async ({ canvasElement }) => {
		const dialog = await openFullScreen(canvasElement);
		await expect(
			dialog.querySelectorAll('[class*="CcImageDots-imageDot"]'),
		).toHaveLength(0);
		const wrapper = rectOf(
			dialog.querySelector('[class*="CcImageBox-fullScreenImageWrapper"]'),
		);
		const image = rectOf(dialog.querySelector("img"));
		await expect(Math.round(wrapper.height - image.height)).toBe(0);
	},
};

export const Issue3491Item29EditDialogEntriesFormAList: Story = {
	parameters: {
		...AXE_GATE,
		docs: {
			description: {
				story:
					"ISSUE-3491-ITEM-29: the edit dialog's images form a list, so a screen reader says how many there are. The add tile is not an item of it, and still follows the last image in the same row.",
			},
		},
	},
	play: async ({ canvasElement }) => {
		const dialog = await openEditDialog(canvasElement);
		const list = within(dialog).getByRole("list");
		const items = within(list).getAllByRole("listitem");
		await expect(items).toHaveLength(3);
		const add = within(dialog).getByRole("button", { name: "Add image" });
		await expect(list.contains(add)).toBe(false);
		// the dialog fades in
		await waitFor(() => expect(add).toBeVisible());
		const first = items[0].getBoundingClientRect();
		const last = items[2].getBoundingClientRect();
		const tile = add.getBoundingClientRect();
		await expect(last.top).toBe(first.top);
		await expect(last.left).toBeGreaterThan(first.right);
		await expect(tile.top).toBe(first.top);
		await expect(tile.left).toBeGreaterThan(last.right);
	},
};

export const Issue3473Item16HiddenCounterLabelStaysInside: Story = {
	args: {
		readOnly: true,
		initialImages: makeImages(80),
		initialPrimary: "img-25",
		box: { width: "100%" },
	},
	globals: { viewport: { value: "mobile1", isRotated: false } },
	parameters: {
		layout: "fullscreen",
		...AXE_GATE,
		docs: {
			description: {
				story:
					"ISSUE-3473-ITEM-16: at 320px in a right-to-left part of a left-to-right page, the visually hidden text of the image counter shown when the dots do not fit lies inside the box it is placed in (the nearest positioned ancestor), so it never makes the page scroll sideways. With MUI's visually hidden style, its -1px margin put it 1px past the top and start edges of its container wherever it began the container.",
			},
		},
	},
	render: (args) => (
		<div dir={"rtl"}>
			<Owner {...args} />
		</div>
	),
	play: async ({ canvas }) => {
		const label = await canvas.findByText("Image 26 of 80");
		await expect(edgesPast(label)).toEqual([]);
		await expect(pageScrollsSideways()).toBe(false);
	},
};

/** a 300 × 600 picture: as wide as the field below, three times as tall as its root */
const TALL_IMAGES: MultiImageImage[] = [
	{
		id: "tall",
		image: svg(300, 600, '<rect width="300" height="600" fill="#1e88e5"/>'),
		name: "tall.png",
	},
];

const MaxHeightMultiImage = styled(MultiImage)({ maxHeight: 200 });

export const Issue3462Item6FitsMaxHeightOfItsRoot: StoryObj = {
	parameters: {
		...AXE_GATE,
		docs: {
			description: {
				story:
					"With `max-height: 200px` on MultiImage's root (here from a `styled(MultiImage)` wrapper), the frame stops at that height, and the 600px tall picture is shrunk to the space in it.",
			},
		},
	},
	render: () => (
		<div style={{ width: 300 }}>
			<MaxHeightMultiImage
				label={"Device photos"}
				images={TALL_IMAGES}
				primary={"tall"}
				uploadImage={ADD_TILE}
				captureImage={CAMERA_TILE}
				readOnly
			/>
		</div>
	),
	play: async ({ canvasElement }) => {
		const root = rectOf(
			canvasElement.querySelector('[class*="CcMultiImage-root"]'),
		);
		const frame = rectOf(canvasElement.querySelector("fieldset"));
		const img = canvasElement.querySelector("fieldset img");
		if (!(img instanceof HTMLImageElement)) throw new Error("no picture");
		await img.decode();
		const picture = img.getBoundingClientRect();
		await expect(frame.bottom).toBeLessThanOrEqual(root.bottom + 0.5);
		await expect(picture.top).toBeGreaterThan(frame.top);
		await expect(picture.height).toBeLessThan(200);
	},
};

/** A real PNG of one colour, which the browser decodes like a photo */
const pngFile = async (name: string, color: string) => {
	const canvas = document.createElement("canvas");
	canvas.width = 160;
	canvas.height = 120;
	const context = canvas.getContext("2d");
	if (!context) throw new Error("no canvas");
	context.fillStyle = color;
	context.fillRect(0, 0, 160, 120);
	const blob = await new Promise<Blob | null>((resolve) =>
		canvas.toBlob(resolve, "image/png"),
	);
	if (!blob) throw new Error("no PNG");
	return new File([blob], name, { type: "image/png" });
};

export const Issue3491Item4AddTileGoesAtTheLimit: Story = {
	args: {
		initialImages: makeImages(2),
		maxImages: 3,
	},
	parameters: {
		...AXE_GATE,
		docs: {
			description: {
				story:
					"ISSUE-3491-ITEM-4: with `maxImages={3}` and two images, the edit dialog offers the add tile, and the file picker takes one file. The third image fills the field: the add tile goes, and the focus it had moves to Close.",
			},
		},
	},
	play: async ({ canvasElement }) => {
		const input =
			canvasElement.querySelector<HTMLInputElement>('input[type="file"]');
		if (!input) throw new Error("no file input");
		await expect(input.multiple).toBe(false);
		const dialog = await openEditDialog(canvasElement);
		const add = within(dialog).getByRole("button", { name: "Add image" });
		// the dialog fades in
		await waitFor(() => expect(add).toBeVisible());
		add.focus();
		await expect(add).toHaveFocus();
		// what the browser does once the user picked a photo in the picker the tile opened
		const picked = new DataTransfer();
		picked.items.add(await pngFile("photo-3.png", COLORS[2]));
		input.files = picked.files;
		input.dispatchEvent(new Event("change", { bubbles: true }));
		await waitFor(() =>
			expect(within(dialog).getAllByRole("listitem")).toHaveLength(3),
		);
		await expect(
			within(dialog).queryByRole("button", { name: "Add image" }),
		).toBeNull();
		await expect(
			within(dialog).getByRole("button", { name: "Close" }),
		).toHaveFocus();
	},
};
