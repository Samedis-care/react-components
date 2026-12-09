import React, { ForwardedRef, useCallback, useRef, useState } from "react";
import { InputAdornment, InputAdornmentProps } from "@mui/material";
import { Clear as ClearIcon, Info as InfoIcon } from "@mui/icons-material";
import {
	InputLabelConfig,
	UIInputProps,
	UiKitPickersTextField,
} from "./CommonStyles";
import isTouchDevice from "../../utils/isTouchDevice";
import accessSlotProps from "../../utils/internal/accessSlotProps";
import { withMuiFieldState } from "./MuiFieldState";
import useCCTranslations from "../../utils/useCCTranslations";
import {
	PickersSectionListRef,
	PickersTextFieldProps,
} from "@mui/x-date-pickers";
import { useRefComposer } from "react-ref-composer";
import FieldAdornmentButton from "./FieldAdornmentButton";

export interface PickersTextFieldWithHelpProps extends UIInputProps {
	/**
	 * Renders a "More information" button at the end of the field and calls
	 * this when it is clicked, e.g. to open a dialog with information about the
	 * field. Focus stays on the button, so such a dialog returns it there when
	 * it closes. Default: none, so the field has no info button.
	 */
	openInfo?: () => void;
	/**
	 * Clears the picker's value, e.g. `() => onChange(null)`: called without
	 * arguments when the touch Clear button is pressed. Focus then moves to the
	 * date's first section, as after the clear button of MUI X's own fields,
	 * since the Clear button goes away with the value. The field holds no value
	 * of its own to clear, so without this there is no Clear button. DateInput
	 * and DateTimeInput pass it. Default: none.
	 */
	customHandleClear?: () => void;
	/**
	 * Hides the Clear button. That button is only rendered on touch devices,
	 * with `customHandleClear`, while the field has a value and is neither
	 * disabled nor read-only (the picker's `readOnly`, which reaches the field
	 * as `slotProps.input.readOnly`).
	 * @default false
	 */
	disableClearable?: boolean;
}

export const UiKitPickersTextFieldWithState = withMuiFieldState(
	UiKitPickersTextField,
) as typeof UiKitPickersTextField;
const TextFieldWithHelp: React.ForwardRefExoticComponent<
	PickersTextFieldWithHelpProps &
		PickersTextFieldProps &
		React.RefAttributes<HTMLDivElement>
> = React.forwardRef(function PickersTextFieldWithHelpInner(
	props: PickersTextFieldWithHelpProps & PickersTextFieldProps,
	ref: ForwardedRef<HTMLDivElement>,
) {
	const {
		openInfo,
		customHandleClear,
		disableClearable,
		warning,
		dirty,
		onChange,
		onClick,
		...muiProps
	} = props;
	const { t } = useCCTranslations();

	// handle clear

	const [hasInputValue, setHasInputValue] = useState<boolean>(
		!!muiProps.defaultValue,
	);
	const hasValue = muiProps.value == null ? hasInputValue : !!muiProps.value;

	const composeSectionListRef = useRefComposer<PickersSectionListRef>();
	const sectionListRef = useRef<PickersSectionListRef>(null);

	const handleClear = useCallback(
		(evt: React.MouseEvent) => {
			evt.stopPropagation();
			if (!customHandleClear) return;
			customHandleClear();
			// the Clear button unmounts with the value: keep focus in the field
			sectionListRef.current?.getSectionContent(0)?.focus();
		},
		[customHandleClear],
	);

	// keep "hasValue" up to date

	const handleChange = useCallback(
		(evt: React.ChangeEvent<HTMLInputElement>) => {
			if (onChange) onChange(evt);
			setHasInputValue(!!evt.target.value);
		},
		[onChange],
	);

	// The field's onClick, which the picker supplies, moves focus into the date's
	// first section unless the field is focused already. A click on a button in
	// an adornment (the info button, a caller's start or end adornment, also when
	// pressed with Enter or Space) bubbles to it and would take the focus away
	// from that button. Only a click on the sections or on the field's own
	// padding reaches it, as for MUI X's mousedown handling and MUI's InputBase,
	// so a click in an adornment does not reach a caller's onClick either.
	const handleClick = useCallback(
		(evt: React.MouseEvent<HTMLDivElement>) => {
			const target = evt.target as Node;
			const sections = sectionListRef.current?.getRoot();
			if (
				target !== evt.currentTarget &&
				sections &&
				!sections.contains(target)
			)
				return;
			onClick?.(evt);
		},
		[onClick],
	);

	// render
	const inputSlotProps = muiProps.slotProps?.input;
	const existingEndAdornment = inputSlotProps?.endAdornment;
	// a read-only picker passes its readOnly as slotProps.input.readOnly
	const showClear =
		isTouchDevice() &&
		!!customHandleClear &&
		hasValue &&
		!muiProps.disabled &&
		!inputSlotProps?.readOnly &&
		!disableClearable;
	const hasEndAdornment = !!(showClear || openInfo || existingEndAdornment);

	return (
		<UiKitPickersTextFieldWithState
			ref={ref}
			{...muiProps}
			warning={warning}
			dirty={dirty}
			onChange={handleChange}
			onClick={handleClick}
			sectionListRef={composeSectionListRef(
				sectionListRef,
				muiProps.sectionListRef,
			)}
			slotProps={{
				...muiProps.slotProps,
				input: {
					...inputSlotProps,
					endAdornment: hasEndAdornment ? (
						<>
							<InputAdornment position={"end"}>
								{showClear && (
									<FieldAdornmentButton
										onClick={handleClear}
										size="small"
										aria-label={t("standalone.uikit.clear")}
									>
										<ClearIcon />
									</FieldAdornmentButton>
								)}
								{typeof existingEndAdornment === "string"
									? existingEndAdornment
									: (
											existingEndAdornment as React.ReactElement<InputAdornmentProps>
										)?.props?.children}
								{openInfo && (
									<FieldAdornmentButton
										onClick={openInfo}
										size="small"
										aria-label={t("standalone.uikit.info")}
									>
										<InfoIcon color={"disabled"} />
									</FieldAdornmentButton>
								)}
							</InputAdornment>
						</>
					) : undefined,
				},
				// an object, resolved from a function form (as MUI's TextField takes it):
				// PickersTextField spreads it and reads its shrink for the outline's notch
				inputLabel: {
					...InputLabelConfig,
					...accessSlotProps(props, muiProps.slotProps?.inputLabel),
				},
			}}
		/>
	);
});

export default React.memo(TextFieldWithHelp) as typeof TextFieldWithHelp;
