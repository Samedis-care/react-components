import React, { useState } from "react";
import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import userEventLib from "@testing-library/user-event";
import { ThemeProvider, createTheme } from "@mui/material";
import MultiImage, {
	MultiImageImage,
	MultiImageProps,
} from "../../src/standalone/FileUpload/MultiImage/MultiImage";
import ImageBox from "../../src/standalone/FileUpload/MultiImage/ImageBox";
import ccI18n, { langs } from "../../src/i18n";

// jsdom has no canvas: the image pipeline is replaced
const processImageMock = vi.hoisted(() => vi.fn());
vi.mock("../../src/utils/processImage", () => ({ default: processImageMock }));
vi.mock("../../src/framework/ErrorReporting", async (importOriginal) => ({
	...(await importOriginal<object>()),
	captureError: vi.fn(),
}));
// getCanImageCapture caches its answer at module scope, and neither jsdom nor desktop
// browsers support the capture attribute
const canCapture = vi.hoisted(() => ({ value: false }));
vi.mock("../../src/utils/getCanImageCapture", () => ({
	default: () => canCapture.value,
}));
afterEach(() => {
	canCapture.value = false;
});

beforeAll(() => {
	// jsdom has no layout and no Element.scrollTo; ImageBox centres its swipe pane with it
	(Element.prototype as unknown as { scrollTo: unknown }).scrollTo ??= () =>
		undefined;
});

afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
	processImageMock.mockReset();
});

const theme = createTheme();
const t = (key: string) => ccI18n.t(key);
const UPLOAD = "upload.png";
const REMOVE = () => t("standalone.file-upload.multi-image.remove");
const PREV = () => t("standalone.file-upload.multi-image.prev-image");
const NEXT = () => t("standalone.file-upload.multi-image.next-image");
const CLOSE = () => t("standalone.file-upload.close");
const EDIT = () => t("standalone.file-upload.multi-image.edit");
const REPLACE = () => t("standalone.file-upload.multi-image.replace");

const mk = (id: string): MultiImageImage => ({
	id,
	image: `${id}.png`,
	name: `${id}.png`,
});
const png = (name: string) => new File([name], name, { type: "image/png" });
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const deferred = <T,>() => {
	let resolve!: (value: T) => void;
	const promise = new Promise<T>((res) => {
		resolve = res;
	});
	return { promise, resolve };
};
const allDialogs = () =>
	Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"]'));
const pageImg = (container: HTMLElement) =>
	container.querySelector<HTMLImageElement>(
		'[class*="CcMultiImage-root"] img',
	)!;
const boxOf = (img: Element) =>
	img.closest<HTMLElement>('[class*="CcImageBox-root"]')!;
const entries = (dialog: HTMLElement) =>
	Array.from(
		dialog.querySelectorAll<HTMLElement>('[class*="CcImageDialogEntry-root"]'),
	);
const openEdit = () => {
	fireEvent.click(screen.getByText(EDIT()));
	return screen.getByRole("dialog");
};
const primaryRow = (entry: HTMLElement) =>
	entry.querySelector<HTMLElement>(
		'[class*="CcImageDialogEntry-isPrimary"], [class*="CcImageDialogEntry-makePrimary"]',
	)!;

const renderPlain = (props: Partial<MultiImageProps>) =>
	render(
		<ThemeProvider theme={theme}>
			<MultiImage
				label={"Images"}
				uploadImage={UPLOAD}
				captureImage={UPLOAD}
				images={[]}
				primary={null}
				{...props}
			/>
		</ThemeProvider>,
	);

// a stateful owner, as an app would write one
const Owner = (
	props: Partial<MultiImageProps> & { initial: MultiImageImage[] },
) => {
	const { initial, ...rest } = props;
	const [images, setImages] = useState(initial);
	const [primary, setPrimary] = useState<string | null>(initial[0]?.id ?? null);
	return (
		<MultiImage
			label={"Images"}
			uploadImage={UPLOAD}
			captureImage={UPLOAD}
			images={images}
			primary={primary}
			onChange={(_name, list) => setImages(list)}
			onPrimaryChange={(_name, id) => setPrimary(id)}
			{...rest}
		/>
	);
};
const renderOwner = (
	props: Partial<MultiImageProps> & { initial: MultiImageImage[] },
) =>
	render(
		<ThemeProvider theme={theme}>
			<Owner {...props} />
		</ThemeProvider>,
	);

