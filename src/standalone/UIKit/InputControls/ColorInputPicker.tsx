import React, { useMemo } from "react";
import {
	CustomPicker,
	HSLColor,
	InjectedColorProps,
	RGBColor,
} from "react-color";
import {
	Alpha,
	Checkboard,
	Hue,
	Saturation,
} from "react-color/lib/components/common";
import { CSSObject, styled, Theme } from "@mui/material";
import useCCTranslations from "../../../utils/useCCTranslations";
import focusRing from "../../../utils/internal/focusRing";
import combineClassNames from "../../../utils/combineClassNames";
import ColorInputPickerFields, {
	ColorFieldsChange,
} from "./ColorInputPickerFields";
import ColorInputPickerPointer from "./ColorInputPickerPointer";

/** A color as HSV: hue in degrees, saturation, value and alpha from 0 to 1 */
interface HSVColor {
	h: number;
	s: number;
	v: number;
	a?: number;
}

/** A change react-color's picker state (ColorWrap) takes */
type PickerChange =
	| ColorFieldsChange
	| { h: number; s: number; v: number; a: number; source: "hsv" }
	| { h: number; s: number; l: number; a: number; source: "hsl" | "rgb" };

/** What react-color's ColorWrap passes the picker (its types list less) */
interface PickerState {
	hsl: HSLColor;
	hsv: HSVColor;
	rgb: RGBColor;
	hex: string;
	onChange: (change: PickerChange, event?: React.SyntheticEvent) => void;
}

/** The props react-color's Saturation, Hue and Alpha read (its types list others) */
interface ColorAreaProps {
	hsl: HSLColor;
	hsv?: HSVColor;
	rgb?: RGBColor;
	pointer: React.ComponentType;
	onChange: PickerState["onChange"];
}
const SaturationArea =
	Saturation as unknown as React.ComponentType<ColorAreaProps>;
const HueTrack = Hue as unknown as React.ComponentType<ColorAreaProps>;
const AlphaTrack = Alpha as unknown as React.ComponentType<ColorAreaProps>;

/**
 * The props react-color's Checkboard reads: all of them, as JSX does not apply
 * a function component's `defaultProps` in React 19
 */
interface SwatchCheckboardProps {
	white: string;
	grey: string;
	size: number;
	renderers: object;
}
const SwatchCheckboard =
	Checkboard as unknown as React.ComponentType<SwatchCheckboardProps>;
/** Checkboard's `renderers`: none, so it draws on a canvas of its own */
const CHECKBOARD_RENDERERS = {};

export interface ColorInputPickerProps {
	/**
	 * Hides the alpha slider and the alpha field
	 * @default false
	 */
	disableAlpha?: boolean;
}

/** On the root while `disableAlpha` hides the alpha slider and field */
const DISABLE_ALPHA_CLASS = "CcColorInputPicker-disableAlpha";
/** The CSS custom property that holds the color of the swatch */
const COLOR_VAR = "--cc-color-input-picker-color";

/**
 * The focus ring of the saturation area, inside its edges (the picker's
 * popover, and the area itself, would clip one outside them), over its colors:
 * CC's ring with a white band inside it, so it stands out on every color, or
 * the theme's (`focusVisible`) with its offset turned inward by its width
 * @param theme The theme
 */
const areaFocusRing = (theme: Theme): CSSObject => {
	const own = focusRing(theme, -2);
	if (own) return { ...own, boxShadow: "inset 0 0 0 4px #fff" };
	const ring = theme.focusVisible || {};
	const width = ring.outlineWidth ?? 2;
	return {
		...(ring as CSSObject),
		outlineOffset: `calc(-1 * ${typeof width === "number" ? `${width}px` : width})`,
	};
};

