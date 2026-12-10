import React, { useCallback, useMemo, useState } from "react";
import {
	DatePickerProps,
	DateValidationError,
	PickerChangeHandlerContext,
	PickersTextFieldProps,
} from "@mui/x-date-pickers";
import PickersTextFieldWithHelp, {
	PickersTextFieldWithHelpProps,
} from "../PickersTextFieldWithHelp";
import { denormalizeDate, normalizeDate } from "../../../utils/dateOnlyUtils";
import moment, { Moment } from "moment";
import LocalizedKeyboardDatePicker, {
	LocalizedKeyboardDatePickerProps,
} from "../../LocalizedDateTimePickers/LocalizedKeyboardDatePicker";
import accessSlotProps from "../../../utils/internal/accessSlotProps";

export interface DateInputProps extends Omit<
	PickersTextFieldWithHelpProps,
	"customHandleClear"
> {
	/**
	 * The value of the input, as a date-only value (12:00 UTC, see normalizeDate)
	 */
	value: Date | null;
	/**
	 * Called with the new day once the user is done with it: when focus leaves
	 * the field (before `onBlur`), on Enter in the field, when the calendar
	 * accepts a day, and as the input unmounts before any of those (see
	 * `LocalizedKeyboardDatePickerProps.onChange`); and with
	 * `null` at once when the touch Clear button is pressed. Only a day the
	 * picker accepts, or `null` for an empty field, is reported, and only when
	 * it differs from the day reported last or handed in as `value` since; the
	 * days the field passes through while the user types are not. With
	 * `publishIntermediateValues` (set through the theme's
	 * `CcLocalizedKeyboardDatePicker` default props) it is called for every
	 * change instead, and with `null` for an entry that is no valid day, such as
	 * 02/31: the field keeps showing that entry, marked invalid (see `onError`),
	 * as long as `value` is the `null` reported for it.
	 * @param date new value, as a date-only value (12:00 UTC, see normalizeDate),
	 * or `null`; never an Invalid Date
	 */
	onChange: (date: Date | null) => void;
	/**
	 * Renders no button that opens the calendar while the input is `disabled`
	 * or `readOnly`; the info button of `openInfo` stays. Default: the theme's
	 * `CcLocalizedKeyboardDatePicker` default props, else `false`, a disabled
	 * button as in MUI. See `LocalizedKeyboardDatePickerProps.hideDisabledIcon`.
	 */
	hideDisabledIcon?: LocalizedKeyboardDatePickerProps["hideDisabledIcon"];
	/**
	 * Shows an info button ("More information") after the calendar button and
	 * calls this when it is clicked, e.g. to open a dialog that explains the
	 * field. Takes the place of `slotProps.textField.openInfo`, which is used
	 * while this is undefined. A text field passed as `slots.textField` gets it
	 * as its `openInfo` prop. Default: none, so the field has no info button.
	 */
	openInfo?: PickersTextFieldWithHelpProps["openInfo"];
	/**
	 * The accessible name of the input, for one without a visible `label`,
	 * such as the translated purpose of the date ("From", "To"). It names the
	 * field (its `role="group"`, which a screen reader announces when focus
	 * enters a section) and the open calendar dialog. A visible `label` takes
	 * its place, as in MUI. Default: none, so an input without a `label` has an
	 * unnamed field. See `LocalizedKeyboardDatePickerProps["aria-label"]`.
	 */
	"aria-label"?: LocalizedKeyboardDatePickerProps["aria-label"];
	/**
	 * required flag passed to text field
	 */
	required?: LocalizedKeyboardDatePickerProps["required"];
	/**
	 * error flag passed to text field
	 */
	error?: LocalizedKeyboardDatePickerProps["error"];
	/**
	 * fullWidth flag passed to text field
	 */
	fullWidth?: LocalizedKeyboardDatePickerProps["fullWidth"];
	/**
	 * onBlur callback passed to text field
	 */
	onBlur?: LocalizedKeyboardDatePickerProps["onBlur"];
	/**
	 * Text below the field: a hint, or the message of a validation error or warning
	 * @remarks The field group's description (`aria-describedby`), so a screen reader
	 *          reads it when the user reaches the field; its color follows `error` and
	 *          `warning`. Takes the place of `slotProps.textField.helperText`, which is
	 *          used while this is undefined. While `error` is unset and the picker's own
	 *          validation rejects the date (`minDate`, `maxDate`, …), the picker's message
	 *          shows in its place (see `LocalizedKeyboardDatePickerProps`). Default: none.
	 */
	helperText?: PickersTextFieldProps["helperText"];
	/**
	 * The earliest day the user can pick or type, as a date-only value (12:00
	 * UTC). Earlier days are disabled in the calendar, and an earlier entry is
	 * rejected with `onError("minDate", …)`. `undefined` or an Invalid Date
	 * leaves MUI's default, 1900-01-01.
	 */
	minDate?: Date;
	/**
	 * The latest day the user can pick or type, as a date-only value (12:00
	 * UTC). Later days are disabled in the calendar, and a later entry is
	 * rejected with `onError("maxDate", …)`. `undefined` or an Invalid Date
	 * leaves MUI's default, 2099-12-31.
	 */
	maxDate?: Date;
	/**
	 * While `value` is `null`: the day the calendar opens on, and the one the
	 * sections the user has not typed yet are taken from. A date-only value
	 * (12:00 UTC); `undefined` or an Invalid Date leaves MUI's default, today
	 * (moved into `minDate`/`maxDate`).
	 */
	referenceDate?: Date;
	/**
	 * Disables single days. Called with every day the calendar shows and with
	 * the day entered, each as a date-only value (12:00 UTC, read its UTC
	 * parts); return `true` to disable it. An entry on a disabled day is
	 * rejected with `onError("shouldDisableDate", …)`. Default: none disabled.
	 * @param day the day, as a date-only value
	 * @returns whether the day is disabled
	 */
	shouldDisableDate?: (day: Date) => boolean;
	/**
	 * Disables whole months. Called with the first day of every month the month
	 * view shows and with the day entered, each as a date-only value (12:00
	 * UTC, read its UTC month); return `true` to disable the month. An entry in
	 * a disabled month is rejected with `onError("shouldDisableMonth", …)`.
	 * Default: none disabled.
	 * @param month a day of the month, as a date-only value
	 * @returns whether the month is disabled
	 */
	shouldDisableMonth?: (month: Date) => boolean;
	/**
	 * Disables whole years. Called with 1 January of every year the year view
	 * shows and with the day entered, each as a date-only value (12:00 UTC,
	 * read its UTC year); return `true` to disable the year. An entry in a
	 * disabled year is rejected with `onError("shouldDisableYear", …)`.
	 * Default: none disabled.
	 * @param year a day of the year, as a date-only value
	 * @returns whether the year is disabled
	 */
	shouldDisableYear?: (year: Date) => boolean;
	/**
	 * Called with every day the picker reports to `onChange`, right after it:
	 * once the user is done with the day (see `onChange`), with a day the
	 * picker accepts or `null` for an empty field. It gets neither the days the
	 * field passes through while the user types nor an entry the picker
	 * rejects (see `onError`). Also called with the `null` of the touch Clear
	 * button, right after `onChange`, with the context `{ validationError:
	 * null, source: "unknown" }`, as MUI's own clear button of the field
	 * reports it. See `LocalizedKeyboardDatePickerProps.onAccept`.
	 * @param value the day as a date-only value (12:00 UTC), or `null` for an
	 *              empty field
	 * @param context MUI's context: `validationError` (`null`, the day being
	 *                accepted) and `source`
	 */
	onAccept?: (
		value: Date | null,
		context: PickerChangeHandlerContext<DateValidationError>,
	) => void;
	/**
	 * Called whenever the picker's validation result changes: when an entry is
	 * rejected, and with `null` once it is valid again.
	 * @param error why the entry is rejected (`"minDate"`, `"invalidDate"`, …),
	 *              or `null`
	 * @param value the entry as a date-only value (12:00 UTC), or `null` for an
	 *              empty field or an entry that is no valid day
	 */
	onError?: (error: DateValidationError, value: Date | null) => void;
	/**
	 * Called when the calendar shows another month.
	 * @param month the month's first day, as a date-only value (12:00 UTC)
	 */
	onMonthChange?: (month: Date) => void;
	/**
	 * Called when the calendar shows another year.
	 * @param year the year's 1 January, as a date-only value (12:00 UTC)
	 */
	onYearChange?: (year: Date) => void;
	/**
	 * Names the weekdays in the calendar's header. Default: MUI's, the first
	 * letter of the short weekday name.
	 * @param day a day of the weekday, as a date-only value (12:00 UTC): read it
	 *            with `getUTCDay()` or `formatDateOnly`
	 * @returns the name to show
	 */
	dayOfWeekFormatter?: (day: Date) => string;
}

