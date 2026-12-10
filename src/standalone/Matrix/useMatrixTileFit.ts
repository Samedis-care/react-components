import React, { useLayoutEffect } from "react";
import drawsNode from "./drawsNode";
import { matrixVars } from "./matrixClasses";
import {
	ALL_CORNERS,
	MATRIX_TILE_CORNER_CLASS,
	MATRIX_TILE_CORNER_INSET,
} from "./MatrixTileCorners";
import { MatrixTileCorner, MatrixTileItem } from "./types";

/** A width and a height, in px */
export interface MatrixTileSize {
	width: number;
	height: number;
}

/** Something drawn into a corner of an entry, which its content keeps clear of */
export interface MatrixTileObstacle extends MatrixTileSize {
	/** in a left corner, else in a right one */
	left: boolean;
	/** in a top corner, else in a bottom one */
	top: boolean;
}

/** Where and how large an entry draws its content */
export interface MatrixTilePlacement {
	/** the scale the content is drawn at */
	scale: number;
	/** how far the content is moved right (negative: left) of the middle, in px */
	x: number;
	/** how far the content is moved down (negative: up) of the middle, in px */
	y: number;
}

/**
 * Places an entry's content (its label, the arrow and the secondary label)
 * so it lies on none of the obstacles in the entry's corners, as large as it
 * can be drawn, 1 at most and never below minScale.
 *
 * In the middle of the entry, as long as it is clear of every obstacle there
 * at the largest scale: beside it or above or below it. Where more room is
 * left between the obstacles on the left and those on the right (or between
 * those at the top and those at the bottom), the content is drawn there,
 * moved off the middle, in a band as high (or as wide) as the entry. Content
 * that is too large even at minScale is drawn at it, as far inside the entry
 * as it fits.
 * @param room The entry's content box
 * @param content The content's own size
 * @param obstacles What lies in the entry's corners, each drawn
 * MATRIX_TILE_CORNER_INSET in from the entry's edges
 * @param minScale The smallest scale to draw the content at
 * @returns The content's scale and its offset from the middle of the entry
 */
export const placeMatrixTileContent = (
	room: MatrixTileSize,
	content: MatrixTileSize,
	obstacles: readonly MatrixTileObstacle[],
	minScale: number,
): MatrixTilePlacement => {
	// the largest scale, 1 at most, at which size fits into space
	const fit = (space: number, size: number) =>
		size > 0 ? Math.min(1, Math.max(0, space) / size) : 1;
	let centered = Math.min(
		fit(room.width, content.width),
		fit(room.height, content.height),
	);
	// how far the obstacles reach in from each edge
	let left = 0;
	let right = 0;
	let top = 0;
	let bottom = 0;
	for (const obstacle of obstacles) {
		const across = MATRIX_TILE_CORNER_INSET + obstacle.width;
		const down = MATRIX_TILE_CORNER_INSET + obstacle.height;
		if (obstacle.left) left = Math.max(left, across);
		else right = Math.max(right, across);
		if (obstacle.top) top = Math.max(top, down);
		else bottom = Math.max(bottom, down);
		// in the middle: beside the obstacle or above or below it
		centered = Math.min(
			centered,
			Math.max(
				fit(room.width - 2 * across, content.width),
				fit(room.height - 2 * down, content.height),
			),
		);
	}
	const between = Math.min(
		fit(room.width - left - right, content.width),
		fit(room.height, content.height),
	);
	const stacked = Math.min(
		fit(room.width, content.width),
		fit(room.height - top - bottom, content.height),
	);
	let placement: MatrixTilePlacement = { scale: centered, x: 0, y: 0 };
	if (between > placement.scale)
		placement = { scale: between, x: (left - right) / 2, y: 0 };
	if (stacked > placement.scale)
		placement = { scale: stacked, x: 0, y: (top - bottom) / 2 };
	const scale = Math.max(Math.min(1, minScale), placement.scale);
	// at minScale the content may not fit the band: it moves only as far as
	// it stays inside the entry, so it is not cut on one side
	const clamp = (offset: number, space: number, size: number) => {
		const most = Math.max(0, (space - size * scale) / 2);
		return Math.min(most, Math.max(-most, offset));
	};
	return {
		scale,
		x: clamp(placement.x, room.width, content.width),
		y: clamp(placement.y, room.height, content.height),
	};
};

