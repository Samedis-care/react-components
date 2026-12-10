import React, { useRef, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
// eslint-disable-next-line import/no-unresolved
import { expect, fn, spyOn, userEvent, waitFor, within } from "storybook/test";
import {
	FileUploadGeneric,
	ImageSelector,
	useFileActionButtonFocus,
} from "./index";
import {
	FileInput,
	type FileData,
	type FileMeta,
	type FileUploadProps,
	type FileUploadRendererProps,
} from "./Generic";
import type { MultiImageImage, MultiImageProps } from "./MultiImage/MultiImage";
import { MultiImage } from "./MultiImage";
import {
	ArchiveFileIcon,
	AudioFileIcon,
	CodeFileIcon,
	CsvFileIcon,
	ExcelFileIcon,
	ImageFileIcon,
	PdfFileIcon,
	PowerPointFileIcon,
	TextFileIcon,
	VideoFileIcon,
	WordFileIcon,
} from "./FileIcons";
import {
	Alert,
	Button,
	createTheme,
	Grid,
	type SvgIconProps,
	ThemeProvider,
	Typography,
} from "@mui/material";
import FilePreview, { getFileIconOrDefault, getFileType } from "./Generic/File";

// ---------------------------------------------------------------------------
// Meta
// ---------------------------------------------------------------------------

const meta: Meta<typeof FileUploadGeneric> = {
	title: "standalone/FileUpload",
	component: FileUploadGeneric,
	parameters: { layout: "centered" },
};
export default meta;

// ---------------------------------------------------------------------------
// FileUploadGeneric stories
// ---------------------------------------------------------------------------

type FUGStory = StoryObj<typeof FileUploadGeneric>;

export const BasicClassic: FUGStory = {
	name: "FileUploadGeneric — classic",
	render: () => {
		const [files, setFiles] = useState<FileData[]>([]);
		return (
			<FileUploadGeneric
				files={files}
				onChange={(f) => {
					setFiles(f);
				}}
				label="Upload files"
				previewSize={64}
				handleError={() => {}}
			/>
		);
	},
};

export const WithMaxFiles: FUGStory = {
	name: "FileUploadGeneric — maxFiles=3, accept=image/*",
	render: () => {
		const [files, setFiles] = useState<FileData[]>([]);
		return (
			<FileUploadGeneric
				files={files}
				onChange={(f) => {
					setFiles(f);
				}}
				label="Upload up to 3 images"
				maxFiles={3}
				accept="image/*"
				previewSize={64}
				handleError={() => {}}
			/>
		);
	},
};

export const ModernVariant: FUGStory = {
	name: "FileUploadGeneric — modern variant",
	render: () => {
		const [files, setFiles] = useState<FileData[]>([]);
		return (
			<FileUploadGeneric
				files={files}
				onChange={(f) => {
					setFiles(f);
				}}
				label="Drop or click to upload"
				variant="modern"
				accept="image/*,.pdf"
				previewSize={24}
				handleError={() => {}}
			/>
		);
	},
};

export const ReadOnly: FUGStory = {
	name: "FileUploadGeneric — read-only with existing files",
	render: () => {
		const existingFiles: FileData<FileMeta>[] = [
			{
				file: { name: "document.pdf", type: "application/pdf" },
				canBeUploaded: false,
				delete: false,
			},
			{
				file: {
					name: "spreadsheet.xlsx",
					type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
				},
				canBeUploaded: false,
				delete: false,
			},
		];
		return (
			<FileUploadGeneric
				files={existingFiles}
				label="Attachments (read-only)"
				readOnly
				previewSize={64}
				handleError={() => {}}
			/>
		);
	},
};

/**
 * A PNG of random pixels, which PNG cannot compress, so it is far larger than the same
 * picture down-scaled
 */
const makeNoisePhoto = async (name: string, size = 400): Promise<File> => {
	const canvas = document.createElement("canvas");
	canvas.width = size;
	canvas.height = size;
	const ctx = canvas.getContext("2d")!;
	const pixels = ctx.createImageData(size, size);
	for (let i = 0; i < pixels.data.length; i++) {
		pixels.data[i] = i % 4 === 3 ? 255 : Math.floor(Math.random() * 256);
	}
	ctx.putImageData(pixels, 0, 0);
	const blob = await new Promise<Blob>((resolve, reject) =>
		canvas.toBlob(
			(result) => (result ? resolve(result) : reject(new Error("toBlob"))),
			"image/png",
		),
	);
	return new File([blob], name, { type: "image/png" });
};

/**
 * How long a story waits for a picked image: decoding and processing it can take longer
 * than waitFor's default second on a loaded machine (a full run, CI)
 */
const IMAGE_PROCESSED = { timeout: 10000 };

/**
 * Size limits per file and for all files together. A selection outside them is refused
 * as a whole, with a message naming the file and the limit. A photo counts at the size
 * it is uploaded with, after down-scaling.
 */
export const SizeLimits: FUGStory = {
	name: "FileUploadGeneric — size limits",
	args: {
		minFileSize: 1024,
		maxFileSize: 100 * 1024,
		maxTotalFileSize: 150 * 1024,
	},
	parameters: { a11y: { test: "error" } },
	render: (args) => {
		const [files, setFiles] = useState<FileData[]>([]);
		const [error, setError] = useState("");
		return (
			<div style={{ width: 480 }}>
				<FileUploadGeneric
					{...args}
					files={files}
					onChange={(f) => {
						setFiles(f);
						setError("");
					}}
					label="Attachments"
					previewSize={64}
					previewImages
					imageDownscaleOptions={{ width: 32, height: 32, keepRatio: true }}
					handleError={(_err, message) => setError(message)}
				/>
				<div role="alert">{error}</div>
			</div>
		);
	},
	play: async ({ canvas, canvasElement }) => {
		const input =
			canvasElement.querySelector<HTMLInputElement>('input[type="file"]')!;

		const photo = await makeNoisePhoto("photo.png");
		await expect(photo.size).toBeGreaterThan(100 * 1024);
		await userEvent.upload(input, photo);
		// listed: what is uploaded is the 32 px version
		await expect(
			await canvas.findByText("photo.png", undefined, IMAGE_PROCESSED),
		).toBeInTheDocument();
		await expect(canvas.getByRole("alert").textContent).toBe("");

		await userEvent.upload(
			input,
			new File(["x".repeat(100 * 1024 + 1)], "big.txt", { type: "text/plain" }),
		);
		await waitFor(() =>
			expect(canvas.getByRole("alert").textContent).toBe(
				'"big.txt" is too large. Each file may be at most 100\u00a0kB',
			),
		);
		await expect(canvas.queryByText("big.txt")).toBe(null);
	},
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const makeColorImage = (color: string, accent: string, size = 128): string => {
	const canvas = document.createElement("canvas");
	canvas.width = size;
	canvas.height = size;
	const ctx = canvas.getContext("2d")!;
	// background
	ctx.fillStyle = color;
	ctx.fillRect(0, 0, size, size);
	// checkerboard
	ctx.fillStyle = accent;
	const cell = size / 8;
	for (let r = 0; r < 8; r++) {
		for (let c = 0; c < 8; c++) {
			if ((r + c) % 2 === 0) ctx.fillRect(c * cell, r * cell, cell, cell);
		}
	}
	// diagonal cross
	ctx.strokeStyle = accent;
	ctx.lineWidth = 3;
	ctx.beginPath();
	ctx.moveTo(0, 0);
	ctx.lineTo(size, size);
	ctx.moveTo(size, 0);
	ctx.lineTo(0, size);
	ctx.stroke();
	// center circle
	ctx.beginPath();
	ctx.arc(size / 2, size / 2, size / 4, 0, Math.PI * 2);
	ctx.fillStyle = color;
	ctx.fill();
	ctx.stroke();
	return canvas.toDataURL("image/png");
};

/**
 * Resolves once a scroll made before the call has been handled: the browser dispatches its
 * scroll event in the next frame (in the one after, for a scroll that layout causes), and
 * React renders what the handler changed in a task before the frame after that. Counts
 * frames, not time, so a loaded machine only makes it take longer.
 */
const scrollHandled = () =>
	new Promise<void>((resolve) => {
		const step = (left: number) =>
			left <= 0 ? resolve() : requestAnimationFrame(() => step(left - 1));
		step(3);
	});

// ---------------------------------------------------------------------------
// ImageSelector stories
// ---------------------------------------------------------------------------

export const ImageSelectorModern: StoryObj = {
	name: "ImageSelector — modern (with preview dialog)",
	render: () => {
		const [value, setValue] = useState<string | Blob>(
			makeColorImage("#e53935", "#ffcdd2"),
		);
		return (
			<div style={{ width: 300, height: 200 }}>
				<ImageSelector
					name="photo"
					value={value}
					capture={false}
					alt="Photo"
					label="Photo (modern — click image to preview)"
					readOnly={false}
					variant="modern"
					onChange={(_name, val) => {
						setValue(val);
					}}
				/>
			</div>
		);
	},
};

export const ImageSelectorEmpty: StoryObj = {
	name: "ImageSelector — empty",
	render: () => {
		const [value, setValue] = useState<string | Blob>("");
		return (
			<div style={{ width: 300, height: 200 }}>
				<ImageSelector
					name="avatar"
					value={value}
					capture={false}
					alt="Profile picture"
					label="Profile picture"
					readOnly={false}
					onChange={(_name, val) => {
						setValue(val);
					}}
				/>
			</div>
		);
	},
};

export const ImageSelectorWithValue: StoryObj = {
	name: "ImageSelector — with value",
	render: () => {
		const redPixel =
			"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwADhQGAWjR9awAAAABJRU5ErkJggg==";

		const [value, setValue] = useState<string | Blob>(redPixel);
		return (
			<div style={{ width: 300, height: 200 }}>
				<ImageSelector
					name="avatar"
					value={value}
					capture={false}
					alt="Profile picture"
					label="Profile picture (pre-loaded)"
					readOnly={false}
					onChange={(_name, val) => {
						setValue(val);
					}}
				/>
			</div>
		);
	},
};

export const ImageSelectorReadOnly: StoryObj = {
	name: "ImageSelector — read-only",
	render: () => {
		const redPixel =
			"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwADhQGAWjR9awAAAABJRU5ErkJggg==";
		return (
			<div style={{ width: 300, height: 200 }}>
				<ImageSelector
					name="avatar"
					value={redPixel}
					capture={false}
					alt="Profile picture"
					label="Profile picture (read-only)"
					readOnly={true}
				/>
			</div>
		);
	},
};

/**
 * A file the browser can't decode as an image, like the HEIC photos an iPhone produces by default
 */
const makeUndecodableImage = () =>
	new File([new Uint8Array([0x00, 0x01, 0x02, 0x03])], "photo.heic", {
		type: "image/heic",
	});

export const ImageSelectorUnsupportedImage: StoryObj = {
	name: "ImageSelector — unsupported image reports an error",
	render: () => {
		const [value, setValue] = useState<string | Blob>("");
		const [error, setError] = useState("");
		const [errorName, setErrorName] = useState("");
		return (
			<div style={{ width: 300, height: 200 }}>
				<ImageSelector
					name="avatar"
					value={value}
					capture={false}
					alt="Profile picture"
					label="Profile picture"
					readOnly={false}
					onChange={(_name, val) => {
						setValue(val);
					}}
					onError={(err, message) => {
						setError(message);
						setErrorName(err.name);
					}}
				/>
				<div data-testid="error-message">{error}</div>
				<div data-testid="error-name">{errorName}</div>
				<div data-testid="current-value">
					{typeof value === "string" ? value : "a picked image"}
				</div>
			</div>
		);
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const input =
			canvasElement.querySelector<HTMLInputElement>('input[type="file"]')!;
		await expect(input).not.toBeNull();

		await userEvent.upload(input, makeUndecodableImage());

		// the failure has to become visible, silently doing nothing is the bug this guards against
		await waitFor(() =>
			expect(canvas.getByTestId("error-message").textContent).toBeTruthy(),
		);
		// and it has to be a real error, not an undefined rejection value
		await expect(canvas.getByTestId("error-name").textContent).toBe(
			"CcImageLoadError",
		);
		// and no broken value may be committed
		await expect(canvas.getByTestId("current-value").textContent).toBe("");
	},
};

// ---------------------------------------------------------------------------
// MultiImage stories
// ---------------------------------------------------------------------------

export const MultiImageEmpty: StoryObj = {
	name: "MultiImage — empty",
	render: () => {
		const placeholder = makeColorImage("#ccc", "#999");

		const [images, setImages] = useState<MultiImageImage[]>([]);

		const [primary, setPrimary] = useState<string | null>(null);
		return (
			<div style={{ width: 300, height: 300 }}>
				<MultiImage
					label="Images"
					images={images}
					primary={primary}
					uploadImage={placeholder}
					captureImage={placeholder}
					placeholderImage={placeholder}
					onChange={(_name, imgs) => {
						setImages(imgs);
					}}
					onPrimaryChange={(_name, p) => {
						setPrimary(p);
					}}
				/>
			</div>
		);
	},
};

export const MultiImageWithImages: StoryObj = {
	name: "MultiImage — with images",
	render: () => {
		const redImage = makeColorImage("#e53935", "#ffcdd2");
		const greenImage = makeColorImage("#43a047", "#c8e6c9");
		const initialImages: MultiImageImage[] = [
			{ id: "img-1", image: redImage, name: "red.png" },
			{ id: "img-2", image: greenImage, name: "green.png" },
		];

		const [images, setImages] = useState<MultiImageImage[]>(initialImages);

		const [primary, setPrimary] = useState<string | null>("img-1");
		return (
			<div style={{ width: 300, height: 300 }}>
				<MultiImage
					label="Product images"
					images={images}
					primary={primary}
					uploadImage={redImage}
					captureImage={redImage}
					onChange={(_name, imgs) => {
						setImages(imgs);
					}}
					onPrimaryChange={(_name, p) => {
						setPrimary(p);
					}}
				/>
			</div>
		);
	},
};

export const MultiImageUnsupportedImage: StoryObj = {
	name: "MultiImage — unsupported image reports an error",
	render: () => {
		const redImage = makeColorImage("#e53935", "#ffcdd2");
		const [images, setImages] = useState<MultiImageImage[]>([]);
		const [primary, setPrimary] = useState<string | null>(null);
		const [error, setError] = useState("");
		const [errorName, setErrorName] = useState("");
		return (
			<div style={{ width: 300, height: 300 }}>
				<MultiImage
					label="Product images"
					images={images}
					primary={primary}
					uploadImage={redImage}
					captureImage={redImage}
					onChange={(_name, imgs) => {
						setImages(imgs);
					}}
					onPrimaryChange={(_name, p) => {
						setPrimary(p);
					}}
					onError={(err, message) => {
						setError(message);
						setErrorName(err.name);
					}}
				/>
				<div data-testid="error-message">{error}</div>
				<div data-testid="error-name">{errorName}</div>
				<div data-testid="image-count">{images.length}</div>
			</div>
		);
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const input =
			canvasElement.querySelector<HTMLInputElement>('input[type="file"]')!;
		await expect(input).not.toBeNull();

		await userEvent.upload(input, makeUndecodableImage());

		await waitFor(() =>
			expect(canvas.getByTestId("error-message").textContent).toBeTruthy(),
		);
		await expect(canvas.getByTestId("error-name").textContent).toBe(
			"CcImageLoadError",
		);
		await expect(canvas.getByTestId("image-count").textContent).toBe("0");
	},
};

export const MultiImageWheelDoesNotSwitchImage: StoryObj = {
	name: "MultiImage — wheel zoom must not switch image",
	render: () => {
		const redImage = makeColorImage("#e53935", "#ffcdd2");
		const greenImage = makeColorImage("#43a047", "#c8e6c9");
		const initialImages: MultiImageImage[] = [
			{ id: "img-1", image: redImage, name: "red.png" },
			{ id: "img-2", image: greenImage, name: "green.png" },
		];
		const [images, setImages] = useState<MultiImageImage[]>(initialImages);
		const [primary, setPrimary] = useState<string | null>("img-1");
		return (
			<div style={{ width: 300, height: 300 }}>
				<MultiImage
					label="Wheel test"
					images={images}
					primary={primary}
					uploadImage={redImage}
					captureImage={redImage}
					onChange={(_name, imgs) => {
						setImages(imgs);
					}}
					onPrimaryChange={(_name, p) => {
						setPrimary(p);
					}}
				/>
			</div>
		);
	},
	play: async ({ canvasElement, userEvent }) => {
		// Click the first image to open the fullscreen dialog
		const previewImage = canvasElement.querySelector("img");
		if (!previewImage) throw new Error("preview img not found");
		await userEvent.click(previewImage);

		// Find the dialog (rendered in a portal)
		const body = within(document.body);
		const dialog = await body.findByRole("dialog");

		// Find the dialog image
		const dialogImg = dialog.querySelector("img");
		if (!dialogImg) throw new Error("dialog img not found");
		const initialSrc = dialogImg.getAttribute("src");

		// Click next arrow to go to second image
		const arrowIcon = dialog.querySelector("[data-testid='ArrowForwardIcon']");
		if (!arrowIcon) throw new Error("ArrowForwardIcon not found");
		const nextButton = arrowIcon.closest("button");
		if (!nextButton) throw new Error("next button not found");
		await userEvent.click(nextButton);

		await waitFor(() =>
			expect(dialogImg.getAttribute("src")).not.toBe(initialSrc),
		);
		const secondSrc = dialogImg.getAttribute("src");
		// for the new image, the swipe pane scrolls back to where a swipe starts
		await scrollHandled();

		// Fire a wheel-up event (zoom in) on the zoom container.
		// stopPropagation prevents it from reaching the SwipeListener.
		const zoomContainer = dialogImg.parentElement;
		if (!zoomContainer) throw new Error("zoom container not found");
		zoomContainer.dispatchEvent(
			new WheelEvent("wheel", {
				deltaY: -120,
				bubbles: true,
				cancelable: true,
			}),
		);

		// the wheel reached the zoom, and React has rendered what it changed
		await waitFor(() => expect(zoomContainer).toHaveClass("CcImageBox-zoomed"));
		// a scroll of the swipe pane the wheel caused has been handled
		await scrollHandled();

		// The image src must still be the second image — not switched back
		const srcAfterWheel = dialogImg.getAttribute("src");
		await expect(srcAfterWheel).toBe(secondSrc);
	},
};

export const MultiImageRotationResetsOnNextImage: StoryObj = {
	name: "MultiImage — rotation resets on the next image",
	render: () => {
		const redImage = makeColorImage("#e53935", "#ffcdd2");
		const greenImage = makeColorImage("#43a047", "#c8e6c9");
		const images: MultiImageImage[] = [
			{ id: "img-1", image: redImage, name: "red.png" },
			{ id: "img-2", image: greenImage, name: "green.png" },
		];
		return (
			<div style={{ width: 300, height: 300 }}>
				<MultiImage
					label="Rotation test"
					images={images}
					primary={"img-1"}
					uploadImage={redImage}
					captureImage={redImage}
					readOnly
				/>
			</div>
		);
	},
	play: async ({ canvasElement, userEvent }) => {
		const previewImage = canvasElement.querySelector("img");
		if (!previewImage) throw new Error("preview img not found");
		await userEvent.click(previewImage);

		const dialogElement = await within(document.body).findByRole("dialog");
		const dialog = within(dialogElement);
		const dialogImg = dialogElement.querySelector("img");
		if (!dialogImg) throw new Error("dialog img not found");
		const firstSrc = dialogImg.getAttribute("src");

		await userEvent.click(dialog.getByRole("button", { name: "Rotate right" }));
		await expect(dialogImg.style.transform).toContain("rotate(90deg)");

		await userEvent.click(dialog.getByRole("button", { name: "Next image" }));
		await waitFor(() =>
			expect(dialogImg.getAttribute("src")).not.toBe(firstSrc),
		);
		await expect(dialogImg.style.transform).toContain("rotate(0deg)");
	},
};

export const MultiImageWithoutRotation: StoryObj = {
	name: "MultiImage — disableRotation hides the rotate buttons",
	render: () => {
		const redImage = makeColorImage("#e53935", "#ffcdd2");
		const images: MultiImageImage[] = [
			{ id: "img-1", image: redImage, name: "red.png" },
		];
		return (
			<div style={{ width: 300, height: 300 }}>
				<MultiImage
					label="Without rotation"
					images={images}
					primary={"img-1"}
					uploadImage={redImage}
					captureImage={redImage}
					readOnly
					disableRotation
				/>
			</div>
		);
	},
	play: async ({ canvasElement, userEvent }) => {
		const previewImage = canvasElement.querySelector("img");
		if (!previewImage) throw new Error("preview img not found");
		await userEvent.click(previewImage);

		const dialog = within(await within(document.body).findByRole("dialog"));
		await expect(
			dialog.getByRole("button", { name: "Close" }),
		).toBeInTheDocument();
		await expect(
			dialog.queryByRole("button", { name: "Rotate left" }),
		).not.toBeInTheDocument();
		await expect(
			dialog.queryByRole("button", { name: "Rotate right" }),
		).not.toBeInTheDocument();
	},
};

const MULTI_IMAGE_DIALOG_MESSAGE = (
	<Alert severity={"error"}>The image could not be removed</Alert>
);

/**
 * dialogMessage is shown at the top of the edit dialog, where the modal dialog does not hide
 * it from assistive technology, and onDialogOpenChange reports the dialog opening and closing
 */
export const MultiImageDialogMessage: StoryObj<
	Pick<MultiImageProps, "onDialogOpenChange">
> = {
	name: "MultiImage — a message at the top of the edit dialog",
	args: { onDialogOpenChange: fn() },
	parameters: {
		a11y: {
			test: "error",
			config: {
				// every image is alt="" and named by its tooltip (ISSUE-3491-ITEM-27)
				rules: [{ id: "presentation-role-conflict", enabled: false }],
			},
		},
	},
	render: (args) => {
		const redImage = makeColorImage("#e53935", "#ffcdd2");
		const greenImage = makeColorImage("#43a047", "#c8e6c9");
		const images: MultiImageImage[] = [
			{ id: "img-1", image: redImage, name: "red.png" },
			{ id: "img-2", image: greenImage, name: "green.png" },
		];
		return (
			<div style={{ width: 300 }}>
				<MultiImage
					label="Product images"
					images={images}
					primary={"img-1"}
					uploadImage={redImage}
					captureImage={redImage}
					dialogMessage={MULTI_IMAGE_DIALOG_MESSAGE}
					onDialogOpenChange={args.onDialogOpenChange}
				/>
			</div>
		);
	},
	play: async ({ args, canvas, userEvent }) => {
		await expect(canvas.queryByRole("alert")).toBeNull();

		await userEvent.click(canvas.getByText("Edit"));
		const dialog = await within(document.body).findByRole("dialog");
		await expect(within(dialog).getByRole("alert")).toHaveTextContent(
			"The image could not be removed",
		);
		await expect(args.onDialogOpenChange).toHaveBeenLastCalledWith(true);

		await userEvent.click(
			within(dialog).getByRole("button", { name: "Close" }),
		);
		await expect(args.onDialogOpenChange).toHaveBeenLastCalledWith(false);
		await waitFor(() =>
			expect(within(document.body).queryByRole("dialog")).toBeNull(),
		);
	},
};

// ---------------------------------------------------------------------------
// FileIcons gallery
// ---------------------------------------------------------------------------

const fileIconRows: {
	label: string;
	component: React.ComponentType<SvgIconProps>;
}[] = [
	{ label: "Archive (.zip, .rar, ...)", component: ArchiveFileIcon },
	{ label: "Audio (.mp3, .wav, ...)", component: AudioFileIcon },
	{ label: "Code (.js, .ts, .py, ...)", component: CodeFileIcon },
	{ label: "CSV (.csv)", component: CsvFileIcon },
	{ label: "Excel (.xlsx, .xls, ...)", component: ExcelFileIcon },
	{ label: "Image (.jpg, .png, ...)", component: ImageFileIcon },
	{ label: "PDF (.pdf)", component: PdfFileIcon },
	{ label: "PowerPoint (.pptx, ...)", component: PowerPointFileIcon },
	{ label: "Text (.txt)", component: TextFileIcon },
	{ label: "Video (.mp4, .mkv, ...)", component: VideoFileIcon },
	{ label: "Word (.docx, .doc, ...)", component: WordFileIcon },
];

export const FileIconsGallery: StoryObj = {
	name: "FileIcons — gallery",
	render: () => (
		<Grid container spacing={2} sx={{ alignItems: "center" }}>
			{fileIconRows.map(({ label, component: Icon }) => (
				<React.Fragment key={label}>
					<Grid size={2}>
						<Icon style={{ fontSize: 40 }} />
					</Grid>
					<Grid size={10}>
						<Typography variant="body2">{label}</Typography>
					</Grid>
				</React.Fragment>
			))}
		</Grid>
	),
};

export const GetFileIconOrDefaultDemo: StoryObj = {
	name: "getFileIconOrDefault — various MIME types",
	render: () => {
		const examples: { mime: string; name: string }[] = [
			{ mime: "application/pdf", name: "report.pdf" },
			{ mime: "image/png", name: "photo.png" },
			{ mime: "audio/mp3", name: "song.mp3" },
			{ mime: "video/mp4", name: "clip.mp4" },
			{
				mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
				name: "data.xlsx",
			},
			{ mime: "application/zip", name: "archive.zip" },
			{ mime: "text/plain", name: "readme.txt" },
			{ mime: "application/octet-stream", name: "binary.bin" },
		];
		return (
			<Grid container spacing={2} sx={{ alignItems: "center" }}>
				{examples.map(({ mime, name }) => {
					const Icon = getFileIconOrDefault(name, mime);
					const type = getFileType(name, mime);
					return (
						<React.Fragment key={`${name}-${mime}`}>
							<Grid size={1}>
								<Icon style={{ fontSize: 32 }} />
							</Grid>
							<Grid size={5}>
								<Typography variant="body2">{name}</Typography>
							</Grid>
							<Grid size={6}>
								<Typography variant="caption" color="textSecondary">
									{mime} → {type ?? "default"}
								</Typography>
							</Grid>
						</React.Fragment>
					);
				})}
			</Grid>
		);
	},
};

/**
 * Per-file pending change: an outlined chip says "Added" or "Removed" after the name. A
 * file the user added is green, one they removed is struck through and offers a restore
 * in place of its remove button. Removal is deliberately not coloured red — red reads as
 * an error, and this is a pending change.
 */
export const FileChangeStates: StoryObj = {
	name: "FileUploadGeneric — added / removed files",
	render: () => {
		const server = (
			name: string,
			type: string,
			del = false,
		): FileData<FileMeta> => ({
			file: { name, type, downloadLink: "data:text/plain;base64,eA==" },
			canBeUploaded: false,
			delete: del,
		});
		const [files, setFiles] = useState<FileData[]>([
			server("contract.pdf", "application/pdf"),
			{
				file: new File(["x"], "addendum.docx", { type: "application/msword" }),
				canBeUploaded: true,
				delete: false,
			},
			server("budget.xlsx", "application/vnd.ms-excel", true),
		]);
		return (
			<div style={{ width: 480 }}>
				<FileUploadGeneric
					files={files}
					onChange={setFiles}
					label="Attachments"
					previewSize={24}
					variant="modern"
					handleError={() => {}}
				/>
			</div>
		);
	},
	play: async ({ canvas, canvasElement }) => {
		const label = (name: string) => canvas.getByText(name);
		await expect(
			getComputedStyle(label("contract.pdf")).textDecorationLine,
		).toBe("none");
		await expect(label("addendum.docx").dataset.ccChange).toBe("added");
		// success.main, not the default text colour
		await expect(getComputedStyle(label("addendum.docx")).color).not.toBe(
			getComputedStyle(label("contract.pdf")).color,
		);
		await expect(label("budget.xlsx").dataset.ccChange).toBe("removed");
		await expect(
			getComputedStyle(label("budget.xlsx")).textDecorationLine,
		).toBe("line-through");
		// the removed file offers a restore instead of a remove
		const restore = canvasElement.querySelector(
			'[data-testid="RestoreFromTrashIcon"]',
		);
		await expect(restore).not.toBe(null);
	},
};

/**
 * The dirty marker on the two controls that label themselves with a fieldset legend
 * rather than a MUI FormLabel, so the pseudo element the other controls use can't
 * reach them. They take the flag as a prop and render the marker as an element.
 */
export const DirtyMarkerOnGroupBoxLabels: StoryObj = {
	name: "Dirty marker — file upload and image selector",
	render: () => {
		const [files, setFiles] = useState<FileData[]>([]);
		const [value, setValue] = useState<string | Blob>("");
		return (
			<Grid container spacing={2} sx={{ width: 640 }}>
				<Grid size={6}>
					<FileUploadGeneric
						files={files}
						onChange={setFiles}
						label="Attachments"
						previewSize={64}
						dirty
						handleError={() => {}}
					/>
				</Grid>
				<Grid size={6}>
					<ImageSelector
						name="unmodified"
						value={value}
						capture={false}
						alt="Profile picture"
						readOnly={false}
						onChange={(_name, v) => setValue(v)}
						label="Profile picture"
					/>
				</Grid>
			</Grid>
		);
	},
	play: async ({ canvas }) => {
		const marker = canvas.getByText("Attachments").querySelector("span")!;
		await expect(marker).not.toBe(null);
		// a painted dot, not just an empty span
		await expect(getComputedStyle(marker).width).toBe("6px");
		await expect(getComputedStyle(marker).borderRadius).toBe("50%");
		await expect(
			canvas.getByText("Profile picture").querySelector("span"),
		).toBe(null);
	},
};

// ---------------------------------------------------------------------------
// FileUploadGeneric: keyboard, change states, theming and bug stories
// ---------------------------------------------------------------------------

const storedFile = (
	name: string,
	type: string,
	extra?: Partial<FileData<FileMeta>>,
): FileData<FileMeta> => ({
	file: { name, type, downloadLink: "https://example.com/" + name },
	canBeUploaded: false,
	delete: false,
	...extra,
});

const pickedFile = (name: string, type: string): FileData => ({
	file: new File(["x"], name, { type }),
	canBeUploaded: true,
	delete: false,
});

/**
 * FileUploadGeneric holding its value in state, as a form does
 */
const ControlledUpload = (
	props: Partial<FileUploadProps> & { initial?: FileData[] },
) => {
	const { initial, onChange, ...rest } = props;
	const [files, setFiles] = useState<FileData[]>(initial ?? []);
	return (
		<FileUploadGeneric
			previewSize={rest.variant === "modern" ? 24 : 64}
			handleError={() => {}}
			{...rest}
			files={files}
			onChange={(next) => {
				setFiles(next);
				onChange?.(next);
			}}
		/>
	);
};

/**
 * Counts how often the hidden file input is clicked (the picker would open) and keeps
 * the picker closed
 * @returns The current count, and the cleanup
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

export const Issue3489Item2ModernUploadIsKeyboardOperable: FUGStory = {
	args: { name: "docs", label: "Documents", variant: "modern" },
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3489-ITEM-2: the modern variant (SCF's default) has no tab stop. Tab from the button before it lands on the button after it, so a keyboard user cannot add a file. Expected: a focusable upload control inside the field that opens the picker on Enter and carries `name`.",
			},
		},
	},
	render: (args) => (
		<div style={{ width: 480 }}>
			<button type="button">before</button>
			<ControlledUpload {...args} />
			<button type="button">after</button>
		</div>
	),
	play: async ({ canvas, canvasElement, userEvent }) => {
		const picker = countPickerOpens(canvasElement);
		try {
			canvas.getByRole("button", { name: "before" }).focus();
			await userEvent.tab();
			const active = document.activeElement;
			await expect(
				canvasElement.querySelector("fieldset")?.contains(active),
				`Tab moved focus to "${active?.textContent ?? ""}"`,
			).toBe(true);
			await expect(active).toHaveAttribute("name", "docs");
			await userEvent.keyboard("{Enter}");
			await expect(picker.clicks()).toBe(1);
		} finally {
			picker.stop();
		}
	},
};

/**
 * The modern upload button: Enter and Space open the file picker, a click on it opens it
 * once, keyboard focus shows an outline, and leaving it calls onBlur.
 */
export const Issue3489Item2ModernUploadButtonKeyboard: FUGStory = {
	name: "FileUploadGeneric — keyboard (modern)",
	args: { name: "docs", onBlur: fn(), label: "Documents", variant: "modern" },
	parameters: {
		a11y: {
			test: "error",
			// the modern texts' contrast is ISSUE-3489-ITEM-10, not what this story is about
			config: { rules: [{ id: "color-contrast", enabled: false }] },
		},
	},
	render: (args) => (
		<div style={{ width: 480 }}>
			<button type="button">before</button>
			<ControlledUpload {...args} />
			<button type="button">after</button>
		</div>
	),
	play: async ({ args, canvas, canvasElement, userEvent }) => {
		const picker = countPickerOpens(canvasElement);
		try {
			canvas.getByRole("button", { name: "before" }).focus();
			await userEvent.tab();
			const upload = canvas.getByRole("button", {
				name: "Drag & drop file here or click for an upload dialog",
			});
			await expect(upload).toHaveFocus();
			const cs = getComputedStyle(upload);
			await expect(
				cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) >= 2,
				`outline ${cs.outlineStyle} ${cs.outlineWidth}`,
			).toBe(true);
			await userEvent.keyboard("{Enter}");
			await expect(picker.clicks()).toBe(1);
			await userEvent.keyboard(" ");
			await expect(picker.clicks()).toBe(2);
			await userEvent.click(upload);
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
 * Opening files by keyboard: the name of each file with a link is a link (or, with a
 * custom onClick, a button) named by the file name. Tab reaches it, keyboard focus shows
 * an outline and the full name as tooltip, and Enter opens the file. A file without a
 * link is no tab stop.
 */
export const Issue3489Item3FilesOpenByKeyboard: StoryObj<{
	onOpen: (name: string, url: string) => void;
}> = {
	name: "FileUploadGeneric — opening files by keyboard",
	args: { onOpen: fn() },
	parameters: { a11y: { test: "error" } },
	render: (args) => {
		const files: FileData<FileMeta>[] = [
			{
				file: {
					name: "contract.pdf",
					type: "application/pdf",
					downloadLink: "https://example.com/contract.pdf",
				},
			},
			{ file: { name: "notes.txt", type: "text/plain" } },
		];
		return (
			<div style={{ width: 480 }}>
				<button type="button">before</button>
				<FileUploadGeneric
					files={files}
					readOnly
					label="Classic"
					previewSize={64}
					handleError={() => {}}
				/>
				<FileUploadGeneric
					files={files}
					readOnly
					label="Modern"
					variant="modern"
					previewSize={24}
					handleError={() => {}}
				/>
				<FilePreview
					name="photo.png"
					mimeType="image/png"
					downloadLink="https://example.com/photo.png"
					onClick={args.onOpen}
					variant="compact-list"
					size={24}
					disabled={false}
				/>
				<button type="button">after</button>
			</div>
		);
	},
	play: async ({ args, canvas, userEvent }) => {
		const open = spyOn(window, "open").mockImplementation(() => null);
		try {
			canvas.getByRole("button", { name: "before" }).focus();
			for (const field of ["Classic", "Modern"]) {
				await userEvent.tab();
				const link = within(
					canvas.getByRole("group", { name: field }),
				).getByRole("link", { name: "contract.pdf" });
				await expect(link).toHaveFocus();
				const cs = getComputedStyle(link);
				await expect(
					cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) >= 2,
					`outline ${cs.outlineStyle} ${cs.outlineWidth}`,
				).toBe(true);
				// the tooltip with the full name opens on keyboard focus too
				await waitFor(() =>
					expect(
						[...document.querySelectorAll('[role="tooltip"]')].map(
							(el) => el.textContent,
						),
					).toContain("contract.pdf"),
				);
				await userEvent.keyboard("{Enter}");
				await expect(open).toHaveBeenLastCalledWith(
					"https://example.com/contract.pdf",
					"_blank",
					"noopener,noreferrer",
				);
			}
			await expect(open).toHaveBeenCalledTimes(2);
			// notes.txt has no link, so the next stop is the file with a custom onClick
			await userEvent.tab();
			await expect(
				canvas.getByRole("button", { name: "photo.png" }),
			).toHaveFocus();
			await userEvent.keyboard("{Enter}");
			await waitFor(() =>
				expect(args.onOpen).toHaveBeenCalledWith(
					"photo.png",
					"https://example.com/photo.png",
				),
			);
			await expect(open).toHaveBeenCalledTimes(2);
			await userEvent.tab();
			await expect(canvas.getByRole("button", { name: "after" })).toHaveFocus();
		} finally {
			open.mockRestore();
		}
	},
};

/**
 * Removing and restoring files by keyboard: each file's remove button is a tab stop named
 * after the file, with a tooltip, a focus outline and a target of at least 24 x 24 px.
 * Removing a stored file keeps it listed, and the same button, still focused, restores it.
 * A removed pick leaves the list: focus moves on to the next file's button, or after the
 * last file back to the previous one.
 */
export const Issue3489Item4RemoveAndRestoreByKeyboard: StoryObj = {
	name: "FileUploadGeneric — removing and restoring files by keyboard",
	parameters: {
		a11y: {
			test: "error",
			// the modern texts' contrast is ISSUE-3489-ITEM-10, not what this story is about
			config: { rules: [{ id: "color-contrast", enabled: false }] },
		},
	},
	render: () => {
		const stored = (name: string, type: string, del = false): FileData => ({
			file: { name, type, downloadLink: "https://example.com/" + name },
			delete: del,
		});
		const picked = (name: string): FileData => ({
			file: new File(["x"], name, { type: "application/msword" }),
			canBeUploaded: true,
		});
		return (
			<div style={{ width: 480 }}>
				<button type="button">before</button>
				<ControlledUpload
					label="Modern"
					variant="modern"
					initial={[
						stored("contract.pdf", "application/pdf"),
						picked("addendum.docx"),
						stored("budget.xlsx", "application/vnd.ms-excel", true),
						picked("summary.docx"),
					]}
				/>
				<ControlledUpload
					label="Classic"
					initial={[stored("contract.pdf", "application/pdf")]}
				/>
			</div>
		);
	},
	play: async ({ canvas, userEvent }) => {
		const modern = within(canvas.getByRole("group", { name: "Modern" }));
		const classic = within(canvas.getByRole("group", { name: "Classic" }));
		const expectUsable = async (btn: HTMLElement) => {
			await expect(btn).toHaveFocus();
			const cs = getComputedStyle(btn);
			await expect(
				cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) >= 2,
				`outline ${cs.outlineStyle} ${cs.outlineWidth}`,
			).toBe(true);
			const { width, height } = btn.getBoundingClientRect();
			await expect(
				width >= 24 && height >= 24,
				`target ${width} x ${height}`,
			).toBe(true);
			// the tooltip with the button's name opens on keyboard focus too
			await waitFor(() =>
				expect(
					[...document.querySelectorAll('[role="tooltip"]')].map(
						(el) => el.textContent,
					),
				).toContain(btn.getAttribute("aria-label")),
			);
		};

		canvas.getByRole("button", { name: "before" }).focus();
		// the upload control, contract.pdf's link, its remove button
		await userEvent.tab();
		await userEvent.tab();
		await userEvent.tab();
		const remove = modern.getByRole("button", { name: "Remove contract.pdf" });
		await expectUsable(remove);

		// a stored file stays listed, struck through: the same button restores it
		await userEvent.keyboard("{Enter}");
		await expect(modern.getByText("contract.pdf")).toHaveAttribute(
			"data-cc-change",
			"removed",
		);
		await expect(
			modern.getByRole("button", { name: "Restore contract.pdf" }),
		).toBe(remove);
		await expectUsable(remove);
		await userEvent.keyboard(" ");
		await expect(modern.getByText("contract.pdf")).not.toHaveAttribute(
			"data-cc-change",
		);
		await expect(remove).toHaveAccessibleName("Remove contract.pdf");
		await expect(remove).toHaveFocus();

		// a pick leaves the list: on to the next file's button
		await userEvent.tab();
		await expectUsable(
			modern.getByRole("button", { name: "Remove addendum.docx" }),
		);
		await userEvent.keyboard("{Enter}");
		await expect(modern.queryByText("addendum.docx")).toBe(null);
		await expect(
			modern.getByRole("button", { name: "Restore budget.xlsx" }),
		).toHaveFocus();

		// the last file: back to the previous file's button
		await userEvent.tab();
		await expectUsable(
			modern.getByRole("button", { name: "Remove summary.docx" }),
		);
		await userEvent.keyboard("{Enter}");
		await expect(modern.queryByText("summary.docx")).toBe(null);
		await expect(
			modern.getByRole("button", { name: "Restore budget.xlsx" }),
		).toHaveFocus();

		// classic: the button lies over the top left corner of the file icon, before the
		// file's name and link
		classic.getByRole("button", { name: "Upload" }).focus();
		await userEvent.tab();
		const classicRemove = classic.getByRole("button", {
			name: "Remove contract.pdf",
		});
		await expectUsable(classicRemove);
		await userEvent.keyboard("{Enter}");
		await expect(
			classic.getByRole("button", { name: "Restore contract.pdf" }),
		).toBe(classicRemove);
		await expectUsable(classicRemove);
	},
};

/**
 * A file's pending change is a text, not only a style: an outlined chip "Added" or
 * "Removed" after the name (in the box variant under it), which describes the name, in
 * icon-only the icon that opens the file. In a row the chip sits on the middle of the
 * name's line, also with a larger preview, and keeps clear of the name and the button.
 */
export const Issue3489Item9ChangeStateIsText: StoryObj = {
	name: "FilePreview — added / removed as text",
	parameters: { a11y: { test: "error" } },
	render: () => {
		const files = [
			["contract.pdf", "application/pdf", undefined],
			["budget.xlsx", "application/vnd.ms-excel", "removed"],
			["summary.docx", "application/msword", "added"],
		] as const;
		const rows = [
			["list", 24],
			["list", 48],
			["compact-list", 24],
			["icon-only", 24],
		] as const;
		return (
			<div style={{ width: 480 }}>
				<ControlledUpload
					label="Classic"
					initial={[
						{
							file: {
								name: "contract.pdf",
								type: "application/pdf",
								downloadLink: "https://example.com/contract.pdf",
							},
						},
						{
							file: {
								name: "budget.xlsx",
								type: "application/vnd.ms-excel",
								downloadLink: "https://example.com/budget.xlsx",
							},
							delete: true,
						},
						{
							file: new File(["x"], "summary.docx", {
								type: "application/msword",
							}),
							canBeUploaded: true,
						},
					]}
				/>
				{rows.map(([variant, size]) => (
					<div key={`${variant}-${size}`} data-row={`${variant}-${size}`}>
						{files.map(([name, type, changeState]) => (
							<div key={name} data-file={name}>
								<FilePreview
									name={name}
									mimeType={type}
									downloadLink={"https://example.com/" + name}
									size={size}
									disabled={changeState === "removed"}
									changeState={changeState}
									variant={variant}
									onRemove={() => {}}
									onRestore={() => {}}
								/>
							</div>
						))}
					</div>
				))}
			</div>
		);
	},
	play: async ({ canvas, canvasElement }) => {
		const box = (el: Element) => el.getBoundingClientRect();
		const middle = (el: Element) => box(el).top + box(el).height / 2;
		const chipOf = (el: Element) =>
			document.getElementById(el.getAttribute("aria-describedby") ?? "")!;
		const changes = [
			["budget.xlsx", "Removed", "Restore budget.xlsx"],
			["summary.docx", "Added", "Remove summary.docx"],
		] as const;

		// the box variant: under the name, centred, no wider than the file
		const classic = within(canvas.getByRole("group", { name: "Classic" }));
		await expect(
			classic.getByRole("link", { name: "contract.pdf" }),
		).not.toHaveAttribute("aria-describedby");
		for (const [name, text] of changes) {
			const label = classic.getByText(name);
			await expect(label).toHaveAccessibleDescription(text);
			const chip = chipOf(label);
			await expect(chip).toBeVisible();
			// an outline, which forced-colors mode keeps
			await expect(getComputedStyle(chip).borderTopStyle).toBe("solid");
			await expect(box(chip).top).toBeGreaterThanOrEqual(box(label).bottom);
			await expect(
				Math.abs(
					box(chip).left +
						box(chip).width / 2 -
						(box(label).left + box(label).width / 2),
				),
			).toBeLessThanOrEqual(1);
			await expect(box(chip).width).toBeLessThanOrEqual(box(label).width + 0.5);
		}

		// the rows: after the name, on the middle of its line, before the button
		for (const row of canvasElement.querySelectorAll<HTMLElement>(
			"[data-row]",
		)) {
			const variant = row.dataset.row;
			const kept = row.querySelector('[data-file="contract.pdf"]')!;
			await expect(
				within(row).getByRole("link", { name: "contract.pdf" }),
				variant,
			).not.toHaveAttribute("aria-describedby");
			await expect(kept.querySelector(".MuiChip-root"), variant).toBe(null);
			for (const [name, text, button] of changes) {
				const file = row.querySelector(`[data-file="${name}"]`)!;
				// list variants: the name; icon-only: the icon
				const link = within(row).getByRole("link", { name });
				await expect(link, variant).toHaveAccessibleDescription(text);
				const chip = chipOf(link);
				await expect(chip, variant).toBeVisible();
				await expect(file.contains(chip), variant).toBe(true);
				await expect(getComputedStyle(chip).borderTopStyle, variant).toBe(
					"solid",
				);
				// the file icon is as high as the name's line
				const icon = file.querySelector("svg")!;
				await expect(
					Math.abs(middle(chip) - middle(icon)),
					variant,
				).toBeLessThanOrEqual(1);
				await expect(box(chip).left, variant).toBeGreaterThanOrEqual(
					box(link).right,
				);
				await expect(box(chip).right, variant).toBeLessThanOrEqual(
					box(within(row).getByRole("button", { name: button })).left,
				);
			}
		}
	},
};

const dropzoneSlotTheme = createTheme({
	components: {
		CcFileUpload: {
			styleOverrides: { dropzone: { outline: "1px dashed rgb(0, 0, 255)" } },
		},
	},
});

export const Issue3489Item12ModernHighlightsWhileDragging: StoryObj = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3489-ITEM-12: while a file is dragged over the page, the classic drop zone gets a 2px primary border. The modern drop zone gets the `Mui-active` class but no style, and the theme's `dropzone` slot does not reach it.",
			},
		},
	},
	render: () => (
		<ThemeProvider theme={dropzoneSlotTheme}>
			<div style={{ width: 480 }}>
				<ControlledUpload label="Attachments" variant="modern" />
			</div>
		</ThemeProvider>
	),
	play: async ({ canvasElement }) => {
		const zone = canvasElement.querySelector<HTMLElement>(
			".components-care-dropzone",
		)!;
		// a drag that carries files, as one from the desktop: dragged text does not count
		const dataTransfer = new DataTransfer();
		dataTransfer.items.add(new File(["x"], "report.pdf"));
		document.dispatchEvent(
			new DragEvent("dragenter", { bubbles: true, dataTransfer }),
		);
		try {
			await waitFor(() => expect(zone).toHaveClass("Mui-active"));
			const cs = getComputedStyle(zone);
			await expect({
				border: cs.borderTopWidth,
				themeSlot: cs.outlineStyle,
			}).toEqual({ border: "2px", themeSlot: "dashed" });
		} finally {
			document.dispatchEvent(new DragEvent("drop", { bubbles: true }));
		}
	},
};

