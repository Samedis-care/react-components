// MUI types every date of the props as its PickerValidDate, which stays `any`
// in a program that loads no date adapter's types. This loads AdapterMoment's,
// and keeps the reference in the declaration file the library ships, so an
// app that imports the picker gets its dates typed as Moment.
/// <reference types="@mui/x-date-pickers/AdapterMoment" preserve="true" />
import React, { useCallback, useMemo } from "react";
import {
	DatePicker,
	DatePickerProps,
	LocalizationProvider,
} from "@mui/x-date-pickers";
import type {
	DateValidationError,
	PickerChangeHandlerContext,
	PickerValidDate,
} from "@mui/x-date-pickers";
import { TextFieldProps } from "@mui/material";
import useCCThemeProps from "../../utils/internal/useCCThemeProps";
import { MuiFieldStateProps, withMuiFieldState } from "../UIKit/MuiFieldState";
import usePickerLocaleText from "./usePickerLocaleText";
import accessSlotProps from "../../utils/internal/accessSlotProps";
import { TextFieldWithHelpProps } from "../UIKit/TextFieldWithHelp";
import usePickerDraft from "./usePickerDraft";
import usePickerValidationError from "./usePickerValidationError";
import usePickerErrorMessage from "./usePickerErrorMessage";
import usePickerTimezone from "./usePickerTimezone";
import withAccessibleError from "./withAccessibleError";
import withRequiredSections from "./withRequiredSections";
import useFieldBlur from "./useFieldBlur";
import withFieldName from "./withFieldName";
import withFittingSections from "./withFittingSections";
import withReportWhenDone from "./withReportWhenDone";
import calendarNameSlotProps from "./calendarNameSlotProps";
import calendarFocusRingSlotProps from "./calendarFocusRingSlotProps";
import mobileDialogFitSlotProps from "./mobileDialogFitSlotProps";
import OpenPickerButton from "./OpenPickerButton";
import usePickerOpen from "./usePickerOpen";

/**
 * Props of a date picker typed into with the keyboard: MUI's `DatePicker`,
 * whose field writes the date as MUI's does, in the format for its `views` in
 * the adapter's locale (`L` with moment for the default views), or in
 * `format`.
 *
 * Its texts (the names of the field's sections, of the button that opens the
 * calendar and of the calendar's controls, the mobile dialog's title and
 * buttons) are MUI's for the components-care language, English for a
 * language MUI ships none for. A text the app sets for MUI's pickers, in the
 * theme (`components.MuiLocalizationProvider.defaultProps.localeText`) or on
 * a `LocalizationProvider` above the picker, takes the place of the
 * language's, as it takes the place of MUI's English one for MUI's own
 * pickers, and the picker's `localeText` goes over both. The texts the app
 * does not set follow the language when it changes (see
 * `usePickerLocaleText`).
 *
 * While the picker's own validation rejects the date the field shows
 * (`minDate`, `maxDate`, `disablePast`, `disableFuture`, `shouldDisableDate`,
 * an impossible date such as 02/31), the field says why in a message under it,
 * in the components-care language: "Enter a date on or after 01/01/2020". The
 * limit is written as the field writes the date, in the timezone the field
 * shows it in (`timezone`, else the date's own), in which MUI compares them.
 * The message takes the place of `slotProps.textField.helperText` and is the
 * field's description. A rejection that comes up while the user is in the
 * field shows once focus leaves it, so a year typed through 0002 does not
 * flash it; one that comes up while the user is elsewhere (a date set from
 * outside, a changed `minDate`) shows at once. It goes as soon as the date is
 * valid. A caller that sets `error` (also to `false`) decides the error state
 * and its text itself, and gets no message: to show a text of its own, set
 * `error` from `onError` and pass that text as `helperText`.
 *
 * Keyboard focus shows as a 2px ring in `palette.primary.main` on the button
 * that opens the calendar and on every control of the open calendar, the
 * desktop popup and the mobile dialog alike, where MUI shows only a faint
 * tint or a ripple (see `calendarFocusRingSlotProps`). When the theme sets
 * MUI's `focusVisible` ring, that ring is the one shown. The ring comes with
 * the default `slots.openPickerButton`, which a caller's own button replaces,
 * and goes into `slotProps.layout.sx`, which keeps a caller's layout slot
 * props and puts a caller's `sx` after it.
 *
 * The content of the mobile dialog takes the width the dialog has: where the
 * dialog scrolls up and down with a scrollbar that takes room (classic
 * scrollbars, as on Windows), its calendar takes the width the scrollbar
 * leaves of a 320px dialog, where MUI's would scroll sideways (see
 * `mobileDialogFitSlotProps`). This goes into `slotProps.mobilePaper.sx`,
 * which keeps a caller's mobile paper slot props and puts a caller's `sx`
 * after it.
 *
 * Without `fullWidth` the field is as wide as its sections need, at least
 * MUI's 182px: where the date needs more (a long `format`, or the user's
 * text spacing, WCAG 1.4.12), the field grows rather than cutting off its
 * end behind the calendar button. With `fullWidth` it takes the width of its
 * container, as in MUI (see `withFittingSections`).
 *
 * The calendar closes when `disabled` or `readOnly` turns on while it is
 * open, where MUI leaves it open with every day disabled. It closes as a
 * click outside closes it: the date picked in it is kept and reported (see
 * `onChange`), and `onClose` is called. It stays closed once both are off
 * again. A controlled `open` shows the calendar only while neither is set
 * (see `usePickerOpen`).
 *
 * Its default props come from the theme's
 * `components.CcLocalizedKeyboardDatePicker.defaultProps`, such as
 * `hideDisabledIcon`; a prop passed to the picker takes their place.
 *
 * Every date the picker takes or reports is a `Moment`, or `null` for no
 * date: `value`, `defaultValue`, `referenceDate`, `minDate`, `maxDate`, and
 * the dates `onChange`, `onAccept` and `shouldDisableDate` get. MUI types
 * them as its `PickerValidDate`; importing the picker loads the types of
 * MUI's `AdapterMoment`, the adapter `Framework` provides, which make that a
 * `Moment` in the whole program, for MUI's own pickers too. The `ref` is the
 * field's root `div`.
 */
