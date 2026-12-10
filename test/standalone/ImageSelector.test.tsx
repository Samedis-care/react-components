import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import React from "react";
import {
	act,
	cleanup,
	createEvent,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import userEventLib from "@testing-library/user-event";
import fs from "node:fs";
import path from "node:path";
import { createTheme, Theme, ThemeOptions, ThemeProvider } from "@mui/material";
import ImageSelector, {
	ImageSelectorProps,
} from "../../src/standalone/FileUpload/Image/ImageSelector";
import ccI18n from "../../src/i18n";
import ImageLoadError from "../../src/utils/ImageLoadError";

// jsdom has no canvas, so the image pipeline itself is replaced; what is tested here is
// when the control processes, what it does with the result and how it reports failures
const processImageMock = vi.hoisted(() => vi.fn());
vi.mock("../../src/utils/processImage", () => ({ default: processImageMock }));
// jsdom loads no images either, so the check that the browser can decode a pick is replaced
// too: by default every pick decodes
const assertImageDecodesMock = vi.hoisted(() => vi.fn());
vi.mock("../../src/utils/imageCanvas", async (importOriginal) => ({
	...(await importOriginal<object>()),
	assertImageDecodes: assertImageDecodesMock,
}));
// getCanImageCapture caches its answer at module scope, and neither jsdom nor desktop
// browsers support the capture attribute
const canCapture = vi.hoisted(() => ({ value: false }));
vi.mock("../../src/utils/getCanImageCapture", () => ({
	default: () => canCapture.value,
}));
const captureErrorMock = vi.hoisted(() => vi.fn());
vi.mock("../../src/framework/ErrorReporting", async (importOriginal) => ({
	...(await importOriginal<object>()),
	captureError: captureErrorMock,
}));

beforeAll(() => {
	// jsdom does not implement matchMedia, which the Framework's ThemeProvider needs.
	if (!window.matchMedia) {
		window.matchMedia = (query: string) => ({
			matches: false,
			media: query,
			onchange: null,
			addListener: () => {},
			removeListener: () => {},
			addEventListener: () => {},
			removeEventListener: () => {},
			dispatchEvent: () => false,
		});
	}
});

afterEach(async () => {
	cleanup();
	vi.restoreAllMocks();
	processImageMock.mockReset();
	assertImageDecodesMock.mockReset();
	captureErrorMock.mockReset();
	canCapture.value = false;
	if (ccI18n.language !== "en") await ccI18n.changeLanguage("en");
});

const PIXEL =
	"data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
const theme = createTheme();
const t = (key: string) => ccI18n.t(key);
const CTA = () => t("standalone.file-upload.upload-modern");
// the name of the button around the modern picture, which opens the preview
const PREVIEW = (alt: string) =>
	ccI18n.t("standalone.file-upload.multi-image.open-full-screen", {
		NAME: alt,
	});
// the drop zones: the Grid inside the frame (normal, modern) or the root (profile_picture)
const ZONES = { rootClassic: "zone", rootModern: "zone", pfpRoot: "zone" };
const VARIANTS = ["normal", "modern", "profile_picture"] as const;

const png = (name: string) => new File([name], name, { type: "image/png" });
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

const renderSel = (
	props?: Partial<ImageSelectorProps>,
	activeTheme: Theme = theme,
) => {
	const onChange = vi.fn<(name: string, value: File) => void>();
	const element = (p?: Partial<ImageSelectorProps>) => (
		<ThemeProvider theme={activeTheme}>
			<ImageSelector
				name={"photo"}
				value={PIXEL}
				capture={false}
				alt={"Photo"}
				label={"Photo label"}
				readOnly={false}
				onChange={onChange}
				classes={ZONES}
				{...p}
			/>
		</ThemeProvider>
	);
	const utils = render(element(props));
	const input = () =>
		utils.container.querySelector<HTMLInputElement>('input[type="file"]');
	return {
		...utils,
		onChange,
		input,
		update: (p?: Partial<ImageSelectorProps>) =>
			utils.rerender(element({ ...props, ...p })),
		zone: () => utils.container.querySelector(".zone")!,
		pick: async (file: File) => {
			await act(async () => {
				fireEvent.change(input()!, { target: { files: [file] } });
				await flush();
			});
		},
		drop: async (files: File[]) => {
			const zone = utils.container.querySelector(".zone")!;
			let evt!: Event;
			await act(async () => {
				evt = createEvent.drop(zone, { dataTransfer: { files } });
				fireEvent(zone, evt);
				await flush();
			});
			return evt;
		},
		dragOver: () => {
			const zone = utils.container.querySelector(".zone")!;
			const evt = createEvent.dragOver(zone);
			fireEvent(zone, evt);
			return evt;
		},
	};
};

describe("ImageSelector — picking an image", () => {
	it("[ISSUE-3490-ITEM-2] clears the input after a pick, so the same file can be picked again", async () => {
		processImageMock.mockImplementation((f: File) => Promise.resolve(f));
		const user = userEventLib.setup({ applyAccept: false });
		for (const variant of VARIANTS) {
			const ui = renderSel({ value: "", variant });
			await act(async () => {
				await user.upload(ui.input()!, png("me.png"));
			});
			await waitFor(() => expect(ui.onChange).toHaveBeenCalledTimes(1));
			// browsers fire no change event for a selection equal to the input's current value
			expect(ui.input()!.value, variant).toBe("");
			cleanup();
		}
	});

	it("[ISSUE-3490-ITEM-2] clears the input after a cancelled postEditCallback", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const user = userEventLib.setup({ applyAccept: false });
		const postEditCallback = vi.fn(() =>
			Promise.reject(new Error("User cancelled")),
		);
		const ui = renderSel({ value: "", postEditCallback });
		await act(async () => {
			await user.upload(ui.input()!, png("me.png"));
		});
		await waitFor(() => expect(postEditCallback).toHaveBeenCalledTimes(1));
		expect(ui.input()!.value).toBe("");
	});

	it("[ISSUE-3490-ITEM-2] the same image picked again after a cancelled edit, an error or a change the owner did not apply is processed again", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		// like a browser, user-event fires no change event for a selection equal to the input's
		const user = userEventLib.setup({ applyAccept: false });
		const me = png("me.png");
		const onError = vi.fn();
		const postEditCallback = vi
			.fn<(f: File) => Promise<Blob>>()
			.mockRejectedValueOnce(new Error("User cancelled"))
			.mockImplementation((f) => Promise.resolve(f));
		processImageMock
			.mockRejectedValueOnce(new Error("canvas"))
			.mockImplementation((f: File) => Promise.resolve(f));
		const ui = renderSel({ value: "", onError, postEditCallback });
		const pickMe = async () => {
			await act(async () => {
				await user.upload(ui.input()!, me);
			});
		};
		// cancelled in the edit dialog
		await pickMe();
		expect(postEditCallback).toHaveBeenCalledTimes(1);
		// edited, then the image cannot be processed
		await pickMe();
		await waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
		// handed to onChange, which the owner does not apply: the value stays empty
		await pickMe();
		await waitFor(() => expect(ui.onChange).toHaveBeenCalledTimes(1));
		await pickMe();
		await waitFor(() => expect(ui.onChange).toHaveBeenCalledTimes(2));
		expect(postEditCallback).toHaveBeenCalledTimes(4);
		expect(ui.onChange.mock.calls[1][0]).toBe("photo");
		expect(ui.onChange.mock.calls[1][1]).toBe(me);
	});
});

