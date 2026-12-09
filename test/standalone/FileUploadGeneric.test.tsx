import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import React from "react";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import userEventLib from "@testing-library/user-event";
import { createTheme, ThemeOptions, ThemeProvider } from "@mui/material";
import { Framework } from "../../src/framework";
import FileUpload, {
	FileData,
	FileMeta,
	FileUploadDispatch,
	FileUploadProps,
	FileUploadRendererProps,
} from "../../src/standalone/FileUpload/Generic";

// jsdom does not implement matchMedia, which the Framework's ThemeProvider needs.
beforeAll(() => {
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

afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
	vi.useRealTimers();
});

const SERVER: FileData<FileMeta> = {
	file: { name: "report.pdf", type: "application/pdf", downloadLink: "#r" },
};
const pick = (name: string, type = "text/plain") =>
	new File(["content"], name, { type });

const renderUpload = (props?: Partial<FileUploadProps>) => {
	const ref = React.createRef<FileUploadDispatch>();
	const onChange = vi.fn<(files: FileData[]) => void>();
	const handleError = vi.fn();
	const el = (p?: Partial<FileUploadProps>) => (
		<Framework>
			<FileUpload
				ref={ref}
				previewSize={24}
				handleError={handleError}
				onChange={onChange}
				{...props}
				{...p}
			/>
		</Framework>
	);
	const utils = render(el());
	const c = utils.container;
	return {
		...utils,
		ref,
		onChange,
		handleError,
		rerenderWith: (p: Partial<FileUploadProps>) => utils.rerender(el(p)),
		/** The value the control last handed out */
		value: () => onChange.mock.lastCall?.[0] ?? [],
		/** The names of the files that stay after a save (no delete flag) */
		kept: () =>
			(onChange.mock.lastCall?.[0] ?? [])
				.filter((f) => !f.delete)
				.map((f) => f.file.name),
		input: () => c.querySelector<HTMLInputElement>('input[type="file"]'),
		dropzone: () => c.querySelector<HTMLElement>(".components-care-dropzone")!,
		/** [name, data-cc-change] of every listed file, in list order */
		labels: () =>
			Array.from(
				c.querySelectorAll<HTMLElement>(
					'[class*="CcFile-label"], [class*="CcFile-listLabel"]',
				),
			).map((l) => [l.textContent, l.getAttribute("data-cc-change")]),
		icons: (id: string) => c.querySelectorAll(`[data-testid="${id}"]`),
		addFile: async (f: File) => {
			await act(async () => {
				await ref.current!.addFile(f);
			});
		},
		drop: async (files: File[]) => {
			await act(async () => {
				fireEvent.drop(c.querySelector(".components-care-dropzone")!, {
					dataTransfer: { files },
				});
				await Promise.resolve();
			});
		},
		change: async (files: File[]) => {
			await act(async () => {
				fireEvent.change(c.querySelector('input[type="file"]')!, {
					target: { files },
				});
				await Promise.resolve();
			});
		},
	};
};

/** Records accept and capture of the file input whenever the picker would open */
const spyInputClick = () => {
	const seen: { accept: string; capture: string | null }[] = [];
	vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(function (
		this: HTMLInputElement,
	) {
		seen.push({ accept: this.accept, capture: this.getAttribute("capture") });
	});
	return seen;
};

describe("FileUpload — picking through the input", () => {
	it("[ISSUE-3489-ITEM-5] clears the input after a pick, so the same file can be picked again", async () => {
		const user = userEventLib.setup({ applyAccept: false });
		const ui = renderUpload();
		await act(async () => {
			await user.upload(ui.input()!, pick("a.txt"));
		});
		expect(ui.value().map((f) => f.file.name)).toEqual(["a.txt"]);
		// browsers fire no change event for a selection equal to the input's current value
		expect(ui.input()!.value).toBe("");
	});
});

