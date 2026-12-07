import { afterEach, describe, expect, it, vi } from "vitest";
import React, { useState } from "react";
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
} from "@testing-library/react";
import { createTheme, ThemeProvider } from "@mui/material";
import { LocalizationProvider, PickersTextField } from "@mui/x-date-pickers";
import { AdapterMoment } from "@mui/x-date-pickers/AdapterMoment";
import DateInput from "../../src/standalone/UIKit/InputControls/DateInput";

/**
 * PickersTextFieldWithHelp is the text field slot of DateInput and
 * DateTimeInput; it cannot render without a picker around it.
 */
import moment from "moment";
import DateTimeInput from "../../src/standalone/UIKit/InputControls/DateTimeInput";
import LocalizedDateTimePicker from "../../src/standalone/LocalizedDateTimePickers/LocalizedDateTimePicker";
import PickersTextFieldWithHelp from "../../src/standalone/UIKit/PickersTextFieldWithHelp";

// jsdom has "ontouchstart" on window, so isTouchDevice() is true unless mocked
const env = vi.hoisted(() => ({ touch: true }));

vi.mock("../../src/utils/isTouchDevice", () => ({
	default: () => env.touch,
}));

const theme = createTheme();

const wrap = (ui: React.ReactNode) =>
	render(
		<ThemeProvider theme={theme}>
			<LocalizationProvider dateAdapter={AdapterMoment}>
				{ui}
			</LocalizationProvider>
		</ThemeProvider>,
	);

afterEach(() => {
	cleanup();
	env.touch = true;
});

const DAY = new Date("2026-08-01T12:00:00.000Z");

const noop = () => {};

/** what the field shows, one entry per section */
const sections = () =>
	screen
		.getAllByRole("spinbutton")
		.map((section) => section.textContent)
		.join("|");

