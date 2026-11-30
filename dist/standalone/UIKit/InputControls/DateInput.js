import { jsx as _jsx } from "react/jsx-runtime";
import React, { useCallback, useMemo, useState } from "react";
import PickersTextFieldWithHelp from "../PickersTextFieldWithHelp";
import { denormalizeDate, normalizeDate } from "../../../utils/dateOnlyUtils";
import moment from "moment";
import LocalizedKeyboardDatePicker from "../../LocalizedDateTimePickers/LocalizedKeyboardDatePicker";
import accessSlotProps from "../../../utils/internal/accessSlotProps";
/**
 * Hands a date-only value to the picker
 * @param day the date-only value
 * @returns the picker's day: a Moment at local midnight of the same day
 */
const toPickerDay = (day) => moment(denormalizeDate(day));
/**
 * Takes a day from the picker
 * @param day the picker's day, a Moment in local time
 * @returns its local calendar day as a date-only value
 */
const fromPickerDay = (day) => normalizeDate(day.toDate());
/**
 * Takes a value the picker validated or accepted
 * @param value the picker's value
 * @returns its day as a date-only value; `null` for an empty or invalid one
 */
const fromPickerValue = (value) => value?.isValid() ? fromPickerDay(value) : null;
/**
 * Hands a date-only bound to the picker. The Moment is only rebuilt when the
 * day changes, not for every new Date of the same day.
 * @param day the date-only value, if any
 * @returns the picker's day; `undefined` without a valid day
 */
const usePickerDay = (day) => {
    const time = day?.getTime();
    return useMemo(() => time === undefined || Number.isNaN(time)
        ? undefined
        : toPickerDay(new Date(time)), [time]);
};
/**
 * Hands a callback that takes a date-only value to the picker
 * @param callback the callback, if any
 * @returns a callback that takes the picker's day; `undefined` without one
 */
const useDayCallback = (callback) => useMemo(() => callback && ((day) => callback(fromPickerDay(day))), [callback]);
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
const DateInput = (props) => {
    const { value, onChange, hideDisabledIcon, openInfo, required, error, fullWidth, onBlur, helperText, minDate, maxDate, referenceDate, shouldDisableDate, shouldDisableMonth, shouldDisableYear, onAccept, onError, onMonthChange, onYearChange, dayOfWeekFormatter, ...muiProps } = props;
    // the picker compares its value by reference, so building the moment during
    // render would rebuild the field's sections on every unrelated re-render
    const pickerValue = useMemo(() => (value ? toPickerDay(value) : null), [value]);
    // The entry that is no valid day (02/31) the picker reported last, which
    // only `publishIntermediateValues` passes on: the consumer gets `null` for
    // it, and the field gets the entry back in place of that `null`, as if the
    // consumer held it. Handed the `null`, the field would lose the next
    // keystroke that makes another such entry (02/30 to 02/31), as its value
    // would not change.
    const [invalidEntry, setInvalidEntry] = useState(null);
    // a day handed in replaces it, so a `null` handed in later empties the field
    if (invalidEntry && value)
        setInvalidEntry(null);
    const fieldValue = value ? pickerValue : invalidEntry;
    const handleChange = useCallback((date) => {
        setInvalidEntry(date?.isValid() === false ? date : null);
        onChange(fromPickerValue(date));
    }, [onChange]);
    const pickerMinDate = usePickerDay(minDate);
    const pickerMaxDate = usePickerDay(maxDate);
    const pickerReferenceDate = usePickerDay(referenceDate);
    const pickerShouldDisableDate = useDayCallback(shouldDisableDate);
    const pickerShouldDisableMonth = useDayCallback(shouldDisableMonth);
    const pickerShouldDisableYear = useDayCallback(shouldDisableYear);
    const pickerOnMonthChange = useDayCallback(onMonthChange);
    const pickerOnYearChange = useDayCallback(onYearChange);
    const pickerDayOfWeekFormatter = useDayCallback(dayOfWeekFormatter);
    const pickerOnAccept = useMemo(() => onAccept &&
        ((accepted, context) => onAccept(fromPickerValue(accepted), context)), [onAccept]);
    const pickerOnError = useMemo(() => onError &&
        ((reason, validated) => onError(reason, fromPickerValue(validated))), [onError]);
    // an explicit `textField: undefined` means the default, as it does to MUI
    const textField = muiProps.slots?.textField ?? PickersTextFieldWithHelp;
    return (_jsx(LocalizedKeyboardDatePicker, { ...muiProps, value: fieldValue, onChange: handleChange, minDate: pickerMinDate, maxDate: pickerMaxDate, referenceDate: pickerReferenceDate, shouldDisableDate: pickerShouldDisableDate, shouldDisableMonth: pickerShouldDisableMonth, shouldDisableYear: pickerShouldDisableYear, onAccept: pickerOnAccept, onError: pickerOnError, onMonthChange: pickerOnMonthChange, onYearChange: pickerOnYearChange, dayOfWeekFormatter: pickerDayOfWeekFormatter, 
        // the picker's days are local (toPickerDay, fromPickerDay); another
        // timezone, passed in spite of the type or set in the theme's
        // defaultProps, would shift the day shown and the day reported
        timezone: "system", hideDisabledIcon: hideDisabledIcon, required: required, error: error, fullWidth: fullWidth, onBlur: onBlur, 
        // the consumer's slots come last, so one it passes wins over the default
        // text field (as for DateTimeInput); slotProps are merged below
        slots: {
            ...muiProps.slots,
            textField,
        }, slotProps: {
            ...muiProps.slotProps,
            textField: (ownerState) => {
                const textFieldSlotPropsProp = accessSlotProps(ownerState, muiProps.slotProps?.textField);
                return {
                    // customHandleClear is the components-care text field's own prop, so
                    // only the field that reads it gets it; another one would pass it on
                    // to the DOM and React would log an error
                    ...(textField === PickersTextFieldWithHelp
                        ? { customHandleClear: () => handleChange(null) }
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
        } }));
};
export default React.memo(DateInput);
