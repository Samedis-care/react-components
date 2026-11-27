import React, { useCallback, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Box } from "@mui/material";
// eslint-disable-next-line import/no-unresolved
import { fn, expect, waitFor, within } from "storybook/test";
import SignPad, { SignPadProps } from "./index";

const SAMPLE_SIGNATURE =
	"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

const WrappedSignPad = (props: SignPadProps) => (
	<Box sx={{ width: 300, height: 150 }}>
		<SignPad {...props} />
	</Box>
);

const tileIn = (canvasElement: HTMLElement) => {
	const el = canvasElement.querySelector('[class*="CcSignPad-root"]');
	if (!(el instanceof HTMLElement)) throw new Error("tile missing");
	return el;
};

const meta: Meta<typeof WrappedSignPad> = {
	title: "Standalone/SignPad",
	component: WrappedSignPad,
	parameters: { layout: "centered" },
	argTypes: {
		disabled: { control: "boolean" },
		signature: { control: "text" },
		signerName: { control: "text" },
		required: { control: "boolean" },
		"aria-invalid": { control: "boolean" },
	},
};
export default meta;

type Story = StoryObj<typeof WrappedSignPad>;

export const Empty: Story = {
	args: {
		signature: "",
		disabled: false,
	},
};

export const WithSignature: Story = {
	args: {
		signature: SAMPLE_SIGNATURE,
		disabled: false,
		signerName: "Alice Müller",
	},
};

export const Disabled: Story = {
	args: {
		signature: "",
		disabled: true,
	},
};

export const DisabledWithSignature: Story = {
	args: {
		signature: SAMPLE_SIGNATURE,
		disabled: true,
		signerName: "Bob Smith",
	},
};

export const WithInfoButton: Story = {
	args: {
		signature: SAMPLE_SIGNATURE,
		disabled: false,
		openInfo: () => alert("Info clicked"),
		openSignPad: () => alert("SignPad clicked"),
	},
};

/** WCAG contrast of two CSS colors, the first composited over the second */
const parseColor = (css: string) => {
	const match = /rgba?\(([^)]+)\)/.exec(css);
	if (!match) throw new Error(`not an rgb(a) color: ${css}`);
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

export const Issue3467Item14KeyboardFocusShowsRing: Story = {
	args: { signature: "", openInfo: fn(), openSignPad: fn() },
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3467-ITEM-14: Tab reaches the tile, a button named by its prompt, which shows a focus ring of at least 2px and 3:1 against the tile. Enter opens the pad; the info button is the next Tab stop.",
			},
		},
		a11y: { test: "error" },
	},
	render: (args) => (
		<>
			<button>Before</button>
			<WrappedSignPad {...args} />
		</>
	),
	play: async ({ canvas, userEvent, args }) => {
		canvas.getByRole("button", { name: "Before" }).focus();
		await userEvent.tab();
		const tile = canvas.getByRole("button", { name: /sign/i });
		await expect(tile).toHaveFocus();
		await expect(tile.matches(":focus-visible")).toBe(true);
		const ring = getComputedStyle(tile);
		await expect(ring.outlineStyle).toBe("solid");
		await expect(parseFloat(ring.outlineWidth)).toBeGreaterThanOrEqual(2);
		const tileParent = tile.parentElement;
		if (!tileParent) throw new Error("the tile has no parent");
		const background = over(
			parseColor(getComputedStyle(tileParent).backgroundColor),
			WHITE,
		);
		await expect(
			contrast(parseColor(ring.outlineColor), background),
			`focus ring ${ring.outlineColor} on the tile`,
		).toBeGreaterThanOrEqual(3);

		await userEvent.keyboard("{Enter}");
		await expect(args.openSignPad).toHaveBeenCalledTimes(1);
		await userEvent.tab();
		await expect(
			canvas.getByRole("button", { name: "More information" }),
		).toHaveFocus();
		await expect(args.openInfo).not.toHaveBeenCalled();
	},
};

/** a field that turns read-only once its tile is activated, as a form after an autosave */
const DisabledOnOpen = ({ openSignPad, ...props }: SignPadProps) => {
	const [disabled, setDisabled] = useState(false);
	const open = useCallback(() => {
		openSignPad?.();
		setDisabled(true);
	}, [openSignPad]);
	return <WrappedSignPad {...props} disabled={disabled} openSignPad={open} />;
};