describe("FileUpload — picking the same file again", () => {
	it("[ISSUE-3489-ITEM-5] a refused pick is cleared too, so it can be tried again", async () => {
		const user = userEventLib.setup({ applyAccept: false });
		const ui = renderUpload({ accept: ".pdf" });
		await act(async () => {
			await user.upload(ui.input()!, pick("a.txt"));
		});
		expect(ui.handleError).toHaveBeenCalledWith(
			"files.type.invalid",
			expect.any(String),
		);
		expect(ui.input()!.value).toBe("");
	});

	it("[ISSUE-3489-ITEM-5] every file of a pick is listed, although clearing the input empties its file list", async () => {
		const ui = renderUpload();
		const input = ui.input()!;
		// a FileList that clearing the input empties in place, as some browsers do
		const selection = [pick("a.txt"), pick("b.txt")];
		Object.defineProperty(input, "files", {
			configurable: true,
			get: () => selection,
		});
		Object.defineProperty(input, "value", {
			configurable: true,
			get: () => (selection.length ? "C:\\fakepath\\a.txt" : ""),
			set: (v: string) => {
				if (v === "") selection.length = 0;
			},
		});
		await act(async () => {
			fireEvent.change(input);
			await Promise.resolve();
		});
		expect(ui.value().map((f) => f.file.name)).toEqual(["a.txt", "b.txt"]);
		expect(input.value).toBe("");
	});
});

describe("FileUpload — maxFiles", () => {
	it("[ISSUE-3489-ITEM-6] two files added at the same time cannot both take the last slot", async () => {
		const ui = renderUpload({ maxFiles: 1 });
		await act(async () => {
			await Promise.all([
				ui.ref.current!.addFile(pick("a.txt")),
				ui.ref.current!.addFile(pick("b.txt")),
			]);
		});
		expect(ui.kept()).toHaveLength(1);
		expect(ui.handleError).toHaveBeenCalledWith(
			"files.selector.too-many",
			expect.any(String),
		);
	});

	it("[ISSUE-3489-ITEM-6] a handle kept across calls checks the limit against the current list", async () => {
		const ui = renderUpload({ maxFiles: 1 });
		const dispatch = ui.ref.current!;
		await act(async () => {
			await dispatch.addFile(pick("a.txt"));
		});
		await act(async () => {
			await dispatch.addFile(pick("b.txt"));
		});
		expect(ui.kept()).toEqual(["a.txt"]);
		expect(ui.handleError).toHaveBeenCalledWith(
			"files.selector.too-many",
			expect.any(String),
		);
	});

	it("[ISSUE-3489-ITEM-6] a kept handle's openUploadDialog sees the slot its addFile took", async () => {
		const seen = spyInputClick();
		const ui = renderUpload({ maxFiles: 1 });
		const dispatch = ui.ref.current!;
		await act(async () => {
			await dispatch.addFile(pick("a.txt"));
		});
		act(() => dispatch.openUploadDialog());
		expect(ui.handleError).toHaveBeenCalledWith(
			"files.selector.limit-reached",
			"Maximum amount of allowed files reached",
		);
		expect(seen).toEqual([]);
	});

	it("[ISSUE-3489-ITEM-7] restoring a removed file does not exceed maxFiles", async () => {
		const ui = renderUpload({ defaultFiles: [SERVER], maxFiles: 1 });
		fireEvent.click(ui.icons("CancelOutlinedIcon")[0]);
		await ui.addFile(pick("b.txt"));
		const restore = ui.icons("RestoreFromTrashIcon")[0];
		if (restore) fireEvent.click(restore);
		expect(ui.kept()).toHaveLength(1);
	});

	it("[ISSUE-3489-ITEM-7] restoring a file a pick replaced does not list the name twice", async () => {
		const ui = renderUpload({ defaultFiles: [SERVER] });
		await ui.addFile(pick("report.pdf", "application/pdf"));
		const restore = ui.icons("RestoreFromTrashIcon")[0];
		if (restore) fireEvent.click(restore);
		expect(ui.kept()).toEqual(["report.pdf"]);
	});
});

