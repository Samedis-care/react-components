import React, { useCallback, useState } from "react";
import { HSLColor, RGBColor } from "react-color";
import { EditableInput } from "react-color/lib/components/common";
import { isValidHex } from "react-color/lib/helpers/color";
import { IconButton, styled } from "@mui/material";
import { UnfoldMore as UnfoldMoreIcon } from "@mui/icons-material";
import useCCTranslations from "../../../utils/useCCTranslations";
import focusRing from "../../../utils/internal/focusRing";

/** A field's text as typed, or a number its arrow keys made of it */
type FieldValue = string | number;

/**
 * What react-color's `EditableInput` reports: the field's value, keyed by its
 * `label` (`{ r: "200" }`)
 */
type FieldChange = Partial<
	Record<"hex" | "r" | "g" | "b" | "a" | "h" | "s" | "l", FieldValue>
>;

/** The props react-color's `EditableInput` reads (its types list others) */
interface EditableFieldProps {
	/** The field's caption below it, and the key of its reports */
	label: string;
	/** The value shown while the field does not have focus */
	value: FieldValue;
	/** How much ArrowUp and ArrowDown change the number, 1 by default */
	arrowOffset?: number;
	/** Called on every change, with the value keyed by `label` */
	onChange: (change: FieldChange, event: React.SyntheticEvent) => void;
}
const EditableField =
	EditableInput as unknown as React.ComponentType<EditableFieldProps>;

/**
 * A change the fields report to react-color's picker state (ColorWrap): a
 * typed channel comes with the color's alpha, which ColorWrap would read as 1
 * without it
 */
export type ColorFieldsChange =
	| { hex: string; source: "hex" }
	| { r: FieldValue; g: FieldValue; b: FieldValue; a: number; source: "rgb" }
	| { h: number; s: number; l: number; a: number; source: "rgb" }
	| { h: FieldValue; s: number; l: number; a: number; source: "hsl" };

export interface ColorInputPickerFieldsProps {
	/** The picker's color as RGB, channels from 0 to 255, alpha from 0 to 1 */
	rgb: RGBColor;
	/** The picker's color as HSL: hue in degrees, the rest from 0 to 1 */
	hsl: HSLColor;
	/** The picker's color as lowercase `#rrggbb`, or `transparent` */
	hex: string;
	/** Hides the alpha field of the rgb and hsl views */
	disableAlpha?: boolean;
	/** Called with a color typed into a field, and the field's event */
	onChange: (change: ColorFieldsChange, event: React.SyntheticEvent) => void;
}

/** Which fields show: one hex field, or a field per channel */
type FieldsView = "hex" | "rgb" | "hsl";

/** Class of the alpha field's box, hidden with `disableAlpha` */
const ALPHA_CLASS = "CcColorInputPickerFields-alpha";
/** On the root while `disableAlpha` hides the alpha field */
const DISABLE_ALPHA_CLASS = "CcColorInputPickerFields-disableAlpha";

// the look of react-color's ChromeFields
const Root = styled("div")(({ theme }) => ({
	paddingTop: 16,
	display: "flex",
	"& .CcColorInputPickerFields-fields": {
		flex: "1",
		display: "flex",
		marginLeft: -6,
	},
	"& .CcColorInputPickerFields-field": {
		paddingLeft: 6,
		width: "100%",
	},
	[`&.${DISABLE_ALPHA_CLASS} .${ALPHA_CLASS}`]: {
		display: "none",
	},
	"& input": {
		fontSize: 11,
		color: "#333",
		width: "100%",
		borderRadius: 2,
		border: "none",
		boxShadow: "inset 0 0 0 1px #dadada",
		height: 21,
		textAlign: "center",
	},
	"& label": {
		textTransform: "uppercase",
		fontSize: 11,
		lineHeight: "11px",
		color: "#969696",
		textAlign: "center",
		display: "block",
		marginTop: 12,
	},
	"& .CcColorInputPickerFields-toggle": {
		width: 32,
		textAlign: "right",
		position: "relative",
	},
	// MUI shows keyboard focus on an IconButton only as a faint ripple, which
	// forced colors drop
	"& .CcColorInputPickerFields-toggle .MuiIconButton-root": {
		marginTop: 8,
		marginRight: -8,
		padding: 4,
		"&.Mui-focusVisible": focusRing(theme, 0),
	},
}));

/**
 * The view after `view` on the toggle: hex, rgb, hsl, then hex again, or rgb
 * while the color has an alpha (the hex field shows none)
 */
const nextView = (view: FieldsView, alpha: number): FieldsView => {
	if (view === "hex") return "rgb";
	if (view === "rgb") return "hsl";
	return alpha === 1 ? "hex" : "rgb";
};

