import React from "react";
import fs from "node:fs";
import path from "node:path";
import {
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	vi,
	type Mock,
} from "vitest";
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { ThemeProvider, createTheme } from "@mui/material";
import FilePreview, {
	FileProps,
} from "../../src/standalone/FileUpload/Generic/File";
import {
	configureErrorReporting,
	ErrorReporterCallback,
	getErrorReportingConfig,
} from "../../src/framework/ErrorReporting";

const theme = createTheme();

afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
});

const renderFile = (p: Partial<FileProps>) =>
	render(
		<ThemeProvider theme={theme}>
			<FilePreview
				name={"notes.txt"}
				mimeType={"text/plain"}
				size={24}
				disabled={false}
				variant={"list"}
				{...p}
			/>
		</ThemeProvider>,
	);

describe("FilePreview — opening a file", () => {
	it("[ISSUE-3489-ITEM-1] never opens a javascript: link", async () => {
		const open = vi.spyOn(window, "open").mockImplementation(() => null);
		renderFile({ downloadLink: "javascript:alert(document.cookie)" });
		fireEvent.click(screen.getByText("notes.txt"));
		// openDownload is async: give it the chance to run
		await act(async () => {
			await new Promise((resolve) => setTimeout(resolve, 0));
		});
		expect(open.mock.calls.map((c) => String(c[0]))).not.toContainEqual(
			expect.stringMatching(/^\s*javascript:/i),
		);
	});

	// the scheme is read the way the browser reads it: case-insensitive, after leading
	// spaces and control characters, with tabs and newlines removed anywhere
	it.each([
		["JavaScript:alert(1)"],
		[" \u0001javascript:alert(1)"],
		["java\tscr\nipt:alert(1)"],
		["vbscript:msgbox(1)"],
		["file:///etc/passwd"],
		["http://exa mple.com/"],
	])(
		"[ISSUE-3489-ITEM-1] %j is no link: not openable, not opened, not handed to onClick",
		async (downloadLink) => {
			const open = vi.spyOn(window, "open").mockImplementation(() => null);
			const onClick = vi.fn();
			const clickNameAndIcon = async (container: HTMLElement) => {
				fireEvent.click(screen.getByText("notes.txt"));
				fireEvent.click(container.querySelector("svg")!);
				await act(async () => {
					await new Promise((resolve) => setTimeout(resolve, 0));
				});
			};
			let { container } = renderFile({ downloadLink });
			expect(screen.getByText("notes.txt")).not.toHaveClass("Mui-active");
			expect(container.querySelector(".Mui-active")).toBe(null);
			await clickNameAndIcon(container);
			expect(open).not.toHaveBeenCalled();
			cleanup();
			({ container } = renderFile({ downloadLink, onClick }));
			await clickNameAndIcon(container);
			expect(onClick).not.toHaveBeenCalled();
		},
	);

	it.each([
		["https://x/notes.txt"],
		["http://x/notes.txt"],
		["/api/files/notes.txt"],
	])(
		"[ISSUE-3489-ITEM-1] opens %j in a new tab without access to the app window",
		async (downloadLink) => {
			const open = vi.spyOn(window, "open").mockImplementation(() => null);
			renderFile({ downloadLink });
			expect(screen.getByText("notes.txt")).toHaveClass("Mui-active");
			fireEvent.click(screen.getByText("notes.txt"));
			await waitFor(() =>
				expect(open).toHaveBeenCalledWith(
					downloadLink,
					"_blank",
					"noopener,noreferrer",
				),
			);
		},
	);

	it("[ISSUE-3489-ITEM-1] opens a data link as an object URL without access to the app window", async () => {
		vi.spyOn(URL, "createObjectURL").mockImplementation(() => "blob:d");
		vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
		const open = vi.spyOn(window, "open").mockImplementation(() => null);
		renderFile({ downloadLink: "data:text/plain;base64,aGVsbG8=" });
		fireEvent.click(screen.getByText("notes.txt"));
		await waitFor(() =>
			expect(open).toHaveBeenCalledWith(
				"blob:d",
				"_blank",
				"noopener,noreferrer",
			),
		);
	});
});

