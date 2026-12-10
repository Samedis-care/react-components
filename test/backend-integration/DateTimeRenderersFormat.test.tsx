import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import ccI18n, { langs } from "../../src/i18n";
import supportedLocales from "../../src/assets/data/supported-locales.json";
import type ModelRenderParams from "../../src/backend-integration/Model/RenderParams";
import RendererDate from "../../src/backend-integration/Model/Types/Renderers/UIKit/RendererDate";
import RendererDateTime from "../../src/backend-integration/Model/Types/Renderers/UIKit/RendererDateTime";
import RendererDateTimeNullable from "../../src/backend-integration/Model/Types/Renderers/UIKit/RendererDateTimeNullable";
import { parseDateOnly } from "../../src/utils/dateOnlyUtils";

/**
 * The model's date-time renderers write the date as the date renderers do,
 * with the day and the month in two digits, and the time as the locale writes
 * it, so that it can't be misread: on a 12-hour clock with its AM/PM. With
 * Intl's default options, 2026-01-05 13:30:07 was `5/1/2026, 01:30:07` in
 * es-AR, a 12-hour time without AM/PM, as 01:30:07 was.
 */

/** 5 January 2026 as a date-only value, and three times of that day, local time */
const DAY = parseDateOnly("2026-01-05");
const AFTERNOON = new Date(2026, 0, 5, 13, 30, 7);
const NIGHT = new Date(2026, 0, 5, 1, 30, 7);
const MORNING = new Date(2026, 0, 5, 9, 5, 7);

/** A grid cell's params: the value, shown, not edited */
const cell = <T,>(value: T): ModelRenderParams<T> => ({
	field: "due_at",
	value,
	initialValue: value,
	label: "Due",
	touched: false,
	dirty: false,
	autoFocus: false,
	visibility: {
		disabled: false,
		hidden: false,
		editable: false,
		readOnly: true,
		required: false,
		grid: true,
	},
	handleChange: vi.fn(),
	handleBlur: vi.fn(),
	setFieldTouched: vi.fn(),
	errorMsg: null,
	warningMsg: null,
	setError: vi.fn(),
	setFieldValue: vi.fn(),
	values: {},
});

/** A text with plain spaces where Intl writes no-break ones (before "p. m.") */
const plain = (text: string) => text.replace(/\s/gu, " ");

/** What a renderer shows of a value in a grid cell */
const shown = <T,>(
	renderer: { render(params: ModelRenderParams<T>): ReactElement },
	value: T,
): string => {
	const { container, unmount } = render(renderer.render(cell(value)));
	const text = container.textContent ?? "";
	unmount();
	return plain(text);
};

const dateTime = new RendererDateTime();
const dateTimeNullable = new RendererDateTimeNullable();

/** Each way the date-time renderers write a value: in a grid cell, and as text */
const WRITERS: [name: string, write: (value: Date) => string][] = [
	["RendererDateTime's grid cell", (value) => shown(dateTime, value)],
	[
		"RendererDateTimeNullable's grid cell",
		(value) => shown(dateTimeNullable, value),
	],
	["RendererDateTime's stringify", (value) => plain(dateTime.stringify(value))],
	[
		"RendererDateTimeNullable's stringify",
		(value) => plain(dateTimeNullable.stringify(value)),
	],
];

const changeLanguage = async (locale: string) => {
	await act(async () => {
		await ccI18n.changeLanguage(locale);
	});
};

afterEach(async () => {
	cleanup();
	// a real switch changes the shared instance and the detector's cache
	await ccI18n.changeLanguage("en-US");
	localStorage.clear();
});

describe("the model's date-time renderers", () => {
	it.each(WRITERS)(
		"[ISSUE-3474-ITEM-45] in es-AR, %s writes 13:30 with its p. m. and 01:30 with its a. m.",
		async (_, write) => {
			await changeLanguage("es-AR");

			expect(write(AFTERNOON)).toBe("05/01/2026, 1:30:07 p. m.");
			expect(write(NIGHT)).toBe("05/01/2026, 1:30:07 a. m.");
		},
	);

	it.each([
		["en-US", "01/05/2026, 9:05:07 AM"],
		["de-DE", "05.01.2026, 09:05:07"],
		["es-ES", "05/01/2026, 9:05:07"],
		["nl-NL", "05-01-2026, 09:05:07"],
	])(
		"[ISSUE-3474-ITEM-45] in %s, the date-time renderers write the day and the month in two digits, and the hour as the locale does",
		async (locale, shownAs) => {
			await changeLanguage(locale);

			for (const [name, write] of WRITERS) {
				expect(write(MORNING), name).toBe(shownAs);
			}
		},
	);

	it.each(WRITERS)(
		"[ISSUE-3474-ITEM-45] %s writes an invalid date as Invalid Date, as before",
		async (_, write) => {
			await changeLanguage("de-DE");

			expect(write(new Date(Number.NaN))).toBe("Invalid Date");
		},
	);

	it("[ISSUE-3474-ITEM-45] in every locale of the library's languages, the date-time renderers write the date the date renderers show, and a time that can't be misread", async () => {
		const locales = supportedLocales.filter((locale) =>
			langs.includes(locale.split("-")[0]),
		);
		expect(locales.length).toBeGreaterThan(200);
		const failures: string[] = [];
		for (const locale of locales) {
			await changeLanguage(locale);
			const date = shown(new RendererDate(), DAY);
			// Intl's own time of the locale, kept where it tells 13:30 from 01:30
			const ownTime = (value: Date) =>
				plain(value.toLocaleTimeString(locale, { numberingSystem: "latn" }));
			const ownTimeIsClear = ownTime(AFTERNOON) !== ownTime(NIGHT);
			for (const [name, write] of WRITERS) {
				const afternoon = write(AFTERNOON);
				if (!afternoon.startsWith(date)) {
					failures.push(`${locale}, ${name}: "${afternoon}" for "${date}"`);
				}
				if (afternoon === write(NIGHT)) {
					failures.push(
						`${locale}, ${name}: 13:30 and 01:30 as "${afternoon}"`,
					);
				}
				// an hour below 10 tells a leading zero
				const morning = write(MORNING);
				if (ownTimeIsClear && !morning.endsWith(ownTime(MORNING))) {
					failures.push(
						`${locale}, ${name}: "${morning}" for "${ownTime(MORNING)}"`,
					);
				}
			}
		}
		expect(failures).toEqual([]);
	});
});