/**
 * Keeps an entry's content (its label, the arrow and the secondary label)
 * inside the entry and off its corners: when the content is wider or taller
 * than the entry, or lies on a corner's adornment or on the "+N" marker, it is
 * scaled down, as a whole, just far enough to fit, and never below minScale;
 * where that leaves it more room, it is also moved off the middle, into the
 * band between the corners (see placeMatrixTileContent). Content that fits
 * clear of them is left at its size, in the middle.
 *
 * The content has to keep its natural size in the layout (no flex shrink),
 * so what is measured is what it needs, and it is scaled and moved through
 * the tileFit and tileShift custom properties (a CSS scale and translate,
 * which change nothing in the layout, so they never trigger another
 * measurement). It follows every change of any size: a narrower column,
 * another label or corner, a font that finishes loading, or text spacing a
 * user applies (WCAG 1.4.12).
 *
 * Without ResizeObserver (jsdom) nothing is scaled or moved.
 * @param entry The entry, whose content box is the room there is
 * @param content The content, sized by what it holds
 * @param minScale The smallest scale to draw the content at; content that
 * does not fit even at this scale is drawn at it, cut by the entry and lying
 * on the corners it has no room beside
 * @param corners The entry's corners (MatrixTileItem.corners). Those that are
 * drawn are found among the entry's children by their class
 * (MATRIX_TILE_CORNER_CLASS) and measured.
 * @param marker The "+N" marker, if it lies in the entry's top right corner,
 * else null
 */
const useMatrixTileFit = (
	entry: React.RefObject<HTMLElement | null>,
	content: React.RefObject<HTMLElement | null>,
	minScale: number,
	corners: MatrixTileItem["corners"],
	marker: HTMLElement | null,
): void => {
	// which corners are drawn, as a string, so new corner nodes in the same
	// corners keep the observer
	const drawn = ALL_CORNERS.filter((corner) =>
		drawsNode(corners?.[corner]),
	).join(" ");
	// before the browser paints, so the first frame already shows the scale
	useLayoutEffect(() => {
		const room = entry.current;
		const inner = content.current;
		if (!room || !inner || typeof ResizeObserver === "undefined") return;
		const obstacles = new Map<Element, MatrixTileObstacle>();
		for (const corner of drawn
			? (drawn.split(" ") as MatrixTileCorner[])
			: []) {
			const element = room.querySelector(
				`:scope > .${MATRIX_TILE_CORNER_CLASS[corner]}`,
			);
			if (element)
				obstacles.set(element, {
					width: -1,
					height: -1,
					left: corner.endsWith("Left"),
					top: corner.startsWith("top"),
				});
		}
		if (marker)
			obstacles.set(marker, { width: -1, height: -1, left: false, top: true });
		let roomSize: DOMRectReadOnly | undefined;
		let innerSize: DOMRectReadOnly | undefined;
		let applied: MatrixTilePlacement = { scale: 1, x: 0, y: 0 };
		// the sizes come with the notification: reading them from the
		// elements would force a layout per entry
		const observer = new ResizeObserver((records) => {
			for (const record of records) {
				if (record.target === room) roomSize = record.contentRect;
				else if (record.target === inner) innerSize = record.contentRect;
				else {
					const obstacle = obstacles.get(record.target);
					if (!obstacle) continue;
					// the border box: the marker has a border and padding
					const box = record.borderBoxSize?.[0];
					obstacle.width = box ? box.inlineSize : record.contentRect.width;
					obstacle.height = box ? box.blockSize : record.contentRect.height;
				}
			}
			const measured = Array.from(obstacles.values());
			if (
				!roomSize ||
				!innerSize ||
				measured.some((obstacle) => obstacle.width < 0)
			)
				return;
			const placement = placeMatrixTileContent(
				roomSize,
				innerSize,
				measured,
				minScale,
			);
			if (
				placement.scale !== applied.scale ||
				placement.x !== applied.x ||
				placement.y !== applied.y
			) {
				applied = placement;
				if (placement.scale < 1)
					inner.style.setProperty(matrixVars.tileFit, String(placement.scale));
				else inner.style.removeProperty(matrixVars.tileFit);
				if (placement.x !== 0 || placement.y !== 0)
					inner.style.setProperty(
						matrixVars.tileShift,
						`${placement.x}px ${placement.y}px`,
					);
				else inner.style.removeProperty(matrixVars.tileShift);
			}
		});
		observer.observe(room);
		observer.observe(inner);
		for (const element of obstacles.keys())
			observer.observe(element, { box: "border-box" });
		return () => {
			observer.disconnect();
			inner.style.removeProperty(matrixVars.tileFit);
			inner.style.removeProperty(matrixVars.tileShift);
		};
	}, [entry, content, minScale, drawn, marker]);
};

export default useMatrixTileFit;
