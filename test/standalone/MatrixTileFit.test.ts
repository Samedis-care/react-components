import { describe, expect, it } from "vitest";
import {
	MatrixTileObstacle,
	placeMatrixTileContent,
} from "../../src/standalone/Matrix/useMatrixTileFit";

/** an entry of a split pair at MatrixGrid's default size */
const SPLIT = { width: 24.5, height: 53 };
/** an entry of a stacked pair at MatrixGrid's default size */
const STACKED = { width: 51, height: 25.5 };
/** a one-letter label at 14px */
const LETTER = { width: 9, height: 14 };
/** a 12px icon in a corner */
const icon = (left: boolean, top: boolean): MatrixTileObstacle => ({
	width: 12,
	height: 12,
	left,
	top,
});
/** the smallest scale of a 12px label: 8px */
const MIN_SCALE = 8 / 12;

describe("placeMatrixTileContent", () => {
	it("[ISSUE-3481-ITEM-30] leaves content that is clear of the corners at its size, in the middle", () => {
		expect(
			placeMatrixTileContent(
				SPLIT,
				LETTER,
				[icon(false, false), icon(true, true)],
				MIN_SCALE,
			),
		).toEqual({ scale: 1, x: 0, y: 0 });
		// without corners, as before: scaled down to fit, in the middle
		expect(
			placeMatrixTileContent(SPLIT, { width: 49, height: 14 }, [], 0),
		).toEqual({ scale: 0.5, x: 0, y: 0 });
	});

	it("[ISSUE-3481-ITEM-30] moves a label off the middle, beside a corner, where that keeps its size", () => {
		// "ICU" (25px) under the "+N" marker (18x14) of a stacked pair: left
		// of the marker, 19px in from the right edge, so 9.5px left of the
		// middle
		const marker = { width: 18, height: 14, left: false, top: true };
		expect(
			placeMatrixTileContent(
				STACKED,
				{ width: 25, height: 12 },
				[marker],
				MIN_SCALE,
			),
		).toEqual({ scale: 1, x: -9.5, y: 0 });
	});

	it("[ISSUE-3481-ITEM-30] moves content above a bottom corner, where that leaves it larger than beside it", () => {
		// "F → ICU" (50x14) in a stacked entry with a bottomRight corner: 12.5px
		// above it, rather than 38px beside it
		const placed = placeMatrixTileContent(
			STACKED,
			{ width: 50, height: 14 },
			[icon(false, false)],
			MIN_SCALE,
		);
		expect(placed.scale).toBeCloseTo(12.5 / 14);
		expect(placed).toMatchObject({ x: 0, y: -6.5 });
	});

	it("[ISSUE-3481-ITEM-30] moves content below a top corner, where that keeps its size", () => {
		// "F ↓ ICU" (20x39) in a split entry with a topLeft corner
		expect(
			placeMatrixTileContent(
				SPLIT,
				{ width: 20, height: 39 },
				[icon(true, true)],
				MIN_SCALE,
			),
		).toEqual({ scale: 1, x: 0, y: 6.5 });
	});

	it("[ISSUE-3481-ITEM-30] draws content smaller, between the corners, where it has no room beside them", () => {
		// "F → ICU" (50x14) in a stacked entry with both right corners: 38px
		// to the left of them
		const placed = placeMatrixTileContent(
			STACKED,
			{ width: 50, height: 14 },
			[icon(false, true), icon(false, false)],
			MIN_SCALE,
		);
		expect(placed.scale).toBeCloseTo(38 / 50);
		expect(placed.x).toBe(-6.5);
		expect(placed.y).toBe(0);
		// "F ↓ ICU" (20x39) between a top and a bottom corner: 27px high
		const between = placeMatrixTileContent(
			SPLIT,
			{ width: 20, height: 39 },
			[icon(true, true), icon(false, false)],
			MIN_SCALE,
		);
		expect(between.scale).toBeCloseTo(27 / 39);
		expect(between).toMatchObject({ x: 0, y: 0 });
	});

	it("[ISSUE-3481-ITEM-30] draws content too large even at the smallest size at it, inside the entry", () => {
		// "F → ICU" (50x14) beside two 14px corners on the left of a 41px
		// entry: 26px of room, less than the 33px it needs at 8px
		const placed = placeMatrixTileContent(
			{ width: 41, height: 25.5 },
			{ width: 50, height: 14 },
			[
				{ width: 14, height: 14, left: true, top: true },
				{ width: 14, height: 14, left: true, top: false },
			],
			MIN_SCALE,
		);
		expect(placed.scale).toBe(MIN_SCALE);
		// moved right only as far as it stays inside the entry
		expect(placed.x).toBeCloseTo((41 - 50 * MIN_SCALE) / 2);
		expect(placed.y).toBe(0);
	});
});
