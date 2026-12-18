import { describe, expect, expectTypeOf, it } from "vitest";
import { createTheme, decomposeColor, hslToRgb } from "@mui/material/styles";
import type { Theme } from "@mui/material";
import type * as PackageRoot from "../../src";
import readableTextColor from "../../src/utils/internal/readableTextColor";
import { readableTextColor as exportedReadableTextColor } from "../../src/utils";

/** Relative luminance (WCAG) of an opaque CSS color */
const luminance = (color: string) => {
	let decoded = decomposeColor(color);
	if (decoded.type.startsWith("hsl")) decoded = decomposeColor(hslToRgb(color));
	const [r, g, b] = decoded.values.map((value) => {
		const c = value / 255;
		return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const contrast = (a: string, b: string) => {
	const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return (high + 0.05) / (low + 0.05);
};

const light = createTheme();

describe("readableTextColor", () => {
	it.each([
		["MUI's default warning orange", "#ed6c02"],
		["SCF's warning yellow", "#FFCF00"],
		["an hsl color", "hsl(30, 100%, 50%)"],
	])(
		"[ISSUE-3474-ITEM-19] darkens %s just enough for 4.5:1 on white",
		(_name, color) => {
			const result = readableTextColor(light, color);

			expect(contrast(result, "#fff")).toBeGreaterThanOrEqual(4.5);
			// as close to the theme's color as the ratio allows
			expect(contrast(result, "#fff")).toBeLessThan(4.6);
			expect(luminance(result)).toBeLessThan(luminance(color));
		},
	);

	it("[ISSUE-3474-ITEM-19] leaves a color that already reaches 4.5:1 as it is", () => {
		// MUI's default error.main, 4.98:1 on white
		expect(readableTextColor(light, "#d32f2f")).toBe("#d32f2f");
	});

	it("[ISSUE-3474-ITEM-19] lightens on a dark background", () => {
		const dark = createTheme({ palette: { mode: "dark" } });
		const page = dark.palette.background.default;

		const result = readableTextColor(dark, "#8a4b00");

		expect(contrast(result, page)).toBeGreaterThanOrEqual(4.5);
		expect(luminance(result)).toBeGreaterThan(luminance("#8a4b00"));
		// MUI's dark warning.main reads well there already
		expect(readableTextColor(dark, dark.palette.warning.main)).toBe(
			dark.palette.warning.main,
		);
	});

	it("[ISSUE-3474-ITEM-19] reaches 4.5:1 against both the paper and the page background", () => {
		const theme = createTheme({
			palette: { background: { paper: "#fff", default: "#e0e0e0" } },
		});

		const result = readableTextColor(theme, "#ed6c02");

		expect(contrast(result, "#fff")).toBeGreaterThanOrEqual(4.5);
		expect(contrast(result, "#e0e0e0")).toBeGreaterThanOrEqual(4.5);
	});

	it("[ISSUE-3483-ITEM-27] reaches 4.5:1 against translucent surfaces laid over the backgrounds", () => {
		// MUI's filled input grey at rest and while hovered
		const result = readableTextColor(light, "#ed6c02", [
			"rgba(0, 0, 0, 0.06)",
			"rgba(0, 0, 0, 0.09)",
		]);

		// the greys as they show over white
		const rest = "rgb(239.7, 239.7, 239.7)";
		const hovered = "rgb(232.05, 232.05, 232.05)";
		expect(contrast(result, rest)).toBeGreaterThanOrEqual(4.5);
		expect(contrast(result, hovered)).toBeGreaterThanOrEqual(4.5);
		// as close to the theme's color as the darker grey allows
		expect(contrast(result, hovered)).toBeLessThan(4.6);
	});

	it("[ISSUE-3483-ITEM-27] lightens against a surface lighter than a dark background", () => {
		const dark = createTheme({ palette: { mode: "dark" } });
		const page = dark.palette.background.default;
		// an orange that reads on the dark page, but not on the filled input's grey
		const orange = "#d47a00";
		expect(readableTextColor(dark, orange)).toBe(orange);

		const result = readableTextColor(dark, orange, [
			"rgba(255, 255, 255, 0.13)",
		]);

		expect(luminance(result)).toBeGreaterThan(luminance(orange));
		// the grey as it shows over the page, #121212
		const grey = decomposeColor(page).values.map(
			(channel) => channel * 0.87 + 255 * 0.13,
		);
		expect(contrast(result, `rgb(${grey.join(", ")})`)).toBeGreaterThanOrEqual(
			4.5,
		);
	});

	it("[ISSUE-3474-ITEM-19] returns a color it cannot measure as it is", () => {
		expect(readableTextColor(light, "var(--warning)")).toBe("var(--warning)");
		const theme = createTheme();
		theme.palette.background.default = "var(--page)";
		expect(readableTextColor(theme, "#ed6c02")).toBe("#ed6c02");
	});

	it("[ISSUE-3483-ITEM-27] returns the color as it is when it cannot measure a surface", () => {
		expect(readableTextColor(light, "#ed6c02", ["var(--grey)"])).toBe(
			"#ed6c02",
		);
	});

	it("[FOUND-EXPORT-READABLE-TEXT-COLOR] is exported from the package, with its surfaces", () => {
		expect(exportedReadableTextColor).toBe(readableTextColor);
		expectTypeOf<typeof PackageRoot.readableTextColor>().toEqualTypeOf<
			(theme: Theme, color: string, surfaces?: readonly string[]) => string
		>();
	});
});
