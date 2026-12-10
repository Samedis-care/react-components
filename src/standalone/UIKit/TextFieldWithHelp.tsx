import React, {
	ForwardedRef,
	useCallback,
	useId,
	useRef,
	useState,
} from "react";
import {
	InputAdornment,
	InputAdornmentProps,
	InputBaseComponentProps,
	InputLabelProps,
	InputProps,
	TextFieldProps,
} from "@mui/material";
import { Clear as ClearIcon, Info as InfoIcon } from "@mui/icons-material";
import { InputLabelConfig, UIInputProps, UiKitTextField } from "./CommonStyles";
import isTouchDevice from "../../utils/isTouchDevice";
import { withMuiFieldState } from "./MuiFieldState";
import useCCTranslations from "../../utils/useCCTranslations";
import { useRefComposer } from "react-ref-composer";
import accessSlotProps from "../../utils/internal/accessSlotProps";
import FieldAdornmentButton from "./FieldAdornmentButton";

export interface TextFieldWithHelpProps extends UIInputProps {
	/**
	 * Renders an info button ("More information", in the library's language)
	 * at the end of the field, and calls this without arguments when the
	 * button is clicked or pressed with Enter or Space. Showing the information,
	 * e.g. in a dialog, is up to the caller.
	 *
	 * The click stops at the button, as the touch Clear button's does: an
	 * `onClick` of the field or of its ancestors does not run for it (ColorInput
	 * does not open its picker). Focus stays on the button, so a dialog that
	 * gives focus back when it closes, as MUI's Dialog does, returns it there.
	 */
	openInfo?: () => void;
	/**
	 * Replaces what the touch Clear button does: called without arguments
	 * when it is pressed. Without it, the button empties the text input, so
	 * `onChange` receives an event whose `target.value` is `""`.
	 *
	 * Either way, focus then moves to the input (in a `select`, to the
	 * select), since the Clear button goes away with the value.
	 *
	 * A `select` has no such default: it shows the Clear button only when
	 * this is set.
	 */
	customHandleClear?: () => void;
	/**
	 * Hides the Clear button. That button is only rendered on touch devices,
	 * while the field shows a value (`0` included) and its input can be
	 * edited: not while the field is `disabled`, nor while `slotProps.input`
	 * or `slotProps.htmlInput` sets `readOnly` or `disabled`. In a `select`
	 * only with `customHandleClear`.
	 * @default false
	 */
	disableClearable?: boolean;
}

export const UiKitTextFieldWithState = withMuiFieldState(
	UiKitTextField,
) as typeof UiKitTextField;

/**
 * What MUI calls `onChange` with: the event, and in a non-native `select` the element of
 * the chosen option, as MUI's `Select` does. `TextFieldProps` declares the event only.
 */
type ChangeHandlerArgs = [
	event: React.ChangeEvent<HTMLTextAreaElement | HTMLInputElement>,
	...rest: unknown[],
];

/**
 * MUI's `TextField` with an optional info button, a Clear button on touch devices and the
 * field states of {@link withMuiFieldState} (`warning`, `dirty`).
 *
 * Every entry of `slotProps` (`root`, `input`, `inputLabel`, `htmlInput`,
 * `formHelperText`, `select`), as an object or a function, reaches MUI's `TextField`. Three
 * of them are extended: `input` gets the field's end adornment, `htmlInput` the helper
 * text's id (see below) and the ref the Clear button uses, `inputLabel` `shrink: true`,
 * which the caller's own `shrink` overrides. `onChange` gets every argument MUI calls it
 * with: in a non-native `select` the chosen option's element follows the event, as from
 * MUI's `Select`.
 *
 * An `aria-describedby` in `slotProps.htmlInput` describes the input after the helper text,
 * where MUI's `TextField` would let it replace the helper text's id.
 *
 * `aria-label` and `aria-labelledby` name the input, e.g. a search box without a visible
 * label, where MUI's `TextField` puts them on its root div. They go to `slotProps.htmlInput`,
 * whose own `aria-label` or `aria-labelledby` wins. A `select` that is not native names its
 * combobox from `aria-label` and from `slotProps.select.labelId`, which `aria-labelledby`
 * sets unless that slot sets its own.
 *
 * Keyboard focus on the Clear and info buttons shows a 2px outline in
 * `palette.primary.main` around the button, or the ring of the theme's `focusVisible`
 * option when the theme sets one.
 */
