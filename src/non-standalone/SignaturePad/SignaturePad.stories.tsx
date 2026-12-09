import React, { useCallback, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
	Box,
	createTheme,
	FormControl,
	FormHelperText,
	FormLabel,
	ThemeProvider,
} from "@mui/material";
// eslint-disable-next-line import/no-unresolved
import { expect, fn, mocked, spyOn, waitFor, within } from "storybook/test";
import DialogContextProvider from "../../framework/DialogContextProvider";
import SignaturePad, { SignaturePadProps } from "./SignaturePad";
import { SignDialog } from "../Dialog/SignPadDialog";
import { setFrameworkHistory } from "../../framework/History";
import { createMemoryHistory } from "history";
import {
	edgesPast,
	rightToLeftPage,
} from "../../stories/test-utils/hiddenTextLayout";

setFrameworkHistory(createMemoryHistory());

const DialogDecorator = (Story: React.ComponentType) => (
	<DialogContextProvider>
		<Story />
	</DialogContextProvider>
);

// A small transparent PNG as placeholder signature
const SAMPLE_SIGNATURE =
	"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFklEQVQYV2P8z8BQz0BBwMgwqpBiSwEACJkFC4MpBzEAAAAASUVORK5CYII=";

const PAD_BOX = { width: 400, height: 200 };

interface PadHostProps extends Omit<
	SignaturePadProps,
	"signature" | "setSignature"
> {
	/**
	 * The value the host starts with
	 */
	initial: string | null;
	/**
	 * Spy for SignaturePad's setSignature; the host also stores the value
	 */
	setSignature: (value: string) => void;
}

/** a controlled host, the way an app holds the value */
const PadHost = ({ initial, setSignature, ...props }: PadHostProps) => {
	const [signature, setStored] = useState(initial);
	const save = useCallback(
		(value: string) => {
			setSignature(value);
			setStored(value);
		},
		[setSignature],
	);
	return (
		<Box sx={PAD_BOX}>
			<SignaturePad {...props} signature={signature} setSignature={save} />
		</Box>
	);
};

const meta: Meta<typeof PadHost> = {
	title: "non-standalone/SignaturePad",
	component: PadHost,
	decorators: [DialogDecorator],
	parameters: {
		layout: "centered",
		a11y: { test: "error" },
		docs: {
			description: {
				component:
					"A signature field: the SignPad tile, which opens the drawing dialog (SignDialog) through `useDialogContext`, so it needs the Framework or a `DialogContextProvider` above it. Controlled: pass the value as `signature`; `setSignature` is called when the user presses Save in the dialog. These stories wrap it in a host that stores what it saves. Inside a model Form use `ModelDataTypeSignatureRenderer` instead.",
			},
		},
	},
	args: {
		initial: "",
		setSignature: fn(),
		onBlur: fn(),
		onOpen: fn(),
		onClose: fn(),
	},
	argTypes: {
		initial: {
			control: "text",
			description:
				'The host\'s starting value, passed to SignaturePad as `signature`: a `data:image/png;base64,...` URL, or `""`/`null` while unsigned.',
		},
		setSignature: {
			description:
				'Called once when the user presses Save in the dialog: with the drawn signature as a trimmed PNG data URL, with `""` for an empty or cleared canvas, or with the unchanged value when the stored signature was shown and not cleared. Never while drawing, never on close.',
		},
		signerName: {
			control: "text",
			description:
				'Shown in the dialog title ("Sign here (NAME)") and in the clear confirmation; trimmed. Not shown on the tile.',
		},
		disabled: {
			control: "boolean",
			description: "When true, a click on the tile does not open the dialog.",
		},
		penColor: {
			control: "color",
			description:
				'Ink color for new strokes, any CSS color; it is baked into the saved PNG. Default "blue".',
		},
		name: {
			control: "text",
			description:
				"Field name for a Form's blur handling: the name of the dialog's off-screen input, whose blur `onBlur` receives.",
		},
		onBlur: {
			description:
				"Called once each time the user closes the dialog (Save, the close button, Escape or a backdrop click), with the blur of the dialog's off-screen input, which carries `name` and the field's value after the close.",
		},
		openInfo: {
			description:
				'When set, the tile shows an info button ("More information") that calls it.',
		},
		className: {
			control: "text",
			description:
				"A CSS class for the tile's root. It does not reach the dialog, which a theme's `components.CcSignPadDialog` styles.",
		},
		classes: {
			control: "object",
			description:
				"CSS classes for the tile's slots (`root`, `button`, `signTextDiv`, `imageDiv`, `signPreview`, `infoDiv`). They do not reach the dialog.",
		},
		canvasProps: {
			control: "object",
			description:
				'Props for the dialog\'s drawing canvas, spread over its own (`role="img"`, named "Signature area"): e.g. an `aria-label` of your own. No `width` and `height`: the canvas fills the sign area.',
		},
		open: {
			control: "boolean",
			description:
				"Whether the dialog is open, to open it from code, as MUI Select's `open`; it shows only while the field is enabled. Unset, the field keeps the state itself.",
		},
		onOpen: {
			description:
				"Called when the user asks to open the dialog (a click, Enter or Space on the tile). With `open` set, the dialog opens once `open` turns true.",
		},
		onClose: {
			description:
				"Called when the dialog closes while the field stays: the user closed it (Save, after `setSignature`; the close button, Escape, a backdrop click), or the field got disabled. With `open` set, set it to false here.",
		},
	},
};

export default meta;

type Story = StoryObj<typeof PadHost>;

const MOBILE = { viewport: { value: "mobile1", isRotated: false } };

// ─── helpers (the dialog is portaled to document.body) ────────────────────────

const tileIn = (canvasElement: HTMLElement) => {
	const el = canvasElement.querySelector('[class*="CcSignPad-root"]');
	if (!(el instanceof HTMLElement)) throw new Error("tile missing");
	return el;
};

const dialogEl = () => document.querySelector<HTMLElement>('[role="dialog"]');

const signDivEl = () => {
	const el = document.querySelector('[class*="CcSignPadDialog-signDiv"]');
	if (!(el instanceof HTMLElement)) throw new Error("sign area missing");
	return el;
};

const signCanvas = () =>
	waitFor(() => {
		const el = document.querySelector('[role="dialog"] canvas');
		if (!(el instanceof HTMLCanvasElement)) throw new Error("no canvas yet");
		return el;
	});

const page = () => within(document.body);

const closeDialog = async () => {
	page().getByRole("button", { name: "Close" }).click();
	await waitFor(() => expect(dialogEl()).toBeNull());
};

/** the bitmap is the CSS box times the device pixel ratio, so ink lands under the pen */
const bitmapMatchesBox = (c: HTMLCanvasElement) => {
	const box = c.getBoundingClientRect();
	const dpr = Math.max(window.devicePixelRatio || 1, 1);
	return [
		[c.width, c.height],
		[Math.round(box.width * dpr), Math.round(box.height * dpr)],
	];
};

const pointer = (
	type: string,
	c: HTMLCanvasElement,
	[x, y]: [number, number],
	buttons: number,
) => {
	const r = c.getBoundingClientRect();
	return new PointerEvent(type, {
		clientX: r.left + x,
		clientY: r.top + y,
		buttons,
		button: 0,
		pointerId: 7,
		pointerType: "mouse",
		isPrimary: true,
		bubbles: true,
		cancelable: true,
		pressure: 0.5,
	});
};