describe("ImageSelector — postEditCallback", () => {
	it("[ISSUE-3490-ITEM-3] a picked or dropped file the browser cannot decode goes to onError, and postEditCallback is not called", async () => {
		const onError = vi.fn();
		const postEditCallback = vi.fn((f: File) => Promise.resolve<Blob>(f));
		const ui = renderSel({ value: "", onError, postEditCallback });
		const heic = new File(["heic"], "IMG_0001.heic", { type: "image/heic" });
		const pdf = new File(["%PDF"], "contract.pdf", {
			type: "application/pdf",
		});
		const heicError = new ImageLoadError("image/heic");
		const pdfError = new ImageLoadError("application/pdf");
		assertImageDecodesMock
			.mockRejectedValueOnce(heicError)
			.mockRejectedValueOnce(pdfError);
		await ui.pick(heic);
		await ui.drop([pdf]);
		// by identity: toEqual takes any two Files for equal
		expect(assertImageDecodesMock).toHaveBeenCalledTimes(2);
		expect(assertImageDecodesMock.mock.calls[0][0]).toBe(heic);
		expect(assertImageDecodesMock.mock.calls[1][0]).toBe(pdf);
		const message =
			"The image could not be loaded. The format is not supported by your browser or the file is damaged";
		expect(onError).toHaveBeenCalledTimes(2);
		expect(onError.mock.calls[0][0]).toBe(heicError);
		expect(onError.mock.calls[0][1]).toBe(message);
		expect(onError.mock.calls[1][0]).toBe(pdfError);
		expect(onError.mock.calls[1][1]).toBe(message);
		expect(postEditCallback).not.toHaveBeenCalled();
		expect(processImageMock).not.toHaveBeenCalled();
		expect(ui.onChange).not.toHaveBeenCalled();
	});

	it("[ISSUE-3490-ITEM-3] a decodable image reaches postEditCallback as it was picked, and the edited image is processed", async () => {
		const me = png("me.png");
		const edited = new Blob(["edited"], { type: "image/png" });
		const downscale = { width: 20, height: 20, keepRatio: true };
		const postEditCallback = vi.fn<(f: File) => Promise<Blob>>(() =>
			Promise.resolve(edited),
		);
		processImageMock.mockImplementation((f: File) => Promise.resolve(f));
		const ui = renderSel({
			value: "",
			postEditCallback,
			convertImagesTo: "image/jpeg",
			downscale,
		});
		await ui.pick(me);
		// checked before the callback gets the image; by identity: toEqual takes any two
		// Files for equal
		expect(assertImageDecodesMock).toHaveBeenCalledTimes(1);
		expect(assertImageDecodesMock.mock.calls[0][0]).toBe(me);
		expect(postEditCallback).toHaveBeenCalledTimes(1);
		expect(postEditCallback.mock.calls[0][0]).toBe(me);
		expect(assertImageDecodesMock.mock.invocationCallOrder[0]).toBeLessThan(
			postEditCallback.mock.invocationCallOrder[0],
		);
		expect(processImageMock).toHaveBeenCalledTimes(1);
		const [processed, type, scale] = processImageMock.mock.calls[0] as [
			File,
			string,
			unknown,
		];
		expect(processed).toBeInstanceOf(File);
		expect(processed.name).toBe("me.png");
		expect(await processed.text()).toBe("edited");
		expect(type).toBe("image/jpeg");
		expect(scale).toBe(downscale);
		expect(ui.onChange).toHaveBeenCalledTimes(1);
		expect(ui.onChange.mock.calls[0][0]).toBe("photo");
		expect(ui.onChange.mock.calls[0][1]).toBe(processed);
	});
});