export const Issue3489Item22ClassicGreysOutRemovedFiles: StoryObj = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3489-ITEM-22: in the classic (box) layout a removed file's icon stays at full opacity (the list layout dims it to 0.5), and a clickable icon shows no pointer cursor.",
			},
		},
	},
	render: () => (
		<div style={{ width: 480 }}>
			<ControlledUpload
				label="Attachments"
				initial={[
					storedFile("kept.pdf", "application/pdf"),
					storedFile("gone.pdf", "application/pdf", { delete: true }),
				]}
			/>
		</div>
	),
	play: async ({ canvasElement }) => {
		const [kept, gone] = Array.from(
			canvasElement.querySelectorAll<HTMLElement>(
				'[class*="CcFile-iconWrapper"]',
			),
		);
		await expect({
			removedOpacity: Number(getComputedStyle(gone).opacity),
			openableCursor: getComputedStyle(kept.querySelector("svg")!).cursor,
		}).toEqual({ removedOpacity: 0.5, openableCursor: "pointer" });
	},
};

/**
 * In the classic (box) layout only a removed file is greyed out, not its restore button
 * over the icon. The pointer shows over an icon that opens its file, not over the icon of
 * a picked file (it has no link yet) nor beside an icon, where a click opens nothing.
 */
export const Issue3489Item22ClassicGreysOutAndPointsOnlyWhereItApplies: StoryObj =
	{
		parameters: { a11y: { test: "error" } },
		render: () => (
			<div style={{ width: 480 }}>
				<ControlledUpload
					label="Attachments"
					initial={[
						storedFile("kept.pdf", "application/pdf"),
						storedFile("gone.pdf", "application/pdf", { delete: true }),
						pickedFile("new.txt", "text/plain"),
					]}
				/>
			</div>
		),
		play: async ({ canvas, canvasElement }) => {
			const [kept, , picked] = Array.from(
				canvasElement.querySelectorAll<HTMLElement>(
					'[class*="CcFile-iconWrapper"]',
				),
			);
			// how opaque an element is drawn: its opacity times its ancestors'
			const drawnOpacity = (el: Element) => {
				let opacity = 1;
				for (let e: Element | null = el; e; e = e.parentElement)
					opacity *= Number(getComputedStyle(e).opacity);
				return opacity;
			};
			await expect({
				kept: drawnOpacity(kept),
				picked: drawnOpacity(picked),
				restore: drawnOpacity(
					canvas.getByRole("button", { name: "Restore gone.pdf" }),
				),
			}).toEqual({ kept: 1, picked: 1, restore: 1 });
			await expect({
				pickedIcon: getComputedStyle(picked.querySelector("svg")!).cursor,
				besideIcon: getComputedStyle(kept).cursor,
			}).toEqual({ pickedIcon: "auto", besideIcon: "auto" });
		},
	};

