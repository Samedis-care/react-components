import { afterEach, describe, expect, it, vi } from "vitest";
import React from "react";
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { createTheme, IconButtonProps, ThemeProvider } from "@mui/material";
import type { Theme } from "@mui/material";
import { LocalizationProvider } from "@mui/x-date-pickers";
import { AdapterMoment } from "@mui/x-date-pickers/AdapterMoment";
import moment from "moment";
import LocalizedKeyboardDatePicker from "../../src/standalone/LocalizedDateTimePickers/LocalizedKeyboardDatePicker";
import LocalizedDatePicker from "../../src/standalone/LocalizedDateTimePickers/LocalizedDatePicker";
import LocalizedDateTimePicker from "../../src/standalone/LocalizedDateTimePickers/LocalizedDateTimePicker";
import DateInput from "../../src/standalone/UIKit/InputControls/DateInput";
import DateTimeInput from "../../src/standalone/UIKit/InputControls/DateTimeInput";

/**
 * `hideDisabledIcon`: a disabled or read-only picker of each of the three
 * kinds renders no button that opens the calendar, set on the picker or as a
 * default of its theme slot. Without it, a disabled or read-only picker shows
 * MUI's disabled button, as MUI's own pickers do.
 */

const tree = (node: React.ReactNode, theme: Theme = createTheme()) => (
	<ThemeProvider theme={theme}>
		<LocalizationProvider dateAdapter={AdapterMoment}>
			{node}
		</LocalizationProvider>
	</ThemeProvider>
);
const wrap = (node: React.ReactNode, theme?: Theme) => {
	const result = render(tree(node, theme));
	return {
		...result,
		rerender: (next: React.ReactNode) => result.rerender(tree(next, theme)),
	};
};

afterEach(() => {
	cleanup();
});

/** A theme that sets hideDisabledIcon in the defaults of one picker's slot */
const THEMES = {
	LocalizedKeyboardDatePicker: () =>
		createTheme({
			components: {
				CcLocalizedKeyboardDatePicker: {
					defaultProps: { hideDisabledIcon: true },
				},
			},
		}),
	LocalizedDatePicker: () =>
		createTheme({
			components: {
				CcLocalizedDatePicker: { defaultProps: { hideDisabledIcon: true } },
			},
		}),
	LocalizedDateTimePicker: () =>
		createTheme({
			components: {
				CcLocalizedDateTimePicker: {
					defaultProps: { hideDisabledIcon: true },
				},
			},
		}),
};

/** The theme slot of the MUI picker each one renders */
const MUI_SLOTS = {
	LocalizedKeyboardDatePicker: "MuiDatePicker",
	LocalizedDatePicker: "MuiDatePicker",
	LocalizedDateTimePicker: "MuiDateTimePicker",
};

const PICKERS = [
	["LocalizedKeyboardDatePicker", LocalizedKeyboardDatePicker],
	["LocalizedDatePicker", LocalizedDatePicker],
	["LocalizedDateTimePicker", LocalizedDateTimePicker],
] as const;

/** The two states in which the picker's calendar cannot be opened */
const INACTIVE = [
	["disabled", { disabled: true }],
	["read-only", { readOnly: true }],
] as const;

const VALUE = moment("2026-08-01T10:00");
const noop = () => {};

/** The field, once it has rendered */
const field = () => screen.findByRole("group", { name: "Date" });
/** The button that opens the calendar, if there is one */
const openButton = () => screen.queryByRole("button", { name: /choose date/i });

/** A caller's own open button */
const CallerButton = (props: IconButtonProps) => (
	<button
		type={"button"}
		data-testid={"caller-button"}
		aria-label={props["aria-label"]}
		disabled={props.disabled}
		onClick={props.onClick}
	>
		{props.children}
	</button>
);

