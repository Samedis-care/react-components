import React, {
	type ForwardedRef,
	useCallback,
	useId,
	useMemo,
	useState,
} from "react";
import {
	InputAdornment,
	InputBaseComponentProps,
	InputProps,
	TextFieldProps,
	Typography,
} from "@mui/material";
import TextFieldWithHelp, {
	TextFieldWithHelpProps,
} from "../TextFieldWithHelp";
import parseLocalizedNumber from "../../../utils/parseLocalizedNumber";
import useCurrentLocale from "../../../utils/useCurrentLocale";
import useCCTranslations from "../../../utils/useCCTranslations";
import useCommitOnEnter from "../../../utils/internal/useCommitOnEnter";
import useCommitOnUnmount from "../../../utils/internal/useCommitOnUnmount";
import addSlotAttributes from "../../../utils/internal/addSlotAttributes";
import accessSlotProps from "../../../utils/internal/accessSlotProps";
import formatLocalizedNumber, {
	type CurrencyFallback,
	type CurrencyPlacement,
	getCurrencyFallback,
	getCurrencyPlacement,
	isWellFormedCurrency,
	removeCurrencyText,
} from "../../../utils/internal/formatLocalizedNumber";
import useCurrencyErrorReport from "../useCurrencyErrorReport";
import useReportError from "../../../utils/internal/useReportError";

/**
 * The props of CurrencyInput, which also takes MUI's `TextFieldProps` except
 * `type`, `multiline` and `select`: its input is a single-line text box with
 * `type="text"`, whatever a spread of props or `slotProps.htmlInput` passes,
 * as a number input shows no formatted text such as "€1,234.50" and would
 * leave the field empty.
 */
export interface CurrencyInputProps extends TextFieldWithHelpProps {
	/**
	 * The currency of the amount, an ISO 4217 code (`"EUR"`, `"JPY"`). It sets
	 * how the amount is shown and the decimals it is rounded to on commit: 2 for
	 * EUR, 0 for JPY. A well-formed code `Intl` doesn't know (`"XYZ"`) is shown
	 * as the code, with two decimals.
	 *
	 * A currency that `Intl` rejects does not throw, and is reported (see
	 * `disableErrorReporting`):
	 * - a text that is not three letters (`"EURO"`, `"€"`) is shown as if it
	 *   were a code, where the language puts one ("EURO 1,234.50" in en,
	 *   "1.234,50 EURO" in de);
	 * - a missing one (`""`, or `undefined` or `null` from untyped data) leaves
	 *   the currency out: the plain amount ("1,234.50").
	 *
	 * Both round to two decimals, and the field reads back the text it shows.
	 *
	 * While the field holds no amount (`value` is `null`), it shows the
	 * currency beside the input, on the side where the language puts it
	 * (before the number in en, after it in de): the symbol ("€"), the code of
	 * a currency `Intl` doesn't know, or the text of a malformed currency;
	 * nothing while the currency is missing. The currency is also part of the input's
	 * description, after the helper text and before the ids given in
	 * `slotProps.htmlInput["aria-describedby"]` (in a form, its message). An
	 * amount names the currency in its own text ("€1,234.50"), so the field
	 * shows it there only.
	 */
	currency: string;
	/**
	 * The amount, or `null` for an empty field, which shows the currency beside
	 * the input (see `currency`). A new value replaces text the user is typing,
	 * which is then no edit: the blur, Enter or unmount after it report nothing.
	 * A new `currency` or language does the same.
	 */
	value: number | null;
	/**
	 * Called once on the blur after the user edited the text, with the amount
	 * rounded to the currency's minor units, or `null` for an emptied field
	 * (nothing but the currency symbol left counts as empty).
	 * Enter after an edit calls it too, before a form around the field submits:
	 * the field then shows the amount the parent keeps, as after a blur, and
	 * the next blur calls it only after a further edit. An unmount with an
	 * edit calls it too, as React fires no blur then (a dialog closed by a
	 * keyboard shortcut, a navigation): the parent keeps the typed amount, and
	 * `onBlur` is not called.
	 * Typing does not call it, emptying the field and the touch Clear button
	 * included, and neither does a blur, Enter or unmount without an edit.
	 * `onBlur`, if given, runs first on a blur. Not called when the text is no
	 * number (`"abc"`, `"-"`, `"."`, `"5-3"`), or has letters or marks other than the
	 * currency the field shows (`"5a3"`, `"kr. 5"`, or `"$5"` and `"EUR 5"`
	 * where it shows "€5.00"; the symbol or code it shows, as in "CHF 5.00",
	 * and a plus sign may be typed): the field
	 * keeps the previous amount, is marked invalid and shows a message in place
	 * of `helperText` until a valid edit or a new `value`, `currency` or
	 * language (see `onError`). An unmount drops such text, and the parent
	 * keeps the previous amount.
	 * IntegerInputField and DecimalInputField report at the same moments.
	 *
	 * Without `onChange` the field is read-only: its input has `readonly`,
	 * takes no typing and shows no touch Clear button.
	 * @param evt The last change event of the edit, not the blur or keydown
	 * event; `evt.target` is the input, so `evt.target.name` is its `name`
	 * @param value The amount, or `null` for an empty field
	 */
	onChange?: (
		evt: React.ChangeEvent<HTMLTextAreaElement | HTMLInputElement>,
		value: number | null,
	) => void;
	/**
	 * Called with the message the field shows once it flags its text as no
	 * amount (on the blur or Enter after the edit, see `onChange`), such as
	 * "Enter a number, such as €1,234.56". Called with `null` once the message
	 * goes: on the commit of a valid edit, on a new `value`, `currency` or
	 * language, on the loss of `onChange`, and when the field unmounts with the
	 * flagged text, which goes with it. Use it to refuse what the parent would
	 * do with the previous amount, such as saving it. Called from an effect
	 * after the render, the one passed in the last render.
	 *
	 * The field shows the message in place of `helperText` while `error` is not
	 * `true`. A parent that marks the field invalid (`error`) shows its own
	 * `helperText` in its place, e.g. this message or one it shows beside the
	 * field; the field is marked invalid either way.
	 * @param message The message, in the components-care language, or `null`
	 */
	onError?: (message: string | null) => void;
	/**
	 * Don't report a currency that `Intl` rejects (see `currency`), for an
	 * amount whose currency may be missing on purpose.
	 *
	 * By default (`false`) each CurrencyInput reports it once while it shows an
	 * amount, not again on a re-render with the same currency: to the error
	 * reporter (source "CurrencyInput", extra `{ style: "currency", currency }`;
	 * Sentry unless the app calls `configureErrorReporting`) and through
	 * `console.error`. With `true` it does neither; the field is the same.
	 */
	disableErrorReporting?: boolean;
}