// the look of react-color's ChromePicker; its sliders draw a focus ring
const Root = styled("div")(({ theme }) => ({
	width: 225,
	background: "#fff",
	borderRadius: 2,
	boxShadow: "0 0 2px rgba(0,0,0,.3), 0 4px 8px rgba(0,0,0,.3)",
	boxSizing: "initial",
	fontFamily: "Menlo",
	"& .CcColorInputPicker-saturation": {
		width: "100%",
		paddingBottom: "55%",
		position: "relative",
		borderRadius: "2px 2px 0 0",
		overflow: "hidden",
		// the ring is drawn on a layer over the area's colors
		"&:focus-visible": { outline: "none" },
		"&:focus-visible::after": {
			content: '""',
			position: "absolute",
			inset: 0,
			pointerEvents: "none",
			...areaFocusRing(theme),
			// forced colors, which keep the area's colors (below): in the
			// palette's focus color, with a band of its background inside
			"@media (forced-colors: active)": {
				forcedColorAdjust: "none",
				outlineColor: "Highlight",
				boxShadow: "inset 0 0 0 4px Canvas",
			},
		},
	},
	"& .CcColorInputPicker-body": {
		padding: "16px 16px 12px",
	},
	"& .CcColorInputPicker-controls": {
		display: "flex",
	},
	"& .CcColorInputPicker-color": {
		width: 32,
	},
	"& .CcColorInputPicker-swatch": {
		marginTop: 6,
		width: 16,
		height: 16,
		borderRadius: 8,
		position: "relative",
		overflow: "hidden",
	},
	"& .CcColorInputPicker-active": {
		position: "absolute",
		inset: 0,
		borderRadius: 8,
		boxShadow: "inset 0 0 0 1px rgba(0,0,0,.1)",
		background: `var(${COLOR_VAR})`,
		zIndex: 2,
	},
	"& .CcColorInputPicker-toggles": {
		flex: "1",
	},
	"& .CcColorInputPicker-hue, & .CcColorInputPicker-alpha": {
		height: 10,
		position: "relative",
		"&:focus-visible": focusRing(theme, 2) ?? theme.focusVisible,
	},
	"& .CcColorInputPicker-hue": {
		marginBottom: 8,
	},
	// forced colors (Windows high contrast) drop backgrounds, gradients and
	// shadows: react-color's surfaces in the sliders, and the swatch, keep
	// theirs; the sliders themselves don't, so their focus rings still take the
	// palette's colors
	[[
		"& .CcColorInputPicker-saturation > div",
		"& .CcColorInputPicker-hue > div",
		"& .CcColorInputPicker-alpha > div",
		"& .CcColorInputPicker-swatch",
	].join(", ")]: {
		forcedColorAdjust: "none",
	},
	// a slider's marker: a knob on the tracks, as react-color's ChromePointer
	"& .CcColorInputPicker-pointer": {
		width: 12,
		height: 12,
		borderRadius: 6,
		transform: "translate(-6px, -1px)",
		backgroundColor: "rgb(248, 248, 248)",
		boxShadow: "0 1px 4px 0 rgba(0, 0, 0, 0.37)",
	},
	// and a ring around the picked color on the area, as ChromePointerCircle
	"& .CcColorInputPicker-saturation .CcColorInputPicker-pointer": {
		transform: "translate(-6px, -6px)",
		backgroundColor: "transparent",
		boxShadow: "inset 0 0 0 1px #fff",
	},
	"@media (forced-colors: active)": {
		// the markers get a ring in the palette's text color, with a band in its
		// background color around it: one of the two stands out on any color
		[[
			"& .CcColorInputPicker-pointer",
			"& .CcColorInputPicker-saturation .CcColorInputPicker-pointer",
		].join(", ")]: {
			boxShadow: "0 0 0 2px CanvasText, 0 0 0 4px Canvas",
		},
	},
	[`&.${DISABLE_ALPHA_CLASS}`]: {
		"& .CcColorInputPicker-color": { width: 22 },
		"& .CcColorInputPicker-hue": { marginBottom: 0 },
		"& .CcColorInputPicker-swatch": { width: 10, height: 10, marginTop: 0 },
	},
}));