export interface LocalizedKeyboardDatePickerProps
	extends DatePickerProps, Pick<TextFieldWithHelpProps, "disableClearable"> {
	/**
	 * Renders no button that opens the calendar while the picker is `disabled`
	 * or `readOnly`, as MUI's `disableOpenPicker` does: the field shows its date
	 * without the greyed calendar button, which could not be pressed, and a
	 * screen reader finds no unavailable button in it. A caller's own
	 * `slots.openPickerButton` is not rendered either. An enabled picker keeps
	 * its button. Default `false`: a disabled or read-only picker shows a
	 * disabled button, as MUI's pickers do. An app sets it for every such
	 * picker in the theme's `components.CcLocalizedKeyboardDatePicker.defaultProps`,
	 * and for the other pickers in those of `CcLocalizedDatePicker` and
	 * `CcLocalizedDateTimePicker`.
	 */
	hideDisabledIcon?: boolean;
	/**
	 * How the field writes the date: a format string of the date adapter, such
	 * as `"YYYY-MM-DD"` with moment. Default: MUI's for the `views`, in the
	 * adapter's locale: `L` with moment for the default views (`08/01/2026` in
	 * English, `01.08.2026` in German), the month and the year for
	 * `["month", "year"]` (`August 2026`). The picker's message writes its date
	 * limits in it too.
	 */
	format?: DatePickerProps["format"];
	/**
	 * The accessible name of the picker, for a picker without a visible
	 * `label`, such as the translated purpose of the date ("From", "To"). It
	 * names the field (its `role="group"`, which a screen reader announces when
	 * focus enters a section) and the open calendar dialog: the desktop popup
	 * and the mobile dialog, also while the mobile dialog shows its title
	 * ("Select date"). A visible `label` takes its place, as in MUI: the label
	 * names the field and the desktop popup, and the mobile dialog's title
	 * names the mobile dialog. Default: none. A picker with neither has an
	 * unnamed field, and its calendar is named after MUI's title of the mobile
	 * dialog, "Select date".
	 */
	"aria-label"?: string;
	/**
	 * Marks the field required: an asterisk after the label, `required` on the
	 * hidden input and `aria-required` on every section, so screen readers
	 * announce it. When set, also to `false`, it takes precedence over
	 * `slotProps.textField.required`; leave it undefined to use that.
	 */
	required?: TextFieldProps["required"];
	/**
	 * Forces the error state of the field: red outline and label, and
	 * `aria-invalid` on the field group and on every section, so a screen reader
	 * announces it while the user types. When set, also to `false`, it replaces
	 * the picker's own validation state, which is used while it is undefined,
	 * and with it the picker's own message under the field. Takes precedence
	 * over `slotProps.textField.error` when set.
	 */
	error?: TextFieldProps["error"];
	/**
	 * Lets the field fill the width of its container. Without it the field is
	 * as wide as its sections need, at least MUI's 182px for them. When set,
	 * also to `false`, it takes precedence over `slotProps.textField.fullWidth`;
	 * leave it undefined to use that (MUI's default: `false`).
	 */
	fullWidth?: TextFieldProps["fullWidth"];
	/**
	 * Called once focus leaves the field: from a section, the open-picker button,
	 * another adornment or the open calendar to anything outside the field and
	 * its open calendar (a click on another control while the calendar is open
	 * counts). Moving between those is not leaving. Receives a blur event of the
	 * field's input root (`role="group"`), which carries `name` as `data-name`,
	 * so Form's `handleBlur` can be passed as it is; `target` is the element that
	 * lost focus, also one in the calendar.
	 */
	onBlur?: TextFieldProps["onBlur"];
	/**
	 * Called once the user is done with the date: when focus leaves the field
	 * (right before `onBlur`), on Enter in the field, and when the calendar
	 * accepts a date (a day picked in the desktop calendar, OK in the mobile
	 * dialog, or the calendar closed with Escape, a click outside it or the
	 * picker getting disabled or read-only, which keeps the date picked in it,
	 * as in MUI). It gets the date the field shows, if the picker accepts it,
	 * or `null` for an empty field, and only if that differs from the date
	 * reported last or handed in as `value` since. A picker that unmounts
	 * before the user is done (a dialog closed by a keyboard shortcut, a
	 * navigation), which fires no blur, reports that date as it unmounts,
	 * without calling `onBlur`.
	 * Not reported are the dates the field passes through while the user types
	 * (a half-typed year, the dates on the way while a day, month or year is
	 * retyped, the `null` of a section deleted to retype it), an entry the
	 * picker rejects (see `onError`), and a day picked in the mobile dialog
	 * until OK; Cancel there reports nothing. So a form, its dirty state and its
	 * save button see a typed date once the user leaves the field or presses
	 * Enter. Moving to a button of the field (the open-picker button, an
	 * adornment) is not leaving it. With `publishIntermediateValues` it is
	 * called for every change instead.
	 * @param value The date, or `null`
	 * @param context MUI's context: `validationError` (`null`, the date being
	 * accepted) and `source`
	 */
	onChange?: DatePickerProps["onChange"];
	/**
	 * Called with every date reported to `onChange`, right after it and with
	 * the same arguments: once the user is done with the date (see `onChange`),
	 * with a date the picker accepts or `null` for an empty field. Unlike MUI's
	 * `onAccept`, it is not called for every change of the field, so it gets
	 * neither the dates the field passes through while the user types (the
	 * years 0002, 0020 and 0203 on the way to 2030) nor an entry the picker
	 * rejects (see `onError`). With `publishIntermediateValues` it is MUI's
	 * `onAccept`: called for every change of the field and for a date the
	 * calendar accepts, entries the picker rejects included, with their reason
	 * in `context.validationError`.
	 * @param value The date, or `null`
	 * @param context MUI's context: `validationError` (`null`, the date being
	 * accepted) and `source`
	 */
	onAccept?: DatePickerProps["onAccept"];
	/**
	 * Report every change at once, rather than a date once the user is done
	 * with it (see `onChange`): every keystroke, entries the picker rejects
	 * included, to `onChange` and `onAccept`, as MUI's own picker does. Default
	 * `false`. See {@link usePickerDraft}.
	 */
	publishIntermediateValues?: boolean;
}