describe("MultiImage a11y — bugs", () => {
	it("[ISSUE-3491-ITEM-1] edit dialog: each image has a reachable Remove button, the add tile is a button, and the other images have a make-primary control", () => {
		renderPlain({
			images: [mk("a"), mk("b")],
			primary: "a",
			onChange: vi.fn(),
			onPrimaryChange: vi.fn(),
		});
		const dialog = openEdit();
		// role queries skip what is hidden from assistive technology (visibility: hidden)
		expect(
			within(dialog).getAllByRole("button", {
				name: new RegExp(REMOVE(), "i"),
			}),
		).toHaveLength(2);
		expect(
			within(dialog).getByRole("button", { name: /add|upload/i }),
		).toBeInTheDocument();
		const makePrimary = ["button", "radio", "checkbox", "switch"].flatMap(
			(role) =>
				within(entries(dialog)[1]).queryAllByRole(role, { name: /primary/i }),
		);
		expect(makePrimary).toHaveLength(1);
	});

	it("[ISSUE-3491-ITEM-1] Remove, Replace and make primary are visible and name the image they act on", () => {
		renderPlain({
			images: [mk("a"), mk("b")],
			primary: "a",
			onChange: vi.fn(),
			onPrimaryChange: vi.fn(),
		});
		const entry = within(entries(openEdit())[1]);
		expect(
			entry.getByRole("button", { name: `${REMOVE()} b.png` }),
		).toBeVisible();
		expect(
			entry.getByRole("button", { name: `${REPLACE()} b.png` }),
		).toBeVisible();
		expect(
			entry.getByRole("button", { name: /primary/i }),
		).toHaveAccessibleName(/b\.png/);
	});

	it("[ISSUE-3491-ITEM-1] make primary is a toggle button: pressed on the primary image, and Enter on another one makes that image primary and keeps focus", async () => {
		const user = userEventLib.setup();
		renderOwner({ initial: [mk("a"), mk("b")] });
		const dialog = openEdit();
		const stars = entries(dialog).map((entry) =>
			within(entry).getByRole("button", { name: /primary/i }),
		);
		const pressed = () =>
			stars.map((star) => star.getAttribute("aria-pressed"));
		expect(pressed()).toEqual(["true", "false"]);
		stars[1].focus();
		await user.keyboard("{Enter}");
		expect(pressed()).toEqual(["false", "true"]);
		expect(stars[1]).toHaveFocus();
	});

	it("[ISSUE-3491-ITEM-1] a read-only image offers no Remove or Replace, but can be made primary", () => {
		const onPrimaryChange = vi.fn();
		renderPlain({
			images: [{ ...mk("a"), readOnly: true }, mk("b")],
			primary: "b",
			onChange: vi.fn(),
			onPrimaryChange,
		});
		const entry = within(entries(openEdit())[0]);
		expect(
			entry.queryByRole("button", { name: new RegExp(REMOVE()) }),
		).toBeNull();
		expect(
			entry.queryByRole("button", { name: new RegExp(REPLACE()) }),
		).toBeNull();
		fireEvent.click(entry.getByRole("button", { name: /primary/i }));
		expect(onPrimaryChange).toHaveBeenCalledWith(undefined, "a");
	});

	it("[ISSUE-3491-ITEM-1] Replace opens a file picker, and the picked file replaces that image", async () => {
		processImageMock.mockImplementation((file: File) => Promise.resolve(file));
		const user = userEventLib.setup({ applyAccept: false });
		const onChange = vi.fn();
		const images = [mk("a"), mk("b")];
		renderPlain({ images, primary: "a", onChange });
		const dialog = openEdit();
		const click = vi.spyOn(HTMLInputElement.prototype, "click");
		fireEvent.click(
			within(entries(dialog)[1]).getByRole("button", {
				name: new RegExp(REPLACE()),
			}),
		);
		expect(click).toHaveBeenCalledTimes(1);
		const input = click.mock.contexts[0] as HTMLInputElement;
		expect(input).toHaveAttribute("type", "file");
		expect(input).not.toHaveAttribute("multiple");
		click.mockRestore();

		const replacement = png("new.png");
		await act(async () => {
			await user.upload(input, replacement);
		});
		await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
		const [, list] = onChange.mock.calls[0] as [string, MultiImageImage[]];
		expect(list.map((img) => img.id)).toEqual(["a", "b"]);
		expect(list[0]).toBe(images[0]);
		expect(list[1].image).toBe(replacement);
		// cleared, so the same file can be picked again
		expect(input.value).toBe("");
	});

	it("[ISSUE-3491-ITEM-1] the add and camera tiles are buttons that open the file picker by keyboard, the camera tile with capture", async () => {
		canCapture.value = true;
		const user = userEventLib.setup();
		const { container } = renderPlain({
			images: [mk("a")],
			primary: "a",
			onChange: vi.fn(),
			capture: "environment",
		});
		const input =
			container.querySelector<HTMLInputElement>('input[type="file"]')!;
		const opened: (string | null)[] = [];
		vi.spyOn(input, "click").mockImplementation(() => {
			opened.push(input.getAttribute("capture"));
		});
		const dialog = openEdit();
		within(dialog)
			.getByRole("button", {
				name: t("standalone.file-upload.multi-image.add"),
			})
			.focus();
		await user.keyboard("{Enter}");
		within(dialog)
			.getByRole("button", {
				name: t("standalone.file-upload.upload-capture.image"),
			})
			.focus();
		await user.keyboard(" ");
		expect(opened).toEqual([null, "environment"]);
	});

	it("[ISSUE-3491-ITEM-2] page: a button named after the shown image opens the full-screen view, and Previous and Next are reachable", () => {
		const { container } = renderPlain({
			images: [mk("a"), mk("b"), mk("c")],
			primary: "b",
			readOnly: true,
		});
		const opener = within(container).getByRole("button", { name: /b\.png/ });
		// before the view opens: the modal view hides the page from assistive technology
		expect(
			within(container).getByRole("button", { name: PREV() }),
		).toBeInTheDocument();
		expect(
			within(container).getByRole("button", { name: NEXT() }),
		).toBeInTheDocument();
		fireEvent.click(opener);
		expect(screen.getByRole("dialog")).toBeInTheDocument();
	});

	it("[ISSUE-3491-ITEM-2] page: Tab reaches the open button, Previous, Next and a dot per image, in that order", async () => {
		const user = userEventLib.setup();
		renderPlain({
			images: [mk("a"), mk("b"), mk("c")],
			primary: "b",
			onChange: vi.fn(),
		});
		const reached: string[] = [];
		for (let step = 0; step < 7; step++) {
			await user.tab();
			reached.push(
				document.activeElement!.getAttribute("aria-label") ??
					document.activeElement!.textContent,
			);
		}
		expect(reached).toEqual([
			"Open b.png in full screen",
			PREV(),
			NEXT(),
			"Image 1 of 3",
			"Image 2 of 3",
			"Image 3 of 3",
			EDIT(),
		]);
	});

	it("[ISSUE-3491-ITEM-2] page: a dot shows its image, and the shown image's dot is marked current", () => {
		const { container } = renderPlain({
			images: [mk("a"), mk("b"), mk("c")],
			primary: "a",
			readOnly: true,
		});
		const dot = (n: number) =>
			within(container).getByRole("button", { name: `Image ${n} of 3` });
		expect(dot(1)).toHaveAttribute("aria-current", "true");
		fireEvent.click(dot(3));
		expect(pageImg(container)).toHaveAttribute("src", "c.png");
		expect(dot(3)).toHaveAttribute("aria-current", "true");
		expect(dot(1)).not.toHaveAttribute("aria-current");
		expect(
			within(container).getByRole("button", { name: /c\.png/ }),
		).toHaveAccessibleName("Open c.png in full screen");
	});

	it("[ISSUE-3491-ITEM-2] full-screen view: the dots are buttons too", () => {
		const { container } = renderPlain({
			images: [mk("a"), mk("b")],
			primary: "a",
			readOnly: true,
		});
		fireEvent.click(within(container).getByRole("button", { name: /a\.png/ }));
		const view = screen.getByRole("dialog");
		fireEvent.click(within(view).getByRole("button", { name: "Image 2 of 2" }));
		expect(view.querySelector("img")).toHaveAttribute("src", "b.png");
		expect(
			within(view).getByRole("button", { name: "Image 2 of 2" }),
		).toHaveAttribute("aria-current", "true");
	});

	it("[ISSUE-3491-ITEM-2] edit dialog: each image opens the full-screen view by keyboard, and Escape returns focus to it", async () => {
		const user = userEventLib.setup();
		renderPlain({
			images: [mk("a"), mk("b")],
			primary: "a",
			onChange: vi.fn(),
		});
		const dialog = openEdit();
		const opener = within(entries(dialog)[1]).getByRole("button", {
			name: "Open b.png in full screen",
		});
		opener.focus();
		await user.keyboard("{Enter}");
		expect(allDialogs()).toHaveLength(2);
		expect(allDialogs()[1].querySelector("img")).toHaveAttribute(
			"src",
			"b.png",
		);
		fireEvent.keyDown(allDialogs()[1], { key: "Escape" });
		await waitFor(() => expect(allDialogs()).toHaveLength(1));
		expect(opener).toHaveFocus();
		expect(
			within(dialog).getByRole("button", { name: CLOSE() }),
		).toBeInTheDocument();
	});

	it("[ISSUE-3491-ITEM-8] focus stays on a control when Next reaches the last image", () => {
		const { container } = renderPlain({
			images: [mk("a"), mk("b"), mk("c")],
			primary: "a",
			readOnly: true,
		});
		fireEvent.click(boxOf(pageImg(container)));
		const view = screen.getByRole("dialog");
		const next = within(view).getByRole("button", { name: NEXT() });
		next.focus();
		fireEvent.click(next);
		expect(next).toHaveFocus();
		fireEvent.click(next);
		expect(view.querySelector("img")).toHaveAttribute("src", "c.png");
		// a disabled Next, or the Previous button, may hold it; the page body may not
		expect(view.contains(document.activeElement)).toBe(true);
		expect(document.activeElement!.tagName).toBe("BUTTON");
	});

	it("[ISSUE-3491-ITEM-8] focus stays in the edit dialog, on a control, after removing the last entry", async () => {
		renderOwner({ initial: [mk("a"), mk("b")] });
		const dialog = openEdit();
		const remove = within(entries(dialog)[1]).getByLabelText(REMOVE());
		remove.focus();
		fireEvent.click(remove);
		await act(tick);
		expect(entries(dialog)).toHaveLength(1);
		expect(dialog.contains(document.activeElement)).toBe(true);
		expect(document.activeElement).not.toBe(dialog);
	});

	it("[ISSUE-3491-ITEM-8] full-screen view: Next at the last image hands the focus to Previous, Previous at the first to Next", () => {
		const { container } = renderPlain({
			images: [mk("a"), mk("b"), mk("c")],
			primary: "b",
			readOnly: true,
		});
		fireEvent.click(boxOf(pageImg(container)));
		const view = screen.getByRole("dialog");
		const next = within(view).getByRole("button", { name: NEXT() });
		next.focus();
		fireEvent.click(next);
		expect(view.querySelector("img")).toHaveAttribute("src", "c.png");
		const prev = within(view).getByRole("button", { name: PREV() });
		expect(prev).toHaveFocus();
		fireEvent.click(prev);
		expect(prev).toHaveFocus();
		fireEvent.click(prev);
		expect(view.querySelector("img")).toHaveAttribute("src", "a.png");
		expect(within(view).getByRole("button", { name: NEXT() })).toHaveFocus();
	});

	it("[ISSUE-3491-ITEM-8] page: Next at the last image hands the focus to Previous", () => {
		const { container } = renderPlain({
			images: [mk("a"), mk("b")],
			primary: "a",
			readOnly: true,
		});
		const next = within(container).getByRole("button", { name: NEXT() });
		next.focus();
		fireEvent.click(next);
		expect(pageImg(container)).toHaveAttribute("src", "b.png");
		expect(next).not.toBeInTheDocument();
		expect(
			within(container).getByRole("button", { name: PREV() }),
		).toHaveFocus();
	});

	it("[ISSUE-3491-ITEM-8] once neither Previous nor Next is left, the focus goes to the open button on the page and to Close in the full-screen view", () => {
		const field = (images: MultiImageImage[]) => (
			<ThemeProvider theme={theme}>
				<MultiImage
					label={"Images"}
					uploadImage={UPLOAD}
					captureImage={UPLOAD}
					images={images}
					primary={"a"}
					readOnly
				/>
			</ThemeProvider>
		);
		const { container, rerender } = render(field([mk("a"), mk("b")]));
		within(container).getByRole("button", { name: NEXT() }).focus();
		rerender(field([mk("a")]));
		expect(
			within(container).getByRole("button", { name: /a\.png/ }),
		).toHaveFocus();

		rerender(field([mk("a"), mk("b")]));
		fireEvent.click(boxOf(pageImg(container)));
		const view = screen.getByRole("dialog");
		within(view).getByRole("button", { name: NEXT() }).focus();
		rerender(field([mk("a")]));
		expect(within(view).getByRole("button", { name: CLOSE() })).toHaveFocus();
	});

	it("[ISSUE-3491-ITEM-8] removing an image hands the focus to the next image's Remove button, after the last image to the previous one's", async () => {
		renderOwner({ initial: [mk("a"), mk("b"), mk("c")] });
		const dialog = openEdit();
		const removeOf = (name: string) =>
			within(dialog).getByRole("button", { name: `${REMOVE()} ${name}` });
		removeOf("a.png").focus();
		fireEvent.click(removeOf("a.png"));
		await act(tick);
		expect(entries(dialog)).toHaveLength(2);
		expect(removeOf("b.png")).toHaveFocus();
		removeOf("c.png").focus();
		fireEvent.click(removeOf("c.png"));
		await act(tick);
		expect(entries(dialog)).toHaveLength(1);
		expect(removeOf("b.png")).toHaveFocus();
	});

	it("[ISSUE-3491-ITEM-8] a removal confirmed later by onDelete still hands the focus on", async () => {
		const confirmation = deferred<boolean>();
		renderOwner({
			initial: [mk("a"), mk("b")],
			onDelete: () => confirmation.promise,
		});
		const dialog = openEdit();
		const remove = within(entries(dialog)[1]).getByLabelText(REMOVE());
		remove.focus();
		fireEvent.click(remove);
		await act(tick);
		expect(entries(dialog)).toHaveLength(2);
		await act(async () => {
			confirmation.resolve(true);
			await tick();
		});
		expect(entries(dialog)).toHaveLength(1);
		expect(
			within(dialog).getByRole("button", { name: `${REMOVE()} a.png` }),
		).toHaveFocus();
	});

	it("[ISSUE-3491-ITEM-8] once no Remove button is left, the focus goes to the add tile, else to Close", async () => {
		renderOwner({ initial: [mk("a")] });
		let dialog = openEdit();
		within(dialog).getByLabelText(REMOVE()).focus();
		fireEvent.click(within(dialog).getByLabelText(REMOVE()));
		await act(tick);
		expect(entries(dialog)).toHaveLength(0);
		expect(
			within(dialog).getByRole("button", {
				name: t("standalone.file-upload.multi-image.add"),
			}),
		).toHaveFocus();
		cleanup();

		// no add tile once maxImages is reached; a read-only image has no Remove button
		renderOwner({
			initial: [{ ...mk("a"), readOnly: true }, mk("b")],
			maxImages: 1,
		});
		dialog = openEdit();
		within(entries(dialog)[1]).getByLabelText(REMOVE()).focus();
		fireEvent.click(within(entries(dialog)[1]).getByLabelText(REMOVE()));
		await act(tick);
		expect(entries(dialog)).toHaveLength(1);
		expect(
			within(dialog).queryByRole("button", {
				name: t("standalone.file-upload.multi-image.add"),
			}),
		).toBeNull();
		expect(within(dialog).getByRole("button", { name: CLOSE() })).toHaveFocus();
	});

	it("[ISSUE-3491-ITEM-8] a removal by mouse, with the focus elsewhere, leaves the focus there", async () => {
		renderOwner({ initial: [mk("a"), mk("b")] });
		const dialog = openEdit();
		const close = within(dialog).getByRole("button", { name: CLOSE() });
		close.focus();
		fireEvent.click(within(entries(dialog)[1]).getByLabelText(REMOVE()));
		await act(tick);
		expect(entries(dialog)).toHaveLength(1);
		expect(close).toHaveFocus();
	});

	it("[ISSUE-3491-ITEM-9] the edit dialog is named after the field, and the full-screen image after its file", async () => {
		const { container } = renderPlain({
			label: "Device photos",
			images: [mk("a")],
			primary: "a",
			onChange: vi.fn(),
		});
		const dialog = openEdit();
		expect(dialog).toHaveAccessibleName(/Device photos/);
		expect(screen.queryByRole("heading", { name: CLOSE() })).toBeNull();
		fireEvent.click(within(dialog).getByRole("button", { name: CLOSE() }));
		await waitFor(() => expect(allDialogs()).toHaveLength(0));
		fireEvent.click(boxOf(pageImg(container)));
		const view = screen.getByRole("dialog");
		expect(view).toHaveAccessibleName(/a\.png/);
		expect(
			within(view).getByRole("img", { name: "a.png" }),
		).toBeInTheDocument();
	});

	it("[ISSUE-3491-ITEM-9] the edit dialog's title is a visible h2 that reads '<label>: edit images', without Close in it, and follows the label", () => {
		const field = (label: React.ReactNode) => (
			<ThemeProvider theme={theme}>
				<MultiImage
					label={label}
					uploadImage={UPLOAD}
					captureImage={UPLOAD}
					images={[mk("a")]}
					primary={"a"}
					onChange={vi.fn()}
				/>
			</ThemeProvider>
		);
		const { rerender } = render(field("Device photos"));
		const dialog = openEdit();
		const title = within(dialog).getByRole("heading", { level: 2 });
		expect(title).toHaveTextContent(/^Device photos: edit images$/);
		expect(dialog).toHaveAccessibleName("Device photos: edit images");
		expect(within(title).queryByRole("button", { name: CLOSE() })).toBeNull();
		expect(
			within(dialog).getByRole("button", { name: CLOSE() }),
		).toBeInTheDocument();

		// a label that is an element keeps its markup in the title
		rerender(
			field(
				<span>
					Site <b>photos</b>
				</span>,
			),
		);
		expect(dialog).toHaveAccessibleName("Site photos: edit images");
		expect(title.querySelector("b")).toHaveTextContent("photos");

		// an empty label leaves the dialog's own title
		rerender(field(""));
		expect(dialog).toHaveAccessibleName("Edit images");
		rerender(field(null));
		expect(title).toHaveTextContent(/^Edit images$/);
	});

	it("[ISSUE-3491-ITEM-9] the edit dialog's title is translated, with the label where the language puts it", async () => {
		const before = ccI18n.language;
		try {
			await act(() => ccI18n.changeLanguage("de-DE"));
			renderPlain({
				label: "Gerätefotos",
				images: [mk("a")],
				primary: "a",
				onChange: vi.fn(),
			});
			fireEvent.click(
				screen.getByText(t("standalone.file-upload.multi-image.edit")),
			);
			expect(screen.getByRole("dialog")).toHaveAccessibleName(
				"Gerätefotos: Bilder bearbeiten",
			);
		} finally {
			await act(() => ccI18n.changeLanguage(before));
		}
	});

	it("[ISSUE-3491-ITEM-9] every locale has the edit dialog's titles, with the label in the named one, and a name for an unnamed image", async () => {
		await ccI18n.loadLanguages(langs);
		const text = (lng: string, key: string) =>
			ccI18n.getResource(
				lng.split("-")[0],
				"translation",
				`standalone.file-upload.multi-image.${key}`,
			) as string | undefined;
		const missing = langs.filter((lng) => {
			const named = text(lng, "edit-dialog-title");
			return (
				!named?.includes("{{LABEL}}") ||
				!text(lng, "edit-dialog-title-unnamed") ||
				!text(lng, "image-unnamed")
			);
		});
		expect(missing, "locales without the texts").toEqual([]);
	});

	it("[ISSUE-3491-ITEM-9] the full-screen view and its image take the name of the image Previous or Next shows", () => {
		const { container } = renderPlain({
			images: [mk("a"), mk("b")],
			primary: "a",
			readOnly: true,
		});
		fireEvent.click(boxOf(pageImg(container)));
		const view = screen.getByRole("dialog");
		expect(view).toHaveAccessibleName("a.png");
		fireEvent.click(within(view).getByRole("button", { name: NEXT() }));
		expect(view).toHaveAccessibleName("b.png");
		expect(within(view).getByRole("img", { name: "b.png" })).toHaveAttribute(
			"src",
			"b.png",
		);
		fireEvent.click(within(view).getByRole("button", { name: PREV() }));
		expect(view).toHaveAccessibleName("a.png");
	});

	it("[ISSUE-3491-ITEM-9] the full-screen view of an image without a file name is named Image", () => {
		const image = t("standalone.file-upload.multi-image.image-unnamed");
		for (const fileName of [undefined, null, ""]) {
			const { unmount } = render(
				<ThemeProvider theme={theme}>
					<ImageBox image={"walk.png"} fileName={fileName} />
				</ThemeProvider>,
			);
			fireEvent.click(
				screen.getByRole("button", {
					name: t(
						"standalone.file-upload.multi-image.open-full-screen-unnamed",
					),
				}),
			);
			const view = screen.getByRole("dialog");
			expect(view).toHaveAccessibleName(image);
			expect(within(view).getByRole("img", { name: image })).toHaveAttribute(
				"src",
				"walk.png",
			);
			unmount();
		}
		expect(image).toBe("Image");
	});

	it("[ISSUE-3491-ITEM-10] which image is primary is shown by more than colour, and exposed as a state", () => {
		renderPlain({
			images: [mk("a"), mk("b")],
			primary: "a",
			onChange: vi.fn(),
			onPrimaryChange: vi.fn(),
		});
		const dialog = openEdit();
		const [primary, other] = entries(dialog).map(primaryRow);
		const starPath = (row: HTMLElement) =>
			row.querySelector("svg path")!.getAttribute("d");
		expect(starPath(primary)).not.toBe(starPath(other));
		expect(primary.textContent).not.toBe(other.textContent);
		expect(
			entries(dialog)[0].querySelector(
				'[aria-pressed="true"], [aria-checked="true"], input:checked',
			),
		).not.toBeNull();
	});

	it("[ISSUE-3491-ITEM-10] the primary image reads Primary image, the others Set as primary image, and text and star move with the primary", () => {
		renderOwner({ initial: [mk("a"), mk("b")] });
		const dialog = openEdit();
		const [a, b] = entries(dialog).map((entry) =>
			within(entry).getByRole("button", { name: /primary/i }),
		);
		const star = (button: HTMLElement) =>
			button.querySelector("svg path")!.getAttribute("d");
		const filled = star(a);
		const outline = star(b);
		expect(outline).not.toBe(filled);
		expect(a).toHaveAccessibleName("Primary image a.png");
		expect(a).toHaveAttribute("aria-pressed", "true");
		expect(b).toHaveAccessibleName("Set as primary image b.png");
		expect(b).toHaveAttribute("aria-pressed", "false");

		fireEvent.click(b);
		expect(b).toHaveAccessibleName("Primary image b.png");
		expect(b).toHaveAttribute("aria-pressed", "true");
		expect(star(b)).toBe(filled);
		expect(a).toHaveAccessibleName("Set as primary image a.png");
		expect(a).toHaveAttribute("aria-pressed", "false");
		expect(star(a)).toBe(outline);
	});

	it("[ISSUE-3491-ITEM-10] every locale has its own texts for the primary image and for making an image primary", async () => {
		await ccI18n.loadLanguages(langs);
		const text = (lng: string, key: string) =>
			ccI18n.getResource(
				lng.split("-")[0],
				"translation",
				`standalone.file-upload.multi-image.${key}`,
			) as string | undefined;
		const missing = langs.filter((lng) => {
			const isPrimary = text(lng, "is-primary");
			const makePrimary = text(lng, "make-primary");
			return !isPrimary || !makePrimary || isPrimary === makePrimary;
		});
		expect(missing, "locales without both texts").toEqual([]);
	});

	it("[ISSUE-3491-ITEM-29] the shown image's position and the number of images are exposed, and the edit dialog's entries form a list", () => {
		const { container } = renderPlain({
			images: [mk("a"), mk("b"), mk("c")],
			primary: "b",
			onChange: vi.fn(),
		});
		const position = /\b2\b\D+\b3\b/;
		const exposed =
			within(container).queryAllByText(position).length > 0 ||
			within(container).queryAllByRole("button", { name: position }).length >
				0 ||
			container.querySelector('[aria-current]:not([aria-current="false"])') !==
				null;
		expect(exposed).toBe(true);
		const dialog = openEdit();
		expect(within(dialog).getByRole("list")).toBeInTheDocument();
		expect(within(dialog).getAllByRole("listitem")).toHaveLength(3);
	});
});
