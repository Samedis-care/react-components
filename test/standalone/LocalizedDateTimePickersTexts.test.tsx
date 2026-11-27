import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import React from "react";
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
} from "@testing-library/react";
import { createTheme, type Theme, ThemeProvider } from "@mui/material";
import {
	LocalizationProvider,
	type LocalizationProviderProps,
} from "@mui/x-date-pickers";
import { AdapterMoment } from "@mui/x-date-pickers/AdapterMoment";
import { deDE, enUS } from "@mui/x-date-pickers/locales";
import moment from "moment";
import ccI18n from "../../src/i18n";
import { waitForCcI18n } from "../waitForCcI18n";
import LocalizedKeyboardDatePicker from "../../src/standalone/LocalizedDateTimePickers/LocalizedKeyboardDatePicker";
import LocalizedDatePicker from "../../src/standalone/LocalizedDateTimePickers/LocalizedDatePicker";
import LocalizedDateTimePicker from "../../src/standalone/LocalizedDateTimePickers/LocalizedDateTimePicker";

/**
 * Which picker texts the pickers show: the components-care language's, under
 * every text the app sets for MUI's pickers, in the theme or on a
 * `LocalizationProvider`, and under the picker's own `localeText`, as MUI's
 * English texts are under them for MUI's own pickers.
 */

type LocaleText = LocalizationProviderProps<never>["localeText"];

/** A theme that sets these texts for every picker, as MUI documents it */
const themeWithTexts = (localeText: LocaleText): Theme =>
	createTheme({
		// a computed key: the MUI X theme augmentation is not loaded here
		components: {
			["MuiLocalizationProvider" as string]: {
				defaultProps: { localeText },
			},
		},
	});

const Wrap = ({
	theme = createTheme(),
	localeText,
	children,
}: {
	theme?: Theme;
	localeText?: LocaleText;
	children: React.ReactNode;
}) => (
	<ThemeProvider theme={theme}>
		<LocalizationProvider dateAdapter={AdapterMoment} localeText={localeText}>
			{children}
		</LocalizationProvider>
	</ThemeProvider>
);

beforeAll(async () => {
	await waitForCcI18n();
});

afterEach(async () => {
	cleanup();
	if (ccI18n.language !== "en") {
		await act(async () => {
			await ccI18n.changeLanguage("en");
		});
	}
});

const switchLanguage = async (language: string) => {
	await act(async () => {
		await ccI18n.changeLanguage(language);
	});
};

/** The pickers, each with the text MUI titles its mobile dialog with */
const PICKERS = [
	[
		"LocalizedKeyboardDatePicker",
		LocalizedKeyboardDatePicker,
		"datePickerToolbarTitle",
	],
	["LocalizedDatePicker", LocalizedDatePicker, "datePickerToolbarTitle"],
	[
		"LocalizedDateTimePicker",
		LocalizedDateTimePicker,
		"dateTimePickerToolbarTitle",
	],
] as const;

const VALUE = moment("2026-08-01T10:00");

/** The field's section with this name, e.g. the year's */
const section = (name: string) => screen.getByRole("spinbutton", { name });

describe.each(PICKERS)("%s texts", (_name, Picker, toolbarTitle) => {
	it("[ISSUE-3474-ITEM-13] shows a text the app's LocalizationProvider sets, and the language's for the others", async () => {
		await switchLanguage("de");
		render(
			<Wrap localeText={{ year: "Kalenderjahr" }}>
				<Picker value={VALUE} onChange={vi.fn()} />
			</Wrap>,
		);
		expect(section("Kalenderjahr")).toBeVisible();
		expect(section("Monat")).toBeVisible();
	});

	it("[ISSUE-3474-ITEM-13] shows a text the theme sets for MUI's pickers, and the language's for the others", async () => {
		await switchLanguage("de");
		render(
			<Wrap theme={themeWithTexts({ year: "Kalenderjahr" })}>
				<Picker value={VALUE} onChange={vi.fn()} />
			</Wrap>,
		);
		expect(section("Kalenderjahr")).toBeVisible();
		expect(section("Monat")).toBeVisible();
	});

	it("[ISSUE-3474-ITEM-13] puts a provider's text over the theme's, as MUI does", () => {
		render(
			<Wrap
				theme={themeWithTexts({ year: "Theme year", month: "Theme month" })}
				localeText={{ year: "Provider year" }}
			>
				<Picker value={VALUE} onChange={vi.fn()} />
			</Wrap>,
		);
		expect(section("Provider year")).toBeVisible();
		expect(section("Theme month")).toBeVisible();
	});

	it("[ISSUE-3474-ITEM-13] keeps the app's text and follows the language for the others when it changes", async () => {
		render(
			<Wrap localeText={{ year: "Kalenderjahr" }}>
				<Picker value={VALUE} onChange={vi.fn()} />
			</Wrap>,
		);
		expect(section("Month")).toBeVisible();
		await switchLanguage("de");
		expect(section("Monat")).toBeVisible();
		expect(section("Kalenderjahr")).toBeVisible();
	});

	it("[ISSUE-3474-ITEM-13] puts the picker's own localeText over the app's", () => {
		render(
			<Wrap
				theme={themeWithTexts({ year: "Theme year" })}
				localeText={{ year: "Provider year" }}
			>
				<Picker
					localeText={{ year: "Picker year" }}
					value={VALUE}
					onChange={vi.fn()}
				/>
			</Wrap>,
		);
		expect(section("Picker year")).toBeVisible();
	});

	it("[ISSUE-3474-ITEM-13] shows a complete MUI locale set in the theme in every language, as MUI's own pickers do", async () => {
		await switchLanguage("it");
		render(
			<Wrap theme={createTheme({}, deDE)}>
				<Picker value={VALUE} onChange={vi.fn()} />
			</Wrap>,
		);
		expect(section("Jahr")).toBeVisible();
		expect(section("Monat")).toBeVisible();
	});

	it("[ISSUE-3474-ITEM-13] shows MUI's English texts set in the theme also in another language", async () => {
		// they are the same as MUI's built-in texts, but the theme sets them
		await switchLanguage("de");
		render(
			<Wrap theme={createTheme({}, enUS)}>
				<Picker value={VALUE} onChange={vi.fn()} />
			</Wrap>,
		);
		expect(section("Year")).toBeVisible();
	});

	it("[ISSUE-3474-ITEM-13] names the calendar of a picker without label after the app's title of the mobile dialog", async () => {
		render(
			<Wrap localeText={{ [toolbarTitle]: "Pick a day" }}>
				<Picker value={VALUE} onChange={vi.fn()} />
			</Wrap>,
		);
		act(() => {
			fireEvent.click(screen.getByRole("button", { name: /^Choose date/ }));
		});
		expect(await screen.findByRole("dialog")).toHaveAccessibleName(
			"Pick a day",
		);
	});
});

describe.each(PICKERS.slice(0, 2))("%s open-picker button", (_name, Picker) => {
	it("[ISSUE-3474-ITEM-13] is named after the openDatePickerDialogue the app's LocalizationProvider sets", () => {
		render(
			<Wrap localeText={{ openDatePickerDialogue: () => "Pick" }}>
				<Picker value={VALUE} onChange={vi.fn()} />
			</Wrap>,
		);
		expect(screen.getByRole("button", { name: "Pick" })).toBeVisible();
	});
});
