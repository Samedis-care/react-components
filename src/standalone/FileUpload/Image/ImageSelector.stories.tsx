import React, { useCallback, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
// eslint-disable-next-line import/no-unresolved
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import ImageSelector, { ImageSelectorProps } from "./ImageSelector";

const svg = (width: number, height: number, body: string) =>
	"data:image/svg+xml;base64," +
	btoa(
		`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${body}</svg>`,
	);

// a 4:3 picture: square fixtures hide stretching and offsets
const PHOTO = svg(
	400,
	300,
	'<rect width="400" height="300" fill="#2196f3"/><circle cx="200" cy="150" r="90" fill="#ff9800"/>',
);

/**
 * Holds the value like a form does: the File onChange delivers is passed back as value
 */
const Controlled = (
	props: ImageSelectorProps & { box?: React.CSSProperties },
) => {
	const { onChange, box, ...rest } = props;
	const [value, setValue] = useState<string | Blob>(props.value);
	const handleChange = useCallback(
		(name: string, file: File) => {
			setValue(file);
			onChange?.(name, file);
		},
		[onChange],
	);
	return (
		<div style={box ?? { width: 300 }}>
			<ImageSelector {...rest} value={value} onChange={handleChange} />
		</div>
	);
};

/**
 * Counts how often the file picker would open, without opening it
 */
const countPickerOpens = (canvasElement: HTMLElement) => {
	const input = canvasElement.querySelector('input[type="file"]');
	let clicks = 0;
	const count = (evt: Event) => {
		clicks++;
		evt.preventDefault();
	};
	input?.addEventListener("click", count);
	return {
		clicks: () => clicks,
		stop: () => input?.removeEventListener("click", count),
	};
};

const fileInput = (canvasElement: HTMLElement) => {
	const input =
		canvasElement.querySelector<HTMLInputElement>('input[type="file"]');
	if (!input) throw new Error("no file input");
	return input;
};

const makePng = async (width: number, height: number, name: string) => {
	const canvas = document.createElement("canvas");
	canvas.width = width;
	canvas.height = height;
	const ctx = canvas.getContext("2d");
	if (!ctx) throw new Error("no 2d context");
	ctx.fillStyle = "#c00";
	ctx.fillRect(0, 0, width, height);
	const blob = await new Promise<Blob | null>((resolve) =>
		canvas.toBlob(resolve, "image/png"),
	);
	if (!blob) throw new Error("toBlob failed");
	return new File([blob], name, { type: "image/png" });
};

const meta: Meta<typeof ImageSelector> = {
	title: "Standalone/FileUpload/ImageSelector",
	component: ImageSelector,
	parameters: { layout: "centered" },
	args: {
		name: "photo",
		value: "",
		capture: false,
		alt: "Employee photo",
		label: "Photo",
		readOnly: false,
		variant: "normal",
		onChange: fn(),
		onBlur: fn(),
		onError: fn(),
	},
	argTypes: {
		variant: {
			control: "inline-radio",
			options: ["normal", "modern", "profile_picture"],
			description:
				'"normal": framed, Upload button above the image. "modern": framed; empty, the whole area opens the file dialog; with an image, the picture is a button that opens the preview (click, Enter or Space). "profile_picture": a round avatar button.',
		},
		capture: {
			control: "inline-radio",
			options: [false, "user", "environment"],
			description:
				"Offers the device camera. Desktop browsers (and this Storybook) never show a camera control.",
		},
		value: {
			control: "text",
			description:
				'A URL or a Blob/File. `""` for no image. The stories hold the picked File in state, like a form.',
		},
		placeholder: {
			control: "text",
			description:
				"A URL or data URI drawn where the picture would be while the field is empty: hidden from assistive technology, and a click opens the file dialog, never the preview.",
		},
		convertImagesTo: { control: "text" },
		onChange: {
			description:
				"Called with the field name and the processed File after a pick or drop",
		},
		onError: {
			description:
				"Called when the image cannot be decoded or encoded; replaces the error dialog",
		},
		postEditCallback: { control: false },
	},
	render: (args) => <Controlled {...args} />,
};
export default meta;

type Story = StoryObj<typeof ImageSelector>;

// ---------------------------------------------------------------------------
// Bug stories: each asserts the expected behavior and fails until its BUGS.md entry is fixed
// ---------------------------------------------------------------------------

export const Issue3490Item1ModernEmptyIsKeyboardOperable: Story = {
	args: { variant: "modern" },
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3490-ITEM-1: the empty modern field (SCF's default) has no tab stop: Tab from the button before it lands on the button after it, so a keyboard user cannot add an image. Expected: a focusable control inside the field that opens the picker on Enter.",
			},
		},
	},
	render: (args) => (
		<div>
			<button type="button">before</button>
			<Controlled {...args} box={{ width: 300, height: 200 }} />
			<button type="button">after</button>
		</div>
	),
	play: async ({ canvas, canvasElement }) => {
		const picker = countPickerOpens(canvasElement);
		try {
			canvas.getByRole("button", { name: "before" }).focus();
			await userEvent.tab();
			const active = document.activeElement;
			await expect(
				canvasElement.querySelector("fieldset")?.contains(active),
				`Tab moved focus to "${active?.textContent ?? ""}"`,
			).toBe(true);
			await userEvent.keyboard("{Enter}");
			await expect(picker.clicks()).toBe(1);
		} finally {
			picker.stop();
		}
	},
};