/**
 * The props of MUI's DatePicker that carry a date. DateInput declares its own
 * for them, which use date-only values, except for `defaultValue`, which it
 * drops: the input is always controlled.
 */
type PickerDateProps =
	| "value"
	| "onChange"
	| "defaultValue"
	| "minDate"
	| "maxDate"
	| "referenceDate"
	| "shouldDisableDate"
	| "shouldDisableMonth"
	| "shouldDisableYear"
	| "onAccept"
	| "onError"
	| "onMonthChange"
	| "onYearChange"
	| "dayOfWeekFormatter";

/**
 * MUI's DatePicker props DateInput does not take. `timezone`: a date-only
 * value is a calendar day, the same in every timezone, so the field always
 * shows and reports the stored day.
 */
type PickerOmittedProps = PickerDateProps | "timezone";

/**
 * Hands a date-only value to the picker
 * @param day the date-only value
 * @returns the picker's day: a Moment at local midnight of the same day
 */
const toPickerDay = (day: Date): Moment => moment(denormalizeDate(day));

/**
 * Takes a day from the picker
 * @param day the picker's day, a Moment in local time
 * @returns its local calendar day as a date-only value
 */
const fromPickerDay = (day: Moment): Date => normalizeDate(day.toDate());

/**
 * Takes a value the picker validated or accepted
 * @param value the picker's value
 * @returns its day as a date-only value; `null` for an empty or invalid one
 */
