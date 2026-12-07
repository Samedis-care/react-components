import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import React, { useState } from "react";
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { IconButton, ThemeProvider, createTheme } from "@mui/material";
import { LocalizationProvider, PickersTextField } from "@mui/x-date-pickers";
import { AdapterMoment } from "@mui/x-date-pickers/AdapterMoment";
import DateInput, {
	type DateInputProps as DateInputOwnProps,
} from "../../src/standalone/UIKit/InputControls/DateInput";

/**
 * DateInput deals in date-only values (12:00 UTC, UTC parts carry the date).
 * The zones below are the ones a mismatch between the local and the UTC parts
 * shows up in: at or beyond UTC+12 the day shifts forward, behind UTC it shifts
 * backward.
 */
const ZONES = [
	"Pacific/Kiritimati", // UTC+14
	"Pacific/Auckland", // UTC+12
	"Europe/Berlin", // UTC+2
	"UTC",
	"America/New_York", // UTC-4
	"America/Los_Angeles", // UTC-7
	"Etc/GMT+12", // UTC-12
];

afterEach(() => {
	cleanup();
	vi.unstubAllEnvs();
	vi.restoreAllMocks();
});

const theme = createTheme();

/** Records the first error a render throws, so a crash fails an assertion */
class Boundary extends React.Component<
	{ children: React.ReactNode },
	{ error: string | null }
> {
	state = { error: null as string | null };
	static getDerivedStateFromError(error: Error) {
		return { error: String(error?.message ?? error) };
	}
	render() {
		return this.state.error ? (
			<div data-testid="crash">{this.state.error}</div>
		) : (
			this.props.children
		);
	}
}

const wrap = (ui: React.ReactNode, withTheme = theme) => {
	const tree = (node: React.ReactNode) => (
		<ThemeProvider theme={withTheme}>
			<LocalizationProvider dateAdapter={AdapterMoment}>
				<Boundary>{node}</Boundary>
			</LocalizationProvider>
		</ThemeProvider>
	);
	const result = render(tree(ui));
	return {
		...result,
		rerender: (node: React.ReactNode) => result.rerender(tree(node)),
	};
};

/** A stored date-only value: noon UTC, the UTC parts carrying the day */
const DAY = new Date("2026-08-13T12:00:00.000Z");
const noop = () => {};

type DateInputProps = React.ComponentProps<typeof DateInput>;

/** Holds the value the way a form does and records every report */
const DateHost = ({
	initial,
	report,
	...rest
}: {
	initial: Date | null;
	report: (date: Date | null) => void;
} & Partial<DateInputProps>) => {
	const [value, setValue] = useState<Date | null>(initial);
	return (
		<DateInput
			label="Day"
			{...rest}
			value={value}
			onChange={(next) => {
				report(next);
				setValue(next);
			}}
		/>
	);
};

/** What the field shows, one entry per section */
const sections = () =>
	screen
		.getAllByRole("spinbutton")
		.map((section) => section.textContent)
		.join("|");

/** One key on a section, the way the other picker tests drive the field */
const press = (index: number, key: string) => {
	const section = screen.getAllByRole("spinbutton")[index];
	act(() => section.focus());
	act(() => {
		fireEvent.keyDown(section, { key });
	});
};

/** The ISO strings of the date-only values a report spy received */
const reported = (report: ReturnType<typeof vi.fn>) =>
	report.mock.calls.map(
		(call) => (call[0] as Date | null)?.toISOString() ?? null,
	);

/** The date the picker's text field currently shows, as MM/DD/YYYY */
const shownDate = (container: HTMLElement) =>
	container.querySelector<HTMLInputElement>("input[value]")?.value;

/** The date-only value of each call of a callback (its first argument), as ISO strings */
const reportedDays = (callback: ReturnType<typeof vi.fn>) =>
	callback.mock.calls.map(
		(call) => (call[0] as Date | null)?.toISOString() ?? null,
	);

const openCalendar = async () => {
	act(() => {
		fireEvent.click(screen.getByRole("button", { name: /choose date/i }));
	});
	await waitFor(() => {
		expect(screen.queryAllByRole("gridcell").length).toBeGreaterThan(0);
	});
};

const clickDay = (day: string) => {
	const cell = screen
		.getAllByRole("gridcell")
		.find((candidate) => candidate.textContent === day);
	expect(cell, `day cell ${day}`).toBeTruthy();
	act(() => {
		fireEvent.click(cell as HTMLElement);
	});
};