describe("ImageSelector — read-only and drag and drop", () => {
	it("[ISSUE-3490-ITEM-4] modern, read-only: no upload controls and no call to action", () => {
		renderSel({ variant: "modern", readOnly: true, capture: "user" });
		// only the picture's button, which opens the preview
		expect(screen.queryAllByRole("button")).toEqual([
			screen.getByRole("button", { name: PREVIEW("Photo") }),
		]);
		cleanup();
		renderSel({ variant: "modern", readOnly: true, value: "" });
		expect(screen.queryByText(CTA())).toBe(null);
	});

	it("[ISSUE-3490-ITEM-4] modern, read-only with a camera: neither the upload nor the camera button, and a click on the picture still opens the preview", async () => {
		canCapture.value = true;
		const ui = renderSel({ variant: "modern", capture: "user" });
		// the picture's button, upload and camera
		expect(screen.getAllByRole("button")).toHaveLength(3);
		ui.update({ readOnly: true });
		expect(screen.queryAllByRole("button")).toEqual([
			screen.getByRole("button", { name: PREVIEW("Photo") }),
		]);
		fireEvent.click(ui.container.querySelector("img")!);
		expect(await screen.findByRole("dialog")).toBeInTheDocument();
	});

	it("[ISSUE-3490-ITEM-4] modern, read-only: neither the picture nor the placeholder shows the drag and drop hint", () => {
		vi.useFakeTimers();
		try {
			for (const value of [PIXEL, ""]) {
				const ui = renderSel({
					variant: "modern",
					readOnly: true,
					value,
					placeholder: PIXEL,
				});
				fireEvent.mouseOver(ui.container.querySelector("img")!);
				act(() => {
					vi.advanceTimersByTime(1000);
				});
				expect(screen.queryByRole("tooltip"), value || "placeholder").toBe(
					null,
				);
				cleanup();
			}
		} finally {
			vi.useRealTimers();
		}
	});

	it("[ISSUE-3490-ITEM-4] modern, read-only and empty: says that there is no image, without the formats hint", () => {
		renderSel({ variant: "modern", readOnly: true, value: "" });
		expect(screen.getByText("No image present")).toBeInTheDocument();
		expect(screen.queryByText(t("standalone.file-upload.formats-modern"))).toBe(
			null,
		);
		cleanup();
		// a placeholder stands in for the picture, as in an editable field
		renderSel({
			variant: "modern",
			readOnly: true,
			value: "",
			placeholder: PIXEL,
		});
		expect(screen.queryByText("No image present")).toBe(null);
	});

	it("[ISSUE-3490-ITEM-4] every locale says that there is no image", () => {
		const i18nDir = path.resolve(__dirname, "../../src/assets/i18n");
		const missing = fs
			.readdirSync(i18nDir, { withFileTypes: true })
			.filter((entry) => entry.isDirectory())
			.map((entry) => entry.name)
			.filter((locale) => {
				const texts = (
					JSON.parse(
						fs.readFileSync(
							path.join(i18nDir, locale, "translation.json"),
							"utf8",
						),
					) as {
						standalone: { "file-upload": Record<string, unknown> };
					}
				).standalone["file-upload"];
				const text = texts["no-image"];
				return typeof text !== "string" || !text.trim();
			});
		expect(missing).toEqual([]);
	});
});

