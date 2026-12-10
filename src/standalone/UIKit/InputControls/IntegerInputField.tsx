import React, { type ForwardedRef, useCallback, useRef, useState } from "react";
import { TextFieldProps } from "@mui/material";
import { useForkRef } from "@mui/material/utils";
import TextFieldWithHelp, {
	TextFieldWithHelpProps,
} from "../TextFieldWithHelp";
import useInputCursorFix from "../../../utils/useInputCursorFix";
import useCurrentLocale from "../../../utils/useCurrentLocale";
import useCCTranslations from "../../../utils/useCCTranslations";
import getNumberSeparator from "../../../utils/getNumberSeparator";
import isNegativeNumberText from "../../../utils/internal/isNegativeNumberText";
import useCommitOnEnter from "../../../utils/internal/useCommitOnEnter";
import useCommitOnUnmount from "../../../utils/internal/useCommitOnUnmount";
import addSlotAttributes from "../../../utils/internal/addSlotAttributes";
import useReportError from "../../../utils/internal/useReportError";

/**
 * The props of IntegerInputField, which also takes MUI's `TextFieldProps` except
 * `type`, `multiline` and `select`: its input is a single-line text box with
 * `type="text"`, whatever a spread of props or `slotProps.htmlInput` passes,
 * as a number input shows no formatted text such as "1,234" and would
 * leave the field empty.
 */
export interface IntegerInputFieldProps extends TextFieldWithHelpProps {
	/**
	 * The current value or null if not set. Shown in the components-care
	 * language's number format, never in exponent form: 1e21 is
	 * "1,000,000,000,000,000,000,000" in en, "1000000000000000000000" with
	 * `noFormat`.
	 */
	value: number | null;
	/**
	 * Called once the user is done with an edit: on the blur after the edit, on
	 * Enter after it, before a form around the field submits, and when the field
	 * unmounts with an edit, as React fires no blur then (a dialog closed by a
	 * keyboard shortcut, a navigation). The field then shows the value the
	 * parent keeps, and the next blur or Enter calls it only after a further
	 * edit. Typing does not call it, emptying the field and the touch Clear
	 * button included, and neither does a blur, Enter or unmount without an
	 * edit. `onBlur`, if given, runs first on a blur; Enter and an unmount don't
	 * call it. DecimalInputField and CurrencyInput report at the same moments.
	 *
	 * It gets the whole number the text holds: its digits up to the current
	 * locale's decimal separator, without group separators ("1,234.56" is 1234
	 * in en, "7,5" is 7 in de). A minus sign before the first digit makes it
	 * negative ("-56"). While the user types, the field shows that number
	 * grouped, and shows digits typed after the decimal separator, and a minus
	 * without a digit yet, as typed, although they are not part of the number.
	 * A new `value` replaces the typed text, which is then no edit: the blur,
	 * Enter or unmount after it report nothing.
	 *
	 * Not called while the whole number is outside `Number.MIN_SAFE_INTEGER` to
	 * `Number.MAX_SAFE_INTEGER` (±9,007,199,254,740,991), where a `number` no longer holds
	 * every digit: the parent keeps the value it has, and the field keeps the text as
	 * typed, is marked invalid and shows "Enter a number from -9,007,199,254,740,991 to
	 * 9,007,199,254,740,991" in place of `helperText`, also after it loses focus, until an
	 * edit brings the number back into range or a new `value` arrives (see `onError`). An
	 * unmount drops such text.
	 *
	 * Without `onChange` the field is read-only: its input has `readonly`, takes no
	 * typing and shows no touch Clear button.
	 * @param evt The last change event of the edit, not the blur or keydown event;
	 * `evt.target` is the input, so `evt.target.name` is its `name`
	 * @param value The number, or `null` for text without a digit
	 */
	onChange?: (
		evt: React.ChangeEvent<HTMLTextAreaElement | HTMLInputElement>,
		value: number | null,
	) => void;
	/**
	 * Called with the message the field shows as soon as the typed whole number is out of
	 * range (see `onChange`), "Enter a number from -9,007,199,254,740,991 to
	 * 9,007,199,254,740,991", and again with the message in a new language. Called with
	 * `null` once the message goes: on an edit that brings the number back into range, on a
	 * new `value`, on the loss of `onChange`, and when the field unmounts with the text,
	 * which goes with it. Use it to refuse what the parent would do with the previous value,
	 * such as saving it. Called from an effect after the render, the one passed in the last
	 * render.
	 *
	 * The field shows the message in place of `helperText` while `error` is not `true`. A
	 * parent that marks the field invalid (`error`) shows its own `helperText` in its place,
	 * e.g. this message or one it shows beside the field; the field is marked invalid
	 * either way.
	 * @param message The message, in the components-care language, or `null`
	 */
	onError?: (message: string | null) => void;
	/**
	 * Shows the value without digit grouping (2026, not 2,026), e.g. for years
	 * or numeric identifiers, and the range in the message for a number out of
	 * range too
	 * @default false
	 */
	noFormat?: boolean;
}