describe("FileUpload — restore", () => {
	const restore = (ui: ReturnType<typeof renderUpload>) =>
		fireEvent.click(ui.icons("RestoreFromTrashIcon")[0]);

	it("[ISSUE-3489-ITEM-7] a restore over maxFiles is refused as the Upload button is, and the file stays removed", async () => {
		const ui = renderUpload({ defaultFiles: [SERVER], maxFiles: 1 });
		fireEvent.click(ui.icons("CancelOutlinedIcon")[0]);
		await ui.addFile(pick("b.txt"));
		const changes = ui.onChange.mock.calls.length;

		restore(ui);

		expect(ui.handleError).toHaveBeenCalledWith(
			"files.selector.limit-reached",
			"Maximum amount of allowed files reached",
		);
		expect(ui.onChange).toHaveBeenCalledTimes(changes);
		expect(ui.labels()).toEqual([
			["report.pdf", "removed"],
			["b.txt", "added"],
		]);
	});

	it("[ISSUE-3489-ITEM-7] restoring a file a pick replaced takes the pick out of the list again", async () => {
		const ui = renderUpload({ defaultFiles: [SERVER] });
		await ui.addFile(pick("report.pdf", "application/pdf"));
		expect(ui.labels()).toEqual([
			["report.pdf", "removed"],
			["report.pdf", "added"],
		]);

		restore(ui);

		expect(ui.labels()).toEqual([["report.pdf", null]]);
		expect(ui.value()).toEqual([
			expect.objectContaining({ file: SERVER.file, delete: false }),
		]);
		expect(ui.handleError).not.toHaveBeenCalled();
	});

	it("[ISSUE-3489-ITEM-7] at maxFiles, restoring a file in place of the pick of its name is allowed", async () => {
		const ui = renderUpload({ defaultFiles: [SERVER], maxFiles: 1 });
		fireEvent.click(ui.icons("CancelOutlinedIcon")[0]);
		await ui.addFile(pick("report.pdf", "application/pdf"));

		restore(ui);

		expect(ui.handleError).not.toHaveBeenCalled();
		expect(ui.value()).toEqual([
			expect.objectContaining({ file: SERVER.file, delete: false }),
		]);
	});

	it("[ISSUE-3489-ITEM-7] a custom variant's restoreFile on a file that is not removed leaves it kept", () => {
		const seen: FileUploadRendererProps[] = [];
		const Variant = (props: FileUploadRendererProps) => {
			seen.push(props);
			return null;
		};
		const ui = renderUpload({ defaultFiles: [SERVER], variant: Variant });

		act(() => seen.at(-1)!.restoreFile(seen.at(-1)!.files[0]));

		expect(ui.kept()).toEqual(["report.pdf"]);
	});

	it("[ISSUE-3489-ITEM-7] with allowDuplicates, a restore keeps the file of the same name", async () => {
		const ui = renderUpload({ defaultFiles: [SERVER], allowDuplicates: true });
		fireEvent.click(ui.icons("CancelOutlinedIcon")[0]);
		await ui.addFile(pick("report.pdf", "application/pdf"));

		restore(ui);

		expect(ui.kept()).toEqual(["report.pdf", "report.pdf"]);
	});

	it("[ISSUE-3489-ITEM-7] a restore over maxTotalFileSize is refused as a pick is", async () => {
		const stored: FileData<FileMeta> = {
			file: { ...SERVER.file, size: 10 },
		};
		const ui = renderUpload({ defaultFiles: [stored], maxTotalFileSize: 10 });
		fireEvent.click(ui.icons("CancelOutlinedIcon")[0]);
		// 7 bytes, which fit only while the stored file is removed
		await ui.addFile(pick("b.txt"));

		restore(ui);

		expect(ui.handleError).toHaveBeenCalledWith(
			"files.selector.too-large",
			expect.stringContaining("10"),
		);
		expect(ui.kept()).toEqual(["b.txt"]);
	});

	it("[ISSUE-3489-ITEM-7] an onRestoreFile owner is told the pick left before it restores, and not at all when the restore is refused", async () => {
		const onRestoreFile = vi.fn();
		const ui = renderUpload({ defaultFiles: [SERVER], onRestoreFile });
		await ui.addFile(pick("report.pdf", "application/pdf"));

		restore(ui);

		expect(onRestoreFile).toHaveBeenCalledTimes(1);
		expect(onRestoreFile.mock.lastCall?.[0]).toMatchObject({
			file: SERVER.file,
			delete: true,
		});
		// the pick is gone, the stored file is left for the owner to restore
		expect(ui.value()).toEqual([
			expect.objectContaining({ file: SERVER.file, delete: true }),
		]);
		expect(ui.onChange.mock.invocationCallOrder.at(-1)).toBeLessThan(
			onRestoreFile.mock.invocationCallOrder[0],
		);
		cleanup();

		const limited = renderUpload({
			defaultFiles: [SERVER],
			maxFiles: 1,
			onRestoreFile,
		});
		fireEvent.click(limited.icons("CancelOutlinedIcon")[0]);
		await limited.addFile(pick("b.txt"));
		restore(limited);
		expect(onRestoreFile).toHaveBeenCalledTimes(1);
		expect(limited.handleError).toHaveBeenCalledWith(
			"files.selector.limit-reached",
			expect.any(String),
		);
	});
});