/**
 * One pen stroke through three points (CSS px inside the canvas): press, move,
 * release. Dispatched at once; signature_pad throttles moves to one per 16ms,
 * so a single move per stroke is what it draws.
 */
const drawStroke = (
	c: HTMLCanvasElement,
	from: [number, number],
	via: [number, number],
	to: [number, number],
) => {
	c.dispatchEvent(pointer("pointerdown", c, from, 1));
	c.dispatchEvent(pointer("pointermove", c, via, 1));
	c.dispatchEvent(pointer("pointerup", c, to, 0));
};

const inkPixels = (c: HTMLCanvasElement) => {
	const ctx = c.getContext("2d");
	if (!ctx) throw new Error("the pad canvas has no 2d context");
	const d = ctx.getImageData(0, 0, c.width, c.height).data;
	let n = 0;
	for (let i = 3; i < d.length; i += 4) if (d[i]) n++;
	return n;
};

const decodePng = async (src: string) => {
	const img = new Image();
	img.src = src;
	await img.decode();
	const k = document.createElement("canvas");
	k.width = img.naturalWidth;
	k.height = img.naturalHeight;
	const ctx = k.getContext("2d");
	if (!ctx) throw new Error("no 2d context to decode the PNG");
	ctx.drawImage(img, 0, 0);
	const d = ctx.getImageData(0, 0, k.width, k.height).data;
	let opaque = 0;
	let strongest = [0, 0, 0, 0];
	for (let i = 0; i < d.length; i += 4) {
		if (d[i + 3]) opaque++;
		if (d[i + 3] > strongest[3])
			strongest = [d[i], d[i + 1], d[i + 2], d[i + 3]];
	}
	return { width: k.width, height: k.height, opaque, strongest };
};

/** a stored signature of a given pixel size: one diagonal line */
const makeSignature = (width: number, height: number) => {
	const c = document.createElement("canvas");
	c.width = width;
	c.height = height;
	const ctx = c.getContext("2d");
	if (!ctx) throw new Error("no 2d context to draw the signature");
	ctx.strokeStyle = "blue";
	ctx.lineWidth = 6;
	ctx.beginPath();
	ctx.moveTo(1, height - 1);
	ctx.lineTo(width - 1, 1);
	ctx.stroke();
	return c.toDataURL("image/png");
};

/** WCAG contrast of a CSS color composited over an opaque background */
const parseColor = (css: string) => {
	const match = /rgba?\(([^)]+)\)/.exec(css);
	if (!match) throw new Error(`not an rgb() color: ${css}`);
	const parts = match[1]
		.split(/[ ,/]+/)
		.filter(Boolean)
		.map(Number);
	return [parts[0], parts[1], parts[2], parts[3] ?? 1];
};
const over = (fg: number[], bg: number[]) =>
	[0, 1, 2].map((i) => fg[i] * fg[3] + bg[i] * (1 - fg[3])).concat(1);
const luminance = (c: number[]) => {
	const f = (v: number) => {
		v /= 255;
		return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
	};
	return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
};
const contrast = (a: number[], b: number[]) => {
	const [x, y] = [luminance(a), luminance(b)];
	return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
const WHITE = [255, 255, 255, 1];

// ─── stories ─────────────────────────────────────────────────────────────────

export const EmptyPad: Story = {};

export const WithExistingSignature: Story = {
	args: {
		initial: SAMPLE_SIGNATURE,
		signerName: "John Doe",
	},
};

export const DisabledPad: Story = {
	args: { disabled: true },
};

// ─── bug pins ────────────────────────────────────────────────────────────────

export const Issue3467Item14KeyboardOpensPadAndRestoresFocus: Story = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3467-ITEM-14: Tab skips the tile (a plain div with only onClick), so the dialog cannot be opened by keyboard, and after a mouse user closes it focus falls to the page body. Expected: Tab reaches a button named by the prompt, Enter opens the dialog, and closing it returns focus to that button.",
			},
		},
	},
	render: (args) => (
		<>
			<button>Before</button>
			<PadHost {...args} />
		</>
	),
	play: async ({ canvas, userEvent }) => {
		canvas.getByRole("button", { name: "Before" }).focus();
		await userEvent.tab();
		const activator = canvas.getByRole("button", { name: /sign/i });
		await expect(activator).toHaveFocus();
		await userEvent.keyboard("{Enter}");
		await waitFor(() => expect(dialogEl()).not.toBeNull());
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(dialogEl()).toBeNull());
		await expect(activator, "focus after closing the dialog").toHaveFocus();
	},
};

export const Issue3467Item14MouseCloseReturnsFocusToTile: Story = {
	args: { initial: SAMPLE_SIGNATURE, signerName: "Alice Müller" },
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3467-ITEM-14: the tile's button is named after the stored signature and its signer. A click opens the dialog, and closing it with the close button returns focus to the tile instead of the page body.",
			},
		},
	},
	play: async ({ canvas, userEvent }) => {
		const activator = canvas.getByRole("button", {
			name: "Signature (Alice Müller)",
		});
		await userEvent.click(activator);
		await waitFor(() => expect(dialogEl()).not.toBeNull());
		await userEvent.click(
			await waitFor(() => {
				const dialog = dialogEl();
				if (!dialog) throw new Error("the sign dialog is not open");
				return within(dialog).getByRole("button", { name: "Close" });
			}),
		);
		await waitFor(() => expect(dialogEl()).toBeNull());
		await expect(activator, "focus after closing the dialog").toHaveFocus();
	},
};

export const Issue3467Item16OpenDialogPassesAxe: Story = {
	args: { initial: SAMPLE_SIGNATURE },
	parameters: {
		docs: {
			description: {
				story:
					'ISSUE-3467-ITEM-16: the open dialog contains an off-screen text input holding the whole data URL; it is a Tab stop and has no label (axe "label", critical). Expected: no focusable or exposed hidden input.',
			},
		},
		a11y: { test: "error" },
	},
	play: async ({ canvasElement }) => {
		tileIn(canvasElement).click();
		await waitFor(() => expect(dialogEl()).not.toBeNull());
		// axe runs after the play, with the dialog open
	},
};

export const Issue3467Item18SignAreaIsNamedAndExplained: Story = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3467-ITEM-18: the drawing area has no role, name or instructions, so assistive technology finds nothing between the title and the buttons, and the dialog has no description of what to do. Expected: the canvas (or the sign area) has a role and a name, and the dialog an accessible description.",
			},
		},
		a11y: { test: "error" },
	},
	play: async ({ canvasElement }) => {
		tileIn(canvasElement).click();
		const c = await signCanvas();
		const area = [c, signDivEl()].find((el) => el.hasAttribute("role"));
		await expect(area, "role on the canvas or the sign area").toBeDefined();
		await expect(area).toHaveAccessibleName(/\S/);
		await expect(dialogEl()).toHaveAccessibleDescription(/\S/);
		await closeDialog();
	},
};

export const Issue3467Item18OpenDrawingDialogPassesAxe: Story = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3467-ITEM-18: the dialog open over an empty pad, with the canvas as a named image and the instructions as the dialog's description, passes axe.",
			},
		},
		a11y: { test: "error" },
	},
	play: async ({ canvasElement }) => {
		tileIn(canvasElement).click();
		await expect(await signCanvas()).toHaveAttribute("role", "img");
		// axe runs after the play, with the dialog open
	},
};