/**
 * The empty modern field's call to action is a button: Tab reaches it with a visible outline,
 * Enter, Space and a click each open the picker once, and leaving it calls onBlur.
 */
export const Issue3490Item1ModernEmptyUploadButtonKeyboard: Story = {
	args: { variant: "modern" },
	parameters: {
		a11y: {
			test: "error",
			// the call to action's grey text is ISSUE-3490-ITEM-11
			options: { rules: { "color-contrast": { enabled: false } } },
		},
	},
	render: (args) => (
		<div>
			<button type="button">before</button>
			<Controlled {...args} box={{ width: 300, height: 200 }} />
			<button type="button">after</button>
		</div>
	),
	play: async ({ canvas, canvasElement, args }) => {
		const picker = countPickerOpens(canvasElement);
		try {
			canvas.getByRole("button", { name: "before" }).focus();
			await userEvent.tab();
			const cta = canvas.getByRole("button", {
				name: "Drag & drop file here or click for an upload dialog",
			});
			await expect(cta).toHaveFocus();
			await expect(cta).toHaveAttribute("name", "photo");
			const cs = getComputedStyle(cta);
			await expect(
				cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) >= 2,
				`outline ${cs.outlineStyle} ${cs.outlineWidth}`,
			).toBe(true);
			await userEvent.keyboard("{Enter}");
			await expect(picker.clicks()).toBe(1);
			await userEvent.keyboard(" ");
			await expect(picker.clicks()).toBe(2);
			await userEvent.click(cta);
			await expect(picker.clicks()).toBe(3);
			await userEvent.tab();
			await expect(canvas.getByRole("button", { name: "after" })).toHaveFocus();
			await expect(args.onBlur).toHaveBeenCalledTimes(1);
		} finally {
			picker.stop();
		}
	},
};

/**
 * A pick made from the focused button of the empty modern field: the image replaces the
 * button, and focus moves to the image's upload button instead of falling to the page.
 */
export const Issue3490Item1ModernPickKeepsFocusInTheField: Story = {
	args: { variant: "modern" },
	parameters: { a11y: { test: "error" } },
	render: (args) => <Controlled {...args} box={{ width: 300, height: 200 }} />,
	play: async ({ canvas, canvasElement, args }) => {
		canvas
			.getByRole("button", {
				name: "Drag & drop file here or click for an upload dialog",
			})
			.focus();
		await userEvent.upload(
			fileInput(canvasElement),
			await makePng(40, 30, "pic.png"),
		);
		// decoding and processing the picked image can take longer than waitFor's
		// default second on a loaded machine (CI)
		await waitFor(() => expect(args.onChange).toHaveBeenCalledTimes(1), {
			timeout: 5000,
		});
		await waitFor(() =>
			expect(
				canvas.getByRole("button", { name: "Click for an upload dialog" }),
			).toHaveFocus(),
		);
	},
};