/**
 * Shows the currency beside the input, next to its text: after the start
 * adornment of `slotProps.input` if the language puts the currency before the
 * number, else before the content of its end adornment. The currency describes
 * the input before the ids in `slotProps.htmlInput["aria-describedby"]` (in a
 * form, its message), as it is shown above them; TextFieldWithHelp puts the
 * helper text first.
 * @param slotProps The caller's `slotProps`
 * @param currency The currency and its side
 * @param id The id of the element that shows the currency, for the input's
 * description
 * @returns A copy of `slotProps` whose `input` and `htmlInput` slots, both
 * functions, add the currency to what the caller's give (objects or functions)
 */
const addCurrency = (
	slotProps: TextFieldProps["slotProps"],
	currency: CurrencyPlacement,
	id: string,
): TextFieldProps["slotProps"] => ({
	...slotProps,
	htmlInput: (ownerState: unknown) => {
		const own = accessSlotProps(
			ownerState,
			slotProps?.htmlInput as
				| InputBaseComponentProps
				| ((ownerState: unknown) => InputBaseComponentProps)
				| undefined,
		);
		return {
			...own,
			"aria-describedby": [id, own?.["aria-describedby"]]
				.filter(Boolean)
				.join(" "),
		};
	},
	input: (ownerState: unknown) => {
		const own = accessSlotProps(
			ownerState,
			slotProps?.input as
				InputProps | ((ownerState: unknown) => InputProps) | undefined,
		);
		if (currency.before) {
			return {
				...own,
				startAdornment: (
					<>
						{own?.startAdornment}
						<InputAdornment position="start" id={id}>
							{currency.text}
						</InputAdornment>
					</>
				),
			};
		}
		// TextFieldWithHelp shows the content of the end adornment (a text, or
		// the children of an element) in an InputAdornment of its own
		const end = own?.endAdornment;
		return {
			...own,
			endAdornment: (
				<>
					<Typography id={id} color="textSecondary">
						{currency.text}
					</Typography>
					{typeof end === "string"
						? end
						: (end as React.ReactElement<{ children?: React.ReactNode }>)?.props
								?.children}
				</>
			),
		};
	},
});

