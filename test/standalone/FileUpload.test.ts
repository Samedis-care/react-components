import { describe, it, expect } from "vitest";
import {
	getFileType,
	getFileIcon,
	getFileIconOrDefault,
	getFileTypeIcon,
	ExcelFileExtensions,
	ExcelMimeType,
	WordFileExtensions,
	WordMimeType,
	PowerPointFileExtensions,
	PowerPointMimeType,
	ArchiveFileExtensions,
	ArchiveMimeType,
	AudioFileExtensions,
	ImageFileExtensions,
	CodeFileExtensions,
	CsvFileExtensions,
	TextFileExtensions,
	VideoFileExtensions,
	PdfFileExtensions,
	CsvMimeType,
	TextFileMimeType,
	CodeMimeType,
	PdfMimeType,
} from "../../src/standalone/FileUpload/Generic/File";
import * as FileIcons from "../../src/standalone/FileUpload/FileIcons";

// ---------------------------------------------------------------------------
// getFileType — MIME type detection
// ---------------------------------------------------------------------------

describe("getFileType — MIME detection", () => {
	it("identifies PDF via MIME", () => {
		expect(getFileType(null, "application/pdf")).toBe("pdf");
	});

	it("identifies image via MIME prefix", () => {
		expect(getFileType(null, "image/jpeg")).toBe("image");
		expect(getFileType(null, "image/png")).toBe("image");
		expect(getFileType(null, "image/gif")).toBe("image");
	});

	it("identifies audio via MIME prefix", () => {
		expect(getFileType(null, "audio/mp3")).toBe("audio");
		expect(getFileType(null, "audio/wav")).toBe("audio");
	});

	it("identifies video via MIME prefix", () => {
		expect(getFileType(null, "video/mp4")).toBe("video");
		expect(getFileType(null, "video/webm")).toBe("video");
	});

	it("identifies text/plain as text", () => {
		for (const mime of TextFileMimeType) {
			expect(getFileType(null, mime)).toBe("text");
		}
	});

	it("identifies text/csv as csv", () => {
		for (const mime of CsvMimeType) {
			expect(getFileType(null, mime)).toBe("csv");
		}
	});

	it("identifies all Excel MIME types", () => {
		for (const mime of ExcelMimeType) {
			expect(getFileType(null, mime)).toBe("excel");
		}
	});

	it("identifies all Word MIME types", () => {
		for (const mime of WordMimeType) {
			expect(getFileType(null, mime)).toBe("word");
		}
	});

	it("identifies all PowerPoint MIME types", () => {
		for (const mime of PowerPointMimeType) {
			expect(getFileType(null, mime)).toBe("power-point");
		}
	});

	it("identifies all Archive MIME types", () => {
		for (const mime of ArchiveMimeType) {
			expect(getFileType(null, mime)).toBe("archive");
		}
	});

	it("returns null for an unknown MIME type with no file name", () => {
		expect(getFileType(null, "application/octet-stream")).toBeNull();
	});

	it("returns null when both arguments are null", () => {
		expect(getFileType(null, null)).toBeNull();
	});
});

// ---------------------------------------------------------------------------
// getFileType — extension detection (fallback when MIME not recognised)
// ---------------------------------------------------------------------------

describe("getFileType — extension fallback", () => {
	it("identifies PDF by extension", () => {
		for (const ext of PdfFileExtensions) {
			expect(getFileType(`file.${ext}`, "")).toBe("pdf");
		}
	});

	it("identifies image by extension", () => {
		for (const ext of ImageFileExtensions) {
			expect(getFileType(`file.${ext}`, "")).toBe("image");
		}
	});

	it("identifies audio by extension", () => {
		for (const ext of AudioFileExtensions) {
			expect(getFileType(`file.${ext}`, "")).toBe("audio");
		}
	});

	it("identifies video by extension", () => {
		for (const ext of VideoFileExtensions) {
			expect(getFileType(`file.${ext}`, "")).toBe("video");
		}
	});

	it("identifies Excel by extension", () => {
		for (const ext of ExcelFileExtensions) {
			expect(getFileType(`file.${ext}`, "")).toBe("excel");
		}
	});

	it("identifies Word by extension", () => {
		for (const ext of WordFileExtensions) {
			expect(getFileType(`file.${ext}`, "")).toBe("word");
		}
	});

	it("identifies PowerPoint by extension", () => {
		for (const ext of PowerPointFileExtensions) {
			expect(getFileType(`file.${ext}`, "")).toBe("power-point");
		}
	});

	it("identifies Archive by extension", () => {
		for (const ext of ArchiveFileExtensions) {
			expect(getFileType(`file.${ext}`, "")).toBe("archive");
		}
	});

	it("identifies code files by extension", () => {
		for (const ext of CodeFileExtensions) {
			expect(getFileType(`file.${ext}`, "")).toBe("code");
		}
	});

	it("identifies CSV by extension", () => {
		for (const ext of CsvFileExtensions) {
			expect(getFileType(`file.${ext}`, "")).toBe("csv");
		}
	});

	it("identifies plain text by extension", () => {
		for (const ext of TextFileExtensions) {
			expect(getFileType(`file.${ext}`, "")).toBe("text");
		}
	});

	it("returns null for an unknown extension", () => {
		expect(getFileType("file.unknownext", "")).toBeNull();
	});

	it("is case-insensitive for extensions", () => {
		expect(getFileType("file.PDF", "")).toBe("pdf");
		expect(getFileType("file.XLSX", "")).toBe("excel");
		expect(getFileType("file.MP3", "")).toBe("audio");
	});

	it("MIME type takes priority over extension", () => {
		// MIME says image, extension says pdf — MIME wins
		expect(getFileType("file.pdf", "image/png")).toBe("image");
	});
});

