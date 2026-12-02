import { useCallback, useState } from "react";
import { usePickerAdapter } from "@mui/x-date-pickers";
import type {
	MuiPickersAdapter,
	PickersTimezone,
	PickerValidDate,
} from "@mui/x-date-pickers";

/**
 * The timezone of a value, as MUI's value manager reads it: none for an empty
 * or invalid value
 * @param adapter The picker adapter
 * @param value The value
 * @returns The value's timezone, `null` for none
 */
const timezoneOf = (
	adapter: MuiPickersAdapter,
	value: PickerValidDate | null | undefined,
): PickersTimezone | null =>
	value != null && adapter.isValid(value) ? adapter.getTimezone(value) : null;

/** The picker props that decide the timezone its field shows */
export interface PickerTimezoneProps {
	/** The picker's `timezone` prop */
	timezone: PickersTimezone | undefined;
	/**
	 * The value handed to MUI's picker, `undefined` for an uncontrolled picker
	 */
	value: PickerValidDate | null | undefined;
	/** The picker's `defaultValue`: what an uncontrolled picker starts with */
	defaultValue: PickerValidDate | null | undefined;
	/** The picker's `referenceDate` */
	referenceDate: PickerValidDate | undefined;
}

/** What `usePickerTimezone` returns */
export interface PickerTimezoneResult {
	/** The timezone the field shows its value in */
	timezone: PickersTimezone;
	/**
	 * To be called with every value MUI's picker reports to its `onChange`: an
	 * uncontrolled picker holds that value, and shows it in its timezone. Does
	 * nothing for a controlled picker.
	 */
	follow: (value: PickerValidDate | null) => void;
}

/**
 * The timezone a picker's field shows its value in, picked as MUI picks it:
 * the `timezone` prop, else the timezone of the value the picker holds, else
 * `referenceDate`'s, else `"default"`. The value a picker holds is its `value`
 * while it is controlled; an uncontrolled one holds its `defaultValue`, then
 * each value it reports (see `follow`). An empty or invalid value has no
 * timezone.
 *
 * MUI's validation compares the date the field shows with `minDate`,
 * `maxDate` and the other limits in this timezone, so a message that names a
 * limit writes it in it.
 * @param props The picker's props that decide it
 * @returns The timezone, and the handler that keeps it for an uncontrolled
 * picker
 */
const usePickerTimezone = (
	props: PickerTimezoneProps,
): PickerTimezoneResult => {
	const { timezone, value, defaultValue, referenceDate } = props;
	const adapter = usePickerAdapter();
	const isControlled = value !== undefined;
	// the timezone of the value an uncontrolled picker holds, which MUI keeps
	// in its own state; a string, so a change in the same timezone renders
	// nothing again
	const [uncontrolledTimezone, setUncontrolledTimezone] = useState(() =>
		timezoneOf(adapter, defaultValue),
	);
	const follow = useCallback(
		(newValue: PickerValidDate | null) => {
			if (!isControlled) setUncontrolledTimezone(timezoneOf(adapter, newValue));
		},
		[adapter, isControlled],
	);
	const valueTimezone = isControlled
		? timezoneOf(adapter, value)
		: uncontrolledTimezone;
	return {
		timezone:
			timezone ||
			valueTimezone ||
			(referenceDate ? adapter.getTimezone(referenceDate) : "default"),
		follow,
	};
};

export default usePickerTimezone;