const fromPickerValue = (value: Moment | null): Date | null =>
	value?.isValid() ? fromPickerDay(value) : null;

/**
 * Hands a date-only bound to the picker. The Moment is only rebuilt when the
 * day changes, not for every new Date of the same day.
 * @param day the date-only value, if any
 * @returns the picker's day; `undefined` without a valid day
 */
const usePickerDay = (day: Date | undefined): Moment | undefined => {
	const time = day?.getTime();
	return useMemo(
		() =>
			time === undefined || Number.isNaN(time)
				? undefined
				: toPickerDay(new Date(time)),
		[time],
	);
};

/**
 * Hands a callback that takes a date-only value to the picker
 * @param callback the callback, if any
 * @returns a callback that takes the picker's day; `undefined` without one
 */
const useDayCallback = <T,>(
	callback: ((day: Date) => T) | undefined,
): ((day: Moment) => T) | undefined =>
	useMemo(
		() => callback && ((day: Moment) => callback(fromPickerDay(day))),
		[callback],
	);

/**
 * A date-only input: LocalizedKeyboardDatePicker whose dates are date-only
 * `Date`s (12:00 UTC, the UTC parts carry the day; see
 * `docs/DateOnlyValues.md`) instead of MUI's `Moment`s. That goes for every
 * date it takes or gives: `value`, `onChange`, `minDate`, `maxDate`,
 * `referenceDate`, `shouldDisableDate`/`Month`/`Year`, `onAccept`, `onError`,
 * `onMonthChange`, `onYearChange` and `dayOfWeekFormatter`. `slots`,
 * `slotProps` and `viewRenderers` are MUI's and see `Moment`s;
 * `slots.textField` defaults to the components-care text field
 * (`PickersTextFieldWithHelp`, with the Clear button on touch devices, the
 * info button of `openInfo` and the label always above the field), and one
 * passed by the consumer replaces it.
 * There is no `defaultValue`: the input is always controlled. There is no
 * `timezone` either: the field shows and reports the stored calendar day in
 * every timezone, also when the theme sets one for the date pickers (the
 * `defaultProps.timezone` of `CcLocalizedKeyboardDatePicker` or
 * `MuiDatePicker`).
 */