export const Issue3467Item20TitleClearsCloseButtonOnPhone: Story = {
	globals: MOBILE,
	args: { signerName: "Alice Müller" },
	parameters: {
		docs: {
			description: {
				story:
					'ISSUE-3467-ITEM-20: at 320px "Sign here (Alice Müller)" runs under the close button (the title has no room reserved for it). Expected: no line of the title overlaps the button.',
			},
		},
		a11y: { test: "error" },
	},
	play: async ({ canvasElement }) => {
		tileIn(canvasElement).click();
		const dialog = await page().findByRole("dialog");
		const heading = within(dialog).getByRole("heading", { level: 2 });
		const close = within(dialog)
			.getByRole("button", { name: "Close" })
			.getBoundingClientRect();
		const range = document.createRange();
		range.selectNodeContents(heading);
		const overlap = Math.max(
			0,
			...Array.from(range.getClientRects())
				.filter((r) => r.bottom > close.top && r.top < close.bottom)
				.map((r) => r.right - close.left),
		);
		await expect(overlap, "px of title text under the close button").toBe(0);
		await closeDialog();
	},
};

/** a name whose first line breaks late beside the close button at 1200px */
const LONG_SIGNER_NAME =
	"Anna Maria Lisa Sophie Charlotte Emilia Johanna Theresa Ida Mueller-Schmidt";

/** how far (px) the title's text runs under the close button, on the lines beside it */
const titleUnderClose = (dialog: HTMLElement) => {
	const heading = within(dialog).getByRole("heading", { level: 2 });
	const close = within(dialog)
		.getByRole("button", { name: "Close" })
		.getBoundingClientRect();
	const range = document.createRange();
	range.selectNodeContents(heading);
	return Math.max(
		0,
		...Array.from(range.getClientRects())
			.filter((r) => r.bottom > close.top && r.top < close.bottom)
			.map((r) => r.right - close.left),
	);
};

export const Issue3467Item20LongNameClearsCloseButton: Story = {
	args: { signerName: LONG_SIGNER_NAME },
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3467-ITEM-20: at 1200x900 a name of about 70 characters whose first line breaks late runs about 16px under the close button. Expected: the title wraps before the button.",
			},
		},
		a11y: { test: "error" },
	},
	play: async ({ canvasElement }) => {
		tileIn(canvasElement).click();
		const dialog = await page().findByRole("dialog");
		await expect(
			titleUnderClose(dialog),
			"px of title text under the close button",
		).toBe(0);
		await closeDialog();
	},
};

export const Issue3467Item20LongWordBreaksBeforeCloseButton: Story = {
	globals: MOBILE,
	args: { signerName: "Wolfeschlegelsteinhausenbergerdorff" },
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3467-ITEM-20: at 320px a name that is one word longer than the title's line runs under the close button and out of the dialog, which then scrolls sideways. Expected: the word breaks before the button.",
			},
		},
		a11y: { test: "error" },
	},
	play: async ({ canvasElement }) => {
		tileIn(canvasElement).click();
		const dialog = await page().findByRole("dialog");
		await expect(
			titleUnderClose(dialog),
			"px of title text under the close button",
		).toBe(0);
		await expect(
			dialog.scrollWidth,
			"the width of the dialog's content",
		).toBeLessThanOrEqual(dialog.clientWidth);
		await closeDialog();
	},
};

export const Issue3467Item20SignAreaGivesWayToLongTitleOnPhone: Story = {
	globals: MOBILE,
	args: { signerName: LONG_SIGNER_NAME },
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3467-ITEM-20: at 320x568 a long name takes several lines of the title, and the dialog scrolls, while touch moves on the canvas draw instead of scrolling. Expected: the sign area takes the height the title and the buttons leave (less than 300px, at least 100px), so the dialog does not scroll, and the canvas bitmap follows the sign area.",
			},
		},
		a11y: { test: "error" },
	},
	play: async ({ canvasElement }) => {
		tileIn(canvasElement).click();
		const c = await signCanvas();
		const dialog = await page().findByRole("dialog");
		await expect(
			titleUnderClose(dialog),
			"px of title text under the close button",
		).toBe(0);
		await expect(
			dialog.scrollHeight,
			"the height of the dialog's content",
		).toBeLessThanOrEqual(dialog.clientHeight);
		const area = signDivEl().getBoundingClientRect().height;
		await expect(area, "the sign area's height").toBeLessThan(300);
		await expect(area, "the sign area's height").toBeGreaterThanOrEqual(100);
		const [bitmap, box] = bitmapMatchesBox(c);
		await expect(bitmap, "the canvas bitmap").toEqual(box);
		await closeDialog();
	},
};

/** a host whose signer name gets longer while the dialog is open, as when it loads late */
const LateLongNameHost = (props: PadHostProps) => {
	const [signerName, setSignerName] = useState(props.signerName);
	const lengthen = useCallback(() => setSignerName(LONG_SIGNER_NAME), []);
	return (
		<>
			<PadHost {...props} signerName={signerName} />
			<button type="button" onClick={lengthen}>
				Load the long name
			</button>
		</>
	);
};

export const Issue3467Item20CanvasFollowsTitleChangedWhileOpen: Story = {
	globals: MOBILE,
	render: (args) => <LateLongNameHost {...args} />,
	args: { signerName: "Bob" },
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3467-ITEM-20: at 320x568 the signer name gets longer while the dialog is open: the title takes more lines and the sign area less height, without a window resize. Expected: the canvas bitmap follows the sign area, so ink lands under the pen.",
			},
		},
		a11y: { test: "error" },
	},
	play: async ({ canvasElement }) => {
		tileIn(canvasElement).click();
		const c = await signCanvas();
		await expect(signDivEl().getBoundingClientRect().height).toBe(300);
		// behind the modal dialog: hidden from the accessibility tree, clicked
		// from code
		within(canvasElement)
			.getByRole("button", { name: "Load the long name", hidden: true })
			.click();
		await waitFor(() =>
			expect(signDivEl().getBoundingClientRect().height).toBeLessThan(300),
		);
		await waitFor(async () => {
			const [bitmap, box] = bitmapMatchesBox(c);
			await expect(bitmap, "the canvas bitmap").toEqual(box);
		});
		await closeDialog();
	},
};

export const Issue3467Item21IconsMeet3To1: Story = {
	args: { initial: SAMPLE_SIGNATURE, openInfo: fn() },
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3467-ITEM-21: the tile's info icon uses the palette's disabled color (about 1.9:1 on the tile) and the dialog's close icon grey 500 (about 2.7:1 on white). Both are working controls. Expected: at least 3:1.",
			},
		},
		a11y: { test: "error" },
	},
	play: async ({ canvas, canvasElement }) => {
		const tileBg = over(
			parseColor(getComputedStyle(tileIn(canvasElement)).backgroundColor),
			WHITE,
		);
		const infoIcon = canvas
			.getByRole("button", { name: "More information" })
			.querySelector("svg");
		if (!infoIcon) throw new Error("no icon in the info button");
		const info = contrast(
			over(parseColor(getComputedStyle(infoIcon).color), tileBg),
			tileBg,
		);

		tileIn(canvasElement).click();
		const dialog = await page().findByRole("dialog");
		const paperBg = over(
			parseColor(getComputedStyle(dialog).backgroundColor),
			WHITE,
		);
		const closeIcon = within(dialog)
			.getByRole("button", { name: "Close" })
			.querySelector("svg");
		if (!closeIcon) throw new Error("no icon in the close button");
		const close = contrast(
			over(parseColor(getComputedStyle(closeIcon).color), paperBg),
			paperBg,
		);
		const below = Object.entries({ info, close })
			.filter(([, ratio]) => ratio < 3)
			.map(([icon, ratio]) => `${icon} ${ratio.toFixed(2)}:1`);
		await expect(below, "icons below 3:1").toEqual([]);
		await closeDialog();
	},
};