/** How a key moves a slider: by steps along an axis, or to an end of it */
type SliderMove =
	{ axis: "x" | "y"; by: number } | { axis: "x" | "y"; to: "min" | "max" };

/**
 * How a key moves a slider, as in MUI's Slider: an arrow key by one step, by
 * ten with Shift, Page Up and Page Down by ten, Home and End to the ends. On
 * the saturation area, which has two axes, Left and Right move the saturation
 * (x), Up, Down, Page Up and Page Down the brightness (y).
 * @param event The key event
 * @param area Whether the slider is the saturation area
 * @returns The move, or null for a key that moves nothing (also one with Alt,
 * Ctrl or Meta)
 */
const getSliderMove = (
	event: React.KeyboardEvent,
	area: boolean,
): SliderMove | null => {
	if (event.altKey || event.ctrlKey || event.metaKey) return null;
	const step = event.shiftKey ? 10 : 1;
	const vertical = area ? "y" : "x";
	switch (event.key) {
		case "ArrowRight":
			return { axis: "x", by: step };
		case "ArrowLeft":
			return { axis: "x", by: -step };
		case "ArrowUp":
			return { axis: vertical, by: step };
		case "ArrowDown":
			return { axis: vertical, by: -step };
		case "PageUp":
			return { axis: vertical, by: 10 };
		case "PageDown":
			return { axis: vertical, by: -10 };
		case "Home":
			return { axis: "x", to: "min" };
		case "End":
			return { axis: "x", to: "max" };
		default:
			return null;
	}
};

/**
 * The value a move takes a slider's value to: whole steps, from the step
 * nearest the value, within min and max
 */
const moveValue = (
	value: number,
	move: SliderMove,
	min: number,
	max: number,
): number => {
	if ("to" in move) return move.to === "min" ? min : max;
	return Math.min(max, Math.max(min, Math.round(value) + move.by));
};

/** The highest hue: 360 would be read back as 0, at the track's start */
const MAX_HUE = 359;

/**
 * ColorInput's color picker: react-color's ChromePicker, whose saturation
 * area, hue track and alpha track are sliders the keyboard reaches and moves
 * (see getSliderMove), named in the library's language, with their value, and
 * whose text fields are named in words and whose format button is a named
 * button (ColorInputPickerFields). The pointer
 * works as in ChromePicker. Keeps ChromePicker's class `chrome-picker` on its
 * root.
 *
 * In forced colors the sliders' surfaces, their markers
 * (ColorInputPickerPointer) and the swatch keep their colors; the markers and
 * the area's focus ring get rings in system colors.
 */
