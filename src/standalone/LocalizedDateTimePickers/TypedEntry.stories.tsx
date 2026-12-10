import React, { useEffect, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
// eslint-disable-next-line import/no-unresolved
import { expect, fn, type Mock, waitFor } from "storybook/test";
import i18next from "i18next";
import { LocalizationProvider } from "@mui/x-date-pickers";
import { AdapterMoment } from "@mui/x-date-pickers/AdapterMoment";
import moment, { type Moment } from "moment";
import LocalizedKeyboardDatePicker from "./LocalizedKeyboardDatePicker";
import LocalizedDatePicker from "./LocalizedDatePicker";
import LocalizedDateTimePicker from "./LocalizedDateTimePicker";

/**
 * Typing into a **controlled** picker — the consumer stores the value and hands
 * it back as `value`, which is what `DateInput` and the model renderers do.
 *
 * Two things have to hold at once, and they pull against each other: the field
 * must follow every keystroke, and the consumer must only hear about a date once
 * the user is done with it (leaves the field, presses Enter). See
 * `usePickerDraft`.
 *
 * These stories drive real keystrokes with a pause between them. A test that
 * sends the whole string in one burst passes even with the bug present, because
 * the field's section state accumulates the full year before React re-renders.
 */

// Kept in its own stories file so the picker labels stay English: i18next is a
// module singleton, and the stories next door switch it to German.
if (!i18next.isInitialized) {
	void i18next.init({ lng: "en", resources: {} });
}

const meta: Meta = {
	title: "standalone/LocalizedDateTimePickers/Typed entry",
	parameters: { layout: "centered" },
	decorators: [
		(Story) => (
			<LocalizationProvider dateAdapter={AdapterMoment}>
				<Story />
			</LocalizationProvider>
		),
	],
};
export default meta;

/**
 * The fields drop a partially typed section after 5s of inactivity
 * (`QUERY_LIFE_DURATION_MS`), which would restart the year mid-entry, so
 * keystrokes have to stay closer together than that while still arriving as
 * separate events.
 */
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

/** The field sections, in the order the default formats render them for `en` */
const sections = (canvas: PlayContext["canvas"]) => {
	const found = canvas.getAllByRole("spinbutton");
	return { month: found[0], day: found[1], year: found[2] };
};

/** What the whole field reads, sections and separators together */
const fieldText = (canvas: PlayContext["canvas"]) =>
	canvas
		.getAllByRole("spinbutton")
		.map((section) => section.textContent)
		.join("|");

interface TypedEntryArgs {
	/** Receives every value a picker reports upstream */
	onChange: Mock<(value: Moment | null) => void>;
	/** The date the consumer starts out holding */
	initialValue?: string;
}

/** Every value that reached the consumer, formatted for comparison */
const reported = (onChange: TypedEntryArgs["onChange"], format: string) =>
	onChange.mock.calls.map((call) => call[0]?.format(format) ?? "null");

/**
 * The years of every reported value.
 *
 * Nothing stops the field from publishing the month and day a user types on
 * their way to a full date — those are real dates in their own right. A year
 * outside the picker's range is the tell that a half-typed one escaped:
 * `normalizeDate` would turn the `0020` of `12.08.20` into 1920.
 */
const reportedYears = (onChange: TypedEntryArgs["onChange"]) =>
	onChange.mock.calls.map((call) => call[0]?.year() ?? null);

/** Clears the whole field from the keyboard, there being no clear button */
const clearField = async (userEvent: PlayContext["userEvent"]) => {
	await userEvent.keyboard("{Control>}a{/Control}");
	await userEvent.keyboard("{Delete}");
};

const useConsumerState = (args: TypedEntryArgs) => {
	const [value, setValue] = useState<Moment | null>(() =>
		args.initialValue ? moment(args.initialValue) : null,
	);
	return {
		value,
		onChange: (newValue: Moment | null) => {
			setValue(newValue);
			args.onChange(newValue);
		},
	};
};

const ControlledKeyboardDatePicker = (args: TypedEntryArgs) => {
	const consumer = useConsumerState(args);
	return <LocalizedKeyboardDatePicker label="Date" {...consumer} />;
};

const ControlledDatePicker = (args: TypedEntryArgs) => {
	const consumer = useConsumerState(args);
	return <LocalizedDatePicker label="Date" {...consumer} />;
};

const ControlledDateTimePicker = (args: TypedEntryArgs) => {
	const consumer = useConsumerState(args);
	return <LocalizedDateTimePicker label="Date & time" {...consumer} />;
};

export const OverwriteStoredDate: StoryObj<TypedEntryArgs> = {
	name: "Overwriting a stored date, one keystroke at a time",
	args: { onChange: fn(), initialValue: "2026-08-01" },
	render: (args) => <ControlledKeyboardDatePicker {...args} />,
	play: async ({ args, canvas, userEvent }) => {
		const { month } = sections(canvas);
		await expect(fieldText(canvas)).toBe("08|01|2026");

		// the issue's reproduction: retype the whole date over the stored one. The
		// year has to differ from the stored one, or a swallowed year is invisible.
		await userEvent.click(month);
		await typeSlowly(userEvent, "12082030");

		// every keystroke landed, none was taken back, and none was reported
		await expect(fieldText(canvas)).toBe("12|08|2030");
		await expect(args.onChange).not.toHaveBeenCalled();

		// the date the user is done with, and nothing on the way to it
		await userEvent.keyboard("{Enter}");
		await expect(reported(args.onChange, "YYYY-MM-DD")).toEqual(["2030-12-08"]);
	},
};

/**
 * The condition that makes the swallowed keystroke bite in a real application:
 * the value is stored as a string and turned into a `Moment` **during render** —
 * the idiom every consumer uses — so an unrelated re-render hands the field a
 * fresh instance, and the field compares its external value by reference. The
 * interval stands in for whatever else re-renders a form while it is being
 * typed into; at 40ms against a 300ms keystroke it cannot miss a gap.
 */
const RerenderingHarness = (args: TypedEntryArgs) => {
	const [iso, setIso] = useState(args.initialValue ?? "");
	const [, forceRender] = useState(0);
	React.useEffect(() => {
		const handle = setInterval(() => {
			forceRender((tick) => tick + 1);
		}, 40);
		return () => {
			clearInterval(handle);
		};
	}, []);
	return (
		<LocalizedKeyboardDatePicker
			label="Date"
			value={iso ? moment(iso) : null}
			onChange={(newValue) => {
				setIso(newValue ? newValue.format("YYYY-MM-DD") : "");
				args.onChange(newValue);
			}}
		/>
	);
};

export const SurvivesUnrelatedRerenders: StoryObj<TypedEntryArgs> = {
	name: "Typing survives a parent that re-renders while you type",
	args: { onChange: fn(), initialValue: "2026-08-01" },
	render: (args) => <RerenderingHarness {...args} />,
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(sections(canvas).year);

		await typeSlowly(userEvent, "2");
		// several re-renders have gone by, each handing the field a fresh Moment for
		// the same day — none of them may be taken for a change from outside, or the
		// first digit is dropped and every following one with it
		await expect(fieldText(canvas)).toBe("08|01|0002");

		await typeSlowly(userEvent, "030");
		await expect(fieldText(canvas)).toBe("08|01|2030");
		await userEvent.keyboard("{Enter}");
		await expect(reported(args.onChange, "YYYY-MM-DD")).toEqual(["2030-08-01"]);
	},
};