export type LocalizedKeyboardDatePickerClassKey = never;

const LocalizedKeyboardDatePicker = (
	inProps: LocalizedKeyboardDatePickerProps,
	ref: React.ForwardedRef<HTMLDivElement>,
) => {
	const props = useCCThemeProps({
		props: inProps,
		name: "CcLocalizedKeyboardDatePicker",
	});
	const {
		hideDisabledIcon,
		required,
		error,
		fullWidth,
		onBlur,
		disableClearable,
		publishIntermediateValues,
		"aria-label": ariaLabel,
		...otherProps
	} = props;
	// with hideDisabledIcon, a picker whose calendar cannot be opened renders
	// no button for it, where MUI renders a disabled one
	const hideOpenPicker =
		!!hideDisabledIcon && (!!otherProps.disabled || !!otherProps.readOnly);
	const consumerSlots = otherProps.slots;
	// the caller's slots come after the open button with its focus ring, so a
	// button it passes wins
	const slots = useMemo(
		() => ({ openPickerButton: OpenPickerButton, ...consumerSlots }),
		[consumerSlots],
	);
	// the language's texts, under the app's, see usePickerLocaleText
	const localeText = usePickerLocaleText();
	const draft = usePickerDraft(
		otherProps.value,
		otherProps.onChange,
		publishIntermediateValues,
		otherProps.defaultValue,
		otherProps.onAccept,
	);
	// the timezone the field shows the date in, as MUI picks it
	const fieldTimezone = usePickerTimezone({
		timezone: otherProps.timezone,
		value: draft.value,
		defaultValue: otherProps.defaultValue,
		referenceDate: otherProps.referenceDate,
	});
	const validation = usePickerValidationError(otherProps.onError);
	const errorMessage = usePickerErrorMessage(validation.shownError, {
		minDate: otherProps.minDate,
		maxDate: otherProps.maxDate,
		format: otherProps.format,
		timezone: fieldTimezone.timezone,
	});
	const { withFieldBlur, withMobileDialogMark } = useFieldBlur();

	const { onChange: draftOnChange } = draft;
	const { follow: followTimezone } = fieldTimezone;
	const handleChange = useCallback(
		(
			value: PickerValidDate | null,
			context: PickerChangeHandlerContext<DateValidationError>,
		) => {
			followTimezone(value);
			draftOnChange(value, context);
		},
		[followTimezone, draftOnChange],
	);

	const { settle } = draft;
	const consumerOnOpen = otherProps.onOpen;
	const handleOpen = useCallback(() => {
		// the calendar renders from the value it is given, so a half-typed date
		// would open it on a year nothing is selectable in
		settle();
		consumerOnOpen?.();
	}, [settle, consumerOnOpen]);
	// closes the calendar when the picker gets disabled or read-only
	const openState = usePickerOpen({
		open: otherProps.open,
		onOpen: handleOpen,
		onClose: otherProps.onClose,
		// reports the date picked in the calendar, as a click outside does
		onDismiss: draft.finish,
		disabled: otherProps.disabled,
		readOnly: otherProps.readOnly,
	});

	// names the open calendar: the desktop popup and the mobile dialog's paper
	const calendarName = calendarNameSlotProps(otherProps.slotProps, {
		name: ariaLabel,
		hasLabel: !!otherProps.label,
		fallbackName:
			otherProps.localeText?.toolbarTitle ?? localeText?.datePickerToolbarTitle,
	});
	return (
		<LocalizationProvider localeText={localeText}>
			<DatePicker
				{...otherProps}
				ref={ref}
				value={draft.value}
				onChange={handleChange}
				open={openState.open}
				onOpen={openState.onOpen}
				onClose={openState.onClose}
				// reports a date the calendar accepted at once, and passes what is
				// reported to the caller's onAccept, see onAccept
				onAccept={draft.accept}
				onError={validation.onError}
				// undefined unless hidden or given, so MUI's theme default applies
				disableOpenPicker={hideOpenPicker || otherProps.disableOpenPicker}
				slots={slots}
				slotProps={{
					...otherProps.slotProps,
					...calendarName,
					...calendarFocusRingSlotProps(otherProps.slotProps),
					// on the mobile dialog's paper, which carries its name
					...mobileDialogFitSlotProps({
						...otherProps.slotProps,
						...calendarName,
					}),
					// focus in the mobile dialog is the field's, see useFieldBlur
					dialog: withMobileDialogMark(otherProps.slotProps?.dialog),
					textField: (ownerState) => {
						const textFieldProps = accessSlotProps(
							ownerState,
							otherProps.slotProps?.textField,
						);
						const fieldProps = withAccessibleError(
							validation.hasValidationError,
							withRequiredSections({
								...textFieldProps,
								// only where the caller actually gave one, so a value passed
								// through slotProps.textField is not overwritten with undefined
								...(required === undefined ? {} : { required }),
								...(error === undefined ? {} : { error }),
								...(fullWidth === undefined ? {} : { fullWidth }),
								// called once focus leaves the field, see withFieldBlur
								onBlur: (event: React.FocusEvent<HTMLInputElement>) => {
									validation.onFieldLeave();
									textFieldProps?.onBlur?.(event);
									onBlur?.(event);
								},
								// disableClearable suppresses the clear button that our
								// TextFieldWithHelp based fields render on touch devices. It is
								// sent only when the caller set it, so a text field swapped in
								// for ours is not handed a prop it would pass on to the DOM.
								...(disableClearable === undefined ? {} : { disableClearable }),
							}),
							errorMessage,
						);
						return withFieldBlur(
							ownerState,
							withFieldName(
								withFittingSections(withReportWhenDone(fieldProps, draft)),
								ariaLabel,
							),
							{
								name: otherProps.name,
								onFieldFocus: validation.onFieldFocus,
							},
						);
					},
				}}
			/>
		</LocalizationProvider>
	);
};

// withMuiFieldState hands the ref on to the picker, and the picker to MUI's,
// which puts it on the field's root div, but it types its result as a plain
// component type, whose ref would be a class instance
const LocalizedKeyboardDatePickerWithFieldState = withMuiFieldState(
	React.forwardRef(LocalizedKeyboardDatePicker),
) as React.ForwardRefExoticComponent<
	LocalizedKeyboardDatePickerProps &
		MuiFieldStateProps &
		React.RefAttributes<HTMLDivElement>
>;

export default React.memo(LocalizedKeyboardDatePickerWithFieldState);