const ColorInputPickerView = (
	props: ColorInputPickerProps & InjectedColorProps,
) => {
	const { disableAlpha } = props;
	const { hsl, hsv, rgb, hex, onChange } = props as unknown as PickerState;
	const { t, i18n } = useCCTranslations();
	const percent = useMemo(
		() =>
			new Intl.NumberFormat(i18n.language, {
				style: "percent",
				maximumFractionDigits: 0,
			}),
		[i18n.language],
	);
	const alpha = hsl.a ?? 1;
	const saturationPercent = Math.round(hsv.s * 100);
	const brightnessPercent = Math.round(hsv.v * 100);
	const alphaPercent = Math.round(alpha * 100);

	const handleAreaKeyDown = (event: React.KeyboardEvent) => {
		const move = getSliderMove(event, true);
		if (!move) return;
		event.preventDefault();
		const s =
			move.axis === "x" ? moveValue(hsv.s * 100, move, 0, 100) / 100 : hsv.s;
		const v =
			move.axis === "y" ? moveValue(hsv.v * 100, move, 0, 100) / 100 : hsv.v;
		if (s === hsv.s && v === hsv.v) return;
		onChange({ h: hsl.h, s, v, a: alpha, source: "hsv" }, event);
	};
	const handleHueKeyDown = (event: React.KeyboardEvent) => {
		const move = getSliderMove(event, false);
		if (!move) return;
		event.preventDefault();
		const h = moveValue(hsl.h, move, 0, MAX_HUE);
		if (h === hsl.h) return;
		onChange({ h, s: hsl.s, l: hsl.l, a: alpha, source: "hsl" }, event);
	};
	const handleAlphaKeyDown = (event: React.KeyboardEvent) => {
		const move = getSliderMove(event, false);
		if (!move) return;
		event.preventDefault();
		const a = moveValue(alpha * 100, move, 0, 100) / 100;
		if (a === alpha) return;
		onChange({ h: hsl.h, s: hsl.s, l: hsl.l, a, source: "rgb" }, event);
	};

	const rootStyle = useMemo(
		() =>
			({
				[COLOR_VAR]: `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${rgb.a ?? 1})`,
			}) as React.CSSProperties,
		[rgb.r, rgb.g, rgb.b, rgb.a],
	);

	return (
		<Root
			className={combineClassNames([
				"chrome-picker",
				disableAlpha && DISABLE_ALPHA_CLASS,
			])}
			style={rootStyle}
		>
			<div
				className="CcColorInputPicker-saturation"
				role="slider"
				tabIndex={0}
				aria-label={t("standalone.uikit.color-input.saturation-brightness")}
				aria-valuemin={0}
				aria-valuemax={100}
				aria-valuenow={saturationPercent}
				aria-valuetext={t(
					"standalone.uikit.color-input.saturation-brightness-value",
					{
						SATURATION: percent.format(saturationPercent / 100),
						BRIGHTNESS: percent.format(brightnessPercent / 100),
					},
				)}
				onKeyDown={handleAreaKeyDown}
			>
				<SaturationArea
					hsl={hsl}
					hsv={hsv}
					pointer={ColorInputPickerPointer}
					onChange={onChange}
				/>
			</div>
			<div className="CcColorInputPicker-body">
				<div className="CcColorInputPicker-controls">
					<div className="CcColorInputPicker-color">
						<div className="CcColorInputPicker-swatch">
							<div className="CcColorInputPicker-active" />
							<SwatchCheckboard
								white="transparent"
								grey="rgba(0,0,0,.08)"
								size={8}
								renderers={CHECKBOARD_RENDERERS}
							/>
						</div>
					</div>
					<div className="CcColorInputPicker-toggles">
						<div
							className="CcColorInputPicker-hue"
							role="slider"
							tabIndex={0}
							aria-label={t("standalone.uikit.color-input.hue")}
							aria-valuemin={0}
							aria-valuemax={MAX_HUE}
							aria-valuenow={Math.round(hsl.h)}
							onKeyDown={handleHueKeyDown}
						>
							<HueTrack
								hsl={hsl}
								pointer={ColorInputPickerPointer}
								onChange={onChange}
							/>
						</div>
						<div
							className="CcColorInputPicker-alpha"
							role="slider"
							tabIndex={0}
							hidden={disableAlpha}
							aria-label={t("standalone.uikit.color-input.opacity")}
							aria-valuemin={0}
							aria-valuemax={100}
							aria-valuenow={alphaPercent}
							aria-valuetext={percent.format(alphaPercent / 100)}
							onKeyDown={handleAlphaKeyDown}
						>
							<AlphaTrack
								rgb={rgb}
								hsl={hsl}
								pointer={ColorInputPickerPointer}
								onChange={onChange}
							/>
						</div>
					</div>
				</div>
				<ColorInputPickerFields
					rgb={rgb}
					hsl={hsl}
					hex={hex}
					disableAlpha={disableAlpha}
					onChange={onChange}
				/>
			</div>
		</Root>
	);
};

/**
 * ColorInput's color picker (see ColorInputPickerView). Takes `color` (any
 * color react-color reads), `disableAlpha`, and `onChange`, which it calls
 * with react-color's `ColorResult` on every change, from the pointer, the
 * keyboard or a field. react-color's ColorWrap holds the picker's state, read
 * from `color` on every render.
 */
export default React.memo(
	CustomPicker<ColorInputPickerProps>(ColorInputPickerView),
);