describe("ImageSelector — labels, form wiring, theme and classes", () => {
	it("[ISSUE-3490-ITEM-14] profile_picture: the button carries name and calls onBlur", () => {
		const onBlur = vi.fn();
		renderSel({ variant: "profile_picture", onBlur });
		const btn = screen.getByRole("button");
		expect(btn).toHaveAttribute("name", "photo");
		fireEvent.blur(btn);
		expect(onBlur).toHaveBeenCalledTimes(1);
	});

	it("[ISSUE-3490-ITEM-14] profile_picture: dirty puts the dot on the picture and (modified) in the button's name, and follows the prop", () => {
		canCapture.value = true;
		const classes = { ...ZONES, pfpDirtyMarker: "dirty-dot" };
		const ui = renderSel({ variant: "profile_picture", classes });
		const dot = () => ui.container.querySelector(".dirty-dot");
		expect(screen.getByRole("button")).toHaveAccessibleName("Upload");
		expect(dot()).toBe(null);
		ui.update({ dirty: true });
		const btn = screen.getByRole("button");
		expect(btn).toHaveAccessibleName("Upload (modified)");
		// the dot is inside the button, hidden, and brings no text of its own: the name says it
		expect(btn).toContainElement(dot() as HTMLElement | null);
		expect(dot()).toHaveAttribute("aria-hidden", "true");
		expect(btn).toHaveTextContent("");
		// with capture, the camera's name gets it too
		ui.update({ dirty: true, capture: "user" });
		expect(screen.getByRole("button")).toHaveAccessibleName(
			"Take photo (modified)",
		);
		// read-only and empty alike
		ui.update({ dirty: true, capture: "user", readOnly: true, value: "" });
		expect(screen.getByRole("button")).toHaveAccessibleName(
			"Take photo (modified)",
		);
		expect(dot()).not.toBe(null);
		ui.update({ dirty: false });
		expect(screen.getByRole("button")).toHaveAccessibleName("Upload");
		expect(dot()).toBe(null);
	});

	it("[ISSUE-3490-ITEM-14] profile_picture: the theme's pfpDirtyMarker styleOverrides reach the dot", () => {
		const ui = renderSel(
			{
				variant: "profile_picture",
				dirty: true,
				classes: { ...ZONES, pfpDirtyMarker: "dirty-dot" },
			},
			createTheme({
				components: {
					CcImageSelector: {
						styleOverrides: { pfpDirtyMarker: { top: "20%" } },
					},
				},
			}),
		);
		expect(ui.container.querySelector(".dirty-dot")).toHaveStyle({
			top: "20%",
		});
	});
});

describe("ImageSelector — error and warning", () => {
	it.each(["normal", "modern"] as const)(
		"[ISSUE-3462-ITEM-13] the %s variant draws its frame in the error or warning colour, with GroupBox's error and warning",
		(variant) => {
			const ui = renderSel({ variant });
			const frame = () => ui.container.querySelector("fieldset")!;
			expect(frame()).not.toHaveClass("Mui-error");
			expect(frame()).not.toHaveClass("CcGroupBox-warning");
			ui.update({ error: true });
			expect(frame()).toHaveClass("Mui-error");
			ui.update({ error: false, warning: true });
			expect(frame()).not.toHaveClass("Mui-error");
			expect(frame()).toHaveClass("CcGroupBox-warning");
		},
	);
});

describe("ImageSelector — the frame's class", () => {
	const themed = (components: ThemeOptions["components"] = {}) =>
		createTheme({
			components: {
				CcGroupBox: { defaultProps: { className: "t-frame" } },
				...components,
			},
		});

	it.each(["normal", "modern"] as const)(
		"[ISSUE-3462-ITEM-21] the %s variant's frame gets the className of CcGroupBox's defaultProps, as a GroupBox does: className replaces it",
		(variant) => {
			const ui = renderSel({ variant }, themed());
			const frame = () => ui.container.querySelector("fieldset")!;
			expect(frame()).toHaveClass("t-frame");
			ui.update({ className: "own-frame" });
			expect(frame()).toHaveClass("own-frame");
			expect(frame()).not.toHaveClass("t-frame");
			// the theme's class comes back once the own class goes
			ui.update({ className: undefined });
			expect(frame()).toHaveClass("t-frame");
		},
	);

	it("[ISSUE-3462-ITEM-21] takes the className of CcImageSelector's defaultProps as the frame's own, over CcGroupBox's", () => {
		const ui = renderSel(
			{},
			themed({ CcImageSelector: { defaultProps: { className: "t-image" } } }),
		);
		const frame = ui.container.querySelector("fieldset")!;
		expect(frame).toHaveClass("t-image");
		expect(frame).not.toHaveClass("t-frame");
	});
});
