declare module "*.svg" {
	const value: string;
	export default value;
}

declare module "trim-canvas" {
	/**
	 * Trims transparent (alpha = 0) borders from a canvas.
	 * Mutates and returns the same canvas.
	 */
	export default function trimCanvas(
		canvas: HTMLCanvasElement,
	): HTMLCanvasElement;
}

declare module "react-color/lib/components/chrome/ChromePointer" {
	/**
	 * react-color's marker on ChromePicker's hue and alpha tracks: a 12px
	 * round knob. It ignores its props.
	 */
	const ChromePointer: import("react").ComponentType;
	export default ChromePointer;
}

declare module "react-color/lib/components/chrome/ChromePointerCircle" {
	/**
	 * react-color's marker in ChromePicker's saturation area: a 12px ring. It
	 * ignores its props.
	 */
	const ChromePointerCircle: import("react").ComponentType;
	export default ChromePointerCircle;
}

declare module "react-color/lib/helpers/color" {
	/**
	 * Whether ChromePicker's hex field takes the text: `transparent`, or a
	 * color tinycolor reads that is shorter than 7 characters (after an
	 * optional `#`) and not 4 long (so no `#rgba` or `#rrggbbaa`)
	 */
	export function isValidHex(hex: string): boolean;
}
