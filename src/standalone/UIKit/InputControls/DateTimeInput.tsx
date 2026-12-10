import React, { useMemo } from "react";
import {
	DateTimePickerProps,
	PickersTextFieldProps,
} from "@mui/x-date-pickers";
import type {
	DateTimeValidationError,
	PickerChangeHandlerContext,
} from "@mui/x-date-pickers";
import { UIInputProps } from "../CommonStyles";
import LocalizedDateTimePicker, {
	LocalizedDateTimePickerProps,
} from "../../../standalone/LocalizedDateTimePickers/LocalizedDateTimePicker";
import accessSlotProps from "../../../utils/internal/accessSlotProps";
import PickersTextFieldWithHelp, {
	PickersTextFieldWithHelpProps,
} from "../PickersTextFieldWithHelp";

export interface DateTimeInputProps extends UIInputProps {
	/**
	 * Shows an info button ("More information") after the calendar button and
	 * calls this when it is clicked, e.g. to open a dialog that explains the
	 * field. Takes the place of `slotProps.textField.openInfo`, which is used
	 * while this is undefined. A text field passed as `slots.textField` gets it
	 * as its `openInfo` prop while it is set. Default: none, so the field has no
	 * info button.
	 */
	openInfo?: PickersTextFieldWithHelpProps["openInfo"];
	/**
	 * Hides the Clear button of the field. The default `slots.textField`, the
	 * components-care text field, shows that button on touch devices while the
	 * input is controlled (`value` is not `undefined`), shows a date and is
	 * neither disabled nor read-only; pressing it reports `null` (see
	 * `onChange`). An uncontrolled input has none: the picker holds its date
	 * itself, so the button could not empty the field.
	 * @default false
	 */
	disableClearable?: PickersTextFieldWithHelpProps["disableClearable"];
	/**
	 * The accessible name of the input, for one without a visible `label`,
	 * such as the translated purpose of the date ("From", "To"). It names the
	 * field (its `role="group"`, which a screen reader announces when focus
	 * enters a section) and the open calendar dialog. A visible `label` takes
	 * its place, as in MUI. Default: none, so an input without a `label` has an
	 * unnamed field. See `LocalizedDateTimePickerProps["aria-label"]`.
	 */
	"aria-label"?: LocalizedDateTimePickerProps["aria-label"];
	/**
	 * Set required flag for text field input
	 */
	required?: LocalizedDateTimePickerProps["required"];
	/**
	 * Set error flag for text field input
	 */
	error?: LocalizedDateTimePickerProps["error"];
	/**
	 * onBlur callback for the text field input
	 */
	onBlur?: LocalizedDateTimePickerProps["onBlur"];
	/**
	 * Called with the new date and time once the user is done with it: when
	 * focus leaves the field (before `onBlur`), on Enter in the field, when the
	 * calendar accepts it, and as the input unmounts before any of those. Only
	 * a date the picker accepts, or `null` for an empty field, is reported, and
	 * only when it differs from the date reported last or handed in as `value`
	 * since; the dates the field passes through while the user types are not.
	 * See `LocalizedDateTimePickerProps.onChange`.
	 * Also called with `null` at once when the touch Clear button is pressed
	 * (see `disableClearable`), with the context `{ validationError: null,
	 * source: "unknown" }`, as MUI's own clear button of the field reports it.
	 */
	onChange?: LocalizedDateTimePickerProps["onChange"];
	/**
	 * Called with every date and time reported to `onChange`, right after it
	 * and with the same arguments, so never with a value the field passes
	 * through while the user types or one the picker rejects, and with the
	 * `null` of the touch Clear button. See
	 * `LocalizedDateTimePickerProps.onAccept`.
	 */
	onAccept?: LocalizedDateTimePickerProps["onAccept"];
	/**
	 * full width?
	 */
	fullWidth?: LocalizedDateTimePickerProps["fullWidth"];
	/**
	 * Renders no button that opens the calendar while the input is `disabled`
	 * or `readOnly`; the info button of `openInfo` stays. Default: the theme's
	 * `CcLocalizedDateTimePicker` default props, else `false`, a disabled
	 * button as in MUI. See `LocalizedDateTimePickerProps.hideDisabledIcon`.
	 */
	hideDisabledIcon?: LocalizedDateTimePickerProps["hideDisabledIcon"];
	/**
	 * Text below the field: a hint, or the message of a validation error or warning
	 * @remarks The field group's description (`aria-describedby`), so a screen reader
	 *          reads it when the user reaches the field; its color follows `error` and
	 *          `warning`. Takes the place of `slotProps.textField.helperText`, which is
	 *          used while this is undefined. While `error` is unset and the picker's own
	 *          validation rejects the value (`minDateTime`, `minTime`, …), the picker's
	 *          message shows in its place (see `LocalizedDateTimePickerProps`). Default:
	 *          none.
	 */
	helperText?: PickersTextFieldProps["helperText"];
}

const DateTimeInput = (props: DateTimeInputProps & DateTimePickerProps) => {
	const {
		openInfo,
		required,
		error,
		fullWidth,
		onBlur,
		helperText,
		disableClearable,
		...muiProps
	} = props;
	const consumerSlots = muiProps.slots;
	// the consumer's slots come last, so a text field it passes wins
	const slots = useMemo(
		() => ({ textField: PickersTextFieldWithHelp, ...consumerSlots }),
		[consumerSlots],
	);
	// The props only the components-care text field reads, which another one
	// would pass on to the DOM. Its Clear needs a controlled value: the picker
	// holds an uncontrolled one itself, which the button could not empty.
	const { value, onChange, onAccept } = muiProps;
	const clearProps: Partial<PickersTextFieldWithHelpProps> | null =
		slots.textField === PickersTextFieldWithHelp
			? {
					...(value !== undefined && {
						customHandleClear: () => {
							// what MUI's own clear button of the field reports, an empty
							// value being valid
							const context: PickerChangeHandlerContext<DateTimeValidationError> =
								{ validationError: null, source: "unknown" };
							onChange?.(null, context);
							onAccept?.(null, context);
						},
					}),
					...(disableClearable !== undefined && { disableClearable }),
				}
			: null;

	return (
		<LocalizedDateTimePicker
			{...muiProps}
			// the picker owns these four: it builds the text field slot props itself, so
			// passing them down through slotProps.textField would be overwritten there
			required={required}
			error={error}
			fullWidth={fullWidth}
			onBlur={onBlur}
			slots={slots}
			slotProps={{
				...muiProps.slotProps,
				textField: (ownerState) => {
					const orgSlotProps = accessSlotProps(
						ownerState,
						muiProps.slotProps?.textField,
					);
					return {
						...clearProps,
						...orgSlotProps,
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

export default React.memo(DateTimeInput);