describe.each(PICKERS)("%s with hideDisabledIcon", (name, Picker) => {
	it.each(INACTIVE)(
		"[ISSUE-3474-ITEM-14] renders no button that opens the calendar while %s",
		async (_state, inactive) => {
			wrap(
				<Picker
					label={"Date"}
					value={VALUE}
					onChange={noop}
					hideDisabledIcon
					{...inactive}
				/>,
			);
			await field();
			expect(openButton()).toBeNull();
		},
	);

	it.each(INACTIVE)(
		"[ISSUE-3474-ITEM-14] takes hideDisabledIcon from the defaults of its theme slot while %s",
		async (_state, inactive) => {
			wrap(
				<Picker label={"Date"} value={VALUE} onChange={noop} {...inactive} />,
				THEMES[name](),
			);
			await field();
			expect(openButton()).toBeNull();
		},
	);

	it("[ISSUE-3474-ITEM-14] keeps the button of an enabled picker", async () => {
		wrap(
			<Picker label={"Date"} value={VALUE} onChange={noop} hideDisabledIcon />,
		);
		await field();
		const button = openButton();
		expect(button).toBeEnabled();
		expect(button?.querySelector("svg")).not.toBeNull();
	});

	it("[ISSUE-3474-ITEM-14] keeps the button when the picker sets hideDisabledIcon={false} over the theme's", async () => {
		wrap(
			<Picker
				label={"Date"}
				value={VALUE}
				onChange={noop}
				disabled
				hideDisabledIcon={false}
			/>,
			THEMES[name](),
		);
		await field();
		expect(openButton()).toBeDisabled();
	});

	it("[ISSUE-3474-ITEM-14] removes the button when the picker turns read-only, and brings it back after", async () => {
		const { rerender } = wrap(
			<Picker label={"Date"} value={VALUE} onChange={noop} hideDisabledIcon />,
		);
		await field();
		expect(openButton()).toBeEnabled();
		rerender(
			<Picker
				label={"Date"}
				value={VALUE}
				onChange={noop}
				hideDisabledIcon
				readOnly
			/>,
		);
		expect(openButton()).toBeNull();
		rerender(
			<Picker label={"Date"} value={VALUE} onChange={noop} hideDisabledIcon />,
		);
		expect(openButton()).toBeEnabled();
	});

	it("[ISSUE-3474-ITEM-14] closes the open calendar when the picker turns read-only, and opens it again once editable", async () => {
		const onClose = vi.fn();
		const { rerender } = wrap(
			<Picker
				label={"Date"}
				value={VALUE}
				onChange={noop}
				onClose={onClose}
				hideDisabledIcon
			/>,
		);
		await field();
		act(() => {
			fireEvent.click(openButton()!);
		});
		await screen.findByRole("dialog");
		rerender(
			<Picker
				label={"Date"}
				value={VALUE}
				onChange={noop}
				onClose={onClose}
				hideDisabledIcon
				readOnly
			/>,
		);
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
		expect(onClose).toHaveBeenCalledTimes(1);
		expect(openButton()).toBeNull();
		rerender(
			<Picker
				label={"Date"}
				value={VALUE}
				onChange={noop}
				onClose={onClose}
				hideDisabledIcon
			/>,
		);
		act(() => {
			fireEvent.click(openButton()!);
		});
		expect(await screen.findByRole("dialog")).toBeInTheDocument();
	});

	it("[ISSUE-3474-ITEM-14] renders no caller's own open button either", async () => {
		wrap(
			<Picker
				label={"Date"}
				value={VALUE}
				onChange={noop}
				disabled
				hideDisabledIcon
				slots={{ openPickerButton: CallerButton }}
			/>,
		);
		await field();
		expect(screen.queryByTestId("caller-button")).toBeNull();
	});

	it("[ISSUE-3474-ITEM-14] keeps a caller's disableOpenPicker on an enabled picker", async () => {
		wrap(
			<Picker
				label={"Date"}
				value={VALUE}
				onChange={noop}
				hideDisabledIcon
				disableOpenPicker
			/>,
		);
		await field();
		expect(openButton()).toBeNull();
	});

	it("[ISSUE-3474-ITEM-14] keeps the theme's disableOpenPicker of MUI's picker on an enabled picker", async () => {
		wrap(
			<Picker label={"Date"} value={VALUE} onChange={noop} hideDisabledIcon />,
			createTheme({
				components: {
					[MUI_SLOTS[name]]: { defaultProps: { disableOpenPicker: true } },
				},
			}),
		);
		await field();
		expect(openButton()).toBeNull();
	});
});

describe.each(PICKERS)("%s without hideDisabledIcon", (_name, Picker) => {
	it.each(INACTIVE)(
		"[ISSUE-3474-ITEM-14] shows MUI's disabled button with its icon while %s",
		async (_state, inactive) => {
			wrap(
				<Picker label={"Date"} value={VALUE} onChange={noop} {...inactive} />,
			);
			await field();
			const button = openButton();
			expect(button).toBeDisabled();
			expect(button?.querySelector("svg")).not.toBeNull();
		},
	);
});

describe("DateInput and DateTimeInput", () => {
	it.each(INACTIVE)(
		"[ISSUE-3474-ITEM-14] DateTimeInput takes hideDisabledIcon from the CcLocalizedDateTimePicker defaults while %s, and keeps its info button",
		async (_state, inactive) => {
			wrap(
				<DateTimeInput
					label={"Date"}
					value={VALUE}
					onChange={noop}
					openInfo={noop}
					{...inactive}
				/>,
				THEMES.LocalizedDateTimePicker(),
			);
			await field();
			expect(openButton()).toBeNull();
			expect(
				screen.getByRole("button", { name: /more information/i }),
			).toBeInTheDocument();
		},
	);

	it("[ISSUE-3474-ITEM-14] DateTimeInput passes its own hideDisabledIcon on", async () => {
		wrap(
			<DateTimeInput
				label={"Date"}
				value={VALUE}
				onChange={noop}
				disabled
				hideDisabledIcon
			/>,
		);
		await field();
		expect(openButton()).toBeNull();
	});

	it.each(INACTIVE)(
		"[ISSUE-3474-ITEM-14] DateInput takes hideDisabledIcon from the CcLocalizedKeyboardDatePicker defaults while %s, and keeps its info button",
		async (_state, inactive) => {
			wrap(
				<DateInput
					label={"Date"}
					value={new Date("2026-08-01T12:00:00.000Z")}
					onChange={noop}
					openInfo={noop}
					{...inactive}
				/>,
				THEMES.LocalizedKeyboardDatePicker(),
			);
			await field();
			expect(openButton()).toBeNull();
			expect(
				screen.getByRole("button", { name: /more information/i }),
			).toBeInTheDocument();
		},
	);
});