/**
 * Reads the whole number in a text the user typed into an IntegerInputField
 * @param text The text
 * @returns value: the digits up to the locale's decimal separator as a number, negative after a
 *          minus sign, 0 for a fraction without a whole part (".5") and for "-0", null without
 *          any digit; keepText: whether the text says more than the formatted value would (a
 *          decimal separator, or a minus the value can't show yet: "-", "-0"); outOfRange:
 *          whether the number without its sign is beyond Number.MAX_SAFE_INTEGER, where
 *          `value` is rounded to other digits than the text has
 */
const parseInteger = (
	text: string,
): { value: number | null; keepText: boolean; outOfRange: boolean } => {
	const separatorIndex = text.indexOf(getNumberSeparator("decimal"));
	const fraction = separatorIndex !== -1;
	const negative = isNegativeNumberText(text);
	const whole = (fraction ? text.slice(0, separatorIndex) : text).replace(
		/[^0-9]/g,
		"",
	);
	const unsigned =
		whole !== "" ? parseInt(whole) : fraction && /[0-9]/.test(text) ? 0 : null;
	return {
		// no -0: it would be shown as "-0" and stored as 0
		value: negative && unsigned ? -unsigned : unsigned,
		keepText: fraction || (negative && !unsigned),
		outOfRange: unsigned !== null && !Number.isSafeInteger(unsigned),
	};
};

/** `noFormat`: the locale's digits, minus sign and decimal separator, without grouping */
const NO_GROUPING: Intl.NumberFormatOptions = { useGrouping: false };

/**
 * The caret keeps the digits before it: group separators, a minus sign and letters are
 * formatting or get dropped
 */
const isDigit = (char: string) => char >= "0" && char <= "9";

/** The text the user typed since the last commit, and the value the parent held then */
interface TypedText {
	text: string;
	base: number | null;
}

/**
 * A text field for a whole number, grouped in the components-care language
 * unless `noFormat`. Its root is the root of the TextFieldWithHelp it renders
 * (MUI's `FormControl`), as in DecimalInputField and CurrencyInput:
 * `className`, `sx` and `fullWidth` (also in a flex row) apply to it.
 *
 * While the text regroups, the caret stays next to the digits it was between. A key that
 * changes no digit (a letter) leaves it in place, and Backspace or Delete on a group separator
 * steps over the separator, so the next Backspace or Delete deletes the digit beyond it.
 */