describe("FileUpload — error and warning", () => {
	it.each(["classic", "modern"] as const)(
		"[ISSUE-3462-ITEM-13] the %s variant draws its frame in the error or warning colour, with GroupBox's error and warning",
		(variant) => {
			const ui = renderUpload({ label: "Files", variant });
			const frame = () => ui.container.querySelector("fieldset")!;
			expect(frame()).not.toHaveClass("Mui-error");
			expect(frame()).not.toHaveClass("CcGroupBox-warning");
			ui.rerenderWith({ error: true });
			expect(frame()).toHaveClass("Mui-error");
			ui.rerenderWith({ error: false, warning: true });
			expect(frame()).not.toHaveClass("Mui-error");
			expect(frame()).toHaveClass("CcGroupBox-warning");
		},
	);

	it("[ISSUE-3462-ITEM-13] a custom variant gets error and warning", () => {
		const seen: FileUploadRendererProps[] = [];
		const Variant = (props: FileUploadRendererProps) => {
			seen.push(props);
			return null;
		};
		renderUpload({ variant: Variant, error: true, warning: true });
		expect(seen.at(-1)).toMatchObject({
			error: true,
			warning: true,
		});
	});
});

describe("FileUpload — the frame's class", () => {
	/** Renders the control in a theme whose GroupBoxes get the class t-frame */
	const renderThemed = (
		props: Partial<FileUploadProps>,
		components: ThemeOptions["components"] = {},
	) => {
		const themed = createTheme({
			components: {
				CcGroupBox: { defaultProps: { className: "t-frame" } },
				...components,
			},
		});
		const el = (p?: Partial<FileUploadProps>) => (
			<Framework>
				<ThemeProvider theme={themed}>
					<FileUpload
						label={"Files"}
						previewSize={24}
						handleError={() => {}}
						{...props}
						{...p}
					/>
				</ThemeProvider>
			</Framework>
		);
		const utils = render(el());
		return {
			frame: () => utils.container.querySelector("fieldset")!,
			rerenderWith: (p: Partial<FileUploadProps>) => utils.rerender(el(p)),
		};
	};

	it.each(["classic", "modern"] as const)(
		"[ISSUE-3462-ITEM-21] the %s variant's frame gets the className of CcGroupBox's defaultProps, as a GroupBox does: classes.root adds to it, className and slotProps.root.className replace it",
		(variant) => {
			const ui = renderThemed({ variant });
			expect(ui.frame()).toHaveClass("t-frame");
			ui.rerenderWith({ classes: { root: "own-root" } });
			expect(ui.frame()).toHaveClass("t-frame", "own-root");
			ui.rerenderWith({ className: "own-frame" });
			expect(ui.frame()).toHaveClass("own-frame");
			expect(ui.frame()).not.toHaveClass("t-frame");
			ui.rerenderWith({ slotProps: { root: { className: "own-slot" } } });
			expect(ui.frame()).toHaveClass("own-slot");
			expect(ui.frame()).not.toHaveClass("t-frame");
			// the theme's class comes back once the own class goes
			ui.rerenderWith({});
			expect(ui.frame()).toHaveClass("t-frame");
		},
	);

	it("[ISSUE-3462-ITEM-21] takes the className of CcFileUpload's defaultProps as the frame's own, over CcGroupBox's", () => {
		const ui = renderThemed(
			{},
			{ CcFileUpload: { defaultProps: { className: "t-upload" } } },
		);
		expect(ui.frame()).toHaveClass("t-upload");
		expect(ui.frame()).not.toHaveClass("t-frame");
	});
});