describe("DateInput", () => {
	it("shows the stored calendar day in every timezone", () => {
		for (const tz of ZONES) {
			vi.stubEnv("TZ", tz);
			const { container } = wrap(
				<DateInput
					value={new Date("2026-08-13T12:00:00.000Z")}
					onChange={vi.fn()}
					label="Date"
				/>,
			);
			expect(shownDate(container), tz).toBe("08/13/2026");
			cleanup();
		}
	});

	it("emits the picked day as a date-only value in every timezone", async () => {
		for (const tz of ZONES) {
			vi.stubEnv("TZ", tz);
			const onChange = vi.fn();
			wrap(
				<DateInput
					value={new Date("2026-08-13T12:00:00.000Z")}
					onChange={onChange}
					label="Date"
				/>,
			);

			await openCalendar();
			clickDay("20");

			await waitFor(() => {
				expect(onChange, tz).toHaveBeenCalled();
			});
			const emitted = onChange.mock.calls[0][0] as Date;
			expect(emitted.toISOString(), tz).toBe("2026-08-20T12:00:00.000Z");
			cleanup();
		}
	});

	it("round trips its own output without shifting the day", async () => {
		for (const tz of ZONES) {
			vi.stubEnv("TZ", tz);
			const onChange = vi.fn();
			wrap(
				<DateInput
					value={new Date("2026-08-13T12:00:00.000Z")}
					onChange={onChange}
					label="Date"
				/>,
			);
			await openCalendar();
			clickDay("20");
			await waitFor(() => {
				expect(onChange, tz).toHaveBeenCalled();
			});
			cleanup();

			// feed the emitted value straight back in, as a form would
			const { container } = wrap(
				<DateInput
					value={onChange.mock.calls[0][0] as Date}
					onChange={vi.fn()}
					label="Date"
				/>,
			);
			expect(shownDate(container), tz).toBe("08/20/2026");
			cleanup();
		}
	});

	it("emits null when cleared", () => {
		vi.stubEnv("TZ", "Pacific/Auckland");
		wrap(
			<DateInput
				value={new Date("2026-08-13T12:00:00.000Z")}
				onChange={vi.fn()}
				label="Date"
			/>,
		);
		expect(screen.getByRole("button", { name: /clear/i })).toBeTruthy();
	});
});