describe("FilePreview — opening a data link", () => {
	let report: Mock<ErrorReporterCallback>;
	let reporting: ReturnType<typeof getErrorReportingConfig>;
	beforeEach(() => {
		reporting = { ...getErrorReportingConfig() };
		report = vi.fn();
		configureErrorReporting({ report, shouldReport: () => true });
	});
	afterEach(() => {
		configureErrorReporting(reporting);
	});

	/** Records the object URLs the file creates (all "blob:d") and revokes, and window.open */
	const spyOnOpen = () => {
		const created: Blob[] = [];
		vi.spyOn(URL, "createObjectURL").mockImplementation((blob) => {
			created.push(blob as Blob);
			return "blob:d";
		});
		const revoke = vi
			.spyOn(URL, "revokeObjectURL")
			.mockImplementation(() => {});
		const open = vi.spyOn(window, "open").mockImplementation(() => null);
		return { created, revoke, open };
	};

	it.each([
		["data:text/plain,hello%20world", "text/plain", "hello world"],
		[
			"data:text/plain;charset=utf-8,h%C3%A9llo%2C%20w%C3%B6rld",
			"text/plain;charset=utf-8",
			"h\u00e9llo, w\u00f6rld",
		],
		[
			"data:text/plain;charset=utf-8;base64,aMOpbGxv",
			"text/plain;charset=utf-8",
			"h\u00e9llo",
		],
	])(
		"[ISSUE-3489-ITEM-25] opens %j through an object URL of a %j Blob holding %j",
		async (downloadLink, type, text) => {
			const { created, revoke, open } = spyOnOpen();
			renderFile({ downloadLink });
			fireEvent.click(screen.getByText("notes.txt"));
			await waitFor(() =>
				expect(open).toHaveBeenCalledWith(
					"blob:d",
					"_blank",
					"noopener,noreferrer",
				),
			);
			expect(created).toHaveLength(1);
			expect(created[0].type).toBe(type);
			expect(await created[0].text()).toBe(text);
			expect(revoke).toHaveBeenCalledWith("blob:d");
			expect(report).not.toHaveBeenCalled();
		},
	);

	it("[ISSUE-3489-ITEM-25] opens a data link that cannot be decoded as it is, and reports it", async () => {
		const { created, open } = spyOnOpen();
		const downloadLink = "data:text/plain;base64,not base64!";
		renderFile({ downloadLink });
		fireEvent.click(screen.getByText("notes.txt"));
		await waitFor(() =>
			expect(open).toHaveBeenCalledWith(
				downloadLink,
				"_blank",
				"noopener,noreferrer",
			),
		);
		expect(created).toHaveLength(0);
		expect(report).toHaveBeenCalledTimes(1);
		expect(report).toHaveBeenCalledWith(
			expect.any(Error),
			expect.objectContaining({ source: "File.downloadLink" }),
		);
		cleanup();
		const onClick = vi.fn();
		renderFile({ downloadLink, onClick });
		fireEvent.click(screen.getByRole("button", { name: "notes.txt" }));
		await waitFor(() =>
			expect(onClick).toHaveBeenCalledWith("notes.txt", downloadLink),
		);
		expect(created).toHaveLength(0);
	});

	it("[ISSUE-3489-ITEM-25] revokes the object URL when onClick rejects, and reports the rejection", async () => {
		const { revoke, open } = spyOnOpen();
		const error = new Error("preview failed");
		const onClick = vi.fn(() => Promise.reject(error));
		renderFile({ downloadLink: "data:text/plain;base64,aGVsbG8=", onClick });
		fireEvent.click(screen.getByRole("button", { name: "notes.txt" }));
		await waitFor(() => expect(revoke).toHaveBeenCalledWith("blob:d"));
		expect(onClick).toHaveBeenCalledWith("notes.txt", "blob:d");
		expect(open).not.toHaveBeenCalled();
		await waitFor(() =>
			expect(report).toHaveBeenCalledWith(
				error,
				expect.objectContaining({ source: "File.onClick" }),
			),
		);
	});

	it("[ISSUE-3489-ITEM-25] reports the rejection of onClick for a link that is no data link", async () => {
		const error = new Error("preview failed");
		const onClick = vi.fn(() => Promise.reject(error));
		renderFile({ downloadLink: "https://x/notes.txt", onClick });
		fireEvent.click(screen.getByRole("button", { name: "notes.txt" }));
		await waitFor(() =>
			expect(report).toHaveBeenCalledWith(
				error,
				expect.objectContaining({ source: "File.onClick" }),
			),
		);
	});
});