const IntegerInputField = (
	props: IntegerInputFieldProps &
		Omit<
			TextFieldProps,
			"onChange" | "onError" | "value" | "type" | "multiline" | "select"
		>,
	ref: ForwardedRef<HTMLDivElement>,
) => {
	const { value, onChange, onError, onBlur, onKeyDown, noFormat, ...muiProps } =
		props;
	const { t } = useCCTranslations();
	const locale = useCurrentLocale();
	// toLocaleString, as toString switches to exponent form from 1e21 on
	const format = (num: number) =>
		num.toLocaleString(locale, noFormat ? NO_GROUPING : undefined);
	// the text typed since the last commit, or null while the field is not edited: only an
	// edit is committed. A new value replaces it, also when the parent goes back to the old one
	// later, and so does the loss of onChange, which makes the field read-only.
	const [typed, setTyped] = useState<TypedText | null>(null);
	const edit =
		typed !== null && !!onChange && Object.is(typed.base, value) ? typed : null;
	if (typed !== null && edit === null) setTyped(null);
	let shownText = value != null ? format(value) : "";
	let outOfRange = false;
	if (edit !== null) {
		const parsed = parseInteger(edit.text);
		outOfRange = parsed.outOfRange;
		// the typed number, grouped; the text as typed while it says more than that number (a
		// decimal separator, so digits typed after it stay behind it instead of joining the whole
		// number, or a minus waiting for its digits), or holds a number out of range, whose
		// digits only the text holds
		shownText =
			parsed.keepText || parsed.outOfRange
				? edit.text
				: parsed.value !== null
					? format(parsed.value)
					: "";
	}
	const errorMessage = outOfRange
		? t("standalone.uikit.number-input.out-of-range", {
				MIN: format(Number.MIN_SAFE_INTEGER),
				MAX: format(Number.MAX_SAFE_INTEGER),
			})
		: null;
	useReportError(errorMessage, onError);
	const { handleCursorChange, cursorInputRef } = useInputCursorFix(
		shownText,
		isDigit,
	);
	// the caret fix's ref joins the caller's inputRef; a ref in slotProps.htmlInput
	// reaches the input through TextFieldWithHelp, which sets it next to its own
	const inputRef = useForkRef(cursorInputRef, muiProps.inputRef);

	// the change event of the last keystroke, which the edit is committed with
	const lastChangeRef = useRef<React.ChangeEvent<
		HTMLTextAreaElement | HTMLInputElement
	> | null>(null);

	// commits an edit: on the blur after it, on Enter, as Enter in a form's input submits
	// the form without a blur, and on unmount, which fires no blur
	const commit = useCallback(() => {
		const event = lastChangeRef.current;
		if (edit === null || !onChange || !event) return;
		const { value: num, outOfRange } = parseInteger(edit.text);
		// a number out of range is not reported: the parent keeps the value it has, and the
		// field keeps the text with its message
		if (outOfRange) return;
		// shows the value the parent keeps from here on, even when it does not change
		setTyped(null);
		onChange(event, num);
	}, [edit, onChange]);

	// on change handling
	const handleChange = useCallback(
		(event: React.ChangeEvent<HTMLTextAreaElement | HTMLInputElement>) => {
			handleCursorChange(event);
			// read-only without onChange
			if (!onChange) return;
			lastChangeRef.current = event;
			setTyped({ text: event.target.value, base: value });
		},
		[onChange, handleCursorChange, value],
	);

	const handleBlur = useCallback(
		(event: React.FocusEvent<HTMLTextAreaElement | HTMLInputElement>) => {
			if (onBlur) onBlur(event);
			commit();
		},
		[commit, onBlur],
	);

	const handleKeyDown = useCommitOnEnter(commit, onKeyDown);
	useCommitOnUnmount(commit);

	// component rendering
	return (
		<TextFieldWithHelp
			{...muiProps}
			ref={ref}
			inputRef={inputRef}
			value={shownText}
			onChange={handleChange}
			onBlur={handleBlur}
			onKeyDown={handleKeyDown}
			error={outOfRange || muiProps.error}
			// a parent that marks the field invalid shows its own text, see onError
			helperText={
				errorMessage && !muiProps.error ? errorMessage : muiProps.helperText
			}
			slotProps={addSlotAttributes(
				addSlotAttributes(muiProps.slotProps, "htmlInput", {
					inputMode: "numeric",
					// on the input, where it wins over a type passed as a prop or in
					// slotProps.htmlInput: the formatted text is no value of a number input
					type: "text",
				}),
				"input",
				// without onChange nothing takes an edit
				{ readOnly: onChange ? undefined : true },
			)}
			inputMode={"numeric"}
			// a single-line text box, also for props spread from a wider type
			multiline={false}
			select={false}
		/>
	);
};

/**
 * A text field for a whole number, grouped in the components-care language
 * unless `noFormat`. A `ref` gets the field's root `<div>` (MUI's
 * `FormControl`), as on MUI's `TextField`; `inputRef` gets the `<input>`.
 *
 * A unit ("s", "kg") goes into `slotProps.input.endAdornment`, as on MUI's
 * `TextField`. To make it part of the input's description, so that a screen
 * reader names it with the number, give an element inside the adornment an
 * `id` that is unique on the page, and pass that id in
 * `slotProps.htmlInput["aria-describedby"]`: the description is then the
 * helper text followed by the unit. The `id` goes on an element inside the
 * `InputAdornment`, not on the `InputAdornment`, as the field shows the
 * adornment's content in an `InputAdornment` of its own:
 * ```tsx
 * <IntegerInputField
 *   label="Timeout"
 *   value={timeout}
 *   onChange={handleTimeout}
 *   slotProps={{
 *     input: {
 *       endAdornment: (
 *         <InputAdornment position="end">
 *           <span id="timeout-unit">s</span>
 *         </InputAdornment>
 *       ),
 *     },
 *     htmlInput: { "aria-describedby": "timeout-unit" },
 *   }}
 * />
 * ```
 */
export default React.memo(React.forwardRef(IntegerInputField));