/**
 * The text fields of ColorInput's picker, below its sliders: the color as hex,
 * or per channel as RGB or HSL (with an alpha field unless `disableAlpha`),
 * and a button ("Change color format") that switches between the three.
 * react-color's ChromeFields, with that button in place of its unnamed icon
 * that only a pointer could use; what the fields report is ChromeFields',
 * except that a typed channel keeps the color's alpha, which ChromeFields
 * drops. A color with an alpha opens in the rgb view, and the hex view, which
 * shows no alpha, switches to rgb once the color gets one.
 */
const ColorInputPickerFields = (props: ColorInputPickerFieldsProps) => {
	const { rgb, hsl, hex, disableAlpha, onChange } = props;
	const { t } = useCCTranslations();
	const alpha = hsl.a ?? 1;
	const [view, setView] = useState<FieldsView>(() =>
		alpha === 1 ? "hex" : "rgb",
	);
	// the hex view shows no alpha: a color that gets one switches it to rgb,
	// which stays when the alpha goes again
	const shownView = view === "hex" && alpha !== 1 ? "rgb" : view;
	if (shownView !== view) setView(shownView);

	const toggleView = useCallback(
		() => setView((prev) => nextView(prev, alpha)),
		[alpha],
	);

	// react-color's ChromeFields.handleChange, which drops the alpha of a typed
	// r, g, b, h, s or l: here the color keeps it
	const handleChange = (data: FieldChange, event: React.SyntheticEvent) => {
		if (data.hex) {
			// the hex view shows only while the color is opaque (see shownView),
			// so there is no alpha to keep
			if (isValidHex(String(data.hex)))
				onChange({ hex: String(data.hex), source: "hex" }, event);
		} else if (data.r || data.g || data.b) {
			onChange(
				{
					r: data.r || rgb.r,
					g: data.g || rgb.g,
					b: data.b || rgb.b,
					a: alpha,
					source: "rgb",
				},
				event,
			);
		} else if (data.a) {
			const newAlpha = Math.min(1, Math.max(0, Number(data.a)));
			onChange(
				{
					h: hsl.h,
					s: hsl.s,
					l: hsl.l,
					a: Math.round(newAlpha * 100) / 100,
					source: "rgb",
				},
				event,
			);
		} else if (data.h || data.s || data.l) {
			// "50%" is typed as 50; the picker reads 1 as 100%, so 1 stays 1%
			let s = typeof data.s === "string" ? data.s.replace("%", "") : data.s;
			let l = typeof data.l === "string" ? data.l.replace("%", "") : data.l;
			if (Number(s) === 1) s = 0.01;
			else if (Number(l) === 1) l = 0.01;
			onChange(
				{
					h: data.h || hsl.h,
					s: Number(s !== undefined ? s : hsl.s),
					l: Number(l !== undefined ? l : hsl.l),
					a: alpha,
					source: "hsl",
				},
				event,
			);
		}
	};

	let fields: React.ReactNode;
	if (shownView === "hex") {
		fields = (
			<div className="CcColorInputPickerFields-field">
				<EditableField label="hex" value={hex} onChange={handleChange} />
			</div>
		);
	} else {
		const channels =
			shownView === "rgb"
				? [
						{ label: "r", value: rgb.r },
						{ label: "g", value: rgb.g },
						{ label: "b", value: rgb.b },
					]
				: [
						{ label: "h", value: Math.round(hsl.h) },
						{ label: "s", value: `${Math.round(hsl.s * 100)}%` },
						{ label: "l", value: `${Math.round(hsl.l * 100)}%` },
					];
		fields = (
			<>
				{channels.map((channel) => (
					<div key={channel.label} className="CcColorInputPickerFields-field">
						<EditableField
							label={channel.label}
							value={channel.value}
							onChange={handleChange}
						/>
					</div>
				))}
				<div className={`CcColorInputPickerFields-field ${ALPHA_CLASS}`}>
					<EditableField
						label="a"
						value={shownView === "rgb" ? (rgb.a ?? 1) : alpha}
						arrowOffset={0.01}
						onChange={handleChange}
					/>
				</div>
			</>
		);
	}

	return (
		<Root className={disableAlpha ? DISABLE_ALPHA_CLASS : undefined}>
			<div className="CcColorInputPickerFields-fields">{fields}</div>
			<div className="CcColorInputPickerFields-toggle">
				<IconButton
					onClick={toggleView}
					aria-label={t("standalone.uikit.color-input.change-format")}
				>
					<UnfoldMoreIcon />
				</IconButton>
			</div>
		</Root>
	);
};

export default React.memo(ColorInputPickerFields);