export const YearGrowsDigitByDigit: StoryObj<TypedEntryArgs> = {
	name: "A date is reported once the user is done, never with a half-typed year",
	args: { onChange: fn() },
	render: (args) => <ControlledKeyboardDatePicker {...args} />,
	play: async ({ args, canvas, userEvent }) => {
		const { month, year } = sections(canvas);
		await userEvent.click(month);

		// month and day alone do not make up a value yet
		await typeSlowly(userEvent, "0812");
		await expect(args.onChange).not.toHaveBeenCalled();

		// each of these is a real date the field publishes, and none of them is
		// what the user is typing
		for (const [digit, shown] of [
			["2", "0002"],
			["0", "0020"],
			["2", "0202"],
		]) {
			await typeSlowly(userEvent, digit);
			await expect(year).toHaveTextContent(shown);
			await expect(args.onChange).not.toHaveBeenCalled();
		}

		await typeSlowly(userEvent, "6");
		await expect(year).toHaveTextContent("2026");
		await expect(args.onChange).not.toHaveBeenCalled();

		await userEvent.keyboard("{Enter}");
		await expect(reported(args.onChange, "YYYY-MM-DD")).toEqual(["2026-08-12"]);
		for (const reportedYear of reportedYears(args.onChange)) {
			await expect(reportedYear).toBe(2026);
		}
	},
};