export const Issue3467Item15DisabledWhileFocusedKeepsFocus: Story = {
	args: {
		signature: SAMPLE_SIGNATURE,
		signerName: "Alice Müller",
		openSignPad: fn(),
	},
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3467-ITEM-15: a disabled tile is marked aria-disabled and stays focusable. When the focused tile gets disabled (here: on activation), it keeps the focus instead of dropping it to the page, and it stays a Tab stop, so whose signature it shows can still be heard.",
			},
		},
		a11y: { test: "error" },
	},
	render: (args) => (
		<>
			<button>Before</button>
			<DisabledOnOpen {...args} />
		</>
	),
	play: async ({ canvas, userEvent, args }) => {
		const before = canvas.getByRole("button", { name: "Before" });
		before.focus();
		await userEvent.tab();
		const tile = canvas.getByRole("button", {
			name: "Signature (Alice Müller)",
		});
		await expect(tile).toHaveFocus();
		await expect(tile).not.toHaveAttribute("aria-disabled");

		await userEvent.keyboard("{Enter}");
		await expect(args.openSignPad).toHaveBeenCalledTimes(1);
		await waitFor(() => expect(tile).toHaveAttribute("aria-disabled", "true"));
		await expect(tile, "focus once the tile is disabled").toHaveFocus();

		await userEvent.tab({ shift: true });
		await expect(before).toHaveFocus();
		await userEvent.tab();
		await expect(tile, "Tab reaches the disabled tile").toHaveFocus();
	},
};

export const Issue3467Item6DisabledTileOpensNothing: Story = {
	args: {
		signature: "",
		disabled: true,
		openInfo: fn(),
		openSignPad: fn(),
	},
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3467-ITEM-6: a disabled tile shows the default cursor, and neither a click nor Enter or Space calls `openSignPad`. Its info button keeps working.",
			},
		},
		a11y: { test: "error" },
	},
	play: async ({ canvas, userEvent, args }) => {
		const tile = canvas.getByRole("button", { name: /sign/i });
		const root = tile.parentElement;
		if (!root) throw new Error("the tile has no root");
		await expect(getComputedStyle(root).cursor).toBe("default");
		await expect(getComputedStyle(tile).cursor).toBe("default");

		await userEvent.click(tile);
		await userEvent.click(canvas.getByText(/sign/i));
		tile.focus();
		await userEvent.keyboard("{Enter}");
		await userEvent.keyboard(" ");
		await expect(args.openSignPad).not.toHaveBeenCalled();

		const info = canvas.getByRole("button", { name: "More information" });
		await expect(getComputedStyle(info).cursor).toBe("pointer");
		await userEvent.click(info);
		await expect(args.openInfo).toHaveBeenCalledTimes(1);
	},
};

export const Issue3467Item26DisabledUnsignedSaysNotSigned: Story = {
	args: {
		signature: "",
		signerName: "Alice Müller",
		disabled: true,
		openInfo: fn(),
		openSignPad: fn(),
	},
	parameters: {
		docs: {
			description: {
				story:
					'ISSUE-3467-ITEM-26: a disabled, unsigned tile, such as a read-only signature field, cannot be signed, so it says "Not signed" instead of asking to sign, in readable text (4.5:1) and in its button\'s name, under the default cursor.',
			},
		},
		a11y: { test: "error" },
	},
	play: async ({ canvas, canvasElement }) => {
		const tile = canvas.getByRole("button", {
			name: "Not signed (Alice Müller)",
		});
		await expect(canvas.queryByText("Sign here digitally")).toBeNull();
		const text = canvas.getByText("Not signed");
		await expect(text).toBeVisible();
		await expect(tile).toContainElement(text);
		const root = tileIn(canvasElement);
		await expect(getComputedStyle(root).cursor).toBe("default");
		const background = over(
			parseColor(getComputedStyle(root).backgroundColor),
			WHITE,
		);
		const color = getComputedStyle(text).color;
		await expect(
			contrast(over(parseColor(color), background), background),
			`"Not signed" in ${color} on the tile`,
		).toBeGreaterThanOrEqual(4.5);
	},
};

export const Issue3467Item12TileAddsNoGapBelow: Story = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3467-ITEM-12: in a block parent without a height the tile is 100px tall (its min-height), but the parent is 107px: the tile is `display: inline-block`, so the line box adds a descender gap below it. Expected: the parent is exactly as tall as the tile.",
			},
		},
		a11y: { test: "error" },
	},
	args: { signature: "" },
	render: (args) => (
		<div data-testid="parent" style={{ width: 400 }}>
			<SignPad {...args} />
		</div>
	),
	play: async ({ canvas, canvasElement }) => {
		const parent = canvas.getByTestId("parent").getBoundingClientRect();
		const tile = tileIn(canvasElement).getBoundingClientRect();
		await expect(tile.height).toBe(100);
		await expect(parent.height, "height of the block parent").toBe(tile.height);
	},
};