export const Issue3490Item3PostEditGetsOnlyDecodableImages: Story = {
	args: {
		postEditCallback: fn((image: File): Promise<Blob> =>
			Promise.resolve(image),
		),
	},
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3490-ITEM-3: postEditCallback (an app's crop dialog) receives the picked file before anything checks that the browser can decode it. A HEIC photo in Chrome reaches the crop dialog, which then never finishes loading. Expected: the selector reports the undecodable image through onError and does not call postEditCallback.",
			},
		},
	},
	play: async ({ canvasElement, args }) => {
		await userEvent.upload(
			fileInput(canvasElement),
			new File([new Uint8Array([0, 1, 2, 3])], "IMG_0001.heic", {
				type: "image/heic",
			}),
		);
		await waitFor(() => expect(args.onError).toHaveBeenCalledTimes(1));
		await expect(
			((args.onError as ReturnType<typeof fn>).mock.calls[0][0] as Error).name,
		).toBe("CcImageLoadError");
		await expect(args.postEditCallback).not.toHaveBeenCalled();
		await expect(args.onChange).not.toHaveBeenCalled();
	},
};

/**
 * A PDF dropped on a field with a postEditCallback (the picker's accept does not apply to
 * drops) is reported through onError and never reaches the callback.
 */
export const Issue3490Item3DroppedPdfNeverReachesPostEdit: Story = {
	args: {
		postEditCallback: fn((image: File): Promise<Blob> =>
			Promise.resolve(image),
		),
	},
	parameters: { a11y: { test: "error" } },
	play: async ({ canvas, args }) => {
		const dataTransfer = new DataTransfer();
		dataTransfer.items.add(
			new File(["%PDF-1.7\n"], "contract.pdf", { type: "application/pdf" }),
		);
		// dropped on the Upload button, from where the drop bubbles to the field's drop zone
		canvas.getByRole("button", { name: "Upload" }).dispatchEvent(
			new DragEvent("drop", {
				dataTransfer,
				bubbles: true,
				cancelable: true,
			}),
		);
		await waitFor(() => expect(args.onError).toHaveBeenCalledTimes(1));
		await expect(
			((args.onError as ReturnType<typeof fn>).mock.calls[0][0] as Error).name,
		).toBe("CcImageLoadError");
		await expect(args.postEditCallback).not.toHaveBeenCalled();
		await expect(args.onChange).not.toHaveBeenCalled();
	},
};

/**
 * A picture the browser decodes reaches postEditCallback as it was picked, at full size, and
 * downscale applies to what the callback returns.
 */
export const Issue3490Item3PostEditGetsThePickedImage: Story = {
	args: {
		postEditCallback: fn((image: File): Promise<Blob> =>
			Promise.resolve(image),
		),
		downscale: { width: 20, height: 20, keepRatio: true },
	},
	parameters: { a11y: { test: "error" } },
	play: async ({ canvasElement, args }) => {
		const picked = await makePng(40, 30, "pic.png");
		await userEvent.upload(fileInput(canvasElement), picked);
		await waitFor(() => expect(args.onChange).toHaveBeenCalledTimes(1), {
			timeout: 5000,
		});
		await expect(args.postEditCallback).toHaveBeenCalledTimes(1);
		await expect(
			(args.postEditCallback as ReturnType<typeof fn>).mock.calls[0][0],
		).toBe(picked);
		await expect(args.onError).not.toHaveBeenCalled();
		const result = (args.onChange as ReturnType<typeof fn>).mock
			.calls[0][1] as File;
		const bitmap = await createImageBitmap(result);
		await expect([bitmap.width, bitmap.height]).toEqual([20, 15]);
		bitmap.close();
	},
};

const PLACEHOLDER =
	"data:image/svg+xml," +
	encodeURIComponent(
		"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' width='240' height='240'><rect width='24' height='24' fill='#eeeeee'/><path fill='#bdbdbd' d='M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4m0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4'/></svg>",
	);

/**
 * The empty modern field with a placeholder (left) looks like a field with a picture (right):
 * the placeholder fills the frame, with the upload button in its corner. It is no image for
 * assistive technology, its hover hint does not name it, and a click on it opens the file
 * picker, never the preview.
 */