describe("FilePreview — the control that opens a file", () => {
	/** The elements a keyboard user can reach, or that claim a control's role */
	const controls = (container: HTMLElement) =>
		container.querySelectorAll("a, button, [tabindex], [role]");

	it.each([["box"], ["list"], ["compact-list"]] as const)(
		"[ISSUE-3489-ITEM-3] %s: the name of a file with a link is the one link, opening it in a new tab once",
		async (variant) => {
			const open = vi.spyOn(window, "open").mockImplementation(() => null);
			const { container } = renderFile({
				variant,
				downloadLink: "https://x/notes.txt",
			});
			const link = screen.getByRole("link", { name: "notes.txt" });
			expect(link).toHaveTextContent("notes.txt");
			expect(link).toHaveAttribute("href", "https://x/notes.txt");
			expect(link).toHaveAttribute("target", "_blank");
			expect(link.getAttribute("rel")?.split(" ")).toEqual(
				expect.arrayContaining(["noopener", "noreferrer"]),
			);
			expect([...controls(container)]).toEqual([link]);
			// the file is opened by the click handler, not by the browser as well
			expect(fireEvent.click(link)).toBe(false);
			await waitFor(() => expect(open).toHaveBeenCalledTimes(1));
			expect(open).toHaveBeenCalledWith(
				"https://x/notes.txt",
				"_blank",
				"noopener,noreferrer",
			);
			// the icon still opens it by mouse
			fireEvent.click(container.querySelector("svg")!);
			await waitFor(() => expect(open).toHaveBeenCalledTimes(2));
		},
	);

	it("[ISSUE-3489-ITEM-3] links a Blob through its object URL", () => {
		vi.spyOn(URL, "createObjectURL").mockImplementation(() => "blob:notes");
		vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
		renderFile({ downloadLink: new Blob(["x"], { type: "text/plain" }) });
		expect(screen.getByRole("link", { name: "notes.txt" })).toHaveAttribute(
			"href",
			"blob:notes",
		);
	});

	it("[ISSUE-3489-ITEM-3] with onClick the name is a button that calls it instead of opening the link", async () => {
		const open = vi.spyOn(window, "open").mockImplementation(() => null);
		const onClick = vi.fn();
		const { container } = renderFile({
			variant: "compact-list",
			label: "TXT",
			downloadLink: "https://x/notes.txt",
			onClick,
		});
		const button = screen.getByRole("button", { name: "notes.txt" });
		expect(button).toHaveTextContent("TXT");
		expect(button).toHaveAttribute("type", "button");
		expect(screen.queryByRole("link")).toBe(null);
		expect([...controls(container)]).toEqual([button]);
		fireEvent.click(button);
		await waitFor(() =>
			expect(onClick).toHaveBeenCalledWith("notes.txt", "https://x/notes.txt"),
		);
		expect(onClick).toHaveBeenCalledTimes(1);
		expect(open).not.toHaveBeenCalled();
	});

	it("[ISSUE-3489-ITEM-3] icon-only: the icon is the link, named by the file name, and a click on it opens the file once", async () => {
		const open = vi.spyOn(window, "open").mockImplementation(() => null);
		const { container } = renderFile({
			variant: "icon-only",
			downloadLink: "https://x/notes.txt",
		});
		const link = screen.getByRole("link", { name: "notes.txt" });
		expect(link).toContainElement(container.querySelector("svg"));
		expect([...controls(container)]).toEqual([link]);
		fireEvent.click(container.querySelector("svg")!);
		await waitFor(() => expect(open).toHaveBeenCalledTimes(1));
		await act(async () => {
			await new Promise((resolve) => setTimeout(resolve, 0));
		});
		expect(open).toHaveBeenCalledTimes(1);
	});

	it.each([
		["no link", undefined],
		["a javascript: link", "javascript:alert(1)"],
	])(
		"[ISSUE-3489-ITEM-3] a file with %s has no control",
		(_what, downloadLink) => {
			for (const variant of [
				"box",
				"list",
				"compact-list",
				"icon-only",
			] as const) {
				const { container } = renderFile({ variant, downloadLink });
				expect(controls(container), variant).toHaveLength(0);
				cleanup();
			}
		},
	);
});