describe("PickersTextFieldWithHelp", () => {
	describe("adornment", () => {
		it("[ISSUE-3483-ITEM-9] shows the info button DateInput's openInfo asks for", async () => {
			wrap(
				<DateInput label="Day" value={null} onChange={noop} openInfo={noop} />,
			);
			await screen.findByRole("button", { name: /choose date/i });
			expect(
				screen.queryByRole("button", { name: "More information" }),
			).not.toBeNull();
		});

		it("[ISSUE-3483-ITEM-9] calls DateInput's openInfo once per click on the info button", async () => {
			const openInfo = vi.fn();
			wrap(
				<DateInput
					label="Day"
					value={null}
					onChange={noop}
					openInfo={openInfo}
				/>,
			);
			fireEvent.click(
				await screen.findByRole("button", { name: "More information" }),
			);
			expect(openInfo).toHaveBeenCalledTimes(1);
		});

		it("[ISSUE-3483-ITEM-9] keeps the openInfo of slotProps.textField while DateInput's own is unset", async () => {
			const slotOpenInfo = vi.fn();
			wrap(
				<DateInput
					label="Day"
					value={null}
					onChange={noop}
					// @ts-expect-error MUI's type of the text field slot does not know the components-care field's openInfo
					slotProps={{ textField: { openInfo: slotOpenInfo } }}
				/>,
			);
			fireEvent.click(
				await screen.findByRole("button", { name: "More information" }),
			);
			expect(slotOpenInfo).toHaveBeenCalledTimes(1);
		});

		it("[ISSUE-3483-ITEM-9] calls DateInput's openInfo, not the one of slotProps.textField, when both are set", async () => {
			const openInfo = vi.fn();
			const slotOpenInfo = vi.fn();
			wrap(
				<DateInput
					label="Day"
					value={null}
					onChange={noop}
					openInfo={openInfo}
					// @ts-expect-error MUI's type of the text field slot does not know the components-care field's openInfo
					slotProps={{ textField: { openInfo: slotOpenInfo } }}
				/>,
			);
			fireEvent.click(
				await screen.findByRole("button", { name: "More information" }),
			);
			expect(openInfo).toHaveBeenCalledTimes(1);
			expect(slotOpenInfo).not.toHaveBeenCalled();
		});

		it("[ISSUE-3483-ITEM-14] keeps focus on DateInput's info button when it is clicked", async () => {
			const openInfo = vi.fn();
			wrap(
				<DateInput
					label="Day"
					value={DAY}
					onChange={noop}
					openInfo={openInfo}
				/>,
			);
			const info = await screen.findByRole("button", {
				name: "More information",
			});
			act(() => info.focus());
			fireEvent.mouseDown(info);
			fireEvent.click(info);
			expect(openInfo).toHaveBeenCalledTimes(1);
			expect(document.activeElement).toBe(info);
		});

		it("[ISSUE-3483-ITEM-14] still moves focus into the date on a click on the field's own padding", async () => {
			wrap(
				<>
					<button type="button">outside</button>
					<DateInput label="Day" value={DAY} onChange={noop} openInfo={noop} />
				</>,
			);
			await screen.findByRole("button", { name: "More information" });
			act(() => screen.getByRole("button", { name: "outside" }).focus());
			// a click without a mousedown before it, as assistive technology sends
			fireEvent.click(screen.getByRole("group", { name: "Day" }));
			expect(document.activeElement).toBe(screen.getAllByRole("spinbutton")[0]);
		});
	});
	describe("touch Clear in DateInput", () => {
		it("[ISSUE-3483-ITEM-2] shows no Clear while the date is read-only", async () => {
			const onChange = vi.fn();
			wrap(<DateInput label="Day" value={DAY} onChange={onChange} readOnly />);
			await screen.findByRole("button", { name: /choose date/i });
			expect(screen.queryByRole("button", { name: "Clear" })).toBeNull();
		});

		it("[ISSUE-3483-ITEM-2] shows Clear once the date is no longer read-only", async () => {
			const Host = () => {
				const [readOnly, setReadOnly] = useState(true);
				return (
					<>
						<button type="button" onClick={() => setReadOnly(false)}>
							Edit
						</button>
						<DateInput
							label="Day"
							value={DAY}
							onChange={noop}
							readOnly={readOnly}
						/>
					</>
				);
			};
			wrap(<Host />);
			await screen.findByRole("button", { name: /choose date/i });
			expect(screen.queryByRole("button", { name: "Clear" })).toBeNull();
			fireEvent.click(screen.getByRole("button", { name: "Edit" }));
			expect(screen.getByRole("button", { name: "Clear" })).toBeTruthy();
		});
	});
	describe("classes", () => {
		it("[ISSUE-3482-ITEM-16] applies the classes prop of the text field", async () => {
			const { container } = wrap(
				<DateInput
					label="Day"
					value={DAY}
					onChange={noop}
					slotProps={{ textField: { classes: { root: "day-root" } } }}
				/>,
			);
			await screen.findByRole("button", { name: /choose date/i });
			const root = container.querySelector(".MuiPickersTextField-root");
			expect(root).toHaveClass("day-root");
		});
	});
	describe("touch Clear in DateTimeInput", () => {
		it("[ISSUE-3483-ITEM-3] reports null when Clear is tapped", async () => {
			const onChange = vi.fn();
			wrap(
				<DateTimeInput
					label="When"
					value={moment("2026-08-01T10:00:00")}
					onChange={onChange}
				/>,
			);
			fireEvent.click(await screen.findByRole("button", { name: "Clear" }));
			expect(onChange).toHaveBeenCalledWith(null, expect.anything());
		});

		it("[ISSUE-3483-ITEM-3] hides Clear with disableClearable, as DateInput does", async () => {
			wrap(
				<DateTimeInput
					label="When"
					value={moment("2026-08-01T10:00:00")}
					onChange={noop}
					disableClearable
				/>,
			);
			await screen.findByRole("button", { name: /choose date/i });
			expect(screen.queryByRole("button", { name: "Clear" })).toBeNull();
		});

		it("[ISSUE-3483-ITEM-3] empties the field, reports null to onChange and onAccept once and goes away, keeping focus in the field", async () => {
			const onChange = vi.fn();
			const onAccept = vi.fn();
			const Host = () => {
				const [value, setValue] = useState<moment.Moment | null>(
					moment("2026-08-01T10:00:00"),
				);
				return (
					<DateTimeInput
						label="When"
						value={value}
						onChange={(next, context) => {
							onChange(next, context);
							setValue(next);
						}}
						onAccept={onAccept}
					/>
				);
			};
			wrap(<Host />);
			fireEvent.click(await screen.findByRole("button", { name: "Clear" }));
			expect(onChange).toHaveBeenCalledTimes(1);
			expect(onChange).toHaveBeenCalledWith(null, {
				validationError: null,
				source: "unknown",
			});
			expect(onAccept).toHaveBeenCalledTimes(1);
			expect(onAccept).toHaveBeenCalledWith(null, {
				validationError: null,
				source: "unknown",
			});
			expect(sections()).toBe("MM|DD|YYYY|hh|mm|aa");
			expect(screen.queryByRole("button", { name: "Clear" })).toBeNull();
			// the button went away with the value: focus stays in the field
			expect(screen.getAllByRole("spinbutton")[0]).toHaveFocus();
		});

		it("[ISSUE-3483-ITEM-3] shows no Clear while uncontrolled, as it could not empty the field", async () => {
			wrap(
				<DateTimeInput
					label="When"
					defaultValue={moment("2026-08-01T10:00:00")}
					onChange={noop}
				/>,
			);
			await screen.findByRole("button", { name: /choose date/i });
			expect(sections()).toBe("08|01|2026|10|00|AM");
			expect(screen.queryByRole("button", { name: "Clear" })).toBeNull();
		});

		it("[ISSUE-3483-ITEM-3] hands no Clear props to a text field passed in slots.textField", async () => {
			const consoleError = vi.spyOn(console, "error");
			try {
				wrap(
					<DateTimeInput
						label="When"
						value={moment("2026-08-01T10:00:00")}
						onChange={noop}
						disableClearable={false}
						slots={{ textField: PickersTextField }}
					/>,
				);
				await screen.findByRole("button", { name: /choose date/i });
				// React logs a prop that reaches the DOM element
				const logged = consoleError.mock.calls.flat().map(String).join("\n");
				expect(logged).not.toMatch(/customHandleClear|disableClearable/);
			} finally {
				consoleError.mockRestore();
			}
		});
	});
	describe("touch Clear without customHandleClear", () => {
		it("[ISSUE-3483-ITEM-3] shows no Clear, as it would have nothing to clear with", async () => {
			wrap(
				<LocalizedDateTimePicker
					label="When"
					value={moment("2026-08-01T10:00:00")}
					slots={{ textField: PickersTextFieldWithHelp }}
				/>,
			);
			await screen.findByRole("button", { name: /choose date/i });
			expect(screen.queryByRole("button", { name: "Clear" })).toBeNull();
		});
	});
});
