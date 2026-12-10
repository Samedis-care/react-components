import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// French puts a space before ":", ";", "?" and "!" and inside « », and it has to
// be a no-break space (U+00A0): at a plain space the line can break there, so
// the mark or the » starts a line of its own, or the « ends one.
const FR_DIR = path.resolve(__dirname, "../src/assets/i18n/fr");

/**
 * Every text of a translation file's tree, with its dotted key
 * @param node A subtree of the file
 * @param key The dotted key of the subtree, `""` for the whole file
 * @returns The key and text of each leaf
 */
const textsOf = (node: unknown, key: string): [string, string][] =>
	typeof node === "string"
		? [[key, node]]
		: Object.entries(node as Record<string, unknown>).flatMap(([name, child]) =>
				textsOf(child, key ? `${key}.${name}` : name),
			);

/** Every text of every French translation file, as "<file> <key>" and text */
const frenchTexts = fs
	.readdirSync(FR_DIR)
	.filter((file) => file.endsWith(".json"))
	.flatMap((file) =>
		textsOf(
			JSON.parse(fs.readFileSync(path.join(FR_DIR, file), "utf8")),
			"",
		).map(([key, text]) => [`${file} ${key}`, text] as const),
	);

describe("French translations", () => {
	it("[ISSUE-3495-ITEM-50] have a no-break space before : ; ? ! and inside « », so the mark never wraps onto a line of its own", () => {
		expect(frenchTexts.length).toBeGreaterThan(0);
		const wrong = frenchTexts
			.filter(([, text]) => /(^|[^\u00a0])[:;?!»]|«(?!\u00a0)/.test(text))
			// written out, as a no-break space looks like a plain one in the output
			.map(
				([where, text]) => `${where}: ${text.replace(/\u00a0/g, "\\u00a0")}`,
			);
		expect(wrong).toEqual([]);
	});
});