export const Issue3467Item21DisabledTileKeepsInfoIcon: Story = {
	args: { initial: SAMPLE_SIGNATURE, openInfo: fn(), disabled: true },
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3467-ITEM-21: a disabled tile greys its pen icon, but its info button keeps working, so the info icon keeps its color, at least 3:1 on the tile.",
			},
		},
		a11y: { test: "error" },
	},
	play: async ({ canvas, canvasElement }) => {
		const tileBg = over(
			parseColor(getComputedStyle(tileIn(canvasElement)).backgroundColor),
			WHITE,
		);
		const icon = canvas
			.getByRole("button", { name: "More information" })
			.querySelector("svg");
		if (!icon) throw new Error("no icon in the info button");
		const ratio = contrast(
			over(parseColor(getComputedStyle(icon).color), tileBg),
			tileBg,
		);
		await expect(
			ratio,
			`info icon ${ratio.toFixed(2)}:1`,
		).toBeGreaterThanOrEqual(3);
	},
};

// CSS variables with both color schemes; an element with the class
// `scheme-dark` gives its subtree the dark scheme's variables
const cssVarsTheme = createTheme({
	cssVariables: { colorSchemeSelector: ".scheme-%s" },
	colorSchemes: { light: true, dark: true },
});
// keep the provider's color scheme off the page and out of the storage; MUI types
// colorSchemeNode only for apps that declare their CSS variables in its types
const SCHEME_IN_STORY_ONLY = { colorSchemeNode: null, storageManager: null };

/** A Paper's color, with the elevation overlay of the dark palette */
const paperColorOf = (paper: Element) => {
	const cs = getComputedStyle(paper);
	const base = over(parseColor(cs.backgroundColor), WHITE);
	const overlay = /rgba?\([^)]+\)/.exec(cs.backgroundImage);
	return overlay ? over(parseColor(overlay[0]), base) : base;
};

export const Issue3467Item21CloseIconFollowsColorScheme: Story = {
	// the dialog's root carries the scheme class: the dialog is portaled out
	// of any element of the story
	render: () => (
		<ThemeProvider theme={cssVarsTheme} {...SCHEME_IN_STORY_ONLY}>
			<SignDialog className="scheme-dark" signature={SAMPLE_SIGNATURE} />
		</ThemeProvider>
	),
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3467-ITEM-21: the drawing dialog in the dark color scheme of a theme with CSS variables. Its close icon has the dark scheme's `action.active`, white, and reaches 3:1 on the dark paper.",
			},
		},
		a11y: { test: "error" },
	},
	play: async () => {
		const dialog = await page().findByRole("dialog");
		const paperBg = paperColorOf(dialog);
		const icon = within(dialog)
			.getByRole("button", { name: "Close" })
			.querySelector("svg");
		if (!icon) throw new Error("no icon in the close button");
		const color = getComputedStyle(icon).color;
		const ratio = contrast(over(parseColor(color), paperBg), paperBg);
		await expect(
			ratio,
			`close icon ${ratio.toFixed(2)}:1`,
		).toBeGreaterThanOrEqual(3);
		await expect(color, "the dark scheme's action.active").toBe(
			"rgb(255, 255, 255)",
		);
	},
};

export const Issue3467Item22FocusShowsVisibleRing: Story = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3467-ITEM-22: Tab to Save Changes: the only focus cue is MUI's 30% ripple (about 1.5:1), no outline. Expected: a static focus ring of at least 2px and 3:1 on the dialog's buttons.",
			},
		},
		a11y: { test: "error" },
	},
	play: async ({ canvasElement, userEvent }) => {
		tileIn(canvasElement).click();
		await waitFor(() => expect(dialogEl()).not.toBeNull());
		const save = page().getByRole("button", { name: "Save Changes" });
		page().getByRole("button", { name: "Clear signature" }).focus();
		await userEvent.tab({ shift: true });
		await expect(save).toHaveFocus();
		await waitFor(() => expect(save).toHaveClass("Mui-focusVisible"));
		const cs = getComputedStyle(save);
		const ring =
			(cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) >= 2) ||
			cs.boxShadow !== "none";
		await expect(
			ring,
			`outline ${cs.outlineStyle} ${cs.outlineWidth}, box-shadow ${cs.boxShadow}`,
		).toBe(true);
		await closeDialog();
	},
};

/**
 * "ok" for a solid outline of at least 2px with 3:1 against `background`, an
 * opaque color, else what is there
 */
const focusRingOf = (element: Element, background: number[]) => {
	const cs = getComputedStyle(element);
	if (cs.outlineStyle !== "solid" || parseFloat(cs.outlineWidth) < 2)
		return `outline ${cs.outlineStyle} ${cs.outlineWidth}, box-shadow ${cs.boxShadow}`;
	const ratio = contrast(
		over(parseColor(cs.outlineColor), background),
		background,
	);
	return ratio >= 3
		? "ok"
		: `outline ${cs.outlineColor} at ${ratio.toFixed(2)}:1`;
};

/** `width style color` of the outline of `element` */
const outlineOf = (element: Element) => {
	const cs = getComputedStyle(element);
	return `${cs.outlineWidth} ${cs.outlineStyle} ${cs.outlineColor}`;
};

/**
 * Tabs from the tile to its info button, opens the drawing dialog with Enter
 * on the tile and tabs through the dialog's buttons. Returns `measure` of
 * each button while it has keyboard focus, by name.
 */
const measureFocusedButtons = async (
	canvasElement: HTMLElement,
	user: {
		tab: (options?: { shift?: boolean }) => Promise<void>;
		keyboard: (text: string) => Promise<void>;
	},
	measure: (button: HTMLElement, dialog: HTMLElement | null) => string,
) => {
	const measured: Record<string, string> = {};
	const canvas = within(canvasElement);
	const tile = canvas.getByRole("button", { name: /signature/i });
	tile.focus();
	await user.tab();
	const info = canvas.getByRole("button", { name: "More information" });
	await expect(info).toHaveFocus();
	await waitFor(() => expect(info).toHaveClass("Mui-focusVisible"));
	measured["More information"] = measure(info, null);

	await user.tab({ shift: true });
	await expect(tile).toHaveFocus();
	await user.keyboard("{Enter}");
	const dialog = await page().findByRole("dialog");
	await waitFor(() =>
		expect(dialog.parentElement).toContainElement(
			document.activeElement as HTMLElement,
		),
	);
	for (const name of ["Close", "Save Changes", "Clear signature"]) {
		const button = within(dialog).getByRole("button", { name });
		await user.tab();
		await expect(button).toHaveFocus();
		await waitFor(() => expect(button).toHaveClass("Mui-focusVisible"));
		measured[name] = measure(button, dialog);
	}
	await user.keyboard("{Escape}");
	await waitFor(() => expect(dialogEl()).toBeNull());
	return measured;
};

