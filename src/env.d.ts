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

declare module "react-color/lib/helpers/color" {
	/**
	 * Whether ChromePicker's hex field takes the text: `transparent`, or a
	 * color tinycolor reads that is shorter than 7 characters (after an
	 * optional `#`) and not 4 long (so no `#rgba` or `#rrggbbaa`)
	 */
	export function isValidHex(hex: string): boolean;
}