export const Issue3489Item23FileIconScalesWithPreviewSize: StoryObj = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3489-ITEM-23: `previewSize={64}` sets only the height of the file icon's box. The icon keeps MUI's 24px width, so the glyph stays small with blank space under it, while image previews do grow.",
			},
		},
	},
	render: () => (
		<div style={{ width: 480 }}>
			<ControlledUpload
				label="Attachments"
				previewSize={64}
				initial={[storedFile("contract.pdf", "application/pdf")]}
			/>
		</div>
	),
	play: async ({ canvasElement }) => {
		const icon = canvasElement.querySelector<SVGElement>(
			'[class*="CcFile-iconWrapper"] svg',
		)!;
		const rect = icon.getBoundingClientRect();
		// the glyphs are 384x512: at 64px high they are 48px wide
		await expect(
			rect.width,
			`icon box ${rect.width}x${rect.height}`,
		).toBeGreaterThanOrEqual(48);
	},
};

/**
 * A file icon is a square of the preview size in every variant, as an MUI icon with that
 * `fontSize` is, also the default icon of an unknown type. At 24px, the modern variant's
 * size, it stays 24 x 24.
 */
export const Issue3489Item23FileIconIsSquareInEveryVariant: StoryObj = {
	parameters: { a11y: { test: "error" } },
	render: () => (
		<div style={{ width: 480 }}>
			{(
				[
					["list", 40],
					["compact-list", 40],
					["icon-only", 40],
					["list", 24],
				] as const
			).map(([variant, size]) => (
				<div key={variant + size} data-group={`${variant} ${size}`}>
					<FilePreview
						name="contract.pdf"
						mimeType="application/pdf"
						downloadLink="https://example.com/contract.pdf"
						size={size}
						disabled={false}
						variant={variant}
					/>
					<FilePreview
						name="data.bin"
						mimeType="application/octet-stream"
						downloadLink="https://example.com/data.bin"
						size={size}
						disabled={false}
						variant={variant}
					/>
				</div>
			))}
		</div>
	),
	play: async ({ canvasElement }) => {
		const sizes = Array.from(
			canvasElement.querySelectorAll<HTMLElement>("[data-group]"),
		).map((group) => ({
			group: group.dataset.group,
			icons: Array.from(
				group.querySelectorAll<SVGElement>('[class*="CcFile-iconWrapper"] svg'),
			).map((icon) => {
				const rect = icon.getBoundingClientRect();
				return `${rect.width}x${rect.height}`;
			}),
		}));
		await expect(sizes).toEqual([
			{ group: "list 40", icons: ["40x40", "40x40"] },
			{ group: "compact-list 40", icons: ["40x40", "40x40"] },
			{ group: "icon-only 40", icons: ["40x40", "40x40"] },
			{ group: "list 24", icons: ["24x24", "24x24"] },
		]);
	},
};

