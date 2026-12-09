/**
 * Step 1 of the import wizard ("Upload data", useImportStep1FileUploadProps and
 * Step1LoadData): what the upload accepts, how a picked .xlsx becomes `state.data` (the rows
 * every conversion script reads), and the feedback on refused or unreadable files.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
	act,
	fireEvent,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import XLSX from "xlsx";
import { useImportStep1FileUploadProps } from "../../../src/backend-components/CRUD/Import/Step1LoadData";
import type { FileData } from "../../../src/standalone/FileUpload/Generic";
import { LOAD, setupCrudTests } from "./crudFixture";
import {
	importModel,
	initState,
	PEOPLE,
	renderStep,
	xlsxFile,
} from "./importFixture";

setupCrudTests();

type RejectionListener = (reason: unknown) => void;

/**
 * Node's process, as far as these tests use it (the unit project has no Node types)
 */
const nodeProcess = (
	globalThis as unknown as {
		process: {
			listeners(event: "unhandledRejection"): RejectionListener[];
			removeAllListeners(event: "unhandledRejection"): void;
			on(event: "unhandledRejection", listener: RejectionListener): void;
			removeListener(
				event: "unhandledRejection",
				listener: RejectionListener,
			): void;
		};
	}
).process;

const mountStep1 = () =>
	renderStep(useImportStep1FileUploadProps, importModel(), initState([]));

const picked = (file: File): FileData[] => [{ file, canBeUploaded: true }];

/** Parses the sheets through step 1 and resolves with state.data */
const parse = async (sheets: Parameters<typeof xlsxFile>[0]) => {
	const { result } = mountStep1();
	act(() => result.current.result.onChange!(picked(xlsxFile(sheets))));
	await waitFor(() => expect(result.current.state.files).toHaveLength(1), LOAD);
	return result.current.state.data;
};

/**
 * Holds every FileReader read until the test ends it, by file name, so a test decides in
 * which order the reads of two files finish
 * @returns finish(name) ends the read of that file with its content, fail(name) with a read
 *          error; each resolves once step 1 has handled the outcome
 */
const holdReads = () => {
	class HeldFileReader extends EventTarget {
		result: ArrayBuffer | null = null;
		error: DOMException | null = null;
		readAsArrayBuffer(file: File) {
			held.set(file.name, { file, reader: this });
		}
	}
	const held = new Map<string, { file: File; reader: HeldFileReader }>();
	vi.stubGlobal("FileReader", HeldFileReader);
	const end = (
		name: string,
		outcome: (read: { file: File; reader: HeldFileReader }) => Promise<void>,
	) =>
		act(async () => {
			const read = held.get(name);
			if (!read) throw new Error(`${name} is not being read`);
			await outcome(read);
			// step 1 handles the outcome in promise callbacks only: a timer runs after them
			await new Promise((resolve) => setTimeout(resolve, 0));
		});
	return {
		finish: (name: string) =>
			end(name, async ({ file, reader }) => {
				reader.result = await file.arrayBuffer();
				reader.dispatchEvent(new Event("load"));
			}),
		fail: (name: string) =>
			end(name, ({ reader }) => {
				reader.error = new DOMException("Unreadable", "NotReadableError");
				reader.dispatchEvent(new Event("error"));
				return Promise.resolve();
			}),
	};
};

const fileNames = (files: FileData[] | undefined) =>
	files?.map((file) => file.file.name);

describe("Step 1: the rows a conversion reads", () => {
	it("[ISSUE-3508-ITEM-10] reads the workbook's first worksheet also when a later one has a name like a year", async () => {
		const data = await parse([
			["Import", [["first_name"], ["Alice"]]],
			["2024", [["year"], [2024]]],
		]);
		expect(data).toEqual([{ first_name: "Alice" }]);
	});

	it("[ISSUE-3508-ITEM-11] a file removed while it is still being read does not come back", async () => {
		const read = vi.spyOn(XLSX, "read");
		const { result } = mountStep1();
		act(() => {
			result.current.result.onChange!(picked(xlsxFile([["Data", PEOPLE]])));
			result.current.result.onChange!([]);
		});
		await waitFor(() => expect(read).toHaveReturned(), LOAD);
		// let the read's state update land
		await act(async () => {
			await new Promise((resolve) => setTimeout(resolve, 50));
		});
		expect(result.current.state.files).toEqual([]);
		expect(result.current.state.data).toEqual([]);
	});
});

