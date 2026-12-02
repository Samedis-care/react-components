import React, { useState } from "react";
import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import {
	act,
	cleanup,
	createEvent,
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import userEventLib from "@testing-library/user-event";
import { ThemeProvider, createTheme, Theme } from "@mui/material";
import MultiImage, {
	MultiImageImage,
	MultiImageProps,
} from "../../src/standalone/FileUpload/MultiImage/MultiImage";
import ImageLoadError from "../../src/utils/ImageLoadError";
import ccI18n from "../../src/i18n";

// jsdom has no canvas, so the image pipeline itself is replaced; what is tested here is
// when MultiImage processes files and what it does with the result
const processImageMock = vi.hoisted(() => vi.fn());
vi.mock("../../src/utils/processImage", () => ({ default: processImageMock }));

afterEach(cleanup);

beforeAll(() => {
	// jsdom has no layout, so it ships no Element.scrollTo — ImageBox centers its
	// swipe pane with one on mount.
	(Element.prototype as unknown as { scrollTo: unknown }).scrollTo ??= () =>
		undefined;
});

const theme = createTheme();

const PIXEL =
	"data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

const renderMultiImage = (props?: Partial<MultiImageProps>) =>
	render(
		<ThemeProvider theme={theme}>
			<MultiImage
				label={"Images"}
				uploadImage={PIXEL}
				captureImage={PIXEL}
				images={[{ id: "img-1", image: PIXEL, name: "one.gif" }]}
				primary={"img-1"}
				{...props}
			/>
		</ThemeProvider>,
	);

describe("MultiImage", () => {
	it("opens the edit dialog when the edit label is clicked", async () => {
		renderMultiImage();
		fireEvent.click(screen.getByRole("link", { name: "Edit" }));
		expect(await screen.findByRole("dialog")).toBeInTheDocument();
	});

	/**
	 * The edit label is an anchor for looks and keyboard focus only. If its href
	 * navigates, the "#" entry it pushes has a null history state, which takes
	 * history@5's popstate handler down the "location we did not create" branch:
	 * it stops calling the blockers, so every FrameworkHistory.block guard on the
	 * page (the dirty form guard) silently dies. jsdom does not
	 * follow fragment links, so the cancelled default is what we can assert on.
	 */
	it("does not navigate when the edit label is clicked", () => {
		renderMultiImage();
		const editLink = screen.getByRole("link", { name: "Edit" });
		const click = createEvent.click(editLink);
		fireEvent(editLink, click);
		expect(click.defaultPrevented).toBe(true);
	});

	it("renders a custom edit label", () => {
		renderMultiImage({ editLabel: "Change pictures" });
		expect(
			screen.getByRole("link", { name: "Change pictures" }),
		).toBeInTheDocument();
	});

	it("does not render the edit label when read-only", () => {
		renderMultiImage({ readOnly: true });
		expect(screen.queryByRole("link")).not.toBeInTheDocument();
	});

	it("[ISSUE-3511-ITEM-18] shows dialogMessage in the edit dialog only", async () => {
		renderMultiImage({ dialogMessage: <div role={"alert"}>Refused</div> });
		expect(screen.queryByRole("alert")).toBe(null);

		fireEvent.click(screen.getByRole("link", { name: "Edit" }));
		const dialog = await screen.findByRole("dialog");

		expect(within(dialog).getByRole("alert")).toHaveTextContent("Refused");
	});

	it("[ISSUE-3511-ITEM-18] reports the edit dialog opening and closing", async () => {
		const onDialogOpenChange = vi.fn();
		renderMultiImage({ onDialogOpenChange });
		expect(onDialogOpenChange).not.toHaveBeenCalled();

		fireEvent.click(screen.getByRole("link", { name: "Edit" }));
		await screen.findByRole("dialog");
		expect(onDialogOpenChange.mock.calls).toEqual([[true]]);

		fireEvent.click(screen.getByRole("button", { name: "Close" }));
		expect(onDialogOpenChange.mock.calls).toEqual([[true], [false]]);
	});

	it("[ISSUE-3511-ITEM-18] reports the edit dialog closed when the control becomes read-only or unmounts with it open", async () => {
		const onDialogOpenChange = vi.fn();
		const element = (readOnly: boolean) => (
			<ThemeProvider theme={theme}>
				<MultiImage
					label={"Images"}
					uploadImage={PIXEL}
					captureImage={PIXEL}
					images={[{ id: "img-1", image: PIXEL, name: "one.gif" }]}
					primary={"img-1"}
					onDialogOpenChange={onDialogOpenChange}
					readOnly={readOnly}
				/>
			</ThemeProvider>
		);
		const { rerender, unmount } = render(element(false));
		fireEvent.click(screen.getByRole("link", { name: "Edit" }));
		await screen.findByRole("dialog");

		rerender(element(true));
		expect(onDialogOpenChange.mock.calls).toEqual([[true], [false]]);
		rerender(element(false));
		expect(onDialogOpenChange.mock.calls).toEqual([[true], [false], [true]]);
		unmount();
		expect(onDialogOpenChange.mock.calls).toEqual([
			[true],
			[false],
			[true],
			[false],
		]);
	});
});

// ---------------------------------------------------------------------------
// Harness for the behavior tests below
// ---------------------------------------------------------------------------

afterEach(async () => {
	vi.restoreAllMocks();
	vi.useRealTimers();
	processImageMock.mockReset();
	if (ccI18n.language !== "en") await ccI18n.changeLanguage("en");
});

const t = (key: string) => ccI18n.t(key);
const UPLOAD = "upload.png";
const CAPTURE = "capture.png";

const mk = (id: string, name = `${id}.png`): MultiImageImage => ({
	id,
	image: `${id}.png`,
	name,
});
const png = (name: string) => new File([name], name, { type: "image/png" });
// ImageDialogEntry reads a dropped list with files.item(0)
const fileList = (files: File[]) =>
	Object.assign([...files], {
		item: (i: number) => files[i] ?? null,
	}) as unknown as FileList;
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const flush = () => act(tick);
const deferred = <T,>() => {
	let resolve!: (value: T) => void;
	const promise = new Promise<T>((res) => {
		resolve = res;
	});
	return { promise, resolve };
};
const last = <T,>(list: T[]): T => list[list.length - 1];
const names = (list: MultiImageImage[]) => list.map((img) => img.name);
const ids = (list: MultiImageImage[]) => list.map((img) => img.id);

const fileInput = (container: HTMLElement) =>
	container.querySelector<HTMLInputElement>('input[type="file"]')!;
// the image the page shows (the first ImageBox inside the field's frame)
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
// the Remove button of an entry, found by its label
const removeButtonOf = (entry: HTMLElement) =>
	within(entry).getByLabelText(t("standalone.file-upload.multi-image.remove"));
// the hidden file input the entry's Replace button opens
const replaceInputOf = (entry: HTMLElement) =>
	entry.querySelector<HTMLInputElement>('input[type="file"]')!;
// found by its text, so it keeps working once the link becomes a button (ISSUE-3491-ITEM-28)
const openEdit = () => {
	fireEvent.click(
		screen.getByText(t("standalone.file-upload.multi-image.edit")),
	);
	return screen.getByRole("dialog");
};
const drop = async (target: HTMLElement, files: File[]) => {
	let evt!: Event;
	await act(async () => {
		evt = createEvent.drop(target, {
			dataTransfer: { files: fileList(files) },
		});
		fireEvent(target, evt);
		await tick();
	});
	return evt;
};

const renderPlain = (props: Partial<MultiImageProps>, activeTheme?: Theme) => {
	const element = (p: Partial<MultiImageProps>) => (
		<ThemeProvider theme={activeTheme ?? theme}>
			<MultiImage
				label={"Images"}
				uploadImage={UPLOAD}
				captureImage={CAPTURE}
				images={[]}
				primary={null}
				{...p}
			/>
		</ThemeProvider>
	);
	const utils = render(element(props));
	return {
		...utils,
		update: (p: Partial<MultiImageProps>) =>
			utils.rerender(element({ ...props, ...p })),
	};
};

interface OwnerLog {
	changes: MultiImageImage[][];
	primary: (string | null)[];
	/** applies the last onChange list (only needed with deferImages) */
	applyImages: () => void;
}
type OwnerProps = Partial<MultiImageProps> & {
	initial: MultiImageImage[];
	initialPrimary?: string | null;
	log: OwnerLog;
	/** keep the images until log.applyImages() runs, like an owner that saves first */
	deferImages?: boolean;
};
// a stateful owner, as an app would write one
const Owner = (props: OwnerProps) => {
	const { initial, initialPrimary, log, deferImages, ...rest } = props;
	const [images, setImages] = useState(initial);
	const [primary, setPrimary] = useState<string | null>(initialPrimary ?? null);
	log.applyImages = () => setImages(last(log.changes));
	return (
		<MultiImage
			label={"Images"}
			uploadImage={UPLOAD}
			captureImage={CAPTURE}
			images={images}
			primary={primary}
			onChange={(_name, list) => {
				log.changes.push(list);
				if (!deferImages) setImages(list);
			}}
			onPrimaryChange={(_name, id) => {
				log.primary.push(id);
				setPrimary(id);
			}}
			{...rest}
		/>
	);
};
const renderOwner = (props: Omit<OwnerProps, "log">) => {
	const log: OwnerLog = { changes: [], primary: [], applyImages: () => {} };
	return {
		...render(
			<ThemeProvider theme={theme}>
				<Owner log={log} {...props} />
			</ThemeProvider>,
		),
		log,
	};
};

// ---------------------------------------------------------------------------
// Adding images
// ---------------------------------------------------------------------------

describe("MultiImage — adding images", () => {
	it("[ISSUE-3491-ITEM-3] two overlapping picks: both images are added", async () => {
		const first = deferred<File>();
		const second = deferred<File>();
		processImageMock
			.mockReturnValueOnce(first.promise)
			.mockReturnValueOnce(second.promise);
		const { container, log } = renderOwner({
			initial: [mk("x")],
			initialPrimary: "x",
		});
		const [a, b] = [png("a.png"), png("b.png")];
		fireEvent.change(fileInput(container), { target: { files: [a] } });
		fireEvent.change(fileInput(container), { target: { files: [b] } });
		await act(async () => {
			second.resolve(b);
			await tick();
		});
		await act(async () => {
			first.resolve(a);
			await tick();
		});
		const final = names(last(log.changes));
		expect(final).toHaveLength(3);
		expect(final).toEqual(expect.arrayContaining(["x.png", "a.png", "b.png"]));
	});

	it("[ISSUE-3491-ITEM-3] an image removed while a pick is being processed stays removed", async () => {
		const pending = deferred<File>();
		processImageMock.mockReturnValueOnce(pending.promise);
		const { container, log } = renderOwner({
			initial: [mk("x"), mk("y")],
			initialPrimary: "x",
		});
		const a = png("a.png");
		fireEvent.change(fileInput(container), { target: { files: [a] } });
		const dialog = openEdit();
		fireEvent.click(removeButtonOf(entries(dialog)[1]));
		await flush();
		expect(ids(log.changes[0])).toEqual(["x"]);
		await act(async () => {
			pending.resolve(a);
			await tick();
		});
		expect(names(last(log.changes))).toEqual(["x.png", "a.png"]);
	});

	it("[ISSUE-3491-ITEM-3] a pick that finishes while a delete confirmation is open is kept when the delete is confirmed", async () => {
		const confirm = deferred<boolean>();
		const pending = deferred<File>();
		processImageMock.mockReturnValueOnce(pending.promise);
		const { container, log } = renderOwner({
			initial: [mk("x"), mk("y")],
			initialPrimary: "x",
			onDelete: () => confirm.promise,
		});
		const a = png("a.png");
		fireEvent.change(fileInput(container), { target: { files: [a] } });
		const dialog = openEdit();
		fireEvent.click(removeButtonOf(entries(dialog)[1]));
		await act(async () => {
			pending.resolve(a);
			await tick();
		});
		expect(names(log.changes[0])).toEqual(["x.png", "y.png", "a.png"]);
		await act(async () => {
			confirm.resolve(true);
			await tick();
		});
		expect(names(last(log.changes))).toEqual(["x.png", "a.png"]);
	});

	it("[ISSUE-3491-ITEM-5] clears the input after a pick, so the same file can be picked again", async () => {
		processImageMock.mockImplementation((file: File) => Promise.resolve(file));
		const user = userEventLib.setup({ applyAccept: false });
		const onChange = vi.fn();
		const { container } = renderPlain({ onChange });
		await act(async () => {
			await user.upload(fileInput(container), png("IMG_1234.png"));
		});
		await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
		// browsers fire no change event for a selection equal to the input's current value
		expect(fileInput(container).value).toBe("");
	});

	it("[ISSUE-3491-ITEM-5] every photo of a pick is added, although clearing the input empties its file list", async () => {
		processImageMock.mockImplementation((file: File) => Promise.resolve(file));
		const onChange = vi.fn();
		const { container } = renderPlain({ onChange });
		const input = fileInput(container);
		// a FileList that clearing the input empties in place, as Chromium does
		const selection = [png("a.png"), png("b.png")];
		Object.defineProperty(input, "files", {
			configurable: true,
			get: () => selection,
		});
		Object.defineProperty(input, "value", {
			configurable: true,
			get: () => (selection.length ? "C:\\fakepath\\a.png" : ""),
			set: (v: string) => {
				if (v === "") selection.length = 0;
			},
		});
		await act(async () => {
			fireEvent.change(input);
			await tick();
		});
		expect(onChange).toHaveBeenCalledTimes(1);
		expect(names(onChange.mock.calls[0][1] as MultiImageImage[])).toEqual([
			"a.png",
			"b.png",
		]);
		expect(input.value).toBe("");
	});

	it("[ISSUE-3491-ITEM-5] the same photo picked again after removing it is added again", async () => {
		processImageMock.mockImplementation((file: File) => Promise.resolve(file));
		// like a browser, user-event fires no change event for a selection equal to the input's
		const user = userEventLib.setup({ applyAccept: false });
		const photo = png("IMG_1234.png");
		const { container, log } = renderOwner({ initial: [] });
		const pickPhoto = () =>
			act(async () => {
				await user.upload(fileInput(container), photo);
			});
		await pickPhoto();
		await waitFor(() => expect(log.changes).toHaveLength(1));
		const dialog = openEdit();
		fireEvent.click(removeButtonOf(entries(dialog)[0]));
		await flush();
		expect(log.changes).toHaveLength(2);
		expect(last(log.changes)).toEqual([]);
		await pickPhoto();
		await waitFor(() => expect(log.changes).toHaveLength(3));
		expect(names(last(log.changes))).toEqual(["IMG_1234.png"]);
		expect(last(log.changes)[0].image).toBe(photo);
	});

	it("[ISSUE-3491-ITEM-5] the same photo picked again after an error or a change the owner did not apply is processed again", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		processImageMock
			.mockRejectedValueOnce(new ImageLoadError("image/png"))
			.mockImplementation((file: File) => Promise.resolve(file));
		// like a browser, user-event fires no change event for a selection equal to the input's
		const user = userEventLib.setup({ applyAccept: false });
		const photo = png("IMG_1234.png");
		const onChange = vi.fn();
		const onError = vi.fn();
		// an owner that does not apply onChange: the images stay empty
		const { container } = renderPlain({ onChange, onError });
		const pickPhoto = () =>
			act(async () => {
				await user.upload(fileInput(container), photo);
			});
		// "The image could not be loaded…"
		await pickPhoto();
		await waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
		expect(onChange).not.toHaveBeenCalled();
		await pickPhoto();
		await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
		await pickPhoto();
		await waitFor(() => expect(onChange).toHaveBeenCalledTimes(2));
		expect(processImageMock).toHaveBeenCalledTimes(3);
		const list = onChange.mock.calls[1][1] as MultiImageImage[];
		expect(names(list)).toEqual(["IMG_1234.png"]);
		expect(list[0].image).toBe(photo);
	});

	it("[ISSUE-3491-ITEM-15] two picks that finish in the same millisecond get different ids", async () => {
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(1000);
		processImageMock.mockImplementation((file: File) => Promise.resolve(file));
		const onChange = vi.fn();
		const { container } = renderPlain({ onChange });
		fireEvent.change(fileInput(container), {
			target: { files: [png("1.png")] },
		});
		fireEvent.change(fileInput(container), {
			target: { files: [png("2.png")] },
		});
		await flush();
		const added = (onChange.mock.calls as [string, MultiImageImage[]][]).map(
			([, list]) => last(list).id,
		);
		expect(added).toHaveLength(2);
		expect(added[0]).not.toBe(added[1]);
	});
});