const CurrencyInput = (
	props: CurrencyInputProps &
		Omit<
			TextFieldProps,
			"onChange" | "onError" | "value" | "type" | "multiline" | "select"
		>,
	ref: ForwardedRef<HTMLDivElement>,
) => {
	const {
		value,
		onChange,
		onError,
		onBlur,
		onKeyDown,
		currency,
		disableErrorReporting,
		...muiProps
	} = props;
	const { t } = useCCTranslations();
	const locale = useCurrentLocale();
	const numberFormatOptions: Intl.NumberFormatOptions = useMemo(
		() => ({
			style: "currency",
			currency,
		}),
		[currency],
	);
	// what the text is read back with: the options it is formatted with, or, for
	// a currency Intl rejects, the ones it is formatted with in their place
	const readFormat: CurrencyFallback = useMemo(
		() =>
			isWellFormedCurrency(currency)
				? { options: numberFormatOptions, currencyText: null }
				: getCurrencyFallback(numberFormatOptions),
		[currency, numberFormatOptions],
	);
	// the currency beside a field without an amount, and its side; an amount
	// shows it in its text
	const currencyPlacement = useMemo(
		() => (value == null ? getCurrencyPlacement(locale, readFormat) : null),
		[locale, readFormat, value],
	);
	const currencyId = useId();
	const slotProps = useMemo(
		() =>
			currencyPlacement
				? addCurrency(muiProps.slotProps, currencyPlacement, currencyId)
				: muiProps.slotProps,
		[currencyId, currencyPlacement, muiProps.slotProps],
	);
	const formatNumber = useCallback(
		(value: number | null) =>
			value != null
				? formatLocalizedNumber(value, locale, numberFormatOptions).text
				: "",
		[locale, numberFormatOptions],
	);
	const parseNumber = useCallback(
		(text: string) =>
			parseLocalizedNumber(
				removeCurrencyText(text, locale, readFormat),
				readFormat.options,
			),
		[locale, readFormat],
	);
	const formatted = useMemo(
		() =>
			value != null
				? formatLocalizedNumber(value, locale, numberFormatOptions)
				: null,
		[locale, numberFormatOptions, value],
	);
	const valueFormatted = formatted ? formatted.text : "";
	useCurrencyErrorReport(
		"CurrencyInput",
		formatted?.currencyError ?? null,
		disableErrorReporting,
		"currency",
		currency,
	);
	// the text typed since the last commit, shown while there is a change event
	const [valueInternal, setValueInternal] = useState(valueFormatted);
	// set by a blur whose text does not parse, and shown as the helper text
	const [parseError, setParseError] = useState(false);
	const [lastChangeEvent, setLastChangeEvent] = useState<React.ChangeEvent<
		HTMLTextAreaElement | HTMLInputElement
	> | null>(null);
	// a new value, currency or language ends the edit: the field shows the new value
	// in place of the typed text and drops its error, and a blur, Enter or unmount
	// after it report nothing (Object.is, so a NaN value is no change)
	const [shownProps, setShownProps] = useState({ value, currency, locale });
	if (
		!Object.is(shownProps.value, value) ||
		shownProps.currency !== currency ||
		shownProps.locale !== locale
	) {
		setShownProps({ value, currency, locale });
		setLastChangeEvent(null);
		setParseError(false);
	}
	// the loss of onChange makes the field read-only: it drops the typed text and its error
	if (!onChange && (lastChangeEvent !== null || parseError)) {
		setLastChangeEvent(null);
		setParseError(false);
	}
	const errorMessage = parseError
		? t("standalone.uikit.number-input.invalid", {
				EXAMPLE: formatNumber(1234.56),
			})
		: null;
	useReportError(errorMessage, onError);

	// on change handling
	const handleChange = useCallback(
		(event: React.ChangeEvent<HTMLTextAreaElement | HTMLInputElement>) => {
			if (!onChange) return;
			setValueInternal(event.target.value);
			event.persist();
			setLastChangeEvent(event);
		},
		[onChange],
	);

	// commits an edit: on the blur after it, on Enter, as Enter in a form's input submits
	// the form without a blur, and on unmount, which fires no blur
	const commit = useCallback(() => {
		if (lastChangeEvent) {
			const value = parseNumber(valueInternal);
			if (value != null && isNaN(value)) {
				setParseError(true);
			} else if (onChange) {
				setParseError(false);
				// we parse here so decimal points are limited and view always matches data
				onChange(lastChangeEvent, parseNumber(formatNumber(value)));
				setLastChangeEvent(null);
			}
		}
	}, [formatNumber, lastChangeEvent, onChange, parseNumber, valueInternal]);

	const handleBlur = useCallback(
		(evt: React.FocusEvent<HTMLTextAreaElement | HTMLInputElement>) => {
			if (onBlur) onBlur(evt);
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
			value={lastChangeEvent ? valueInternal : valueFormatted}
			onChange={handleChange}
			onBlur={handleBlur}
			onKeyDown={handleKeyDown}
			error={parseError || muiProps.error}
			// a parent that marks the field invalid shows its own text, see onError
			helperText={
				errorMessage && !muiProps.error ? errorMessage : muiProps.helperText
			}
			slotProps={addSlotAttributes(
				addSlotAttributes(slotProps, "htmlInput", {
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
 * A text field for an amount of money in a currency, formatted in the
 * components-care language. A `ref` gets the field's root `<div>` (MUI's
 * `FormControl`), as on MUI's `TextField`; `inputRef` gets the `<input>`.
 *
 * Without an amount, the field shows the currency beside the input, as an
 * `InputAdornment`, and the input's description names it (see `currency`).
 */
export default React.memo(React.forwardRef(CurrencyInput));
