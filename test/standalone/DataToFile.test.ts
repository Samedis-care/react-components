import { describe, it, expect } from "vitest";
import dataToFile from "../../src/utils/dataToFile";
import getDataUriMime from "../../src/utils/getDataUriMime";

describe("dataToFile", () => {
	it("converts a data URI to a Blob", () => {
		// "hello" in base64
		const result = dataToFile("data:text/plain;base64,aGVsbG8=");
		expect(result).toBeInstanceOf(Blob);
		expect(result.type).toBe("text/plain");
	});

	it("returns a File with the correct name when name param is present", () => {
		const result = dataToFile("data:text/plain;name=test.txt;base64,aGVsbG8=");
		expect(result).toBeInstanceOf(File);
		expect((result as File).name).toBe("test.txt");
		expect(result.type).toBe("text/plain");
	});

	it("decodes URI-encoded file names", () => {
		const result = dataToFile(
			"data:text/plain;name=my%20file%20(1).txt;base64,aGVsbG8=",
		);
		expect(result).toBeInstanceOf(File);
		expect((result as File).name).toBe("my file (1).txt");
	});

	it("returns a Blob (not File) when no name param is present", () => {
		const result = dataToFile("data:text/plain;base64,aGVsbG8=");
		expect(result).toBeInstanceOf(Blob);
		expect(result).not.toBeInstanceOf(File);
	});

	it("handles empty data URI", () => {
		const result = dataToFile("data:");
		expect(result).toBeInstanceOf(Blob);
		expect(result.size).toBe(0);
	});

	it("preserves binary content", async () => {
		// [0, 1, 2, 255] => "AAEC/w=="
		const result = dataToFile("data:application/octet-stream;base64,AAEC/w==");
		const buffer = await result.arrayBuffer();
		expect(new Uint8Array(buffer)).toEqual(new Uint8Array([0, 1, 2, 255]));
	});

	it("round-trips with fileToData including name", async () => {
		const original = new File(["hello world"], "report.pdf", {
			type: "application/pdf",
		});
		// simulate what fileToData produces with includeName=true
		const { default: fileToData } = await import("../../src/utils/fileToData");
		const dataUri = await fileToData(original, true);
		const restored = dataToFile(dataUri);
		expect(restored).toBeInstanceOf(File);
		expect((restored as File).name).toBe("report.pdf");
		expect(restored.type).toBe("application/pdf");
		const text = await restored.text();
		expect(text).toBe("hello world");
	});

	// RFC 2397: the data is percent-encoded text unless the header ends in ;base64, and the
	// mime type defaults to text/plain
	it.each([
		["data:text/plain,hello%20world", "text/plain", "hello world"],
		["data:text/plain,a,b", "text/plain", "a,b"],
		[
			"data:text/plain;charset=utf-8,h%C3%A9llo%20w%C3%B6rld",
			"text/plain;charset=utf-8",
			"h\u00e9llo w\u00f6rld",
		],
		["data:,hi", "text/plain", "hi"],
		["data:;base64,aGk=", "text/plain", "hi"],
		[
			"data:text/plain;charset=UTF-8;base64,aMOpbGxv",
			"text/plain;charset=utf-8",
			"h\u00e9llo",
		],
		["data:text/plain;BASE64,aGk%3D", "text/plain", "hi"],
	])(
		"[ISSUE-3489-ITEM-25] reads %j as %j holding %j",
		async (data, type, text) => {
			const result = dataToFile(data);
			expect(result.type).toBe(type);
			expect(await result.text()).toBe(text);
		},
	);

	it("[ISSUE-3489-ITEM-25] percent-decodes into bytes, keeping a % that starts no escape", async () => {
		const result = dataToFile("data:application/octet-stream,%00%01%ff%zz%");
		expect(new Uint8Array(await result.arrayBuffer())).toEqual(
			new Uint8Array([0, 1, 255, 0x25, 0x7a, 0x7a, 0x25]),
		);
	});

	it("[ISSUE-3489-ITEM-25] throws for a data URI that cannot be decoded", () => {
		expect(() => dataToFile("data:text/plain;base64,not base64!")).toThrow();
		expect(() => dataToFile("data:text/plain")).toThrow();
	});
});

describe("getDataUriMime", () => {
	it.each([
		["data:text/plain,hi", "text/plain"],
		["data:text/plain;charset=utf-8,hi", "text/plain"],
		["data:image/svg+xml;base64,PHN2Zy8+", "image/svg+xml"],
		["data:,hi", null],
		["data:;base64,aGk=", null],
		["data:", null],
	])("[ISSUE-3489-ITEM-25] reads the mime type of %j as %j", (data, mime) => {
		expect(getDataUriMime(data)).toBe(mime);
	});
});