export const Issue3467Item22EveryButtonShowsRing: Story = {
	args: { initial: SAMPLE_SIGNATURE, openInfo: fn() },
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3467-ITEM-22: a keyboard-focused button of the tile and of the drawing dialog draws a 2px solid outline in `palette.primary.main`: the info button and the dialog's close button around their circle, Save Changes and Clear signature 2px outside the button, where MUI's own ring sits. At least 3:1 against the tile and the dialog. MUI's focus ripple stays.",
			},
		},
		a11y: { test: "error" },
	},
	play: async ({ canvasElement, userEvent }) => {
		const tileBg = over(
			parseColor(getComputedStyle(tileIn(canvasElement)).backgroundColor),
			WHITE,
		);
		const rings = await measureFocusedButtons(
			canvasElement,
			userEvent,
			(button, dialog) =>
				focusRingOf(button, dialog ? paperColorOf(dialog) : tileBg),
		);
		await expect(rings, "focus ring of each button").toEqual({
			"More information": "ok",
			Close: "ok",
			"Save Changes": "ok",
			"Clear signature": "ok",
		});
	},
};

/** A theme with a focus ring of its own: 3px in purple */
const themeRingTheme = createTheme({
	focusVisible: { outlineColor: "#9c27b0", outlineWidth: "3px" },
});

export const Issue3467Item22KeepsThemeFocusRing: Story = {
	args: { initial: SAMPLE_SIGNATURE, openInfo: fn() },
	// the dialog renders beside the host, inside the provider that pushes it
	render: (args) => (
		<ThemeProvider theme={themeRingTheme}>
			<DialogContextProvider>
				<PadHost {...args} />
			</DialogContextProvider>
		</ThemeProvider>
	),
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3467-ITEM-22: with the theme's `focusVisible` option MUI draws the theme's ring (here 3px in purple) on the info button and the dialog's buttons, and they add none of their own.",
			},
		},
		a11y: { test: "error" },
	},
	play: async ({ canvasElement, userEvent }) => {
		const rings = await measureFocusedButtons(
			canvasElement,
			userEvent,
			outlineOf,
		);
		const themeRing = "3px solid rgb(156, 39, 176)";
		await expect(rings, "focus ring of each button").toEqual({
			"More information": themeRing,
			Close: themeRing,
			"Save Changes": themeRing,
			"Clear signature": themeRing,
		});
	},
};

/** `width style color` of the border of `element`, or of each side when they differ */
const borderOf = (element: Element) => {
	const cs = getComputedStyle(element);
	const sides = ["Top", "Right", "Bottom", "Left"].map((side) =>
		["Width", "Style", "Color"]
			.map((part) => cs.getPropertyValue(`border-${side}-${part}`))
			.join(" "),
	);
	return new Set(sides).size === 1 ? sides[0] : sides.join(" / ");
};

/**
 * The border of `element` in forced colors, as far as the page's styles give
 * it one: the rules of every `@media (forced-colors: active)` block are
 * applied as if it matched. The browser's own forcing of colors is not
 * emulated.
 */
const forcedColorsBorderOf = (element: Element) => {
	const rules = Array.from(document.styleSheets)
		.flatMap((sheet) => {
			try {
				return Array.from(sheet.cssRules);
			} catch {
				// a cross-origin sheet
				return [];
			}
		})
		.filter(
			(rule): rule is CSSMediaRule =>
				rule instanceof CSSMediaRule &&
				rule.media.mediaText.includes("forced-colors: active"),
		)
		.flatMap((rule) => Array.from(rule.cssRules, (inner) => inner.cssText));
	const sheet = document.createElement("style");
	sheet.textContent = rules.join("\n");
	document.head.append(sheet);
	try {
		return borderOf(element);
	} finally {
		sheet.remove();
	}
};

/** A CSS system color, as getComputedStyle resolves it */
const systemColor = (name: string) => {
	const probe = document.createElement("div");
	probe.style.color = name;
	document.body.append(probe);
	try {
		return getComputedStyle(probe).color;
	} finally {
		probe.remove();
	}
};

export const Issue3467Item22PaperHasEdgeInForcedColors: Story = {
	args: { initial: SAMPLE_SIGNATURE },
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3467-ITEM-22: forced-colors mode drops the paper's shadow, so the drawing dialog's paper draws a 1px `CanvasText` border there, as the library's other dialogs do, and the dialog keeps its edge over the page. Without forced colors the paper has no border.",
			},
		},
		a11y: { test: "error" },
	},
	play: async ({ canvasElement }) => {
		tileIn(canvasElement).click();
		const dialog = await page().findByRole("dialog");
		await expect(
			{
				normal: getComputedStyle(dialog).borderTopStyle,
				forced: forcedColorsBorderOf(dialog),
			},
			"border of the dialog's paper",
		).toEqual({
			normal: "none",
			forced: `1px solid ${systemColor("CanvasText")}`,
		});
		await closeDialog();
	},
};

export const Issue3467Item11CanvasPropsReachTheCanvas: Story = {
	args: {
		className: "custom-tile",
		canvasProps: {
			"aria-label": "Draw your signature",
			className: "custom-canvas",
		},
	},
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3467-ITEM-11: `className` styles the tile, and `canvasProps` reach the drawing canvas of the dialog, here a name of their own and a class. The canvas stays an image, and its bitmap still follows the sign area.",
			},
		},
		a11y: { test: "error" },
	},
	play: async ({ canvasElement }) => {
		const tile = tileIn(canvasElement);
		await expect(tile).toHaveClass("custom-tile");
		tile.click();
		const c = await signCanvas();
		await expect(page().getByRole("img", { name: "Draw your signature" })).toBe(
			c,
		);
		await expect(c).toHaveClass("custom-canvas");
		await expect(document.querySelector(".MuiDialog-root")).not.toHaveClass(
			"custom-tile",
		);
		await waitFor(async () => {
			const [bitmap, box] = bitmapMatchesBox(c);
			await expect(bitmap, "the canvas bitmap follows its box").toEqual(box);
		});
		await closeDialog();
	},
};

export const Issue3467Item1ResizeAfterDrawingNeverSavesBlankImage: Story = {
	parameters: {
		docs: {
			description: {
				story:
					'ISSUE-3467-ITEM-1: draw, then the sign area changes size (phone rotated, window resized): the canvas is re-dimensioned and blank, but the pad still counts as signed, so Save stores a 1x1 transparent PNG. Expected: the ink survives the resize, or a blank pad saves "".',
			},
		},
		// the play leaves no dialog open when it passes; on failure it may
		a11y: { test: "todo" },
	},
	play: async ({ canvasElement, args }) => {
		tileIn(canvasElement).click();
		const c = await signCanvas();
		drawStroke(c, [40, 40], [120, 80], [200, 90]);
		await expect(inkPixels(c)).toBeGreaterThan(0);

		signDivEl().style.width = "300px";
		window.dispatchEvent(new Event("resize"));
		// wait until the canvas has been re-dimensioned to its new box
		await waitFor(
			async () => {
				const [bitmap, box] = bitmapMatchesBox(await signCanvas());
				await expect(bitmap).toEqual(box);
			},
			{ timeout: 2000 },
		);

		page().getByRole("button", { name: "Save Changes" }).click();
		await waitFor(() => expect(dialogEl()).toBeNull());
		await expect(args.setSignature).toHaveBeenCalledTimes(1);
		const saved = mocked(args.setSignature).mock.calls[0][0];
		if (saved !== "") {
			const png = await decodePng(saved);
			await expect(
				png.opaque,
				`ink pixels in the saved ${png.width}x${png.height} PNG`,
			).toBeGreaterThan(0);
		}
	},
};

