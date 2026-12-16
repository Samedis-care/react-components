import React, {
	type ForwardedRef,
	useCallback,
	useEffect,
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
	 * the input (see `currency`)
	 */
	value: number | null;
	/**
	 * Called once on the blur after the user edited the text, with the amount
	 * rounded to the currency's minor units, or `null` for an emptied field
	 * (nothing but the currency symbol left counts as empty).
	 * Enter after an edit calls it too, before a form around the field submits:
	 * the field then shows the amount the parent keeps, as after a blur, and
	 * the next blur calls it only after a further edit.
	 * Typing does not call it, emptying the field and the touch Clear button
	 * included, and neither does a blur or Enter without an edit. `onBlur`, if
	 * given, runs first on a blur. Not called when the text is no number
	 * (`"abc"`, `"-"`, `"."`), or has a "." or "," after the decimal separator
	 * (`"1,234.5"` in de): the field keeps the previous amount and shows a
	 * message in place of `helperText` until a valid edit or a new `value`,
	 * `currency` or language.
	 *
	 * The language's group separator is ignored wherever it stands before the
	 * decimal separator, so digits can be added to a grouped amount and deleted
	 * from it: in de, `"1.2345,00 €"` is 12345, `"1.23 €"` is 123 and `"1.5"` is 15.
	 * The decimals start at the language's decimal separator, or at a "." or ","
	 * it writes nowhere in a number (`"1.5"` in fr, which groups with a blank, is
	 * 1.5).
	 * @param evt The last change event of the edit, not the blur or keydown event
	 * @param value The amount, or `null` for an empty field
	 */
	onChange?: (
		evt: React.ChangeEvent<HTMLTextAreaElement | HTMLInputElement>,
		value: number | null,
	) => void;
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
			"onChange" | "value" | "type" | "multiline" | "select"
		>,
	ref: ForwardedRef<HTMLDivElement>,
) => {
	const {
		value,
		onChange,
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
	const [valueInternal, setValueInternal] = useState(valueFormatted);
	// set by a blur whose text does not parse, and shown as the helper text
	const [parseError, setParseError] = useState(false);
	// a new value, currency or language replaces the text, and with it its error
	useEffect(() => {
		setValueInternal(formatNumber(value));
		setParseError(false);
	}, [formatNumber, value]);
	const [lastChangeEvent, setLastChangeEvent] = useState<React.ChangeEvent<
		HTMLTextAreaElement | HTMLInputElement
	> | null>(null);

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

	// commits an edit: on the blur after it, and on Enter, as Enter in a form's input submits
	// the form without a blur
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
			helperText={
				parseError
					? t("standalone.uikit.number-input.invalid", {
							EXAMPLE: formatNumber(1234.56),
						})
					: muiProps.helperText
			}
			slotProps={addSlotAttributes(slotProps, "htmlInput", {
				inputMode: "decimal",
				// on the input, where it wins over a type passed as a prop or in
				// slotProps.htmlInput: the formatted text is no value of a number input
				type: "text",
			})}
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
