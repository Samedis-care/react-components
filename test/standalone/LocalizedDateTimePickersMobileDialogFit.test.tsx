import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { createTheme, ThemeProvider } from "@mui/material";
import { LocalizationProvider } from "@mui/x-date-pickers";
import { AdapterMoment } from "@mui/x-date-pickers/AdapterMoment";
import moment from "moment";
import LocalizedKeyboardDatePicker from "../../src/standalone/LocalizedDateTimePickers/LocalizedKeyboardDatePicker";
import LocalizedDatePicker from "../../src/standalone/LocalizedDateTimePickers/LocalizedDatePicker";
import LocalizedDateTimePicker from "../../src/standalone/LocalizedDateTimePickers/LocalizedDateTimePicker";
import mobileDialogFitSlotProps from "../../src/standalone/LocalizedDateTimePickers/mobileDialogFitSlotProps";

/**
 * How the pickers fit the content of their mobile dialog to its width: the
 * styles go into the dialog paper's sx without taking the caller's slot props
 * away. That the content fits is checked in the stories
 * (`Issue3474Item34…` in LocalizedDateTimePickers.stories.tsx).
 */

const theme = createTheme();

const Wrap = ({ children }: { children: React.ReactNode }) => (
	<ThemeProvider theme={theme}>
		<LocalizationProvider dateAdapter={AdapterMoment}>
			{children}
		</LocalizationProvider>
	</ThemeProvider>
);

afterEach(() => {
	cleanup();
});

const PICKERS = [
	["LocalizedKeyboardDatePicker", LocalizedKeyboardDatePicker],
	["LocalizedDatePicker", LocalizedDatePicker],
	["LocalizedDateTimePicker", LocalizedDateTimePicker],
] as const;

/** No media query matches, so the pickers take their mobile form */
const stubMobile = () => {
	vi.stubGlobal("matchMedia", (query: string) => ({
		matches: false,
		media: query,
		onchange: null,
		addListener: () => {},
		removeListener: () => {},
		addEventListener: () => {},
		removeEventListener: () => {},
		dispatchEvent: () => false,
	}));
};

describe("mobileDialogFitSlotProps", () => {
	it("[ISSUE-3474-ITEM-34] puts the fit into the mobile paper's sx when the caller gave none", () => {
		const { mobilePaper } = mobileDialogFitSlotProps(undefined);
		expect(mobilePaper?.sx).toEqual([expect.any(Object)]);
	});

	it("[ISSUE-3474-ITEM-34] keeps the caller's mobile paper slot props, with its sx after the fit", () => {
		const callerSx = { padding: 1 };
		const { mobilePaper } = mobileDialogFitSlotProps({
			mobilePaper: { sx: callerSx, className: "caller-paper", elevation: 3 },
		});
		expect(mobilePaper).toEqual({
			className: "caller-paper",
			elevation: 3,
			sx: [expect.any(Object), callerSx],
		});
	});

	it("[ISSUE-3474-ITEM-34] keeps every entry of a caller's sx array, after the fit", () => {
		const first = { padding: 1 };
		const second = { margin: 1 };
		const { mobilePaper } = mobileDialogFitSlotProps({
			mobilePaper: { sx: [first, false, second] },
		});
		expect(mobilePaper?.sx).toEqual([expect.any(Object), first, false, second]);
	});
});

describe.each(PICKERS)("%s mobile dialog paper", (_name, Picker) => {
	beforeEach(stubMobile);
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("[ISSUE-3474-ITEM-34] keeps a caller's mobile paper slot props", () => {
		render(
			<Wrap>
				<Picker
					label={"Date"}
					value={moment("2026-08-01T10:00")}
					onChange={() => {}}
					open
					slotProps={{
						mobilePaper: { className: "caller-paper", elevation: 3 },
					}}
				/>
			</Wrap>,
		);
		const paper = screen.getByRole("dialog");
		expect(paper).toHaveClass("MuiDialog-paper");
		expect(paper).toHaveClass("caller-paper");
		expect(paper).toHaveClass("MuiPaper-elevation3");
	});

	it("[ISSUE-3474-ITEM-34] keeps the name the dialog takes from aria-label, with a caller's mobile paper slot props", () => {
		render(
			<Wrap>
				<Picker
					aria-label={"From"}
					value={moment("2026-08-01T10:00")}
					onChange={() => {}}
					open
					slotProps={{ mobilePaper: { className: "caller-paper" } }}
				/>
			</Wrap>,
		);
		const paper = screen.getByRole("dialog");
		expect(paper).toHaveAccessibleName("From");
		expect(paper).toHaveClass("caller-paper");
	});
});
