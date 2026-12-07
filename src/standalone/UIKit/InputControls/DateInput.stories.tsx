import React, { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
// eslint-disable-next-line import/no-unresolved
import { expect, fn, type Mock, within } from "storybook/test";
import i18next from "i18next";
import MuiPickerUtils from "../../../framework/MuiPickerUtils";
import DateInput from "./DateInput";
import DateTimeInput from "./DateTimeInput";
import moment, { type Moment } from "moment";
import { createTheme, ThemeProvider } from "@mui/material";
import TextFieldWithHelp from "../TextFieldWithHelp";

/**
 * Typing into the inputs as the framework wires them: inside `MuiPickerUtils`,
 * with `DateInput` holding a **date-only** value — a `Date` at 12:00 UTC whose
 * UTC parts carry the day, see `src/utils/dateOnlyUtils.ts`.
 *
 * This is the call site the model renderers use, so it crosses two boundaries at
 * once: the draft that keeps a half-typed date out of `onChange` and reports a
 * date once the user is done with it (leaves the field, presses Enter), and the
 * `Date` ⇄ `Moment` conversion around it.
 */

if (!i18next.isInitialized) {
	void i18next.init({ lng: "en", resources: {} });
}

const meta: Meta = {
	title: "standalone/UIKit/InputControls/Date inputs",
	parameters: { layout: "centered" },
	decorators: [
		(Story) => (
			<MuiPickerUtils>
				<Story />
			</MuiPickerUtils>
		),
	],
};
export default meta;

/** See `LocalizedDateTimePickers/TypedEntry.stories.tsx` for the 5s limit */
const KEYSTROKE_DELAY_MS = 300;

type PlayContext = Parameters<NonNullable<StoryObj["play"]>>[0];

/** Types into the focused field one key at a time, the way a person does */
const typeSlowly = async (
	userEvent: PlayContext["userEvent"],
	keys: string,
) => {
	for (const key of keys) {
		await userEvent.keyboard(key);
		await new Promise((resolve) => {
			setTimeout(resolve, KEYSTROKE_DELAY_MS);
		});
	}
};

/** What the whole field reads, sections and separators together */
const fieldText = (canvas: PlayContext["canvas"]) =>
	canvas
		.getAllByRole("spinbutton")
		.map((section) => section.textContent)
		.join("|");

interface DateInputArgs {
	/** Receives every date-only value the input reports upstream */
	onChange: Mock<(value: Date | null) => void>;
}

/** The date-only value the last reported change carried, as an ISO string */
const lastReported = (onChange: DateInputArgs["onChange"]) =>
	onChange.mock.calls[onChange.mock.calls.length - 1][0]?.toISOString() ?? null;

/** A stored date-only value: noon UTC, the UTC parts carrying the day */
const STORED = new Date("2026-08-01T12:00:00.000Z");

const ControlledDateInput = (args: DateInputArgs) => {
	const [value, setValue] = useState<Date | null>(STORED);
	return (
		<DateInput
			label="Date"
			value={value}
			onChange={(newValue) => {
				setValue(newValue);
				args.onChange(newValue);
			}}
		/>
	);
};

export const TypeOverAStoredDate: StoryObj<DateInputArgs> = {
	name: "DateInput — retyping a stored date-only value",
	args: { onChange: fn() },
	render: (args) => <ControlledDateInput {...args} />,
	play: async ({ args, canvas, userEvent }) => {
		await expect(fieldText(canvas)).toBe("08|01|2026");

		await userEvent.click(canvas.getAllByRole("spinbutton")[0]);
		await typeSlowly(userEvent, "12082030");

		await expect(fieldText(canvas)).toBe("12|08|2030");
		await userEvent.keyboard("{Enter}");
		// the day the user typed, anchored at noon UTC — not shifted, and not a 19xx
		// date from a half-typed year having gone through normalizeDate
		await expect(args.onChange).toHaveBeenCalledTimes(1);
		await expect(lastReported(args.onChange)).toBe("2030-12-08T12:00:00.000Z");
	},
};

export const NoIntermediateYearReachesTheForm: StoryObj<DateInputArgs> = {
	name: "DateInput — a half-typed year never reaches the form",
	args: { onChange: fn() },
	render: (args) => <ControlledDateInput {...args} />,
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(canvas.getAllByRole("spinbutton")[2]);

		// 2 → 20 → 203 on the way to 2030. Reported, each would have been recorded
		// as 1902, 1920 and 0203 once normalizeDate got hold of it.
		await typeSlowly(userEvent, "203");
		await expect(fieldText(canvas)).toBe("08|01|0203");
		await expect(args.onChange).not.toHaveBeenCalled();

		await typeSlowly(userEvent, "0");
		await expect(fieldText(canvas)).toBe("08|01|2030");
		await userEvent.keyboard("{Enter}");
		await expect(args.onChange).toHaveBeenCalledTimes(1);
		await expect(lastReported(args.onChange)).toBe("2030-08-01T12:00:00.000Z");
	},
};