/**
 * A custom variant as an app writes one: its own upload button and the files as a compact
 * list, keyed by name (a picked file has no id). useFileActionButtonFocus gives it the
 * built-in variants' keyboard focus handling, with its upload button for after the last
 * file.
 */
const CustomListVariant = (props: FileUploadRendererProps) => {
	const {
		files,
		label,
		previewSize,
		readOnly,
		accept,
		handleUpload,
		handleFileChange,
		inputRef,
		removeFile,
	} = props;
	const uploadRef = useRef<HTMLButtonElement>(null);
	const getActionButtonRef = useFileActionButtonFocus(uploadRef);
	return (
		<div role={"group"} aria-label={label}>
			<Button
				ref={uploadRef}
				variant={"outlined"}
				onClick={() => handleUpload()}
			>
				Add files
			</Button>
			<FileInput
				type={"file"}
				accept={accept || undefined}
				multiple
				onChange={handleFileChange}
				ref={inputRef}
			/>
			<Grid container spacing={1} sx={{ mt: 1 }}>
				{files.map((data, index) => (
					<FilePreview
						key={data.file.name}
						name={data.file.name}
						mimeType={data.file.type}
						size={previewSize}
						disabled={!!data.delete}
						onRemove={
							readOnly || data.preventDelete
								? undefined
								: () => removeFile(data)
						}
						actionButtonRef={getActionButtonRef(index)}
						variant={"compact-list"}
					/>
				))}
			</Grid>
		</div>
	);
};