export const ClearingIsReportedWhenDone: StoryObj<TypedEntryArgs> = {
	name: "Clearing the field reports null once the user is done",
	args: { onChange: fn(), initialValue: "2026-08-01" },
	render: (args) => <ControlledKeyboardDatePicker {...args} />,
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(sections(canvas).month);
		await clearField(userEvent);

		// nothing of the old date is left in the field
		await expect(canvas.getByRole("group")).not.toHaveTextContent(/\d/);
		await expect(args.onChange).not.toHaveBeenCalled();

		// an empty value is valid, so it is reported like a date
		await userEvent.keyboard("{Enter}");
		await expect(args.onChange).toHaveBeenCalledTimes(1);
		await expect(args.onChange).toHaveBeenLastCalledWith(null);
	},
};

export const BlurKeepsAnUnfinishedDate: StoryObj<TypedEntryArgs> = {
	name: "Leaving the field keeps a half-typed date, marked invalid",
	args: { onChange: fn(), initialValue: "2026-08-01" },
	render: (args) => (
		<>
			<ControlledKeyboardDatePicker {...args} />
			<button type="button">elsewhere</button>
		</>
	),
	play: async ({ args, canvas, userEvent }) => {
		// only the year, so nothing valid is produced along the way
		await userEvent.click(sections(canvas).year);
		await typeSlowly(userEvent, "20");
		await expect(fieldText(canvas)).toBe("08|01|0020");
		await expect(args.onChange).not.toHaveBeenCalled();

		// as in MUI's own field, what was typed stays, marked invalid, so the
		// user sees that year 20 was not taken; the consumer keeps 2026
		await userEvent.click(canvas.getByRole("button", { name: "elsewhere" }));
		await expect(fieldText(canvas)).toBe("08|01|0020");
		await expect(canvas.getByRole("group")).toHaveAttribute(
			"aria-invalid",
			"true",
		);
		await expect(args.onChange).not.toHaveBeenCalled();
	},
};

export const ExternalResetWinsOverDraft: StoryObj<TypedEntryArgs> = {
	name: "An outside change replaces what was being typed",
	args: { onChange: fn(), initialValue: "2026-08-01" },
	render: (args) => {
		const ResetHarness = () => {
			const [value, setValue] = useState<Moment | null>(() =>
				moment(args.initialValue),
			);
			return (
				<>
					<LocalizedKeyboardDatePicker
						label="Date"
						value={value}
						onChange={(newValue) => {
							setValue(newValue);
							args.onChange(newValue);
						}}
					/>
					<button
						type="button"
						onClick={() => {
							setValue(moment("2030-01-15"));
						}}
					>
						reset
					</button>
				</>
			);
		};
		return <ResetHarness />;
	},
	play: async ({ canvas, userEvent }) => {
		const { month } = sections(canvas);
		await userEvent.click(month);
		await typeSlowly(userEvent, "1208" + "20");
		await expect(fieldText(canvas)).toBe("12|08|0020");

		await userEvent.click(canvas.getByRole("button", { name: "reset" }));
		await expect(fieldText(canvas)).toBe("01|15|2030");
	},
};

