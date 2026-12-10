import React, { type ForwardedRef, useCallback, useRef, useState } from "react";
import { TextFieldProps } from "@mui/material";
import TextFieldWithHelp, {
	TextFieldWithHelpProps,
} from "../TextFieldWithHelp";
import parseLocalizedNumber from "../../../utils/parseLocalizedNumber";
import useCurrentLocale from "../../../utils/useCurrentLocale";
import useCCTranslations from "../../../utils/useCCTranslations";
import useCommitOnEnter from "../../../utils/internal/useCommitOnEnter";
import useCommitOnUnmount from "../../../utils/internal/useCommitOnUnmount";
import addSlotAttributes from "../../../utils/internal/addSlotAttributes";
import useReportError from "../../../utils/internal/useReportError";

/**
 * The props of DecimalInputField, which also takes MUI's `TextFieldProps` except
 * `type`, `multiline` and `select`: its input is a single-line text box with
 * `type="text"`, whatever a spread of props or `slotProps.htmlInput` passes,
 * as a number input shows no formatted text such as "1,234.5" and would
 * leave the field empty.
 */
export interface DecimalInputFieldProps extends TextFieldWithHelpProps {
	/**
	 * The number, or `null` for an empty field (`undefined`, which untyped data
	 * can hold, is taken as `null`). While the user is not editing the text,
	 * the field shows this value formatted with `format` in the
	 * components-care language, and follows every change of the three. After a
	 * commit it shows the value the parent keeps, which can differ from the
	 * typed text (a clamped or rounded number). A new value also replaces text
	 * the user is typing, which is then no edit: the blur, Enter or unmount
	 * after it report nothing.
	 */
	value: number | null;
	/**
	 * `Intl.NumberFormatOptions` for the shown text, e.g.
	 * `{ maximumFractionDigits: 2 }`. Read on every render. The typed text is
	 * read with the same options, so the field reads its own text back: with
	 * `{ style: "percent" }` the value 0.75 shows as "75%", and a typed "80%"
	 * or "80" is 0.8; the symbols of a currency, unit or percent format may be
	 * typed or left out, a unit's or currency's name in any of its forms
	 * ("1 kilogram", "5 kilograms"). Other letters and marks make the text no
	 * number (see `onChange`), such as a "%" or "$" that `format` doesn't
	 * write: a unit shown beside the input, not in `format`, can't be typed.
	 * A plus sign may be typed (`"+5"`), but no sign between digits (`"5-3"`
	 * is no number). Takes no `notation`, `compactDisplay` or
	 * `currencySign`: their text ("1.2K", "($5.00)") does not read back as the
	 * number.
	 * @default undefined (at most 3 fraction digits, grouped)
	 */
	format?: Omit<
		Intl.NumberFormatOptions,
		"notation" | "compactDisplay" | "currencySign"
	>;
	/**
	 * Called on the blur after the user edited the text, with the number the
	 * text shows in `format`, and on Enter after an edit, before a form around
	 * the field submits (the field then shows the value the parent keeps, as
	 * after a blur, and the next blur calls it only after a further edit).
	 * Also called when the field unmounts with an edit, as React fires no blur
	 * then (a dialog closed by a keyboard shortcut, a navigation): the parent
	 * keeps the typed number, and `onBlur` is not called.
	 * Typing alone, and a blur, Enter or unmount without an edit, never call it.
	 * Not called when the text does not parse (a separator without a digit,
	 * such as `"."`, or letters and marks that are no part of `format`'s
	 * symbols, such as `"5a3"`, `"5 kg"` without a unit format or `"75%"`
	 * without a percent format): the field keeps the text and
	 * the previous value, is marked invalid and shows a message in place of
	 * `helperText` until a valid edit or a new `value` (see `onError`). An
	 * unmount drops such text, and the parent keeps the previous value.
	 * IntegerInputField and CurrencyInput report at the same moments.
	 *
	 * Without `onChange` the field is read-only: its input has `readonly`,
	 * takes no typing and shows no touch Clear button.
	 * @param evt The last change event of the edit, not the blur or keydown
	 * event; `evt.target` is the input, so `evt.target.name` is its `name`
	 * @param value The number; `null` for an empty field, or one with nothing
	 * but the symbols of `format` (such as `"%"`)
	 */
	onChange?: (
		evt: React.ChangeEvent<HTMLTextAreaElement | HTMLInputElement>,
		value: number | null,
	) => void;
	/**
	 * Called with the message the field shows once it flags its text as no
	 * number (on the blur or Enter after the edit, see `onChange`), such as
	 * "Enter a number, such as 1,234.56", and again with the message in a new
	 * language. Called with `null` once the message goes: on the commit of a
	 * valid edit, on a new `value`, on the loss of `onChange`, and when the field
	 * unmounts with the flagged text, which goes with it. Use it to refuse what
	 * the parent would do with the previous value, such as saving it. Called
	 * from an effect after the render, the one passed in the last render.
	 *
	 * The field shows the message in place of `helperText` while `error` is not
	 * `true`. A parent that marks the field invalid (`error`) shows its own
	 * `helperText` in its place, e.g. this message or one it shows beside the
	 * field; the field is marked invalid either way.
	 * @param message The message, in the components-care language, or `null`
	 */
	onError?: (message: string | null) => void;
}