export const Issue3490Item31PlaceholderWhereThePictureWouldBe: Story = {
	args: { variant: "modern", placeholder: PLACEHOLDER },
	parameters: { a11y: { test: "error" } },
	render: (args) => (
		<div style={{ display: "flex", gap: 16 }}>
			<Controlled {...args} box={{ width: 300, height: 200 }} />
			<Controlled
				{...args}
				value={PLACEHOLDER}
				placeholder={undefined}
				box={{ width: 300, height: 200 }}
			/>
		</div>
	),
	play: async ({ canvas, canvasElement }) => {
		const [empty, stored] = Array.from(
			canvasElement.querySelectorAll("fieldset"),
		);
		const drawn = empty.querySelector("img");
		const picture = stored.querySelector("img");
		if (!drawn || !picture) throw new Error("no placeholder or picture");
		await expect(drawn.getAttribute("src")).toBe(PLACEHOLDER);
		// only the stored picture is an image for assistive technology
		await expect(canvas.getAllByRole("img")).toEqual([picture]);
		// where the picture would be, with the same button in its corner and no call to action
		const box = (img: HTMLImageElement) => {
			const rect = img.getBoundingClientRect();
			return { top: rect.top, width: rect.width, height: rect.height };
		};
		await expect(box(drawn)).toEqual(box(picture));
		await expect(
			within(empty).getByRole("button", { name: "Click for an upload dialog" }),
		).toBeVisible();
		await expect(
			within(empty).queryByRole("button", {
				name: "Drag & drop file here or click for an upload dialog",
			}),
		).toBe(null);

		// the hover hint shows and leaves the placeholder unnamed
		await userEvent.hover(drawn);
		await expect(
			await within(canvasElement.ownerDocument.body).findByRole("tooltip"),
		).toHaveTextContent("Drag & drop file here");
		await expect(drawn).toHaveAccessibleName("");
		await userEvent.unhover(drawn);

		const picker = countPickerOpens(canvasElement);
		try {
			await userEvent.click(drawn);
			await expect(picker.clicks()).toBe(1);
			await expect(
				canvasElement.ownerDocument.querySelector('[role="dialog"]'),
			).toBe(null);
		} finally {
			picker.stop();
		}
	},
};

/**
 * Read-only modern fields, empty (left), with a placeholder (middle) and with a picture (right):
 * no call to action, no upload or camera button and no hover hint, and a pointer only where a
 * click does something. The empty field says that there is no image, and a click on the
 * picture still opens the preview.
 */
export const Issue3490Item4ModernReadOnlyOffersNoUpload: Story = {
	args: { variant: "modern", readOnly: true, capture: "environment" },
	parameters: { a11y: { test: "error" } },
	render: (args) => (
		<div style={{ display: "flex", gap: 16 }}>
			<Controlled {...args} box={{ width: 300, height: 200 }} />
			<Controlled
				{...args}
				placeholder={PLACEHOLDER}
				box={{ width: 300, height: 200 }}
			/>
			<Controlled
				{...args}
				value={PLACEHOLDER}
				box={{ width: 300, height: 200 }}
			/>
		</div>
	),
	play: async ({ canvas, canvasElement }) => {
		const [empty, withPlaceholder, stored] = Array.from(
			canvasElement.querySelectorAll("fieldset"),
		);
		// only the picture's button, which opens the preview
		await expect(canvas.queryAllByRole("button")).toEqual([
			within(stored).getByRole("button", {
				name: "Open Employee photo in full screen",
			}),
		]);
		await expect(
			canvas.queryByText("Drag & drop file here or click for an upload dialog"),
		).toBe(null);
		const noImage = within(empty).getByText("No image present");
		await expect(noImage).toBeVisible();
		await expect(getComputedStyle(noImage).cursor).not.toBe("pointer");
		const placeholder = withPlaceholder.querySelector("img");
		if (!placeholder) throw new Error("no placeholder");
		await expect(getComputedStyle(placeholder).cursor).not.toBe("pointer");

		const picture = within(stored).getByRole("img");
		await expect(getComputedStyle(picture).cursor).toBe("pointer");
		await userEvent.click(picture);
		const body = within(canvasElement.ownerDocument.body);
		await body.findByRole("dialog");
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(body.queryByRole("dialog")).toBe(null));
	},
};