export const ClearReportsNull: StoryObj<DateInputArgs> = {
	name: "DateInput — clearing reports null",
	args: { onChange: fn() },
	render: (args) => <ControlledDateInput {...args} />,
	play: async ({ args, canvas, userEvent }) => {
		// from the keyboard: the clear button only renders on touch devices, see
		// `isTouchDevice` in PickersTextFieldWithHelp
		await userEvent.click(canvas.getAllByRole("spinbutton")[0]);
		await userEvent.keyboard("{Control>}a{/Control}");
		await userEvent.keyboard("{Delete}");
		await userEvent.keyboard("{Enter}");

		await expect(args.onChange).toHaveBeenCalledTimes(1);
		await expect(args.onChange).toHaveBeenLastCalledWith(null);
	},
};

const ControlledDateTimeInput = (args: {
	onChange: Mock<(value: Moment | null) => void>;
}) => {
	const [value, setValue] = useState<Moment | null>(() =>
		moment("2026-08-01T10:30:00"),
	);
	return (
		<DateTimeInput
			label="Date & time"
			value={value}
			onChange={(newValue) => {
				setValue(newValue);
				args.onChange(newValue);
			}}
		/>
	);
};

export const DateTimeInputTypedEntry: StoryObj<{
	onChange: Mock<(value: Moment | null) => void>;
}> = {
	name: "DateTimeInput — retyping the year keeps the time",
	args: { onChange: fn() },
	render: (args) => <ControlledDateTimeInput {...args} />,
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(canvas.getAllByRole("spinbutton")[2]);
		await typeSlowly(userEvent, "2030");
		await userEvent.keyboard("{Enter}");

		await expect(args.onChange).toHaveBeenCalledTimes(1);
		const reported = args.onChange.mock.calls[0][0];
		await expect(reported?.format("YYYY-MM-DD HH:mm")).toBe("2030-08-01 10:30");
	},
};

const FieldPropsDateTimeInput = (args: { onBlur: Mock<() => void> }) => {
	const [value, setValue] = useState<Moment | null>(() =>
		moment("2026-08-01T10:30:00"),
	);
	return (
		<div style={{ width: 400 }}>
			<DateTimeInput
				label="Date & time"
				value={value}
				onChange={setValue}
				required
				error
				fullWidth
				onBlur={args.onBlur}
			/>
		</div>
	);
};

export const DateTimeInputFieldProps: StoryObj<{
	onBlur: Mock<() => void>;
}> = {
	name: "DateTimeInput — required, error, fullWidth and onBlur reach the field",
	args: { onBlur: fn() },
	render: (args) => <FieldPropsDateTimeInput {...args} />,
	play: async ({ args, canvasElement, userEvent }) => {
		// the picker builds the text field's props itself, so these four only arrive
		// if DateTimeInput hands them to the picker rather than to the slot
		const field = canvasElement.querySelector(".MuiPickersTextField-root")!;
		await expect(field).not.toBeNull();
		await expect(field).toHaveClass("MuiFormControl-fullWidth");
		await expect(field.getBoundingClientRect().width).toBe(400);

		const label = canvasElement.querySelector(".MuiFormLabel-root");
		await expect(label).toHaveClass("Mui-error");
		await expect(
			canvasElement.querySelector(".MuiFormLabel-asterisk"),
		).not.toBeNull();

		await userEvent.click(
			canvasElement.querySelectorAll("[role=spinbutton]")[0],
		);
		await userEvent.click(document.body);
		await expect(args.onBlur).toHaveBeenCalled();
	},
};

/** A DateInput and a DateTimeInput without a visible label */
const InputsNamedByAriaLabel = () => {
	const [day, setDay] = useState<Date | null>(STORED);
	const [startsAt, setStartsAt] = useState<Moment | null>(() =>
		moment("2026-08-01T10:30:00"),
	);
	return (
		<div style={{ display: "flex", gap: 16 }}>
			<DateInput aria-label="Due date" value={day} onChange={setDay} />
			<DateTimeInput
				aria-label="Starts at"
				value={startsAt}
				onChange={setStartsAt}
			/>
		</div>
	);
};