const DecimalInputField = (
	props: DecimalInputFieldProps &
		Omit<
			TextFieldProps,
			"onChange" | "onError" | "value" | "type" | "multiline" | "select"
		>,
	ref: ForwardedRef<HTMLDivElement>,
) => {
	const {
		value: valueProp,
		onChange,
		onError,
		onBlur,
		onKeyDown,
		format,
		...muiProps
	} = props;
	// undefined is an empty field, as null: a switch between the two is no new value
	const value = valueProp ?? null;
	const { t } = useCCTranslations();
	const locale = useCurrentLocale();
	// the text typed since the last commit, or null while the field is not edited. Only
	// an edit is committed, so tabbing through the field never stores the shown (rounded)
	// text in place of the value. Without an edit the text is derived from value, locale
	// and format on every render.
	const [draft, setDraft] = useState<string | null>(null);
	// set by a blur whose text does not parse, and shown as the helper text while that
	// text stays
	const [parseError, setParseError] = useState(false);
	// a new value replaces the typed text, and with it its error (Object.is, so a NaN
	// value is no change)
	const [draftValue, setDraftValue] = useState(value);
	if (!Object.is(draftValue, value)) {
		setDraftValue(value);
		setDraft(null);
		setParseError(false);
	}
	// so does the loss of onChange, which makes the field read-only
	if (!onChange && (draft !== null || parseError)) {
		setDraft(null);
		setParseError(false);
	}
	const text =
		draft ?? (value !== null ? value.toLocaleString(locale, format) : "");
	const errorMessage = parseError
		? t("standalone.uikit.number-input.invalid", {
				EXAMPLE: (1234.56).toLocaleString(locale, format),
			})
		: null;
	useReportError(errorMessage, onError);
	// the change event of the last keystroke, which the edit is committed with
	const lastChangeRef = useRef<React.ChangeEvent<
		HTMLTextAreaElement | HTMLInputElement
	> | null>(null);

	// commits an edit: on the blur after it, on Enter, as Enter in a form's input submits
	// the form without a blur, and on unmount, which fires no blur
	const commit = useCallback(() => {
		const event = lastChangeRef.current;
		if (draft === null || !onChange || !event) return;
		const parsed = parseLocalizedNumber(draft, format);
		if (parsed !== null && Number.isNaN(parsed)) {
			// keeps the text, and with it the previous value, until a valid edit
			setParseError(true);
			return;
		}
		setParseError(false);
		// shows the value the parent keeps from here on, even when it does not change
		setDraft(null);
		onChange(event, parsed);
	}, [draft, format, onChange]);

	const handleBlur = useCallback(
		(event: React.FocusEvent<HTMLTextAreaElement | HTMLInputElement>) => {
			if (onBlur) onBlur(event);
			commit();
		},
		[commit, onBlur],
	);

	const handleKeyDown = useCommitOnEnter(commit, onKeyDown);

	useCommitOnUnmount(commit);

	// on change handling
	const handleChange = useCallback(
		(event: React.ChangeEvent<HTMLTextAreaElement | HTMLInputElement>) => {
			// read-only without onChange
			if (!onChange) return;
			lastChangeRef.current = event;
			setDraft(event.target.value);
		},
		[onChange],
	);

	return (
		<TextFieldWithHelp
			{...muiProps}
			ref={ref}
			value={text}
			onChange={handleChange}
			onBlur={handleBlur}
			onKeyDown={handleKeyDown}
			error={parseError || muiProps.error}
			// a parent that marks the field invalid shows its own text, see onError
			helperText={
				errorMessage && !muiProps.error ? errorMessage : muiProps.helperText
			}
			slotProps={addSlotAttributes(
				addSlotAttributes(muiProps.slotProps, "htmlInput", {
					inputMode: "decimal",
					// on the input, where it wins over a type passed as a prop or in
					// slotProps.htmlInput: the formatted text is no value of a number input
					type: "text",
				}),
				"input",
				// without onChange nothing takes an edit
				{ readOnly: onChange ? undefined : true },
			)}
			inputMode={"decimal"}
			// a single-line text box, also for props spread from a wider type
			multiline={false}
			select={false}
		/>
	);
};

/**
 * A text field for a decimal number, formatted in the components-care
 * language. A `ref` gets the field's root `<div>` (MUI's `FormControl`), as on
 * MUI's `TextField`; `inputRef` gets the `<input>`.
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
 * <DecimalInputField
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
export default React.memo(React.forwardRef(DecimalInputField));