export const Issue3467Item1BlankBitmapSavesEmptyValue: Story = {
	parameters: {
		docs: {
			description: {
				story:
					'ISSUE-3467-ITEM-1: the pad has strokes, but its bitmap is blank (the browser dropped the canvas content): Save stores "", as for an empty pad, never a blank image.',
			},
		},
		// the play leaves no dialog open when it passes; on failure it may
		a11y: { test: "todo" },
	},
	play: async ({ canvasElement, args }) => {
		tileIn(canvasElement).click();
		const c = await signCanvas();
		drawStroke(c, [40, 40], [120, 80], [200, 90]);
		await expect(inkPixels(c)).toBeGreaterThan(0);
		// setting the size clears the bitmap; the pad keeps its strokes
		// eslint-disable-next-line no-self-assign
		c.width = c.width;
		await expect(inkPixels(c)).toBe(0);

		page().getByRole("button", { name: "Save Changes" }).click();
		await waitFor(() => expect(dialogEl()).toBeNull());
		await expect(args.setSignature).toHaveBeenCalledTimes(1);
		await expect(args.setSignature).toHaveBeenCalledWith("");
		await expect(tileIn(canvasElement).querySelector("img")).toBeNull();
	},
};

export const Issue3467Item1ResizeRedrawsInk: Story = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3467-ITEM-1: draw, then the sign area changes size: the strokes are drawn again, in their pen color, into the re-dimensioned canvas, and Save stores them.",
			},
		},
		// the play leaves no dialog open when it passes; on failure it may
		a11y: { test: "todo" },
	},
	play: async ({ canvasElement, args }) => {
		tileIn(canvasElement).click();
		const c = await signCanvas();
		drawStroke(c, [40, 40], [120, 80], [200, 90]);
		await expect(inkPixels(c)).toBeGreaterThan(0);

		signDivEl().style.width = "300px";
		window.dispatchEvent(new Event("resize"));
		await waitFor(
			async () => {
				const [bitmap, box] = bitmapMatchesBox(c);
				await expect(bitmap).toEqual(box);
			},
			{ timeout: 2000 },
		);
		await expect(inkPixels(c), "ink after the resize").toBeGreaterThan(0);

		page().getByRole("button", { name: "Save Changes" }).click();
		await waitFor(() => expect(dialogEl()).toBeNull());
		await expect(args.setSignature).toHaveBeenCalledTimes(1);
		const png = await decodePng(mocked(args.setSignature).mock.calls[0][0]);
		await expect(png.opaque).toBeGreaterThan(0);
		await expect(png.strongest).toEqual([0, 0, 255, 255]);
	},
};

export const Issue3467Item2ResizeAfterClearKeepsInkUnderPen: Story = {
	args: { initial: SAMPLE_SIGNATURE },
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3467-ITEM-2: on a stored signature press Clear, Yes, then the sign area changes size: the canvas keeps its old bitmap while its box shrinks, so the bitmap is scaled into the box and strokes land away from the pen. Expected: the bitmap follows the box (box size times devicePixelRatio).",
			},
		},
		a11y: { test: "todo" }, // the failing play leaves the dialog open
	},
	play: async ({ canvasElement, userEvent }) => {
		tileIn(canvasElement).click();
		await waitFor(() => expect(dialogEl()).not.toBeNull());
		await userEvent.click(
			page().getByRole("button", { name: "Clear signature" }),
		);
		await userEvent.click(
			within(
				await page().findByRole("dialog", { name: "Clear signature" }),
			).getByRole("button", { name: "Yes" }),
		);
		const c = await signCanvas();
		const [before, beforeBox] = bitmapMatchesBox(c);
		await expect(before).toEqual(beforeBox);

		signDivEl().style.width = "300px";
		window.dispatchEvent(new Event("resize"));
		await waitFor(
			async () => {
				const [bitmap, box] = bitmapMatchesBox(await signCanvas());
				await expect(
					bitmap,
					"canvas bitmap vs. its box after the resize",
				).toEqual(box);
			},
			{ timeout: 2000 },
		);
		await closeDialog();
	},
};

/**
 * Where the ink shows on screen: the bounding box of the inked pixels, in CSS
 * px from the canvas's top left corner, for a bitmap that fills its box
 */
const inkBounds = (c: HTMLCanvasElement) => {
	const ctx = c.getContext("2d");
	if (!ctx) throw new Error("no 2d context");
	const d = ctx.getImageData(0, 0, c.width, c.height).data;
	const box = c.getBoundingClientRect();
	const [sx, sy] = [box.width / c.width, box.height / c.height];
	let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
	for (let y = 0; y < c.height; y++)
		for (let x = 0; x < c.width; x++)
			if (d[(y * c.width + x) * 4 + 3]) {
				left = Math.min(left, x * sx);
				top = Math.min(top, y * sy);
				right = Math.max(right, (x + 1) * sx);
				bottom = Math.max(bottom, (y + 1) * sy);
			}
	return { left, top, right, bottom };
};

/** a stroke's ink reaches about 3 CSS px beyond the points it went through */
const expectNear = (actual: number, expected: number, what: string) =>
	expect(Math.abs(actual - expected), `${what}: ${actual}`).toBeLessThan(5);

export const Issue3467Item2ResizeAfterClearDrawsUnderPen: Story = {
	args: { initial: SAMPLE_SIGNATURE },
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3467-ITEM-2: on a stored signature press Clear, Yes and draw, then the sign area narrows: the stroke drawn before stays where it was drawn, and a new stroke shows under the pen.",
			},
		},
		// the play leaves no dialog open when it passes; on failure it may
		a11y: { test: "todo" },
	},
	play: async ({ canvasElement, userEvent }) => {
		tileIn(canvasElement).click();
		await waitFor(() => expect(dialogEl()).not.toBeNull());
		await userEvent.click(
			page().getByRole("button", { name: "Clear signature" }),
		);
		await userEvent.click(
			within(
				await page().findByRole("dialog", { name: "Clear signature" }),
			).getByRole("button", { name: "Yes" }),
		);
		const c = await signCanvas();
		// signature_pad draws a stroke from its first point to its second
		drawStroke(c, [20, 40], [60, 60], [100, 80]);

		signDivEl().style.width = "300px";
		window.dispatchEvent(new Event("resize"));
		await waitFor(
			async () => {
				const [bitmap, box] = bitmapMatchesBox(c);
				await expect(bitmap).toEqual(box);
			},
			{ timeout: 2000 },
		);
		const first = inkBounds(c);
		await expectNear(first.left, 20, "left edge of the first stroke");
		await expectNear(first.top, 40, "top edge of the first stroke");
		await expectNear(first.right, 60, "right edge of the first stroke");
		await expectNear(first.bottom, 60, "bottom edge of the first stroke");

		// a moment later, as a hand draws it: signature_pad throttles moves to one
		// per 16ms by Date.now(), also across strokes, and the canvas can follow
		// the resize within a frame of the first stroke. A clock of its own
		// (storybook's spyOn on Date.now recurses in its instrumenter)
		const now = Date.now;
		const later = now() + 1000;
		Date.now = () => later;
		try {
			drawStroke(c, [200, 120], [260, 180], [280, 200]);
		} finally {
			Date.now = now;
		}
		const both = inkBounds(c);
		await expectNear(both.right, 260, "right edge of the second stroke");
		await expectNear(both.bottom, 180, "bottom edge of the second stroke");
		await closeDialog();
	},
};

// ─── ISSUE-3467-ITEM-17: the field's label, message and states ───────────────

