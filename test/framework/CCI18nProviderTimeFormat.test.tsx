import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { createTheme, ThemeProvider } from "@mui/material";
import moment from "moment";
import ccI18n from "../../src/i18n";
import useCurrentLocale from "../../src/utils/useCurrentLocale";
import CCI18nProvider from "../../src/framework/CCI18nProvider";
import MuiPickerUtils from "../../src/framework/MuiPickerUtils";
import type ModelRenderParams from "../../src/backend-integration/Model/RenderParams";
import RendererDateTimeNullable from "../../src/backend-integration/Model/Types/Renderers/UIKit/RendererDateTimeNullable";

/**
 * Inside CCI18nProvider, the date-time pickers take a time on the clock the
 * date-time renderers show it on, for every locale: typing the date and time a
 * renderer shows gives that date and time. The renderers format with Intl, the
 * pickers on the 12- or 24-hour clock of moment's `LT` of the locale (MUI's
 * default `ampm`), and moment has no locale for most regions (en-ZA, es-CO,
 * …), or one on the other clock (es-MX).
 */

const theme = createTheme();
/** 5 January, 13:30 local time: an afternoon hour tells the two clocks apart */
const MOMENT = new Date(2026, 0, 5, 13, 30);

/** A date-time field of a model, as a form (editable) or a grid cell (view) renders it */
const params = (
	value: Date | null,
	editable: boolean,
	handleChange: ModelRenderParams<Date | null>["handleChange"],
): ModelRenderParams<Date | null> => ({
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
		editable,
		readOnly: false,
		required: false,
		grid: !editable,
	},
	handleChange,
	handleBlur: vi.fn(),
	setFieldTouched: vi.fn(),
	errorMsg: null,
	warningMsg: null,
	setError: vi.fn(),
	setFieldValue: vi.fn(),
	values: {},
});

const renderer = new RendererDateTimeNullable();

/**
 * The date-time field as a grid cell shows it (with a value) and as a form
 * shows it (empty); renders again on a language change, as a grid or a form
 * does
 */
const Field = (props: {
	editable: boolean;
	handleChange: ModelRenderParams<Date | null>["handleChange"];
}) => {
	useCurrentLocale();
	return renderer.render(
		params(props.editable ? null : MOMENT, props.editable, props.handleChange),
	);
};

/**
 * Renders the date-time field in a grid cell and in a form, inside the
 * providers the Framework renders, in its order
 * @returns The change handler of the form's field
 */
const renderField = () => {
	const handleChange = vi.fn();
	render(
		<CCI18nProvider>
			<MuiPickerUtils>
				<ThemeProvider theme={theme}>
					<>
						<div data-testid={"cell"}>
							<Field editable={false} handleChange={handleChange} />
						</div>
						<Field editable handleChange={handleChange} />
					</>
				</ThemeProvider>
			</MuiPickerUtils>
		</CCI18nProvider>,
	);
	return handleChange;
};

/** Waits until the provider applied the language (it sets `<html lang>` then) */
const applied = (language: string) =>
	waitFor(() => expect(document.documentElement.lang).toBe(language));

/** The date and time the grid cell shows */
const shownDateTime = () => screen.getByTestId("cell").textContent ?? "";

/** The field's AM/PM section, named in English or Spanish; null without one */
const meridiemSection = () =>
	screen.queryByRole("spinbutton", { name: /^(Meridiem|Meridiano)$/ });

/** Types a section's text one character at a time, as MUI's field reads it */
const typeInto = (index: number, text: string) => {
	act(() => {
		screen.getAllByRole("spinbutton")[index].focus();
	});
	for (const character of text) {
		act(() => {
			const section = screen.getAllByRole("spinbutton")[index];
			section.textContent = character;
			fireEvent.input(section);
		});
	}
};

/**
 * Types a date and time as shown into the field: each of the first five runs
 * of digits (day, month, year, hour, minute; the field shows no seconds) into
 * the field's next section, and the first letter of the AM/PM marker shown
 * after the time ("p" of "p.m.") into the field's AM/PM section, if it has
 * one. Then presses Enter, which reports the date.
 */
const typeShownDateTime = (shown: string) => {
	const runs = shown.split(/\D+/).filter(Boolean).slice(0, 5);
	runs.forEach((digits, index) => typeInto(index, digits));
	const meridiem = meridiemSection();
	const shownMeridiem = /\d([^\d,]*)$/u.exec(shown)?.[1].trim() ?? "";
	if (meridiem) {
		typeInto(
			screen.getAllByRole("spinbutton").indexOf(meridiem),
			shownMeridiem.charAt(0),
		);
	}
	act(() => {
		fireEvent.keyDown(document.activeElement as HTMLElement, { key: "Enter" });
	});
};

beforeEach(async () => {
	await ccI18n.changeLanguage("en-US");
	moment.locale("en");
	document.documentElement.lang = "";
});
afterEach(async () => {
	cleanup();
	// a real switch changes the shared instance and the detector's cache
	await ccI18n.changeLanguage("en-US");
	moment.locale("en");
	localStorage.clear();
});