// ---------------------------------------------------------------------------
// getFileIcon
// ---------------------------------------------------------------------------

describe("getFileIcon", () => {
	it("returns a component for a known MIME type", () => {
		const icon = getFileIcon(null, "application/pdf");
		expect(icon).not.toBeNull();
	});

	it("returns null for an unknown MIME type with no file name", () => {
		const icon = getFileIcon(null, "application/octet-stream");
		expect(icon).toBeNull();
	});

	it("returns a component for a known extension", () => {
		const icon = getFileIcon("document.docx", "");
		expect(icon).not.toBeNull();
	});
});

// ---------------------------------------------------------------------------
// getFileIconOrDefault
// ---------------------------------------------------------------------------

describe("getFileIconOrDefault", () => {
	it("always returns a component — never null", () => {
		const icon = getFileIconOrDefault(null, "application/octet-stream");
		expect(icon).toBeDefined();
		expect(icon).not.toBeNull();
	});

	it("returns the specific icon when MIME is recognised", () => {
		const iconPdf = getFileIconOrDefault(null, "application/pdf");
		const iconDefault = getFileIconOrDefault(null, "application/octet-stream");
		// They should be different components
		expect(iconPdf).not.toBe(iconDefault);
	});

	it("returns the same default icon for two unknown types", () => {
		const icon1 = getFileIconOrDefault(null, "application/octet-stream");
		const icon2 = getFileIconOrDefault(
			"binary.bin",
			"application/octet-stream",
		);
		expect(icon1).toBe(icon2);
	});
});

// ---------------------------------------------------------------------------
// Explicit expectations: the loops above iterate the very tables they test, so they
// cannot see a wrong or missing entry
// ---------------------------------------------------------------------------

describe("getFileType — explicit examples", () => {
	it("classifies common file names", () => {
		expect(getFileType("a.zip", "")).toBe("archive");
		expect(getFileType("a.mp3", "")).toBe("audio");
		expect(getFileType("a.tsx", "")).toBe("code");
		expect(getFileType("a.csv", "")).toBe("csv");
		expect(getFileType("a.xlsx", "")).toBe("excel");
		expect(getFileType("a.jpeg", "")).toBe("image");
		expect(getFileType("a.pdf", "")).toBe("pdf");
		expect(getFileType("a.pptx", "")).toBe("power-point");
		expect(getFileType("a.txt", "")).toBe("text");
		expect(getFileType("a.mkv", "")).toBe("video");
		expect(getFileType("a.docx", "")).toBe("word");
	});

	it("classifies code MIME types", () => {
		expect(getFileType(null, "text/javascript")).toBe("code");
		expect(getFileType(null, "application/xml")).toBe("code");
	});

	it("falls back to the extension for an unknown or malformed MIME type", () => {
		expect(getFileType("a.pdf", "application/octet-stream")).toBe("pdf");
		expect(getFileType("a.pdf", "binary")).toBe("pdf");
	});

	it("returns null without a usable name or type", () => {
		expect(getFileType(null, null)).toBeNull();
		expect(getFileType("file.", "")).toBeNull();
	});

	it("[ISSUE-3489-ITEM-24] classifies AAC audio by its extension", () => {
		expect(getFileType("song.aac", "")).toBe("audio");
	});
});

describe("getFileTypeIcon", () => {
	it("maps every file type to its own icon", () => {
		expect(getFileTypeIcon("archive")).toBe(FileIcons.ArchiveFileIcon);
		expect(getFileTypeIcon("audio")).toBe(FileIcons.AudioFileIcon);
		expect(getFileTypeIcon("code")).toBe(FileIcons.CodeFileIcon);
		expect(getFileTypeIcon("csv")).toBe(FileIcons.CsvFileIcon);
		expect(getFileTypeIcon("excel")).toBe(FileIcons.ExcelFileIcon);
		expect(getFileTypeIcon("image")).toBe(FileIcons.ImageFileIcon);
		expect(getFileTypeIcon("pdf")).toBe(FileIcons.PdfFileIcon);
		expect(getFileTypeIcon("power-point")).toBe(FileIcons.PowerPointFileIcon);
		expect(getFileTypeIcon("text")).toBe(FileIcons.TextFileIcon);
		expect(getFileTypeIcon("video")).toBe(FileIcons.VideoFileIcon);
		expect(getFileTypeIcon("word")).toBe(FileIcons.WordFileIcon);
		expect(getFileTypeIcon(null)).toBeNull();
	});

	it("getFileIconOrDefault picks the icon of the classified type", () => {
		expect(getFileIconOrDefault("a.docx", "")).toBe(FileIcons.WordFileIcon);
		expect(getFileIconOrDefault(".pdf", ".pdf")).toBe(FileIcons.PdfFileIcon);
		expect(getFileIconOrDefault("image/*", "image/*")).toBe(
			FileIcons.ImageFileIcon,
		);
	});
});