export const DatePickerOverwriteStoredDate: StoryObj<TypedEntryArgs> = {
	name: "LocalizedDatePicker — overwriting a stored date",
	args: { onChange: fn(), initialValue: "2026-08-01" },
	render: (args) => <ControlledDatePicker {...args} />,
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(sections(canvas).month);
		await typeSlowly(userEvent, "12082030");

		await expect(fieldText(canvas)).toBe("12|08|2030");
		await expect(args.onChange).not.toHaveBeenCalled();
		await userEvent.keyboard("{Enter}");
		await expect(reported(args.onChange, "YYYY-MM-DD")).toEqual(["2030-12-08"]);
	},
};

export const DateTimePickerOverwriteStoredDate: StoryObj<TypedEntryArgs> = {
	name: "LocalizedDateTimePicker — overwriting the year of a stored date",
	args: { onChange: fn(), initialValue: "2026-08-01T10:30:00" },
	render: (args) => <ControlledDateTimePicker {...args} />,
	play: async ({ args, canvas, userEvent }) => {
		const { year } = sections(canvas);
		await userEvent.click(year);
		await typeSlowly(userEvent, "2030");

		await expect(args.onChange).not.toHaveBeenCalled();
		await userEvent.keyboard("{Enter}");
		await expect(reported(args.onChange, "YYYY-MM-DD HH:mm")).toEqual([
			"2030-08-01 10:30",
		]);
	},
};

interface PickerProps {
	label: string;
	value: Moment | null;
	onChange: (value: Moment | null) => void;
}

/** A controlled picker, followed by a button to move focus to */
const ControlledWithElsewhere = ({
	Picker,
	...args
}: TypedEntryArgs & { Picker: React.ComponentType<PickerProps> }) => {
	const consumer = useConsumerState(args);
	return (
		<>
			<Picker label="Date" {...consumer} />
			<button type="button">elsewhere</button>
		</>
	);
};

export const Issue3474Item2TabOutThroughCalendarButton: StoryObj<TypedEntryArgs> =
	{
		name: "ISSUE-3474-ITEM-2: tabbing out past the calendar button keeps a half-typed date",
		args: { onChange: fn(), initialValue: "2026-08-01" },
		parameters: {
			docs: {
				description: {
					story:
						"ISSUE-3474-ITEM-2: Tab from the year goes to the calendar button, which is part of the field. The next Tab leaves the field from the button. The half-typed year stays in the field, marked invalid, as it does when focus leaves from a section, and the consumer keeps 2026-08-01.",
				},
			},
		},
		render: (args) => (
			<ControlledWithElsewhere {...args} Picker={LocalizedKeyboardDatePicker} />
		),
		play: async ({ args, canvas, userEvent }) => {
			await userEvent.click(sections(canvas).year);
			await typeSlowly(userEvent, "20");
			await expect(fieldText(canvas)).toBe("08|01|0020");

			await userEvent.tab();
			await expect(
				canvas.getByRole("button", { name: /choose date/i }),
			).toHaveFocus();
			await userEvent.tab();
			await expect(
				canvas.getByRole("button", { name: "elsewhere" }),
			).toHaveFocus();

			await expect(args.onChange).not.toHaveBeenCalled();
			await expect(fieldText(canvas)).toBe("08|01|0020");
		},
	};