describe("Step 1: a file replaced or removed while it is read", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	const WRONG = xlsxFile([["Data", PEOPLE]], "wrong.xlsx");
	const RIGHT = xlsxFile([["Data", [["n"], ["Carol"]]]], "right.xlsx");

	/** Picks wrong.xlsx, then replaces it with right.xlsx before either is read */
	const replaceWhileRead = () => {
		const reads = holdReads();
		const { result } = mountStep1();
		act(() => result.current.result.onChange!(picked(WRONG)));
		// the upload passes a new pick after the listed file
		act(() =>
			result.current.result.onChange!([
				...result.current.result.files!,
				...picked(RIGHT),
			]),
		);
		return { reads, result };
	};

	it("[ISSUE-3508-ITEM-11] keeps the new file and its rows when the read of the replaced file finishes last", async () => {
		const { reads, result } = replaceWhileRead();
		await reads.finish("right.xlsx");
		expect(fileNames(result.current.state.files)).toEqual(["right.xlsx"]);
		expect(result.current.state.data).toEqual([{ n: "Carol" }]);

		await reads.finish("wrong.xlsx");
		expect(fileNames(result.current.state.files)).toEqual(["right.xlsx"]);
		expect(result.current.state.data).toEqual([{ n: "Carol" }]);
		expect(fileNames(result.current.result.files)).toEqual(["right.xlsx"]);
	});

	it("[ISSUE-3508-ITEM-11] lists the new file while it is read when the read of the replaced file finishes first", async () => {
		const { reads, result } = replaceWhileRead();
		await reads.finish("wrong.xlsx");
		expect(fileNames(result.current.result.files)).toEqual(["right.xlsx"]);
		// Next waits for the new file's rows
		expect(result.current.state.files).toEqual([]);
		expect(result.current.state.data).toEqual([]);

		await reads.finish("right.xlsx");
		expect(fileNames(result.current.state.files)).toEqual(["right.xlsx"]);
		expect(result.current.state.data).toEqual([{ n: "Carol" }]);
	});

	it("[ISSUE-3508-ITEM-11] says nothing about a removed file that turns out unreadable", async () => {
		const reads = holdReads();
		const { result } = mountStep1();
		act(() => result.current.result.onChange!(picked(WRONG)));
		act(() => result.current.result.onChange!([]));
		await reads.fail("wrong.xlsx");
		expect(screen.queryByRole("dialog")).toBeNull();
		expect(result.current.result.files).toEqual([]);
		expect(result.current.state.files).toEqual([]);
	});
});

describe("Step 1: unreadable files", () => {
	it("[ISSUE-3508-ITEM-9] tells the user when the picked file cannot be read", async () => {
		// the failed read is an unhandled rejection today: collect it here instead of
		// letting it fail the whole run, and assert that there is none
		const saved = nodeProcess.listeners("unhandledRejection");
		nodeProcess.removeAllListeners("unhandledRejection");
		const rejections: unknown[] = [];
		const collect = (reason: unknown) => rejections.push(reason);
		nodeProcess.on("unhandledRejection", collect);
		try {
			const { result } = mountStep1();
			// a zip header followed by garbage: SheetJS cannot open it
			const broken = new File(
				[
					new Uint8Array([
						0x50, 0x4b, 0x03, 0x04, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
					]),
				],
				"broken.xlsx",
			);
			act(() => result.current.result.onChange!(picked(broken)));
			// a dialog like the refused-file one, or an inline alert
			await waitFor(() =>
				expect(
					document.querySelector("[role=dialog], [role=alert]"),
				).not.toBeNull(),
			);
			expect(rejections).toEqual([]);
			expect(result.current.state.files).toEqual([]);
		} finally {
			nodeProcess.removeListener("unhandledRejection", collect);
			saved.forEach((listener) =>
				nodeProcess.on("unhandledRejection", listener),
			);
		}
	});

	it("[ISSUE-3508-ITEM-9] names the file it cannot read in a dialog like the refused-file one, and drops the rows of the file before", async () => {
		const { result } = mountStep1();
		act(() =>
			result.current.result.onChange!(picked(xlsxFile([["Data", PEOPLE]]))),
		);
		await waitFor(
			() => expect(result.current.state.data).toHaveLength(2),
			LOAD,
		);

		// SheetJS refuses an encrypted workbook with this error
		vi.spyOn(XLSX, "read").mockImplementation(() => {
			throw new Error("File is password-protected");
		});
		act(() =>
			result.current.result.onChange!(
				picked(xlsxFile([["Data", PEOPLE]], "locked.xlsx")),
			),
		);
		const dialog = await screen.findByRole("dialog", undefined, LOAD);
		expect(dialog).toHaveAccessibleName("Invalid file selected");
		expect(dialog).toHaveTextContent(
			"locked.xlsx cannot be read. Save it as an Excel workbook (.xlsx) without a password and pick it again.",
		);
		expect(result.current.state.files).toEqual([]);
		expect(result.current.state.data).toEqual([]);

		fireEvent.click(within(dialog).getByRole("button", { name: "OK" }));
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
	});
});
