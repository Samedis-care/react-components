import React, { useId, useState } from "react";
import useCCTranslations from "../../../utils/useCCTranslations";

/** A field's text as typed, or a number its arrow keys made of it */
export type FieldValue = string | number;

/**
 * Which value of the color a field holds: its hex code, a channel of RGB
 * (`r`, `g`, `b`), the alpha (`a`), or a channel of HSL (`h`, `s`, `l`)
 */
export type FieldKey = "hex" | "r" | "g" | "b" | "a" | "h" | "s" | "l";

/** What a field reports: its value, keyed by its `label` (`{ r: "200" }`) */
export type FieldChange = Partial<Record<FieldKey, FieldValue>>;

/** The translation key of each field's name, in words */
const FIELD_NAMES: Record<FieldKey, string> = {
	hex: "standalone.uikit.color-input.fields.hex",
	r: "standalone.uikit.color-input.fields.red",
	g: "standalone.uikit.color-input.fields.green",
	b: "standalone.uikit.color-input.fields.blue",
	a: "standalone.uikit.color-input.fields.alpha",
	h: "standalone.uikit.color-input.fields.hue",
	s: "standalone.uikit.color-input.fields.saturation",
	l: "standalone.uikit.color-input.fields.lightness",
};

export interface ColorInputPickerFieldProps {
	/**
	 * Which value of the color the field holds: the key of its reports, and
	 * its caption below it (shown in upper case)
	 */
	label: FieldKey;
	/**
	 * The value the field shows while it does not have focus, in upper case
	 * (`#336699`, `51`, `50%`)
	 */
	value: FieldValue;
	/**
	 * How much ArrowUp and ArrowDown change the field's number
	 * @default 1
	 */
	arrowOffset?: number;
	/**
	 * Called on every change, typed or by an arrow key, with the field's value
	 * keyed by `label` and the input's event
	 */
	onChange: (change: FieldChange, event: React.SyntheticEvent) => void;
}

/**
 * A text field of ColorInput's picker (ColorInputPickerFields), as
 * react-color's EditableInput: an input with the abbreviation of its value as
 * a caption below it (`hex`, `r`, …), named in words in the library's
 * language (Red for `r`), as an abbreviation means nothing spoken. The
 * caption is hidden from assistive technology, so it is not read after the
 * name. While the input has focus, it shows what was typed, which a color
 * does not replace until focus leaves; otherwise it shows `value`.
 * ArrowUp and ArrowDown add or take `arrowOffset` from the number in the
 * field (a `%` is dropped).
 */
const ColorInputPickerField = (props: ColorInputPickerFieldProps) => {
	const { label, value, arrowOffset = 1, onChange } = props;
	const { t } = useCCTranslations();
	const id = useId();
	// the text of the edit in progress while the input has focus; null shows
	// the value
	const [edited, setEdited] = useState<string | null>(null);

	const report = (
		next: FieldValue,
		event: React.SyntheticEvent<HTMLInputElement>,
	) => {
		const input = event.currentTarget;
		onChange({ [label]: next }, event);
		setEdited(
			input === input.ownerDocument.activeElement ? String(next) : null,
		);
	};
	const handleChange = (event: React.ChangeEvent<HTMLInputElement>) =>
		report(event.target.value, event);
	const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
		if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
		const number = Number(event.currentTarget.value.replace(/%/g, ""));
		if (Number.isNaN(number)) return;
		report(
			event.key === "ArrowUp" ? number + arrowOffset : number - arrowOffset,
			event,
		);
	};
	const handleBlur = () => setEdited(null);

	return (
		<>
			<input
				id={id}
				aria-label={t(FIELD_NAMES[label])}
				value={edited ?? String(value).toUpperCase()}
				spellCheck={false}
				onChange={handleChange}
				onKeyDown={handleKeyDown}
				onBlur={handleBlur}
			/>
			<label htmlFor={id} aria-hidden="true">
				{label}
			</label>
		</>
	);
};

export default React.memo(ColorInputPickerField);