// ---------------------------------------------------------------------------
// Removing images
// ---------------------------------------------------------------------------

describe("MultiImage — removing images", () => {
	it("[ISSUE-3491-ITEM-3] a removal confirmed after the owner passed the images again as new objects removes the image", async () => {
		const confirm = deferred<boolean>();
		const onChange = vi.fn();
		const { update } = renderPlain({
			images: [mk("x"), mk("y")],
			primary: "x",
			onChange,
			onDelete: () => confirm.promise,
		});
		const dialog = openEdit();
		fireEvent.click(removeButtonOf(entries(dialog)[1]));
		// the same images, e.g. loaded again, as new objects
		update({ images: [mk("x"), mk("y")] });
		await act(async () => {
			confirm.resolve(true);
			await tick();
		});
		expect(onChange).toHaveBeenCalledTimes(1);
		expect(ids(onChange.mock.calls[0][1] as MultiImageImage[])).toEqual(["x"]);
	});
});

// ---------------------------------------------------------------------------
// Replacing an image
// ---------------------------------------------------------------------------

describe("MultiImage — replacing an image", () => {
	it("[ISSUE-3491-ITEM-3] an image removed while a replacement is being processed stays removed", async () => {
		const pending = deferred<File>();
		processImageMock.mockReturnValueOnce(pending.promise);
		const { log } = renderOwner({
			initial: [mk("x"), mk("y")],
			initialPrimary: "x",
		});
		const dialog = openEdit();
		const replacement = png("new.png");
		fireEvent.change(replaceInputOf(entries(dialog)[0]), {
			target: { files: [replacement] },
		});
		fireEvent.click(removeButtonOf(entries(dialog)[1]));
		await flush();
		expect(ids(log.changes[0])).toEqual(["x"]);
		await act(async () => {
			pending.resolve(replacement);
			await tick();
		});
		const final = last(log.changes);
		expect(ids(final)).toEqual(["x"]);
		expect(final[0].image).toBe(replacement);
	});

	it("[ISSUE-3491-ITEM-3] a replacement that finishes after the owner passed the images again as new objects replaces the image", async () => {
		const pending = deferred<File>();
		processImageMock.mockReturnValueOnce(pending.promise);
		const onChange = vi.fn();
		const { update } = renderPlain({
			images: [mk("x"), mk("y")],
			primary: "x",
			onChange,
		});
		const dialog = openEdit();
		const replacement = png("new.png");
		fireEvent.change(replaceInputOf(entries(dialog)[1]), {
			target: { files: [replacement] },
		});
		// the same images, e.g. loaded again, as new objects
		update({ images: [mk("x"), mk("y")] });
		await act(async () => {
			pending.resolve(replacement);
			await tick();
		});
		expect(onChange).toHaveBeenCalledTimes(1);
		const list = onChange.mock.calls[0][1] as MultiImageImage[];
		expect(ids(list)).toEqual(["x", "y"]);
		expect(list[1].image).toBe(replacement);
	});

	it("[ISSUE-3491-ITEM-3] a replacement that finishes after its image was removed changes nothing", async () => {
		const pending = deferred<File>();
		processImageMock.mockReturnValueOnce(pending.promise);
		const { log } = renderOwner({
			initial: [mk("x"), mk("y")],
			initialPrimary: "x",
		});
		const dialog = openEdit();
		const replacement = png("new.png");
		fireEvent.change(replaceInputOf(entries(dialog)[1]), {
			target: { files: [replacement] },
		});
		fireEvent.click(removeButtonOf(entries(dialog)[1]));
		await flush();
		expect(ids(log.changes[0])).toEqual(["x"]);
		await act(async () => {
			pending.resolve(replacement);
			await tick();
		});
		expect(log.changes).toHaveLength(1);
	});
});