export const Issue3490Item5PreviewOpensFromKeyboard: Story = {
	args: { variant: "modern", value: PHOTO },
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3490-ITEM-5: in modern, the zoom and rotate preview opens only when the image is clicked; the image is not focusable, and after the preview closes focus is on the page body. Expected: the image is (inside) a keyboard control that opens the preview, and focus returns to it when the preview closes.",
			},
		},
	},
	render: (args) => <Controlled {...args} box={{ width: 300, height: 220 }} />,
	play: async ({ canvas }) => {
		const img = canvas.getByRole("img");
		const control = img.closest<HTMLElement>(
			'button, [role="button"], a[href], [tabindex]:not([tabindex="-1"])',
		);
		await expect(control, "no keyboard control around the image").not.toBe(
			null,
		);
		control?.focus();
		await userEvent.keyboard("{Enter}");
		await within(document.body).findByRole("dialog");
		await userEvent.keyboard("{Escape}");
		await waitFor(() =>
			expect(within(document.body).queryByRole("dialog")).toBe(null),
		);
		await expect(control).toHaveFocus();
	},
};

/**
 * A read-only modern field with a picture: Tab reaches the button around the picture, which
 * shows a focus ring, Space opens the preview, and focus returns to the button when the
 * preview closes.
 */
export const Issue3490Item5ReadOnlyPreviewByKeyboard: Story = {
	args: { variant: "modern", value: PHOTO, readOnly: true },
	parameters: { a11y: { test: "error" } },
	render: (args) => (
		<div>
			<button type={"button"}>before</button>
			<Controlled {...args} box={{ width: 300, height: 220 }} />
		</div>
	),
	play: async ({ canvas }) => {
		canvas.getByRole("button", { name: "before" }).focus();
		await userEvent.tab();
		const control = canvas.getByRole("button", {
			name: "Open Employee photo in full screen",
		});
		await expect(control).toHaveFocus();
		await expect(control).toContainElement(canvas.getByRole("img"));
		await waitFor(() => expect(control).toHaveClass("Mui-focusVisible"));
		const ring = getComputedStyle(control);
		await expect(`${ring.outlineStyle} ${ring.outlineWidth}`).toBe("solid 2px");
		await userEvent.keyboard(" ");
		const body = within(document.body);
		await body.findByRole("dialog", { name: "Employee photo" });
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(body.queryByRole("dialog")).toBe(null));
		await expect(control).toHaveFocus();
	},
};

/**
 * A modified profile picture: the library's dirty dot sits on the picture's rim at its top
 * right, in `palette.info.main` with a ring in the paper colour, and the button's name says
 * "(modified)". Tab onto the avatar and away from it calls onBlur.
 */
export const Issue3490Item14ProfilePictureDirty: Story = {
	args: {
		variant: "profile_picture",
		value: PHOTO,
		dirty: true,
		classes: { pfpDirtyMarker: "dirty-dot" },
	},
	parameters: { a11y: { test: "error" } },
	render: (args) => (
		<div>
			<button type={"button"}>before</button>
			<Controlled {...args} box={{ width: 128, height: 128 }} />
			<button type={"button"}>after</button>
		</div>
	),
	play: async ({ canvas, canvasElement, args }) => {
		const button = canvas.getByRole("button", { name: "Upload (modified)" });
		await expect(button).toHaveAttribute("name", "photo");
		const img = button.querySelector("img");
		const dot = canvasElement.querySelector<HTMLElement>(".dirty-dot");
		if (!img || !dot) throw new Error("no picture or no dot");
		await img.decode();
		// the dot's centre is the point of the picture's circle at 45 degrees, top right
		const pic = img.getBoundingClientRect();
		const box = dot.getBoundingClientRect();
		const rimX = pic.left + (pic.width / 2) * (1 + Math.SQRT1_2);
		const rimY = pic.top + (pic.height / 2) * (1 - Math.SQRT1_2);
		await expect(Math.abs(box.left + box.width / 2 - rimX)).toBeLessThan(0.5);
		await expect(Math.abs(box.top + box.height / 2 - rimY)).toBeLessThan(0.5);
		// the library's dot, with its ring
		const style = getComputedStyle(dot);
		await expect(style.width).toBe("6px");
		await expect(style.backgroundColor).toBe("rgb(2, 136, 209)");
		await expect(style.boxShadow).toBe("rgb(255, 255, 255) 0px 0px 0px 2px");
		// drawn over the picture, not hidden under it
		await expect(
			document.elementFromPoint(
				box.left + box.width / 2,
				box.top + box.height / 2,
			),
		).toBe(dot);

		canvas.getByRole("button", { name: "before" }).focus();
		await userEvent.tab();
		await expect(button).toHaveFocus();
		await expect(args.onBlur).not.toHaveBeenCalled();
		await userEvent.tab();
		await expect(canvas.getByRole("button", { name: "after" })).toHaveFocus();
		await expect(args.onBlur).toHaveBeenCalledTimes(1);
	},
};