/**
 * FOLLOWUP-FILE-UPLOAD-CUSTOM-FOCUS: a custom variant (top) moves keyboard focus as the
 * built-in ones (bottom) do. When a focused remove button goes away with its file, focus
 * moves to the next file's button, after the last file back to the previous one, and once
 * no file's button is left to the upload button.
 */
export const FollowupCustomVariantKeyboardFocus: StoryObj = {
	name: "FileUploadGeneric — keyboard focus when a file leaves, custom variant",
	parameters: { a11y: { test: "error" } },
	render: () => {
		const picked = (name: string): FileData => ({
			file: new File(["x"], name, { type: "application/pdf" }),
			canBeUploaded: true,
		});
		return (
			<div style={{ width: 480 }}>
				<ControlledUpload
					label="Custom"
					variant={CustomListVariant}
					initial={[picked("a.pdf"), picked("b.pdf"), picked("c.pdf")]}
				/>
				<ControlledUpload
					label="Classic"
					initial={[picked("x.pdf"), picked("y.pdf")]}
				/>
			</div>
		);
	},
	play: async ({ canvas, userEvent }) => {
		const custom = within(canvas.getByRole("group", { name: "Custom" }));
		const classic = within(canvas.getByRole("group", { name: "Classic" }));

		// the upload button, a.pdf's remove button, b.pdf's
		custom.getByRole("button", { name: "Add files" }).focus();
		await userEvent.tab();
		await userEvent.tab();
		await expect(
			custom.getByRole("button", { name: "Remove b.pdf" }),
		).toHaveFocus();

		// the middle file: on to the next one
		await userEvent.keyboard("{Enter}");
		await expect(custom.queryByText("b.pdf")).toBe(null);
		await expect(
			custom.getByRole("button", { name: "Remove c.pdf" }),
		).toHaveFocus();

		// the last file: back to the previous one
		await userEvent.keyboard("{Enter}");
		await expect(custom.queryByText("c.pdf")).toBe(null);
		await expect(
			custom.getByRole("button", { name: "Remove a.pdf" }),
		).toHaveFocus();

		// no file's button left: the custom variant's upload button
		await userEvent.keyboard(" ");
		await expect(custom.queryByText("a.pdf")).toBe(null);
		await expect(
			custom.getByRole("button", { name: "Add files" }),
		).toHaveFocus();

		// the built-in variants do the same, with their upload control
		classic.getByRole("button", { name: "Upload" }).focus();
		await userEvent.tab();
		await userEvent.tab();
		await expect(
			classic.getByRole("button", { name: "Remove y.pdf" }),
		).toHaveFocus();
		await userEvent.keyboard("{Enter}");
		await expect(classic.queryByText("y.pdf")).toBe(null);
		await expect(
			classic.getByRole("button", { name: "Remove x.pdf" }),
		).toHaveFocus();
		await userEvent.keyboard("{Enter}");
		await expect(classic.queryByText("x.pdf")).toBe(null);
		await expect(classic.getByRole("button", { name: "Upload" })).toHaveFocus();
	},
};