export const Issue3474Item11RetypedImpossibleDayStays: StoryObj<TypedEntryArgs> =
	{
		name: "ISSUE-3474-ITEM-11: an impossible day stays in the field after leaving it, marked invalid",
		args: { onChange: fn(), initialValue: "2026-03-02" },
		parameters: {
			docs: {
				description: {
					story:
						"ISSUE-3474-ITEM-11: Over a stored 2026-03-02 the user types 02/31/2026. The month and the first day digit make real dates (Feb 2, Feb 3), which are not reported while the user types (ISSUE-3474-ITEM-12); Feb 31 is rejected, so leaving the field reports nothing. It keeps 02/31/2026 in the field, marked invalid, as MUI's field does, rather than showing Feb 3, a day the user never meant.",
				},
			},
		},
		render: (args) => (
			<ControlledWithElsewhere {...args} Picker={LocalizedKeyboardDatePicker} />
		),
		play: async ({ args, canvas, userEvent }) => {
			await userEvent.click(sections(canvas).month);
			await typeSlowly(userEvent, "02312026");
			await expect(fieldText(canvas)).toBe("02|31|2026");

			await userEvent.click(canvas.getByRole("button", { name: "elsewhere" }));
			await expect(fieldText(canvas)).toBe("02|31|2026");
			await expect(canvas.getByRole("group")).toHaveAttribute(
				"aria-invalid",
				"true",
			);
			await expect(args.onChange).not.toHaveBeenCalled();
		},
	};

interface SubmitArgs extends TypedEntryArgs {
	/** Receives what a submit handler sees: the consumer's error flag and date */
	onSubmit: Mock<(error: boolean, value: string | null) => void>;
}

/** A consumer that checks the picker's onError before it acts on the date */
const ValidatingConsumer = (args: SubmitArgs) => {
	const consumer = useConsumerState(args);
	const [error, setError] = useState(false);
	return (
		<>
			<LocalizedKeyboardDatePicker
				label="Date"
				{...consumer}
				onError={(newError) => {
					setError(!!newError);
				}}
			/>
			<button
				type="button"
				onClick={() => {
					args.onSubmit(error, consumer.value?.format("YYYY-MM-DD") ?? null);
				}}
			>
				submit
			</button>
		</>
	);
};

export const Issue3474Item11SubmitAfterRejectedEntry: StoryObj<SubmitArgs> = {
	name: "ISSUE-3474-ITEM-11: a submit after a rejected entry sees the picker's error",
	args: { onChange: fn(), onSubmit: fn(), initialValue: "2026-08-01" },
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3474-ITEM-11: A consumer that validates through `onError` holds 2026-08-01, and the user types the year 1899, before the default `minDate`. Pressing the submit button moves focus out of the field first. The entry stays, and so does the error, so the submit handler sees it and can refuse the date instead of acting on the previous one.",
			},
		},
	},
	render: (args) => <ValidatingConsumer {...args} />,
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(sections(canvas).year);
		await typeSlowly(userEvent, "1899");
		await expect(fieldText(canvas)).toBe("08|01|1899");
		await expect(canvas.getByRole("group")).toHaveAttribute(
			"aria-invalid",
			"true",
		);

		// a mouse click: press, a short pause, release
		const submit = canvas.getByRole("button", { name: "submit" });
		await userEvent.pointer({ keys: "[MouseLeft>]", target: submit });
		await new Promise((resolve) => {
			setTimeout(resolve, 150);
		});
		await userEvent.pointer({ keys: "[/MouseLeft]", target: submit });

		await expect(args.onSubmit.mock.calls).toEqual([[true, "2026-08-01"]]);
		await expect(args.onChange).not.toHaveBeenCalled();
		await expect(fieldText(canvas)).toBe("08|01|1899");
	},
};

export const Issue3474Item12RetypedDayReportedWhenDone: StoryObj<TypedEntryArgs> =
	{
		name: "ISSUE-3474-ITEM-12: a retyped day is reported once focus leaves the field",
		args: { onChange: fn(), initialValue: "2026-08-05" },
		parameters: {
			docs: {
				description: {
					story:
						"ISSUE-3474-ITEM-12: Over a stored 2026-08-05 the user retypes the day as 12. The field passes through Aug 1, a real date, which is not reported: nothing is reported while the user types, and Aug 12 once focus leaves the field.",
				},
			},
		},
		render: (args) => (
			<ControlledWithElsewhere {...args} Picker={LocalizedKeyboardDatePicker} />
		),
		play: async ({ args, canvas, userEvent }) => {
			await userEvent.click(sections(canvas).day);
			await typeSlowly(userEvent, "1");
			await expect(fieldText(canvas)).toBe("08|01|2026");
			await typeSlowly(userEvent, "2");
			await expect(fieldText(canvas)).toBe("08|12|2026");
			await expect(args.onChange).not.toHaveBeenCalled();

			await userEvent.click(canvas.getByRole("button", { name: "elsewhere" }));
			await expect(reported(args.onChange, "YYYY-MM-DD")).toEqual([
				"2026-08-12",
			]);
		},
	};