export const Issue3467Item3ClosingRemovesResizeListeners: Story = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3467-ITEM-3: every open of an unsigned dialog registers a window resize listener that is not removed on close; it holds the canvas and its 2d context. Expected: no resize listener of the dialog survives its close.",
			},
		},
	},
	play: async ({ canvasElement }) => {
		const addSpy = spyOn(window, "addEventListener");
		const removeSpy = spyOn(window, "removeEventListener");
		const resizeListeners = (calls: unknown[][]) =>
			calls
				.filter(([type]) => type === "resize")
				.map(([, listener]) => listener);
		let added: unknown[];
		let removed: unknown[];
		try {
			tileIn(canvasElement).click();
			await signCanvas();
			await closeDialog();
			tileIn(canvasElement).click();
			await signCanvas();
			page().getByRole("button", { name: "Save Changes" }).click();
			await waitFor(() => expect(dialogEl()).toBeNull());
		} finally {
			added = resizeListeners(addSpy.mock.calls);
			removed = resizeListeners(removeSpy.mock.calls);
			addSpy.mockRestore();
			removeSpy.mockRestore();
		}
		await expect(added.length).toBeGreaterThan(0);
		const leaked = added.filter((listener) => !removed.includes(listener));
		await expect(
			leaked.length,
			"resize listeners still registered after two opens and closes",
		).toBe(0);
	},
};

const PortraitSignatureHost = (props: PadHostProps) => {
	// what a portrait phone at devicePixelRatio 3 saves: 708x900 bitmap, cropped
	const [signature] = useState(() => makeSignature(450, 900));
	return <PadHost {...props} initial={signature} />;
};

export const Issue3467Item4StoredSignatureFitsSignArea: Story = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3467-ITEM-4: the dialog shows a stored signature at its natural pixel size in the top-left corner of the sign area. A 450x900 signature (portrait phone, devicePixelRatio 3) runs 600px below the sign area and over the buttons. Expected: scaled to fit and centered, like the tile preview.",
			},
		},
		a11y: { test: "todo" }, // the failing play leaves the dialog open
	},
	render: (args) => <PortraitSignatureHost {...args} />,
	play: async ({ canvasElement }) => {
		tileIn(canvasElement).click();
		const img = await waitFor(() => {
			const el = page().getByRole("img", { name: "Signature" });
			if (!(el instanceof HTMLImageElement) || !el.complete || !el.naturalWidth)
				throw new Error("image not loaded");
			return el;
		});
		const area = signDivEl().getBoundingClientRect();
		const r = img.getBoundingClientRect();
		const outside = [
			r.left < area.left - 1 && "left",
			r.top < area.top - 1 && "top",
			r.right > area.right + 1 && "right",
			r.bottom > area.bottom + 1 && "bottom",
		].filter(Boolean);
		await expect(
			outside,
			`edges of the image ${JSON.stringify([r.left, r.top, r.width, r.height])} outside the sign area ${JSON.stringify([area.left, area.top, area.width, area.height])}`,
		).toEqual([]);
		await expect(
			Math.abs(r.left + r.width / 2 - (area.left + area.width / 2)),
		).toBeLessThanOrEqual(1);
		await expect(
			Math.abs(r.top + r.height / 2 - (area.top + area.height / 2)),
		).toBeLessThanOrEqual(1);
		await closeDialog();
	},
};

/**
 * Where an image paints its picture, in viewport px: object-fit scales the
 * picture into the image's content box, object-position (checked to be the
 * default, centered) places it there
 */
const paintedRect = async (img: HTMLImageElement) => {
	const s = getComputedStyle(img);
	await expect(s.objectPosition, "object-position of the image").toBe(
		"50% 50%",
	);
	const px = (v: string) => parseFloat(v) || 0;
	const r = img.getBoundingClientRect();
	const left = r.left + px(s.borderLeftWidth) + px(s.paddingLeft);
	const top = r.top + px(s.borderTopWidth) + px(s.paddingTop);
	const width = r.right - px(s.borderRightWidth) - px(s.paddingRight) - left;
	const height = r.bottom - px(s.borderBottomWidth) - px(s.paddingBottom) - top;
	const [nw, nh] = [img.naturalWidth, img.naturalHeight];
	const contain = Math.min(width / nw, height / nh);
	const cover = Math.max(width / nw, height / nh);
	const scales: Record<string, [number, number]> = {
		fill: [width / nw, height / nh],
		contain: [contain, contain],
		cover: [cover, cover],
		none: [1, 1],
		"scale-down": [Math.min(1, contain), Math.min(1, contain)],
	};
	const [sx, sy] = scales[s.objectFit] ?? [1, 1];
	const [w, h] = [nw * sx, nh * sy];
	return {
		left: left + (width - w) / 2,
		top: top + (height - h) / 2,
		width: w,
		height: h,
	};
};

const LandscapeSignatureHost = (props: PadHostProps) => {
	// what a desktop at devicePixelRatio 1 saves for a short signature
	const [signature] = useState(() => makeSignature(240, 80));
	return <PadHost {...props} initial={signature} />;
};

export const Issue3467Item4StoredSignaturesScaledAndCentered: Story = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3467-ITEM-4: a landscape stored signature (240x80, desktop) and a portrait one (450x900, phone at devicePixelRatio 3). The dialog paints each one undistorted, scaled to fill the sign area in one direction, and centered in it, as the tile does.",
			},
		},
		// the play leaves no dialog open when it passes; on failure it may
		a11y: { test: "todo" },
	},
	render: (args) => (
		<Box sx={{ display: "flex", gap: 2 }}>
			<LandscapeSignatureHost {...args} />
			<PortraitSignatureHost {...args} />
		</Box>
	),
	play: async ({ canvasElement }) => {
		const tiles = canvasElement.querySelectorAll<HTMLElement>(
			'[class*="CcSignPad-root"]',
		);
		await expect(tiles).toHaveLength(2);
		for (const [i, size] of ["240x80", "450x900"].entries()) {
			tiles[i].click();
			const img = await waitFor(() => {
				const el = page().getByRole("img", { name: "Signature" });
				if (
					!(el instanceof HTMLImageElement) ||
					!el.complete ||
					!el.naturalWidth
				)
					throw new Error("image not loaded");
				return el;
			});
			await expect(`${img.naturalWidth}x${img.naturalHeight}`).toBe(size);
			const sign = signDivEl();
			const box = sign.getBoundingClientRect();
			// inside the dotted border
			const area = {
				left: box.left + sign.clientLeft,
				top: box.top + sign.clientTop,
				width: sign.clientWidth,
				height: sign.clientHeight,
			};
			const p = await paintedRect(img);
			const where = `${size}: painted at ${JSON.stringify(p)} in the sign area ${JSON.stringify(area)}`;
			await expect(p.width / p.height, `${where}, aspect ratio`).toBeCloseTo(
				img.naturalWidth / img.naturalHeight,
				2,
			);
			await expect(p.left, `${where}, left`).toBeGreaterThanOrEqual(
				area.left - 1,
			);
			await expect(p.top, `${where}, top`).toBeGreaterThanOrEqual(area.top - 1);
			await expect(p.left + p.width, `${where}, right`).toBeLessThanOrEqual(
				area.left + area.width + 1,
			);
			await expect(p.top + p.height, `${where}, bottom`).toBeLessThanOrEqual(
				area.top + area.height + 1,
			);
			await expect(
				Math.abs(p.left + p.width / 2 - (area.left + area.width / 2)),
				`${where}, horizontal center`,
			).toBeLessThanOrEqual(1);
			await expect(
				Math.abs(p.top + p.height / 2 - (area.top + area.height / 2)),
				`${where}, vertical center`,
			).toBeLessThanOrEqual(1);
			// scaled to fit: fills the sign area in one direction
			await expect(
				Math.max(p.width / area.width, p.height / area.height),
				`${where}, share of the sign area it fills`,
			).toBeGreaterThanOrEqual(0.9);
			await closeDialog();
		}
	},
};