const DateInput = (
	props: DateInputProps & Omit<DatePickerProps, PickerOmittedProps>,
) => {
	const {
		value,
		onChange,
		hideDisabledIcon,
		openInfo,
		required,
		error,
		fullWidth,
		onBlur,
		helperText,
		minDate,
		maxDate,
		referenceDate,
		shouldDisableDate,
		shouldDisableMonth,
		shouldDisableYear,
		onAccept,
		onError,
		onMonthChange,
		onYearChange,
		dayOfWeekFormatter,
		...muiProps
	} = props;

	// the picker compares its value by reference, so building the moment during
	// render would rebuild the field's sections on every unrelated re-render
	const pickerValue = useMemo(
		() => (value ? toPickerDay(value) : null),
		[value],
	);
	// The entry that is no valid day (02/31) the picker reported last, which
	// only `publishIntermediateValues` passes on: the consumer gets `null` for
	// it, and the field gets the entry back in place of that `null`, as if the
	// consumer held it. Handed the `null`, the field would lose the next
	// keystroke that makes another such entry (02/30 to 02/31), as its value
	// would not change.
	const [invalidEntry, setInvalidEntry] = useState<Moment | null>(null);
	// a day handed in replaces it, so a `null` handed in later empties the field
	if (invalidEntry && value) setInvalidEntry(null);
	const fieldValue = value ? pickerValue : invalidEntry;
	const handleChange = useCallback(
		(date: Moment | null) => {
			setInvalidEntry(date?.isValid() === false ? date : null);
			onChange(fromPickerValue(date));
		},
		[onChange],
	);
	// the touch Clear button of the components-care text field: it reports
	// what MUI's own clear button of the field reports, an empty value being
	// valid, to onChange and then to onAccept
	const handleClear = useCallback(() => {
		handleChange(null);
		onAccept?.(null, { validationError: null, source: "unknown" });
	}, [handleChange, onAccept]);
	const pickerMinDate = usePickerDay(minDate);
	const pickerMaxDate = usePickerDay(maxDate);
	const pickerReferenceDate = usePickerDay(referenceDate);
	const pickerShouldDisableDate = useDayCallback(shouldDisableDate);
	const pickerShouldDisableMonth = useDayCallback(shouldDisableMonth);
	const pickerShouldDisableYear = useDayCallback(shouldDisableYear);
	const pickerOnMonthChange = useDayCallback(onMonthChange);
	const pickerOnYearChange = useDayCallback(onYearChange);
	const pickerDayOfWeekFormatter = useDayCallback(dayOfWeekFormatter);
	const pickerOnAccept = useMemo(
		() =>
			onAccept &&
			((
				accepted: Moment | null,
				context: PickerChangeHandlerContext<DateValidationError>,
			) => onAccept(fromPickerValue(accepted), context)),
		[onAccept],
	);
	const pickerOnError = useMemo(
		() =>
			onError &&
			((reason: DateValidationError, validated: Moment | null) =>
				onError(reason, fromPickerValue(validated))),
		[onError],
	);
	// an explicit `textField: undefined` means the default, as it does to MUI
	const textField = muiProps.slots?.textField ?? PickersTextFieldWithHelp;

	return (
		<LocalizedKeyboardDatePicker
			{...muiProps}
			value={fieldValue}
			onChange={handleChange}
			minDate={pickerMinDate}
			maxDate={pickerMaxDate}
			referenceDate={pickerReferenceDate}
			shouldDisableDate={pickerShouldDisableDate}
			shouldDisableMonth={pickerShouldDisableMonth}
			shouldDisableYear={pickerShouldDisableYear}
			onAccept={pickerOnAccept}
			onError={pickerOnError}
			onMonthChange={pickerOnMonthChange}
			onYearChange={pickerOnYearChange}
			dayOfWeekFormatter={pickerDayOfWeekFormatter}
			// the picker's days are local (toPickerDay, fromPickerDay); another
			// timezone, passed in spite of the type or set in the theme's
			// defaultProps, would shift the day shown and the day reported
			timezone="system"
			hideDisabledIcon={hideDisabledIcon}
			required={required}
			error={error}
			fullWidth={fullWidth}
			onBlur={onBlur}
			// the consumer's slots come last, so one it passes wins over the default
			// text field (as for DateTimeInput); slotProps are merged below
			slots={{
				...muiProps.slots,
				textField,
			}}
			slotProps={{
				...muiProps.slotProps,
				textField: (ownerState) => {
					const textFieldSlotPropsProp = accessSlotProps(
						ownerState,
						muiProps.slotProps?.textField,
					) as PickersTextFieldProps;
					return {
						// customHandleClear is the components-care text field's own prop, so
						// only the field that reads it gets it; another one would pass it on
						// to the DOM and React would log an error
						...(textField === PickersTextFieldWithHelp
							? { customHandleClear: handleClear }
							: {}),
						...textFieldSlotPropsProp,
						// only where the caller gave one, so a helper text or an openInfo
						// passed through slotProps.textField is not overwritten with
						// undefined, and a text field swapped in for ours is not handed an
						// openInfo it would pass on to the DOM
						...(helperText === undefined ? {} : { helperText }),
						...(openInfo === undefined ? {} : { openInfo }),
					};
				},
			}}
		/>
	);
};

export default React.memo(DateInput);