const TextFieldWithHelp = React.forwardRef(function TextFieldWithHelpInner(
	props: TextFieldWithHelpProps & TextFieldProps,
	ref: ForwardedRef<HTMLDivElement>,
) {
	const {
		openInfo,
		customHandleClear,
		disableClearable,
		warning,
		dirty,
		onChange,
		// they name the input (see htmlInput and select below), not the root div
		"aria-label": ariaLabel,
		"aria-labelledby": ariaLabelledBy,
		...muiProps
	} = props;
	const { t } = useCCTranslations();

	// MUI's TextField ties the helper text to the input with aria-describedby, which an
	// aria-describedby in slotProps.htmlInput replaces: the field gets MUI's id (the given
	// one, else React's) so the helper text's id is known and can be kept
	const generatedId = useId();
	const id = muiProps.id ?? generatedId;
	const helperTextId =
		muiProps.helperText && id ? `${id}-helper-text` : undefined;

	// handle clear

	// what an uncontrolled field shows: its defaultValue, then what was typed
	const [uncontrolledValue, setUncontrolledValue] = useState<unknown>(
		muiProps.defaultValue,
	);

	const composeRef = useRefComposer<HTMLTextAreaElement | HTMLInputElement>();
	const inputRef = useRef<HTMLTextAreaElement | HTMLInputElement>(null);

	const handleClear = useCallback(
		(evt: React.MouseEvent) => {
			evt.stopPropagation();
			if (customHandleClear) {
				customHandleClear();
				// the Clear button unmounts with the value: keep focus in the field,
				// as the default clear below does
				inputRef.current?.focus();
				return;
			}
			if (!inputRef.current) {
				throw new Error("InputRef not set");
			}

			const proto = (
				muiProps.multiline ? HTMLTextAreaElement : HTMLInputElement
			).prototype;
			// eslint-disable-next-line @typescript-eslint/unbound-method
			const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
				proto,
				"value",
			)?.set;
			if (!nativeInputValueSetter) {
				throw new Error("Native Input Value Setter is undefined");
			}
			nativeInputValueSetter.call(inputRef.current, "");

			const event = new Event("input", { bubbles: true });
			inputRef.current.dispatchEvent(event);
			inputRef.current.blur();
			inputRef.current.focus();
		},
		[muiProps.multiline, customHandleClear],
	);

	// the info button only shows the information: its click does not go on to a
	// click handler of the field (ColorInput's opens its picker), as the Clear
	// button's does not
	const handleInfo = useCallback(
		(evt: React.MouseEvent) => {
			evt.stopPropagation();
			openInfo?.();
		},
		[openInfo],
	);

	// keep "uncontrolledValue" up to date

	const handleChange = useCallback(
		(...args: ChangeHandlerArgs) => {
			const forward: ((...args: ChangeHandlerArgs) => void) | undefined =
				onChange;
			if (forward) forward(...args);
			setUncontrolledValue(args[0].target.value);
		},
		[onChange],
	);

	// render
	const canClear =
		isTouchDevice() &&
		!muiProps.disabled &&
		!disableClearable &&
		// the default clear empties the <input> or <textarea>; a select has
		// neither (its htmlInput ref holds MUI's handle), so it needs a handler
		(!muiProps.select || !!customHandleClear);

	return (
		<UiKitTextFieldWithState
			ref={ref}
			{...muiProps}
			id={id}
			warning={warning}
			dirty={dirty}
			onChange={handleChange}
			slotProps={{
				...muiProps.slotProps,
				input: (props) => {
					const orgSlotProps: InputProps = {
						...accessSlotProps(props, muiProps.slotProps?.input),
					};
					// what the field shows: the controlled value, which MUI takes
					// from slotProps.htmlInput before value, or the uncontrolled one
					const htmlInputProps = accessSlotProps(
						props,
						muiProps.slotProps?.htmlInput,
					) as InputBaseComponentProps | undefined;
					const value: unknown =
						htmlInputProps?.value ?? muiProps.value ?? uncontrolledValue;
					// the input slots can lock the input while the field is not disabled
					const inputLocked = !!(
						orgSlotProps.readOnly ||
						orgSlotProps.disabled ||
						htmlInputProps?.readOnly ||
						htmlInputProps?.disabled
					);
					const showClear =
						canClear &&
						!inputLocked &&
						value != null &&
						value !== "" &&
						!(Array.isArray(value) && value.length === 0);
					const hasEndAdornment = !!(
						showClear ||
						openInfo ||
						orgSlotProps?.endAdornment
					);
					return {
						...orgSlotProps,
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
									{typeof orgSlotProps?.endAdornment === "string"
										? orgSlotProps.endAdornment
										: (
												orgSlotProps?.endAdornment as React.ReactElement<InputAdornmentProps>
											)?.props?.children}
									{openInfo && (
										<FieldAdornmentButton
											onClick={handleInfo}
											size="small"
											aria-label={t("standalone.uikit.info")}
										>
											<InfoIcon color={"disabled"} />
										</FieldAdornmentButton>
									)}
								</InputAdornment>
							</>
						) : undefined,
					};
				},
				htmlInput: (props) => {
					const htmlInputProps = accessSlotProps(
						props,
						muiProps.slotProps?.htmlInput,
					);
					const ids =
						(htmlInputProps?.["aria-describedby"] as string | undefined)
							?.split(/\s+/)
							.filter(Boolean) ?? [];
					return {
						// the field's name, unless the slot sets its own
						...(ariaLabel != null && { "aria-label": ariaLabel }),
						...(ariaLabelledBy != null && {
							"aria-labelledby": ariaLabelledBy,
						}),
						...htmlInputProps,
						// the helper text first, as it is shown, then the given ids
						...(helperTextId && {
							"aria-describedby": (ids.includes(helperTextId)
								? ids
								: [helperTextId, ...ids]
							).join(" "),
						}),
						ref: composeRef(inputRef, htmlInputProps?.ref as typeof inputRef),
					};
				},
				inputLabel: (props) =>
					({
						...InputLabelConfig,
						...accessSlotProps(props, muiProps.slotProps?.inputLabel),
					}) as InputLabelProps,
				// a select that is not native names its combobox from labelId (htmlInput
				// reaches only its hidden value input); MUI sets labelId to the label's
				// id, so it is replaced only when aria-labelledby is given
				...(muiProps.select &&
					ariaLabelledBy != null && {
						select: (props) => ({
							labelId: ariaLabelledBy,
							...accessSlotProps(props, muiProps.slotProps?.select),
						}),
					}),
			}}
		/>
	);
});

export default React.memo(TextFieldWithHelp);