/** a stored signature of a given pixel size: one diagonal line */
const makeSignature = (width: number, height: number) => {
	const c = document.createElement("canvas");
	c.width = width;
	c.height = height;
	const ctx = c.getContext("2d");
	if (!ctx) throw new Error("no 2d context to draw the signature");
	ctx.strokeStyle = "blue";
	ctx.lineWidth = Math.min(6, width, height);
	ctx.beginPath();
	ctx.moveTo(0, height);
	ctx.lineTo(width, 0);
	ctx.stroke();
	return c.toDataURL("image/png");
};

interface Rect {
	left: number;
	top: number;
	right: number;
	bottom: number;
}

const boxOf = (el: Element): Rect => {
	const r = el.getBoundingClientRect();
	return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
};

/**
 * Where an image paints its picture, in viewport px: object-fit scales the
 * picture into the image's content box, object-position (checked to be the
 * default, centered) places it there
 */
const paintedBox = async (img: HTMLImageElement): Promise<Rect> => {
	const s = getComputedStyle(img);
	await expect(s.objectPosition, "object-position of the preview").toBe(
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
		right: left + (width + w) / 2,
		bottom: top + (height + h) / 2,
	};
};

const overlaps = (a: Rect, b: Rect) =>
	a.left < b.right - 0.5 &&
	b.left < a.right - 0.5 &&
	a.top < b.bottom - 0.5 &&
	b.top < a.bottom - 0.5;

const inside = (inner: Rect, outer: Rect) =>
	inner.left >= outer.left - 0.5 &&
	inner.top >= outer.top - 0.5 &&
	inner.right <= outer.right + 0.5 &&
	inner.bottom <= outer.bottom + 0.5;

/** the previews in the story, once their images have loaded */
const loadedPreviews = (canvasElement: HTMLElement, count: number) =>
	waitFor(() => {
		const imgs = Array.from(
			canvasElement.querySelectorAll<HTMLImageElement>(
				'[class*="CcSignPad-signPreview"]',
			),
		);
		if (imgs.length !== count) throw new Error(`${imgs.length} previews`);
		for (const img of imgs)
			if (!img.complete || !img.naturalWidth) throw new Error("loading");
		return imgs;
	});

/** the tile (root) of a preview or any other element inside a tile */
const tileOf = (el: Element) => {
	const tile = el.closest('[class*="CcSignPad-root"]');
	if (!(tile instanceof HTMLElement)) throw new Error("not in a tile");
	return tile;
};

const noInfo = () => {
	/* the info button's action */
};

/** stored signatures of every shape, as the dialog saves them (cropped to the ink) */
const SignatureShapes = () => {
	const [signatures] = useState(() => [
		makeSignature(300, 200),
		makeSignature(400, 200),
		makeSignature(450, 150),
		makeSignature(480, 120),
		makeSignature(450, 900),
	]);
	return (
		<Box
			sx={{ display: "grid", gridTemplateColumns: "repeat(2, 400px)", gap: 2 }}
		>
			{signatures.map((signature) => (
				<Box key={signature} sx={{ width: 400, height: 200 }}>
					<SignPad signature={signature} openInfo={noInfo} />
				</Box>
			))}
			<Box sx={{ width: 240, height: 100 }}>
				<SignPad signature={signatures[2]} openInfo={noInfo} />
			</Box>
		</Box>
	);
};

export const Issue3467Item27PreviewBesideIconAndInfo: Story = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3467-ITEM-27: stored signatures of aspect ratio 1.5, 2, 3, 4 and 0.5 (a portrait phone signature) in 400x200 tiles with an info button, and one in a 240x100 tile. The pen icon sits in the bottom left corner and the info button at the right, both beside the preview: the signature is scaled into the space between them and never painted under either.",
			},
		},
		a11y: { test: "error" },
	},
	render: () => <SignatureShapes />,
	play: async ({ canvasElement }) => {
		const previews = await loadedPreviews(canvasElement, 6);
		for (const img of previews) {
			const tile = tileOf(img);
			const pen = tile.querySelector('[class*="CcSignPad-signTextDiv"] svg');
			const info = within(tile).queryByRole("button", {
				name: "More information",
			});
			if (!pen || !info) throw new Error("pen icon or info button missing");
			const painted = await paintedBox(img);
			const where = `${img.naturalWidth}x${img.naturalHeight} in a ${tile.offsetWidth}x${tile.offsetHeight} tile, painted at ${JSON.stringify(painted)}`;
			await expect(
				inside(painted, boxOf(tile)),
				`${where}: inside the tile`,
			).toBe(true);
			await expect(
				overlaps(painted, boxOf(pen)),
				`${where}: under the pen icon at ${JSON.stringify(boxOf(pen))}`,
			).toBe(false);
			await expect(
				overlaps(painted, boxOf(info)),
				`${where}: under the info button at ${JSON.stringify(boxOf(info))}`,
			).toBe(false);
			await expect(
				inside(boxOf(info), boxOf(tile)),
				`${where}: the info button inside the tile`,
			).toBe(true);
		}
	},
};

