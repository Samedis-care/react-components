import React, { type ForwardedRef, useCallback, useState } from "react";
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
import addSlotAttributes from "../../../utils/internal/addSlotAttributes";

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
	 * Called on every keystroke with the whole number the text holds: its digits up to the
	 * current locale's decimal separator, without group separators ("1,234.56" is 1234 in en,
	 * "7,5" is 7 in de). A minus sign before the first digit makes it negative ("-56").
	 * Digits typed after the decimal separator, and a minus without a digit yet, stay in the
	 * text until the field loses focus, but are not part of the number.
	 *
	 * Not called while the whole number is outside `Number.MIN_SAFE_INTEGER` to
	 * `Number.MAX_SAFE_INTEGER` (±9,007,199,254,740,991), where a `number` no longer holds
	 * every digit: the parent keeps the value it has, and the field keeps the text as
	 * typed, is marked invalid and shows "Enter a number from -9,007,199,254,740,991 to
	 * 9,007,199,254,740,991" in place of `helperText`, also after it loses focus, until an
	 * edit brings the number back into range or a new `value` arrives.
	 * @param evt The change event; `evt.target.name` is the input's `name`
	 * @param value The number, or `null` for text without a digit
	 */
	onChange?: (
		evt: React.ChangeEvent<HTMLTextAreaElement | HTMLInputElement>,
		value: number | null,
	) => void;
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

/** The text and the value the parent held when it was typed */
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
			"onChange" | "value" | "type" | "multiline" | "select"
		>,
	ref: ForwardedRef<HTMLDivElement>,
) => {
	const { value, onChange, onBlur, noFormat, ...muiProps } = props;
	const { t } = useCCTranslations();
	const locale = useCurrentLocale();
	// toLocaleString, as toString switches to exponent form from 1e21 on
	const format = (num: number) =>
		num.toLocaleString(locale, noFormat ? NO_GROUPING : undefined);
	const valueFormatted = value != null ? format(value) : "";
	// the text the user typed while it says more than the formatted value:
	// - a decimal separator or a minus without digits: shown as typed until the field loses
	//   focus, so digits typed after a decimal separator stay behind it instead of joining the
	//   whole number, and a minus waits for its digits; only while it still reads as the value
	//   (the parent may keep another one)
	// - a number out of range: not reported, so shown with an error until a valid edit or a new
	//   value replaces it, as the text is all that holds its digits
	const [typed, setTyped] = useState<TypedText | null>(null);
	let shownText = valueFormatted;
	let outOfRange = false;
	if (typed !== null) {
		const parsed = parseInteger(typed.text);
		if (!parsed.outOfRange) {
			if (parsed.value === value) shownText = typed.text;
		} else if (Object.is(typed.base, value)) {
			shownText = typed.text;
			outOfRange = true;
		} else {
			// a new value replaces it, also when the parent goes back to the old one later
			setTyped(null);
		}
	}
	const { handleCursorChange, cursorInputRef } = useInputCursorFix(
		shownText,
		isDigit,
	);
	// the caret fix's ref joins the caller's inputRef; a ref in slotProps.htmlInput
	// reaches the input through TextFieldWithHelp, which sets it next to its own
	const inputRef = useForkRef(cursorInputRef, muiProps.inputRef);

	// on change handling
	const handleChange = useCallback(
		(event: React.ChangeEvent<HTMLTextAreaElement | HTMLInputElement>) => {
			handleCursorChange(event);
			if (!onChange) return;

			const text = event.target.value;
			const { value: num, keepText, outOfRange } = parseInteger(text);
			setTyped(keepText || outOfRange ? { text, base: value } : null);
			// a number out of range is not reported: the parent keeps the value it has
			if (!outOfRange) onChange(event, num);
		},
		[onChange, handleCursorChange, value],
	);

	const handleBlur = useCallback(
		(event: React.FocusEvent<HTMLTextAreaElement | HTMLInputElement>) => {
			// a number out of range stays, with its message
			if (!outOfRange) setTyped(null);
			if (onBlur) onBlur(event);
		},
		[onBlur, outOfRange],
	);

	// component rendering
	return (
		<TextFieldWithHelp
			{...muiProps}
			ref={ref}
			inputRef={inputRef}
			value={shownText}
			onChange={handleChange}
			onBlur={handleBlur}
			error={outOfRange || muiProps.error}
			helperText={
				outOfRange
					? t("standalone.uikit.number-input.out-of-range", {
							MIN: format(Number.MIN_SAFE_INTEGER),
							MAX: format(Number.MAX_SAFE_INTEGER),
						})
					: muiProps.helperText
			}
			slotProps={addSlotAttributes(muiProps.slotProps, "htmlInput", {
				inputMode: "numeric",
				// on the input, where it wins over a type passed as a prop or in
				// slotProps.htmlInput: the formatted text is no value of a number input
				type: "text",
			})}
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