describe("CCI18nProvider's time format", () => {
	it.each([
		// 24 hours, where moment has no locale for the region and en's is on 12
		["en-ZA", "13:30:00"],
		["en-NG", "13:30:00"],
		["en-KE", "13:30:00"],
		// 12 hours, where moment's locale of the region or language is on 24
		["es-MX", "1:30:00 p.m."],
		["es-CO", "1:30:00 p. m."],
		["es-PA", "1:30:00 p. m."],
		// moment's own clock already is the one shown
		["en-US", "1:30:00 PM"],
		["es-US", "1:30:00 p.m."],
		["en-GB", "13:30:00"],
		["de-DE", "13:30:00"],
	])(
		"[ISSUE-3474-ITEM-40] in %s, typing the date and time a renderer shows into a date-time picker gives that date and time",
		async (locale, shownTime) => {
			await act(async () => {
				await ccI18n.changeLanguage(locale);
			});
			const handleChange = renderField();
			await applied(locale.split("-")[0]);
			// Intl separates a time and its AM/PM marker with a no-break space
			expect(shownDateTime().replace(/\s/gu, " ")).toContain(shownTime);

			typeShownDateTime(shownDateTime());

			expect(handleChange).toHaveBeenLastCalledWith("due_at", MOMENT);
		},
	);

	it("[ISSUE-3474-ITEM-40] in en-ZA, the picker's hour section takes 13 as 13, with no AM/PM section", async () => {
		await act(async () => {
			await ccI18n.changeLanguage("en-ZA");
		});
		renderField();
		await applied("en");

		typeInto(3, "13");

		expect(screen.getByRole("spinbutton", { name: "Hours" })).toHaveTextContent(
			"13",
		);
		expect(meridiemSection()).toBeNull();
	});

	it.each(["es-MX", "es-AR"])(
		"[ISSUE-3474-ITEM-40] in %s, the picker takes a 12-hour time with AM/PM",
		async (locale) => {
			await act(async () => {
				await ccI18n.changeLanguage(locale);
			});
			const handleChange = renderField();
			await applied("es");

			typeInto(0, "05");
			typeInto(1, "01");
			typeInto(2, "2026");
			typeInto(3, "1");
			typeInto(4, "30");
			const meridiem = meridiemSection();
			expect(meridiem).not.toBeNull();
			typeInto(
				screen.getAllByRole("spinbutton").indexOf(meridiem as HTMLElement),
				"p",
			);
			expect(meridiemSection()).toHaveTextContent("PM");
			act(() => {
				fireEvent.keyDown(document.activeElement as HTMLElement, {
					key: "Enter",
				});
			});

			expect(handleChange).toHaveBeenLastCalledWith("due_at", MOMENT);
		},
	);

	it("[ISSUE-3474-ITEM-40] a date-time picker shown while the language changes takes the time on the new language's clock", async () => {
		await act(async () => {
			await ccI18n.changeLanguage("de-DE");
		});
		const handleChange = renderField();
		await applied("de");

		await act(async () => {
			await ccI18n.changeLanguage("es-MX");
		});
		await applied("es");
		expect(shownDateTime().replace(/\s/gu, " ")).toContain("1:30:00 p.m.");
		typeShownDateTime(shownDateTime());

		expect(handleChange).toHaveBeenLastCalledWith("due_at", MOMENT);
	});

	it.each([
		["en-ZA", "13:30:00"],
		["en-DK", "13.30.00"],
		["en-ID", "13.30.00"],
		["fr-CA", "13 h 30 min 00 s"],
	])(
		"[ISSUE-3474-ITEM-40] in %s, moment writes a time (LT, LTS) on the clock and with the separators a renderer shows it",
		async (locale, shownTime) => {
			await act(async () => {
				await ccI18n.changeLanguage(locale);
			});
			renderField();
			await applied(locale.split("-")[0]);
			const shown = shownDateTime().replace(/\s/gu, " ");
			expect(shown).toContain(shownTime);

			expect(shown).toContain(moment(MOMENT).format("LTS"));
			// and LT as Intl writes the time without seconds
			expect(moment(MOMENT).format("LT")).toBe(
				new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "numeric" })
					.format(MOMENT)
					.replace(/\s/gu, " "),
			);
		},
	);

	it("[ISSUE-3474-ITEM-45] in es-AR, a renderer shows a 12-hour time with its p. m., and typing the date and time it shows into a date-time picker gives that date and time", async () => {
		await act(async () => {
			await ccI18n.changeLanguage("es-AR");
		});
		const handleChange = renderField();
		await applied("es");
		expect(shownDateTime().replace(/\s/gu, " ")).toBe(
			"05/01/2026, 1:30:00 p. m.",
		);

		typeShownDateTime(shownDateTime());

		expect(handleChange).toHaveBeenLastCalledWith("due_at", MOMENT);
	});

	it("[ISSUE-3474-ITEM-45] in es-AR, moment writes a time with seconds (LTS) on the 12-hour clock with AM/PM a renderer shows it on", async () => {
		await act(async () => {
			await ccI18n.changeLanguage("es-AR");
		});
		renderField();
		await applied("es");
		expect(shownDateTime().replace(/\s/gu, " ")).toContain("1:30:00 p. m.");

		expect(moment.localeData().longDateFormat("LTS")).toBe("h:mm:ss A");
		expect(moment.localeData().longDateFormat("LT")).toBe("h:mm A");
	});

	it.each([
		// Intl writes a no-break space before PM, moment a plain one
		["en-US", "en", "h:mm A"],
		["de-DE", "de", "HH:mm"],
	])(
		"[ISSUE-3474-ITEM-40] in %s, where moment's time formats already are the ones shown, moment's locale stays as it is",
		async (locale, momentLocale, LT) => {
			await act(async () => {
				await ccI18n.changeLanguage(locale);
			});
			renderField();
			await applied(momentLocale);

			expect(moment.locale()).toBe(momentLocale);
			expect(moment.localeData().longDateFormat("LT")).toBe(LT);
		},
	);
});