/** tiles in a parent without a height, and one in a parent of 150px */
const TileHeights = () => {
	const [portrait] = useState(() => makeSignature(450, 900));
	const [landscape] = useState(() => makeSignature(480, 120));
	return (
		<Box
			sx={{
				display: "grid",
				gridTemplateColumns: "repeat(2, 300px)",
				gap: 2,
				alignItems: "start",
			}}
		>
			<div data-testid="auto">
				<SignPad signature={portrait} />
			</div>
			<div data-testid="auto">
				<SignPad signature={landscape} />
			</div>
			<div data-testid="auto">
				<SignPad signature={""} />
			</div>
			<Box data-testid="sized" sx={{ height: 150 }}>
				<SignPad signature={portrait} />
			</Box>
		</Box>
	);
};

export const Issue3467Item27SignedTileKeepsItsHeight: Story = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3467-ITEM-27: in a parent without a height, a tile is 100px tall (its min-height) whatever it shows: a portrait signature (450x900, as a phone saves it), a landscape one, or none. The preview is scaled into the tile instead of making it taller. In a parent of 150px the tile fills it.",
			},
		},
		a11y: { test: "error" },
	},
	render: () => <TileHeights />,
	play: async ({ canvas, canvasElement }) => {
		const previews = await loadedPreviews(canvasElement, 3);
		for (const parent of canvas.getAllByTestId("auto")) {
			const tile = tileOf(parent.firstElementChild!);
			await expect(
				tile.getBoundingClientRect().height,
				`tile in a parent without a height: ${tile.textContent || "signed"}`,
			).toBe(100);
			await expect(parent.getBoundingClientRect().height).toBe(100);
		}
		const sized = canvas.getByTestId("sized");
		await expect(
			tileOf(sized.firstElementChild!).getBoundingClientRect().height,
			"tile in a parent of 150px",
		).toBe(150);
		for (const img of previews) {
			const painted = await paintedBox(img);
			await expect(
				inside(painted, boxOf(tileOf(img))),
				`${img.naturalWidth}x${img.naturalHeight} painted at ${JSON.stringify(painted)}, inside its tile`,
			).toBe(true);
		}
	},
};

/** what a stray tap saves: a dot of a few pixels, cropped to the ink */
const makeDot = (size: number) => {
	const c = document.createElement("canvas");
	c.width = size;
	c.height = size;
	const ctx = c.getContext("2d");
	if (!ctx) throw new Error("no 2d context to draw the dot");
	ctx.fillStyle = "blue";
	ctx.fillRect(0, 0, size, size);
	return c.toDataURL("image/png");
};

const SmallAndLargeSignatures = () => {
	const [signatures] = useState(() => [
		// a stray tap
		makeDot(3),
		// a short signature drawn on a desktop (devicePixelRatio 1)
		makeSignature(240, 80),
		// a signature drawn on a phone (devicePixelRatio 3): larger than the tile
		makeSignature(900, 300),
	]);
	return (
		<Box
			sx={{ display: "grid", gridTemplateColumns: "repeat(2, 400px)", gap: 2 }}
		>
			{signatures.map((signature) => (
				<Box key={signature} sx={{ width: 400, height: 200 }}>
					<SignPad signature={signature} />
				</Box>
			))}
		</Box>
	);
};

export const Issue3467Item27SmallSignatureNotEnlarged: Story = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3467-ITEM-27: 400x200 tiles with a stray tap saved as a 3x3 PNG, a short desktop signature of 240x80 and a phone signature of 900x300. A stored image smaller than the tile is shown at its own pixel size, so the stray tap stays a dot instead of filling the tile; a larger one is scaled down to fit.",
			},
		},
		a11y: { test: "error" },
	},
	render: () => <SmallAndLargeSignatures />,
	play: async ({ canvasElement }) => {
		const previews = await loadedPreviews(canvasElement, 3);
		const size = (r: Rect) =>
			`${Math.round(r.right - r.left)}x${Math.round(r.bottom - r.top)}`;
		const [dot, short, phone] = await Promise.all(previews.map(paintedBox));
		await expect(size(dot), "the stray tap, painted").toBe("3x3");
		await expect(size(short), "the short signature, painted").toBe("240x80");
		const tile = boxOf(tileOf(previews[2]));
		await expect(
			inside(phone, tile),
			`the phone signature painted at ${JSON.stringify(phone)}, inside its tile`,
		).toBe(true);
		// scaled down to fit: as wide as the space beside the pen icon allows
		await expect(
			(phone.right - phone.left) / (tile.right - tile.left),
			"share of the tile's width the phone signature fills",
		).toBeGreaterThan(0.8);
	},
};