describe("[ISSUE-3489-ITEM-24] getFileType — common formats", () => {
	it('[ISSUE-3489-ITEM-24] no longer classifies the typo "acc" as audio', () => {
		expect(getFileType("song.acc", "")).toBeNull();
	});

	it("[ISSUE-3489-ITEM-24] classifies compressed archives by extension and MIME type", () => {
		expect(getFileType("backup.tar.gz", "")).toBe("archive");
		expect(getFileType("backup.tgz", "")).toBe("archive");
		expect(getFileType("backup.tar.bz2", "")).toBe("archive");
		expect(getFileType("backup.tar.xz", "")).toBe("archive");
		expect(getFileType("backup", "application/gzip")).toBe("archive");
		expect(getFileType("backup", "application/x-gzip")).toBe("archive");
		expect(getFileType("backup", "application/x-bzip2")).toBe("archive");
		expect(getFileType("backup", "application/x-xz")).toBe("archive");
	});

	it("[ISSUE-3489-ITEM-24] classifies M4A, FLAC, AIFF and WMA audio by extension", () => {
		expect(getFileType("voice.m4a", "")).toBe("audio");
		expect(getFileType("track.flac", "")).toBe("audio");
		expect(getFileType("sound.aif", "")).toBe("audio");
		expect(getFileType("sound.aiff", "")).toBe("audio");
		expect(getFileType("music.wma", "")).toBe("audio");
	});

	it("[ISSUE-3489-ITEM-24] classifies TIFF, HEIC, AVIF, ICO and JFIF images by extension", () => {
		expect(getFileType("scan.tif", "")).toBe("image");
		expect(getFileType("scan.tiff", "")).toBe("image");
		expect(getFileType("photo.heic", "")).toBe("image");
		expect(getFileType("photo.heif", "")).toBe("image");
		expect(getFileType("photo.avif", "")).toBe("image");
		expect(getFileType("favicon.ico", "")).toBe("image");
		expect(getFileType("picture.jfif", "")).toBe("image");
	});

	it("[ISSUE-3489-ITEM-24] classifies MPG, M4V and WMV video by extension", () => {
		expect(getFileType("clip.mpg", "")).toBe("video");
		expect(getFileType("clip.m4v", "")).toBe("video");
		expect(getFileType("clip.wmv", "")).toBe("video");
	});

	it("[ISSUE-3489-ITEM-24] classifies common code and data files by extension and MIME type", () => {
		for (const name of [
			"page.htm",
			"data.json",
			"config.yaml",
			"config.yml",
			"module.mjs",
			"module.cjs",
			"theme.scss",
			"Main.java",
			"setup.sh",
			"query.sql",
		]) {
			expect(getFileType(name, "")).toBe("code");
		}
		expect(getFileType("data", "application/json")).toBe("code");
		expect(getFileType("script", "application/javascript")).toBe("code");
		expect(getFileType("feed", "text/xml")).toBe("code");
	});

	it("[ISSUE-3489-ITEM-24] classifies Markdown and log files as text", () => {
		expect(getFileType("README.md", "")).toBe("text");
		expect(getFileType("server.log", "")).toBe("text");
		expect(getFileType("README", "text/markdown")).toBe("text");
	});

	it("[ISSUE-3489-ITEM-24] classifies the Office extensions whose MIME types are listed", () => {
		expect(getFileType("book.xlsb", "")).toBe("excel");
		expect(getFileType("tools.xlam", "")).toBe("excel");
		expect(getFileType("tools.ppam", "")).toBe("power-point");
	});

	it("[ISSUE-3489-ITEM-24] lists every extension and MIME type in one table only", () => {
		const tables = [
			ArchiveFileExtensions,
			AudioFileExtensions,
			CodeFileExtensions,
			CsvFileExtensions,
			ExcelFileExtensions,
			ImageFileExtensions,
			PdfFileExtensions,
			PowerPointFileExtensions,
			TextFileExtensions,
			VideoFileExtensions,
			WordFileExtensions,
		];
		const extensions = tables.flat();
		expect(
			extensions.filter((ext, i) => extensions.indexOf(ext) !== i),
		).toEqual([]);
		expect(extensions.filter((ext) => ext !== ext.toLowerCase())).toEqual([]);
		const mimeTypes = [
			ArchiveMimeType,
			CodeMimeType,
			CsvMimeType,
			ExcelMimeType,
			PdfMimeType,
			PowerPointMimeType,
			TextFileMimeType,
			WordMimeType,
		].flat();
		expect(
			mimeTypes.filter((mime, i) => mimeTypes.indexOf(mime) !== i),
		).toEqual([]);
	});
});