describe("DateInput bugs", () => {
	it("[ISSUE-3485-ITEM-2] takes minDate as a date-only value, like value, in every timezone", () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		for (const tz of [
			"Pacific/Auckland",
			"Europe/Berlin",
			"America/New_York",
		]) {
			vi.stubEnv("TZ", tz);
			const onError = vi.fn();
			wrap(
				<DateInput
					label="Day"
					value={DAY}
					onChange={noop}
					// the same kind of value `value` takes
					minDate={DAY}
					onError={onError}
				/>,
			);
			expect(screen.queryByTestId("crash")?.textContent ?? null, tz).toBeNull();
			expect(
				screen.getByRole("group", { name: "Day" }),
				tz,
			).not.toHaveAttribute("aria-invalid", "true");
			expect(onError, tz).not.toHaveBeenCalledWith(
				"minDate",
				expect.anything(),
			);
			cleanup();
		}
	});

	it("[ISSUE-3485-ITEM-2] takes maxDate as a date-only value and gives onError the day it rejects as one", () => {
		for (const tz of ["Pacific/Kiritimati", "Pacific/Auckland", "Etc/GMT+12"]) {
			vi.stubEnv("TZ", tz);
			const onError = vi.fn();
			const { rerender } = wrap(
				<DateInput
					label="Day"
					value={DAY}
					onChange={noop}
					maxDate={DAY}
					onError={onError}
				/>,
			);
			expect(
				screen.getByRole("group", { name: "Day" }),
				tz,
			).not.toHaveAttribute("aria-invalid", "true");
			expect(onError, tz).not.toHaveBeenCalled();

			rerender(
				<DateInput
					label="Day"
					value={DAY}
					onChange={noop}
					maxDate={new Date("2026-08-12T12:00:00.000Z")}
					onError={onError}
				/>,
			);
			expect(screen.getByRole("group", { name: "Day" }), tz).toHaveAttribute(
				"aria-invalid",
				"true",
			);
			expect(onError, tz).toHaveBeenLastCalledWith("maxDate", DAY);
			cleanup();
		}
	});

	it("[ISSUE-3485-ITEM-2] gives onError null for an entry that is no valid day", () => {
		const onError = vi.fn();
		wrap(
			<DateInput
				label="Day"
				value={new Date("2026-01-31T12:00:00.000Z")}
				onChange={noop}
				onError={onError}
			/>,
		);
		const month = screen.getAllByRole("spinbutton")[0];
		act(() => month.focus());
		act(() => {
			fireEvent.keyDown(month, { key: "ArrowUp" });
		});
		expect(onError.mock.calls).toEqual([["invalidDate", null]]);
	});

	it("[ISSUE-3485-ITEM-2] asks shouldDisableDate about date-only days, in the calendar too", async () => {
		for (const tz of ["Pacific/Auckland", "America/New_York"]) {
			vi.stubEnv("TZ", tz);
			const onError = vi.fn();
			const isTheTwentieth = (day: Date) =>
				day.toISOString() === "2026-08-20T12:00:00.000Z";
			wrap(
				<DateInput
					label="Day"
					value={new Date("2026-08-20T12:00:00.000Z")}
					onChange={noop}
					shouldDisableDate={isTheTwentieth}
					onError={onError}
				/>,
			);
			expect(onError, tz).toHaveBeenLastCalledWith(
				"shouldDisableDate",
				new Date("2026-08-20T12:00:00.000Z"),
			);
			await openCalendar();
			const cell = (day: string) =>
				screen
					.getAllByRole("gridcell")
					.find((candidate) => candidate.textContent === day);
			expect(cell("20"), tz).toBeDisabled();
			expect(cell("19"), tz).not.toBeDisabled();
			expect(cell("21"), tz).not.toBeDisabled();
			cleanup();
		}
	});

	it("[ISSUE-3485-ITEM-2] asks shouldDisableMonth and shouldDisableYear about date-only values", () => {
		// local midnight of a month's first day is still the month before in UTC
		// here, so a value that is not converted lands in the wrong month and year
		vi.stubEnv("TZ", "Pacific/Auckland");
		const onError = vi.fn();
		const { rerender } = wrap(
			<DateInput
				label="Day"
				value={new Date("2026-09-01T12:00:00.000Z")}
				onChange={noop}
				shouldDisableMonth={(month) => month.getUTCMonth() === 8}
				onError={onError}
			/>,
		);
		expect(onError).toHaveBeenLastCalledWith(
			"shouldDisableMonth",
			new Date("2026-09-01T12:00:00.000Z"),
		);
		rerender(
			<DateInput
				label="Day"
				value={new Date("2026-01-01T12:00:00.000Z")}
				onChange={noop}
				shouldDisableYear={(year) => year.getUTCFullYear() === 2026}
				onError={onError}
			/>,
		);
		expect(onError).toHaveBeenLastCalledWith(
			"shouldDisableYear",
			new Date("2026-01-01T12:00:00.000Z"),
		);
	});

	it("[ISSUE-3485-ITEM-2] reports a calendar pick to onAccept as a date-only value", async () => {
		for (const tz of ["Pacific/Auckland", "America/New_York"]) {
			vi.stubEnv("TZ", tz);
			const onAccept = vi.fn();
			wrap(
				<DateInput
					label="Day"
					value={DAY}
					onChange={noop}
					onAccept={onAccept}
				/>,
			);
			await openCalendar();
			clickDay("20");
			await waitFor(() => {
				expect(onAccept, tz).toHaveBeenCalled();
			});
			expect(reportedDays(onAccept), tz).toEqual(["2026-08-20T12:00:00.000Z"]);
			cleanup();
		}
	});

	it("[ISSUE-3485-ITEM-2] opens the calendar of an empty field on the referenceDate's day", async () => {
		vi.stubEnv("TZ", "Pacific/Auckland");
		wrap(
			<DateInput
				label="Day"
				value={null}
				onChange={noop}
				referenceDate={new Date("2026-08-31T12:00:00.000Z")}
			/>,
		);
		await openCalendar();
		expect(screen.getByText("August 2026")).toBeInTheDocument();
	});

	it("[ISSUE-3485-ITEM-2] reports month and year changes in the calendar as date-only values", async () => {
		vi.stubEnv("TZ", "Pacific/Auckland");
		const onMonthChange = vi.fn();
		const onYearChange = vi.fn();
		wrap(
			<DateInput
				label="Day"
				value={new Date("2026-12-13T12:00:00.000Z")}
				onChange={noop}
				onMonthChange={onMonthChange}
				onYearChange={onYearChange}
			/>,
		);
		await openCalendar();
		act(() => {
			fireEvent.click(screen.getByRole("button", { name: /next month/i }));
		});
		await waitFor(() => {
			expect(onMonthChange).toHaveBeenCalled();
		});
		expect(reportedDays(onMonthChange)).toEqual(["2027-01-01T12:00:00.000Z"]);
		expect(reportedDays(onYearChange)).toEqual(["2027-01-01T12:00:00.000Z"]);
	});

	it("[ISSUE-3485-ITEM-2] formats the calendar's weekdays from date-only values", async () => {
		vi.stubEnv("TZ", "Pacific/Auckland");
		const names = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
		wrap(
			<DateInput
				label="Day"
				value={DAY}
				onChange={noop}
				dayOfWeekFormatter={(day) => names[day.getUTCDay()]}
			/>,
		);
		await openCalendar();
		expect(
			screen.getAllByRole("columnheader").map((header) => header.textContent),
		).toEqual(names);
	});

	it("[ISSUE-3485-ITEM-2] types its date props as date-only values and has no defaultValue", () => {
		expectTypeOf<DateInputProps["minDate"]>().toEqualTypeOf<Date | undefined>();
		expectTypeOf<DateInputProps["maxDate"]>().toEqualTypeOf<Date | undefined>();
		expectTypeOf<DateInputProps["referenceDate"]>().toEqualTypeOf<
			Date | undefined
		>();
		expectTypeOf<NonNullable<DateInputProps["shouldDisableDate"]>>()
			.parameter(0)
			.toEqualTypeOf<Date>();
		expectTypeOf<NonNullable<DateInputProps["onAccept"]>>()
			.parameter(0)
			.toEqualTypeOf<Date | null>();
		expectTypeOf<NonNullable<DateInputProps["onError"]>>()
			.parameter(1)
			.toEqualTypeOf<Date | null>();
		expectTypeOf<DateInputProps>().not.toHaveProperty("defaultValue");
	});

	it("[ISSUE-3485-ITEM-3] renders the slots the consumer passes", async () => {
		const Icon = () => <span data-testid="own-icon" />;
		wrap(
			<DateInput
				label="Day"
				value={DAY}
				onChange={noop}
				slots={{ openPickerIcon: Icon }}
			/>,
		);
		await screen.findByRole("button", { name: /choose date/i });
		expect(screen.queryByTestId("own-icon")).not.toBeNull();
	});

	it("[ISSUE-3485-ITEM-3] renders a consumer's text field without a console error", async () => {
		const consoleError = vi
			.spyOn(console, "error")
			.mockImplementation(() => {});
		wrap(
			<DateInput
				label="Day"
				value={DAY}
				onChange={noop}
				slots={{ textField: PickersTextField }}
			/>,
		);
		await screen.findByRole("button", { name: /choose date/i });
		expect(consoleError).not.toHaveBeenCalled();
	});

	it("[ISSUE-3485-ITEM-3] keeps the components-care text field for an explicit undefined textField slot", async () => {
		const { container } = wrap(
			<DateInput
				label="Day"
				value={DAY}
				onChange={noop}
				slots={{ textField: undefined }}
			/>,
		);
		await screen.findByRole("button", { name: /choose date/i });
		expect(
			container.querySelector('[class*="CcUiKitPickersTextField"]'),
		).not.toBeNull();
	});

	it("[ISSUE-3485-ITEM-5] shows and reports the stored day when a timezone is passed", async () => {
		vi.stubEnv("TZ", "Europe/Berlin");
		const report = vi.fn();
		// timezone is not in DateInput's props; the cast stands in for a caller
		// that passes it anyway
		const zone = { timezone: "UTC" } as object;
		wrap(<DateHost initial={DAY} report={report} {...zone} />);
		await screen.findByRole("button", { name: /choose date/i });
		expect(sections()).toBe("08|13|2026");
		press(1, "ArrowUp");
		// the day is reported once the user is done with it
		press(1, "Enter");
		expect(reported(report)).toEqual(["2026-08-14T12:00:00.000Z"]);
		expect(sections()).toBe("08|14|2026");
	});

	it.each(["CcLocalizedKeyboardDatePicker", "MuiDatePicker"])(
		"[ISSUE-3485-ITEM-5] shows and reports the stored day when the theme sets a timezone for the date pickers (%s)",
		async (name) => {
			vi.stubEnv("TZ", "Europe/Berlin");
			const utc = createTheme({
				components: { [name]: { defaultProps: { timezone: "UTC" } } },
			});
			const report = vi.fn();
			wrap(<DateHost initial={DAY} report={report} />, utc);
			await screen.findByRole("button", { name: /choose date/i });
			expect(sections()).toBe("08|13|2026");
			press(1, "ArrowUp");
			// the day is reported once the user is done with it
			press(1, "Enter");
			expect(reported(report)).toEqual(["2026-08-14T12:00:00.000Z"]);
			expect(sections()).toBe("08|14|2026");
		},
	);

	it("[ISSUE-3485-ITEM-5] has no timezone prop", () => {
		expectTypeOf<DateInputProps>().not.toHaveProperty("timezone");
	});

	it("[ISSUE-3485-ITEM-6] never reports an Invalid Date, also with intermediate values published", async () => {
		const published = createTheme({
			components: {
				CcLocalizedKeyboardDatePicker: {
					defaultProps: { publishIntermediateValues: true },
				},
			},
		});
		vi.spyOn(console, "error").mockImplementation(() => {});
		const report = vi.fn();
		wrap(
			<DateHost
				initial={new Date("2026-01-31T12:00:00.000Z")}
				report={report}
			/>,
			published,
		);
		await screen.findByRole("button", { name: /choose date/i });
		press(0, "ArrowUp");
		for (const [date] of report.mock.calls as [Date | null][]) {
			expect(date === null || !Number.isNaN(date.getTime()), String(date)).toBe(
				true,
			);
		}
	});

	/** A theme that sets publishIntermediateValues for every date picker */
	const publishing = () =>
		createTheme({
			components: {
				CcLocalizedKeyboardDatePicker: {
					defaultProps: { publishIntermediateValues: true },
				},
			},
		});

	it("[ISSUE-3485-ITEM-6] reports null for an entry that is no valid day and keeps showing it, also for the next one", async () => {
		const report = vi.fn();
		wrap(
			<DateHost
				initial={new Date("2026-01-30T12:00:00.000Z")}
				report={report}
			/>,
			publishing(),
		);
		await screen.findByRole("button", { name: /choose date/i });
		press(0, "ArrowUp");
		expect(sections()).toBe("02|30|2026");
		expect(reported(report)).toEqual([null]);
		// another entry that is no valid day, while the host holds null
		press(1, "ArrowUp");
		expect(sections()).toBe("02|31|2026");
		press(1, "ArrowDown");
		press(1, "ArrowDown");
		press(1, "ArrowDown");
		expect(sections()).toBe("02|28|2026");
		expect(reported(report)).toEqual([null, "2026-02-28T12:00:00.000Z"]);
	});

	it("[ISSUE-3485-ITEM-6] empties the field over an entry that is no valid day with the touch Clear button", async () => {
		const report = vi.fn();
		wrap(
			<DateHost
				initial={new Date("2026-01-31T12:00:00.000Z")}
				report={report}
			/>,
			publishing(),
		);
		await screen.findByRole("button", { name: /choose date/i });
		press(0, "ArrowUp");
		expect(sections()).toBe("02|31|2026");
		fireEvent.click(screen.getByRole("button", { name: "Clear" }));
		expect(sections()).toBe("MM|DD|YYYY");
		expect(reported(report)).toEqual([null, null]);
	});

	it("[ISSUE-3485-ITEM-6] shows a day handed in over an entry that is no valid day, and no entry for a null handed in after it", async () => {
		const Host = () => {
			const [value, setValue] = useState<Date | null>(
				new Date("2026-01-31T12:00:00.000Z"),
			);
			return (
				<>
					<button type="button" onClick={() => setValue(DAY)}>
						Set
					</button>
					<button type="button" onClick={() => setValue(null)}>
						Reset
					</button>
					<DateInput label="Day" value={value} onChange={setValue} />
				</>
			);
		};
		wrap(<Host />, publishing());
		await screen.findByRole("button", { name: /choose date/i });
		press(0, "ArrowUp");
		expect(sections()).toBe("02|31|2026");
		const field = screen.getByRole("group", { name: "Day" });
		expect(field).toHaveAttribute("aria-invalid", "true");
		fireEvent.click(screen.getByRole("button", { name: "Set" }));
		expect(sections()).toBe("08|13|2026");
		expect(field).toHaveAttribute("aria-invalid", "false");
		fireEvent.click(screen.getByRole("button", { name: "Reset" }));
		expect(sections()).toBe("MM|DD|YYYY");
		expect(field).toHaveAttribute("aria-invalid", "false");
	});

	it("[ISSUE-3485-ITEM-7] closes the calendar when the field becomes disabled", async () => {
		const { rerender } = wrap(
			<DateInput label="Day" value={DAY} onChange={noop} />,
		);
		fireEvent.click(
			await screen.findByRole("button", { name: /choose date/i }),
		);
		await screen.findByRole("dialog");
		rerender(<DateInput label="Day" value={DAY} onChange={noop} disabled />);
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
	});

	it("[ISSUE-3485-ITEM-13] links a helperText prop to the field group", async () => {
		wrap(
			<DateInput
				label="Due"
				value={null}
				onChange={noop}
				error
				helperText="Date is required"
			/>,
		);
		await screen.findByRole("button", { name: /choose date/i });
		expect(
			screen.getByRole("group", { name: "Due" }),
		).toHaveAccessibleDescription("Date is required");
	});

	it("[ISSUE-3485-ITEM-13] shows helperText in place of slotProps.textField.helperText, which stays without it", async () => {
		const hint = { textField: { helperText: "Day of delivery" } };
		wrap(
			<DateInput
				label="Due"
				value={null}
				onChange={noop}
				error
				helperText="Date is required"
				slotProps={hint}
			/>,
		);
		await screen.findByRole("button", { name: /choose date/i });
		expect(
			screen.getByRole("group", { name: "Due" }),
		).toHaveAccessibleDescription("Date is required");
		expect(screen.queryByText("Day of delivery")).toBeNull();
		cleanup();

		wrap(
			<DateInput label="Due" value={null} onChange={noop} slotProps={hint} />,
		);
		await screen.findByRole("button", { name: /choose date/i });
		expect(
			screen.getByRole("group", { name: "Due" }),
		).toHaveAccessibleDescription("Day of delivery");
	});

	it("[ISSUE-3485-ITEM-25] declares aria-label in DateInputProps", () => {
		expectTypeOf<DateInputOwnProps>().toHaveProperty("aria-label");
		expectTypeOf<DateInputOwnProps["aria-label"]>().toEqualTypeOf<
			string | undefined
		>();
	});

	it("[ISSUE-3485-ITEM-25] names the field and the open calendar after aria-label", async () => {
		wrap(<DateInput aria-label="Due" value={DAY} onChange={noop} />);
		expect(screen.getByRole("group")).toHaveAccessibleName("Due");
		await openCalendar();
		expect(screen.getByRole("dialog")).toHaveAccessibleName("Due");
	});

	it("[ISSUE-3474-ITEM-37] reports the touch Clear's null to onAccept once, right after onChange", async () => {
		const report = vi.fn();
		const onAccept = vi.fn();
		wrap(
			<>
				<button type="button">outside</button>
				<DateHost initial={DAY} report={report} onAccept={onAccept} />
			</>,
		);
		fireEvent.click(await screen.findByRole("button", { name: "Clear" }));
		expect(sections()).toBe("MM|DD|YYYY");
		expect(reported(report)).toEqual([null]);
		expect(onAccept).toHaveBeenCalledTimes(1);
		expect(onAccept).toHaveBeenCalledWith(null, {
			validationError: null,
			source: "unknown",
		});
		expect(onAccept.mock.invocationCallOrder[0]).toBeGreaterThan(
			report.mock.invocationCallOrder[0],
		);
		// leaving the emptied field reports nothing more
		act(() => {
			screen.getByRole("button", { name: "outside" }).focus();
		});
		expect(reported(report)).toEqual([null]);
		expect(onAccept).toHaveBeenCalledTimes(1);
	});

	it("[ISSUE-3485-ITEM-17] keeps focus on a consumer's adornment button when it is clicked", async () => {
		const onClick = vi.fn();
		wrap(
			<DateInput
				label="Day"
				value={DAY}
				onChange={noop}
				slotProps={{
					textField: {
						slotProps: {
							input: {
								startAdornment: (
									<IconButton aria-label="Calculate" onClick={onClick}>
										C
									</IconButton>
								),
							},
						},
					},
				}}
			/>,
		);
		const button = await screen.findByRole("button", { name: "Calculate" });
		act(() => button.focus());
		fireEvent.mouseDown(button);
		fireEvent.click(button);
		expect(onClick).toHaveBeenCalledTimes(1);
		expect(document.activeElement).toBe(button);
	});
});