export const Issue3467Item7DoubleClickKeepsDialogOpen: Story = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3467-ITEM-7: a double-click on the tile opens the dialog with the first click; when the tile lies outside the area the centered dialog box covers, the second click lands on the dialog's backdrop container and closes it again (on non-touch devices). Expected: a click right after opening does not close the dialog.",
			},
		},
	},
	play: async ({ canvasElement, args, userEvent }) => {
		await userEvent.click(tileIn(canvasElement));
		await waitFor(() => expect(dialogEl()).not.toBeNull());
		// the second click of the double-click on a tile outside the dialog box's
		// area: MUI closes on mousedown + click that both target the container
		// around the box (dispatched there, since synthetic events skip hit testing)
		const container = document.querySelector(".MuiDialog-container")!;
		container.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
		container.dispatchEvent(new MouseEvent("click", { bubbles: true }));
		await new Promise((resolve) => requestAnimationFrame(resolve));
		await expect(
			dialogEl(),
			"the dialog after the second click of a double-click",
		).not.toBeNull();
		await closeDialog();
		await expect(args.setSignature).not.toHaveBeenCalled();
	},
};

/** a signature field as a Form renders it: a label, the pad and its message, tied by ids */
const LabelledField = ({
	fieldId,
	label,
	message,
	...props
}: PadHostProps & { fieldId: string; label: string; message?: string }) => (
	<FormControl required error={!!message} fullWidth>
		<FormLabel id={`${fieldId}-label`}>{label}</FormLabel>
		<PadHost
			{...props}
			id={fieldId}
			aria-labelledby={`${fieldId}-label`}
			aria-describedby={message ? `${fieldId}-message` : undefined}
			aria-invalid={!!message}
			required
		/>
		<FormHelperText id={`${fieldId}-message`}>{message}</FormHelperText>
	</FormControl>
);

export const Issue3467Item17LabelledRequiredFields: Story = {
	args: { openInfo: fn() },
	parameters: {
		docs: {
			description: {
				story:
					'ISSUE-3467-ITEM-17: two required signature fields with a label, one of them showing an error. Each tile\'s button is named by its label followed by its own name, described as required and by the error, and marked invalid while the error shows; each info button is named after its field. A button cannot carry aria-required, so "Required" is part of the description.',
			},
		},
	},
	render: (args) => (
		<Box sx={{ display: "grid", gap: 2 }}>
			<LabelledField
				{...args}
				fieldId={"trainer"}
				label={"Trainer signature"}
				message={"Please sign"}
			/>
			<LabelledField
				{...args}
				initial={SAMPLE_SIGNATURE}
				signerName={"Bob Smith"}
				fieldId={"trainee"}
				label={"Trainee signature"}
			/>
		</Box>
	),
	play: async ({ canvas }) => {
		const trainer = canvas.getByRole("button", {
			name: "Trainer signature Sign here digitally",
		});
		await expect(trainer).toHaveAccessibleDescription("Required Please sign");
		await expect(trainer).toHaveAttribute("aria-invalid", "true");
		const trainee = canvas.getByRole("button", {
			name: "Trainee signature Signature (Bob Smith)",
		});
		await expect(trainee).toHaveAccessibleDescription("Required");
		await expect(trainee).toHaveAttribute("aria-invalid", "false");
		await expect(
			canvas.getByRole("button", {
				name: "More information Trainer signature",
			}),
		).toBeVisible();
		await expect(
			canvas.getByRole("button", {
				name: "More information Trainee signature",
			}),
		).toBeVisible();
	},
};

export const Issue3473Item16HiddenInstructionsStayInside: Story = {
	globals: { viewport: { value: "mobile1", isRotated: false } },
	beforeEach: rightToLeftPage,
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3473-ITEM-16: at 320px in a right-to-left page, the visually hidden instructions of the sign dialog lie inside the box they are placed in (the nearest positioned ancestor), the dialog. With MUI's visually hidden style, their -1px margin put them 1px past the top and start edges of their container wherever they began the container.",
			},
		},
	},
	play: async ({ canvasElement }) => {
		tileIn(canvasElement).click();
		const dialog = await waitFor(() => {
			const open = dialogEl();
			if (!open) throw new Error("the sign dialog is not open");
			return open;
		});
		const instructions = document.getElementById(
			dialog.getAttribute("aria-describedby") ?? "",
		);
		if (!instructions) throw new Error("the dialog has no instructions");
		await expect(edgesPast(instructions)).toEqual([]);
		// whether the dialog scrolls sideways is not checked here: right to left, the
		// hidden blur target (the hiddenDiv slot, 500px left of the sign area) makes
		// it scroll
	},
};

/** a host that opens the field's dialog from code, as an app does for a participant it just added */
const OpenFromCodeHost = ({ onOpen, onClose, ...props }: PadHostProps) => {
	const [open, setOpen] = useState(false);
	const openNow = useCallback(() => setOpen(true), []);
	const handleOpen = useCallback(() => {
		onOpen?.();
		setOpen(true);
	}, [onOpen]);
	const handleClose = useCallback(() => {
		onClose?.();
		setOpen(false);
	}, [onClose]);
	return (
		<>
			<button onClick={openNow}>Sign now</button>
			<PadHost
				{...props}
				open={open}
				onOpen={handleOpen}
				onClose={handleClose}
			/>
		</>
	);
};

export const Issue3467Item28OpenFromCode: Story = {
	args: { signerName: "Alice Müller" },
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3467-ITEM-28: code opens the field's own dialog with `open` (here the Sign now button), as MUI's Select opens its menu; it shows the field's props. `onClose` reports each close, and the host sets `open` back; `onOpen` reports a click on the tile, and the host opens the dialog. Focus returns to where it was when the dialog opened.",
			},
		},
	},
	render: (args) => <OpenFromCodeHost {...args} />,
	play: async ({ args, canvas, userEvent }) => {
		const signNow = canvas.getByRole("button", { name: "Sign now" });
		await userEvent.click(signNow);
		const dialog = await waitFor(() => {
			const open = dialogEl();
			if (!open) throw new Error("the sign dialog is not open");
			return open;
		});
		await expect(
			within(dialog).getByRole("heading", { level: 2 }),
		).toHaveTextContent("Sign here (Alice Müller)");
		await expect(
			args.onOpen,
			"onOpen of a dialog code opened",
		).not.toHaveBeenCalled();
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(dialogEl()).toBeNull());
		await expect(args.onClose).toHaveBeenCalledTimes(1);
		await expect(
			signNow,
			"focus after the dialog code opened closed",
		).toHaveFocus();

		const tile = canvas.getByRole("button", {
			name: "Sign here digitally (Alice Müller)",
		});
		await userEvent.click(tile);
		await expect(args.onOpen).toHaveBeenCalledTimes(1);
		await waitFor(() => expect(dialogEl()).not.toBeNull());
		await closeDialog();
		await expect(args.onClose).toHaveBeenCalledTimes(2);
		await expect(
			tile,
			"focus after the dialog the tile opened closed",
		).toHaveFocus();
	},
};