export const Issue3474Item12RetypedMinutesReportedOnEnter: StoryObj<TypedEntryArgs> =
	{
		name: "ISSUE-3474-ITEM-12: retyped minutes are reported on Enter",
		args: { onChange: fn(), initialValue: "2026-08-01T22:30:00" },
		parameters: {
			docs: {
				description: {
					story:
						"ISSUE-3474-ITEM-12: Over a stored 22:30 the user retypes the minutes as 45, passing through 22:04. Nothing is reported while the user types, and 22:45 on Enter.",
				},
			},
		},
		render: (args) => <ControlledDateTimePicker {...args} />,
		play: async ({ args, canvas, userEvent }) => {
			// month, day, year, hours, minutes, AM/PM
			await userEvent.click(canvas.getAllByRole("spinbutton")[4]);
			await typeSlowly(userEvent, "45");
			await expect(fieldText(canvas)).toBe("08|01|2026|10|45|PM");
			await expect(args.onChange).not.toHaveBeenCalled();

			await userEvent.keyboard("{Enter}");
			await expect(reported(args.onChange, "YYYY-MM-DD HH:mm")).toEqual([
				"2026-08-01 22:45",
			]);
		},
	};

/**
 * A controlled picker in a panel that Escape closes at once, as a dialog that
 * a keyboard shortcut takes off the page, and the date the consumer holds
 */
const ClosedByShortcut = (args: TypedEntryArgs) => {
	const consumer = useConsumerState(args);
	const [open, setOpen] = useState(true);
	useEffect(() => {
		const close = (event: KeyboardEvent) => {
			if (event.key === "Escape") setOpen(false);
		};
		document.addEventListener("keydown", close);
		return () => document.removeEventListener("keydown", close);
	}, []);
	return (
		<>
			{open && (
				<section aria-label="Edit">
					<LocalizedKeyboardDatePicker label="Date" {...consumer} />
				</section>
			)}
			<output>Stored: {consumer.value?.format("YYYY-MM-DD") ?? "none"}</output>
		</>
	);
};

export const Issue3474Item44TypedDateReportedWhenShortcutClosesIt: StoryObj<TypedEntryArgs> =
	{
		name: "ISSUE-3474-ITEM-44: a typed date is reported when a keyboard shortcut closes the panel it is in",
		args: { onChange: fn(), initialValue: "2026-08-01" },
		parameters: {
			a11y: { test: "error" },
			docs: {
				description: {
					story:
						"ISSUE-3474-ITEM-44: Over a stored 2026-08-01 the user types the year 2030 and presses Escape, which takes the panel with the picker off the page at once, as a dialog closed by a keyboard shortcut. React reports no blur for a focused element it removes, so the picker reports 2030-08-01 as it unmounts, and the consumer keeps it.",
				},
			},
		},
		render: (args) => <ClosedByShortcut {...args} />,
		play: async ({ args, canvas, userEvent }) => {
			await userEvent.click(sections(canvas).year);
			await typeSlowly(userEvent, "2030");
			await expect(fieldText(canvas)).toBe("08|01|2030");
			await expect(args.onChange).not.toHaveBeenCalled();

			await userEvent.keyboard("{Escape}");
			await waitFor(() =>
				expect(canvas.queryByRole("region", { name: "Edit" })).toBeNull(),
			);
			await expect(reported(args.onChange, "YYYY-MM-DD")).toEqual([
				"2030-08-01",
			]);
			await expect(canvas.getByRole("status")).toHaveTextContent(
				"Stored: 2030-08-01",
			);
		},
	};