// ---------------------------------------------------------------------------
// The primary image
// ---------------------------------------------------------------------------

describe("MultiImage — primary image", () => {
	it.each([
		{ primary: null, images: [mk("a"), mk("b")], reported: "a" },
		{ primary: "gone", images: [mk("a"), mk("b")], reported: "a" },
		{ primary: "gone", images: [], reported: null },
	])(
		"[ISSUE-3491-ITEM-6] primary $primary with $images.length images is reported as $reported on mount, which repairs a reference to a deleted image",
		({ primary, images, reported }) => {
			const onPrimaryChange = vi.fn();
			renderPlain({ name: "photos", images, primary, onPrimaryChange });
			expect(onPrimaryChange.mock.calls).toEqual([["photos", reported]]);
		},
	);

	it("[ISSUE-3491-ITEM-6] a primary whose image the owner stops listing is reported as the first image", () => {
		const onPrimaryChange = vi.fn();
		const { container, update } = renderPlain({
			images: [mk("a"), mk("b")],
			primary: "a",
			onPrimaryChange,
		});
		expect(onPrimaryChange).not.toHaveBeenCalled();
		// e.g. the image was deleted elsewhere and the images were loaded again
		update({ images: [mk("b")] });
		expect(pageImg(container)).toHaveAttribute("src", "b.png");
		expect(onPrimaryChange.mock.calls).toEqual([[undefined, "b"]]);
	});

	it("[ISSUE-3491-ITEM-6] an empty field does not report null on mount or on later renders", () => {
		const calls: (string | null)[] = [];
		const ui = (label: string) => (
			<ThemeProvider theme={theme}>
				<MultiImage
					label={label}
					uploadImage={UPLOAD}
					captureImage={CAPTURE}
					images={[]}
					primary={null}
					onPrimaryChange={(_name, id) => calls.push(id)}
				/>
			</ThemeProvider>
		);
		const { rerender } = render(ui("one"));
		rerender(ui("two"));
		rerender(ui("three"));
		expect(calls).toEqual([]);
	});

	it("[ISSUE-3491-ITEM-6] the first image is reported once, not again on renders that only pass a new handler", () => {
		const calls: (string | null)[] = [];
		const images = [mk("a"), mk("b")];
		// an owner that does not store what is reported, with an inline handler
		const ui = (label: string) => (
			<ThemeProvider theme={theme}>
				<MultiImage
					label={label}
					uploadImage={UPLOAD}
					captureImage={CAPTURE}
					images={images}
					primary={"gone"}
					onPrimaryChange={(_name, id) => calls.push(id)}
				/>
			</ThemeProvider>
		);
		const { rerender } = render(ui("one"));
		rerender(ui("two"));
		rerender(ui("three"));
		expect(calls).toEqual(["a"]);
	});

	it("[ISSUE-3491-ITEM-6] a handler passed after mount gets the first image", () => {
		const onPrimaryChange = vi.fn();
		const { update } = renderPlain({
			images: [mk("a"), mk("b")],
			primary: "gone",
		});
		update({ onPrimaryChange });
		expect(onPrimaryChange.mock.calls).toEqual([[undefined, "a"]]);
	});

	it("[ISSUE-3491-ITEM-6] a drop on the page preview stays primary while the owner applies the images later", async () => {
		processImageMock.mockImplementation((file: File) => Promise.resolve(file));
		const { container, log } = renderOwner({
			initial: [mk("a"), mk("b")],
			initialPrimary: "b",
			deferImages: true,
		});
		await drop(boxOf(pageImg(container)), [png("c.png")]);
		const droppedId = last(log.changes)[2].id;
		act(() => log.applyImages());
		expect(log.primary).toEqual([droppedId]);
	});

	it("[ISSUE-3491-ITEM-6] a dropped image the owner has listed is replaced by the first image once the user removes it", async () => {
		processImageMock.mockImplementation((file: File) => Promise.resolve(file));
		const { container, log } = renderOwner({
			initial: [mk("a"), mk("b")],
			initialPrimary: "b",
		});
		await drop(boxOf(pageImg(container)), [png("c.png")]);
		const droppedId = last(log.changes)[2].id;
		expect(log.primary).toEqual([droppedId]);

		fireEvent.click(removeButtonOf(entries(openEdit())[2]));
		await flush();

		expect(ids(last(log.changes))).toEqual(["a", "b"]);
		expect(log.primary).toEqual([droppedId, "a"]);
	});
});

describe("MultiImage — the frame's class", () => {
	it("[ISSUE-3462-ITEM-21] the frame gets the className of CcGroupBox's defaultProps, as a GroupBox does: slotProps.groupBox.className replaces it, the className of the root does not", () => {
		const themed = createTheme({
			components: { CcGroupBox: { defaultProps: { className: "t-frame" } } },
		});
		const ui = renderPlain({}, themed);
		const frame = () => ui.container.querySelector("fieldset")!;
		expect(frame()).toHaveClass("t-frame");
		ui.update({ className: "own-root" });
		expect(frame()).toHaveClass("t-frame");
		expect(frame()).not.toHaveClass("own-root");
		ui.update({ slotProps: { groupBox: { className: "own-frame" } } });
		expect(frame()).toHaveClass("own-frame");
		expect(frame()).not.toHaveClass("t-frame");
		// the theme's class comes back once the own class goes
		ui.update({ slotProps: undefined });
		expect(frame()).toHaveClass("t-frame");
	});
});