export const Issue3485Item25NamedByAriaLabel: StoryObj = {
	name: "ISSUE-3485-ITEM-25: aria-label names an input without a label",
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					'ISSUE-3485-ITEM-25: `aria-label` names a DateInput or DateTimeInput that shows no label, such as one in a table row or a filter ("From", "To"): a screen reader announces the field group by it when focus enters a section, and the open calendar is a dialog named after it. A visible `label` takes its place, as in MUI.',
			},
		},
	},
	render: () => <InputsNamedByAriaLabel />,
	play: async ({ canvas, userEvent }) => {
		const due = canvas.getByRole("group", { name: "Due date" });
		await expect(
			canvas.getByRole("group", { name: "Starts at" }),
		).toBeInTheDocument();

		await userEvent.click(
			within(due.parentElement!).getByRole("button", { name: /choose date/i }),
		);
		// axe runs after this, with the calendar open
		await expect(
			await within(document.body).findByRole("dialog"),
		).toHaveAccessibleName("Due date");
	},
};

export const Issue3483Item9InfoButton: StoryObj<{
	openInfo: Mock<() => void>;
	onChange: Mock<(value: Date | null) => void>;
}> = {
	name: "ISSUE-3483-ITEM-9: openInfo shows the info button",
	args: { openInfo: fn(), onChange: fn() },
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					'ISSUE-3483-ITEM-9: `openInfo` shows a "More information" button after the calendar button and calls `openInfo` when it is clicked, as in DateTimeInput.',
			},
		},
	},
	render: (args) => (
		<DateInput
			label="Date"
			value={STORED}
			onChange={args.onChange}
			openInfo={args.openInfo}
		/>
	),
	play: async ({ args, canvas, userEvent }) => {
		const open = canvas.getByRole("button", { name: /choose date/i });
		const info = canvas.getByRole("button", { name: "More information" });
		// in the field's one adornment, after the calendar button
		await expect(info.closest(".MuiInputAdornment-root")).toBe(
			open.closest(".MuiInputAdornment-root"),
		);
		await expect(open.compareDocumentPosition(info)).toBe(
			Node.DOCUMENT_POSITION_FOLLOWING,
		);

		await userEvent.click(info);
		await expect(args.openInfo).toHaveBeenCalledTimes(1);
	},
};

/** Text and picker fields in the standard variant, as apps make them through their theme */
const STANDARD_FIELDS = createTheme({
	// MUI X's theme keys are only typed with its theme augmentation
	components: {
		MuiTextField: { defaultProps: { variant: "standard" } },
		MuiPickersTextField: { defaultProps: { variant: "standard" } },
	} as object,
});

const noop = () => {};

export const Issue3482Item29LinesUpWithTextFields: StoryObj = {
	name: "ISSUE-3482-ITEM-29: a date lines up with the text of the text fields",
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3482-ITEM-29: in the standard variant, the date of DateInput and DateTimeInput starts where the text of a TextFieldWithHelp above or below it starts, 16px inside the field, and the calendar button keeps 16px to the field's right edge.",
			},
		},
	},
	render: () => (
		<ThemeProvider theme={STANDARD_FIELDS}>
			<div style={{ display: "grid", gap: 16, width: 320 }}>
				<TextFieldWithHelp label="Name" value="Jane Doe" fullWidth />
				<DateInput label="Date" value={STORED} onChange={noop} fullWidth />
				<DateTimeInput
					label="Starts at"
					value={moment("2026-08-01T10:30:00")}
					onChange={noop}
					fullWidth
				/>
			</div>
		</ThemeProvider>
	),
	play: async ({ canvas }) => {
		const text = canvas.getByLabelText("Name");
		const textStart =
			text.getBoundingClientRect().left +
			parseFloat(getComputedStyle(text).paddingLeft);
		for (const name of ["Date", "Starts at"]) {
			// the sections of the date, which the field labels as a group
			const date = canvas.getByRole("group", { name });
			const dateStart =
				date.getBoundingClientRect().left +
				parseFloat(getComputedStyle(date).paddingLeft);
			await expect(dateStart, name).toBeCloseTo(textStart, 0);
			const input = date.closest(".MuiPickersInputBase-root")!;
			await expect(getComputedStyle(input).paddingRight, name).toBe("16px");
		}
	},
};