describe("FilePreview — remove and restore", () => {
	const VARIANTS = ["box", "list", "compact-list", "icon-only"] as const;

	it("[ISSUE-3489-ITEM-4] remove and restore are buttons named after the file, in every variant", () => {
		for (const variant of VARIANTS) {
			const onRemove = vi.fn();
			const onRestore = vi.fn();
			// a visible label (e.g. the file type) does not replace the file name
			const { rerender } = renderFile({
				variant,
				label: "TXT",
				onRemove,
				onRestore,
			});
			const remove = screen.getByRole("button", { name: "Remove notes.txt" });
			expect(remove.querySelector("svg"), variant).toHaveAttribute(
				"aria-hidden",
				"true",
			);
			expect(screen.queryByRole("img"), variant).toBe(null);
			fireEvent.click(remove);
			expect(onRemove, variant).toHaveBeenCalledTimes(1);

			rerender(
				<ThemeProvider theme={theme}>
					<FilePreview
						name={"notes.txt"}
						mimeType={"text/plain"}
						size={24}
						disabled
						changeState={"removed"}
						variant={variant}
						label={"TXT"}
						onRemove={onRemove}
						onRestore={onRestore}
					/>
				</ThemeProvider>,
			);
			expect(screen.queryByRole("button", { name: /remove/i }), variant).toBe(
				null,
			);
			const restore = screen.getByRole("button", { name: "Restore notes.txt" });
			expect(restore.querySelector("svg"), variant).toHaveAttribute(
				"aria-hidden",
				"true",
			);
			expect(screen.queryByRole("img"), variant).toBe(null);
			fireEvent.click(restore);
			expect(onRestore, variant).toHaveBeenCalledTimes(1);
			expect(onRemove, variant).toHaveBeenCalledTimes(1);
			cleanup();
		}
	});

	it("[ISSUE-3489-ITEM-4] there is no remove button without onRemove or while disabled", () => {
		renderFile({});
		expect(screen.queryByRole("button")).toBe(null);
		cleanup();
		renderFile({ onRemove: () => {}, disabled: true });
		expect(screen.queryByRole("button")).toBe(null);
	});

	it("[ISSUE-3489-ITEM-4] a remove that turns the button into a restore keeps keyboard focus on it, and back", () => {
		const file = (changeState?: "removed") => (
			<ThemeProvider theme={theme}>
				<FilePreview
					name={"notes.txt"}
					mimeType={"text/plain"}
					size={24}
					disabled={!!changeState}
					changeState={changeState}
					variant={"compact-list"}
					onRemove={() => {}}
					onRestore={() => {}}
				/>
			</ThemeProvider>
		);
		const { rerender } = render(file());
		screen.getByRole("button", { name: "Remove notes.txt" }).focus();
		rerender(file("removed"));
		expect(document.activeElement).toBe(
			screen.getByRole("button", { name: "Restore notes.txt" }),
		);
		rerender(file());
		expect(document.activeElement).toBe(
			screen.getByRole("button", { name: "Remove notes.txt" }),
		);
	});

	it("[ISSUE-3489-ITEM-4] every locale names the file in its remove and restore texts", () => {
		const i18nDir = path.resolve(__dirname, "../../src/assets/i18n");
		const missing = fs
			.readdirSync(i18nDir, { withFileTypes: true })
			.filter((entry) => entry.isDirectory())
			.flatMap((entry) => {
				const texts = (
					JSON.parse(
						fs.readFileSync(
							path.join(i18nDir, entry.name, "translation.json"),
							"utf8",
						),
					) as {
						standalone: { "file-upload": Record<string, unknown> };
					}
				).standalone["file-upload"];
				return ["remove-file", "restore-file"]
					.filter(
						(key) =>
							typeof texts[key] !== "string" ||
							!texts[key].includes("{{NAME}}"),
					)
					.map((key) => `${entry.name}: ${key}`);
			});
		expect(missing).toEqual([]);
	});
});
