import { beforeAll, describe, expect, it } from "vitest";
import ccI18n, { langs } from "../../src/i18n";
import { waitForCcI18n } from "../waitForCcI18n";

// The texts of the DataGrid's header, footer and column settings in every
// language, as the grid's own t() gives them.
beforeAll(async () => {
	await waitForCcI18n();
	await ccI18n.loadLanguages(langs);
});

const KEY_PREFIX = "standalone.data-grid.";

describe("DataGrid header, footer and settings texts", () => {
	it.each([
		["fr", "header.reset-options.all", "Tout réinitialiser"],
		["fr", "footer.delete", "Supprimer"],
		["fr", "settings.pin", "Épingler"],
		["ru", "footer.more", "Ещё"],
		["nl", "footer.select-all", "Alle"],
		["uz", "settings.pin", "Mahkamlash"],
		["uz", "settings.close", "Yopish"],
		["uz", "header.reset-options.refresh", "Qayta yuklash"],
	])("[ISSUE-3495-ITEM-12] %s: %s says %s", (lng, key, expected) => {
		expect(ccI18n.getFixedT(lng)(KEY_PREFIX + key)).toBe(expected);
	});

	it("[ISSUE-3495-ITEM-12] no language keeps texts the grid never shows", () => {
		const unused = [
			"header.delete",
			"header.edit",
			"footer.first-page",
			"footer.last-page",
			"footer.next-page",
			"footer.page-of",
			"footer.page-size",
			"footer.page-size-tooltip",
			"footer.prev-page",
		];
		const left = langs.flatMap((lng) =>
			unused
				.filter(
					(key) =>
						ccI18n.getResource(lng, "translation", KEY_PREFIX + key) !==
						undefined,
				)
				.map((key) => `${lng}: ${key}`),
		);
		expect(left).toEqual([]);
	});

	it("[ISSUE-3493-ITEM-16] every language names a column's filter popup after the column", () => {
		const key = "standalone.data-grid.content.filter-column";
		const wrong = langs.filter((lng) => {
			const text = ccI18n.getResource(lng, "translation", key) as unknown;
			return (
				typeof text !== "string" ||
				!ccI18n.getFixedT(lng)(key, { COLUMN: "Xyz" }).includes("Xyz")
			);
		});
		expect(wrong, "languages without the name or the column").toEqual([]);
		expect(ccI18n.getFixedT("de")(key, { COLUMN: "Name" })).toBe(
			"Name filtern",
		);
	});
});

// The Dutch Pin column names what its checkboxes do, as its pin-hidden and
// pin-forced hints say "vastgezet"; the French filter button's name keeps its
// colon on the line of "Filtre" with a no-break space, as the count texts do.
describe("DataGrid Pin column and filter button texts", () => {
	it.each([
		["nl", "settings.pin", "Vastzetten"],
		[
			"fr",
			"header.custom-filter-button-label",
			"Filtre : sélection de filtres",
		],
	])("[ISSUE-3495-ITEM-43] %s: %s says %s", (lng, key, expected) => {
		expect(ccI18n.getFixedT(lng)(KEY_PREFIX + key)).toBe(expected);
	});
});

describe("DataGrid footer selected count texts", () => {
	it("[ISSUE-3495-ITEM-26] every language has the selected counts, with and without the filtered count", () => {
		const texts = langs.map((lng) => {
			const t = ccI18n.getFixedT(lng);
			return [
				lng,
				t(KEY_PREFIX + "footer.counts-selected", { SELECTED: 7, TOTAL: 9 }),
				t(KEY_PREFIX + "footer.counts-filtered-selected", {
					SELECTED: 7,
					FILTERED: 8,
					TOTAL: 9,
				}),
			];
		});
		const missing = texts.filter(
			([, selected, filtered]) =>
				!/7.*9/.test(selected) || !/7.*8.*9/.test(filtered),
		);
		expect(missing).toEqual([]);
		// a text of its own in each language, not the English fallback
		const english = texts.find(([lng]) => lng === "en")!;
		const fallback = texts.filter(
			([lng, selected, filtered]) =>
				lng !== "en" && (selected === english[1] || filtered === english[2]),
		);
		expect(fallback).toEqual([]);
	});
});