/** a 300 × 600 picture: as wide as the fields below, three times as tall as their parents */
const TALL_PICTURE =
	"data:image/svg+xml," +
	encodeURIComponent(
		"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 600' width='300' height='600'><rect width='300' height='600' fill='#90caf9'/></svg>",
	);

/**
 * In a parent with `max-height: 200px`, the normal (left) and the modern field (right) stop
 * at that height: the frame takes over the parent's max-height, and the 600px tall picture
 * is shrunk to the space in it.
 */
export const Issue3462Item6FitsMaxHeightParent: Story = {
	args: { value: TALL_PICTURE },
	parameters: { a11y: { test: "error" } },
	render: (args) => (
		<div style={{ display: "flex", gap: 16, alignItems: "flex-start" }}>
			<Controlled {...args} box={{ width: 300, maxHeight: 200 }} />
			<Controlled
				{...args}
				variant={"modern"}
				box={{ width: 300, maxHeight: 200 }}
			/>
		</div>
	),
	play: async ({ canvasElement }) => {
		const fields = Array.from(canvasElement.querySelectorAll("fieldset"));
		await expect(fields).toHaveLength(2);
		for (const field of fields) {
			const img = field.querySelector("img");
			const parent = field.parentElement;
			if (!img || !parent) throw new Error("no picture or parent");
			await img.decode();
			const parentRect = parent.getBoundingClientRect();
			const fieldRect = field.getBoundingClientRect();
			const imgRect = img.getBoundingClientRect();
			await expect(fieldRect.bottom).toBeLessThanOrEqual(
				parentRect.bottom + 0.5,
			);
			await expect(imgRect.top).toBeGreaterThan(fieldRect.top);
			await expect(imgRect.height).toBeLessThan(200);
		}
	},
};

/**
 * In a 300 × 200 parent, the normal (left) and the modern field (right) fill it: the frame is
 * as tall as the parent, and the 600px tall picture is shrunk to the space in it.
 */
export const Issue3462Item12FillsSizedParent: Story = {
	args: { value: TALL_PICTURE },
	parameters: { a11y: { test: "error" } },
	render: (args) => (
		<div style={{ display: "flex", gap: 16, alignItems: "flex-start" }}>
			<Controlled {...args} box={{ width: 300, height: 200 }} />
			<Controlled
				{...args}
				variant={"modern"}
				box={{ width: 300, height: 200 }}
			/>
		</div>
	),
	play: async ({ canvasElement }) => {
		const fields = Array.from(canvasElement.querySelectorAll("fieldset"));
		await expect(fields).toHaveLength(2);
		for (const field of fields) {
			const img = field.querySelector("img");
			const parent = field.parentElement;
			if (!img || !parent) throw new Error("no picture or parent");
			await img.decode();
			const parentRect = parent.getBoundingClientRect();
			const fieldRect = field.getBoundingClientRect();
			const imgRect = img.getBoundingClientRect();
			await expect(Math.abs(fieldRect.top - parentRect.top)).toBeLessThan(0.5);
			await expect(Math.abs(fieldRect.bottom - parentRect.bottom)).toBeLessThan(
				0.5,
			);
			await expect(imgRect.top).toBeGreaterThan(fieldRect.top);
			await expect(imgRect.height).toBeLessThan(200);
		}
	},
};
