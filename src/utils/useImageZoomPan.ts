import React, {
	useCallback,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";

const MIN_ZOOM = 1;
const MAX_ZOOM = 10;
/** The factor of one step of zoomIn and zoomOut (and of the + and - keys) */
const ZOOM_STEP = 1.5;
/** The share of the view's width or height one arrow key press pans by */
const PAN_STEP = 0.1;
/** The direction an arrow key moves the view in, as [x, y] */
const ARROW_KEYS = new Map<string, [number, number]>([
	["ArrowLeft", [-1, 0]],
	["ArrowRight", [1, 0]],
	["ArrowUp", [0, -1]],
	["ArrowDown", [0, 1]],
]);

/**
 * The scale that fits the image back into its box after a quarter turn.
 * Expects the image to fill its box with `object-fit: contain`.
 */
const getQuarterTurnFit = (img: HTMLImageElement): number => {
	// the layout size, which the transform does not change
	const boxWidth = img.offsetWidth;
	const boxHeight = img.offsetHeight;
	const { naturalWidth, naturalHeight } = img;
	if (!boxWidth || !boxHeight || !naturalWidth || !naturalHeight) return 1;
	const contain = Math.min(boxWidth / naturalWidth, boxHeight / naturalHeight);
	// turned, the picture's width runs along the box's height and vice versa
	return Math.min(
		boxWidth / (naturalHeight * contain),
		boxHeight / (naturalWidth * contain),
	);
};

const getFit = (img: HTMLImageElement | null, rotation: number): number =>
	img && rotation % 180 !== 0 ? getQuarterTurnFit(img) : 1;

/**
 * The browser's own touch gestures over the container. At 1× it may pan, so one finger
 * scrolls the page or a parent's swipe; zoomed in, one finger pans the image instead. Its
 * pinch and double-tap zoom are off throughout, as the pinch zooms the image. Set as CSS,
 * since React's touch listeners are passive: preventDefault() in them cannot stop the
 * browser.
 */
const getTouchAction = (zoom: number) => (zoom > 1 ? "none" : "pan-x pan-y");

const applyTransform = (
	img: HTMLImageElement | null,
	zoom: number,
	panX: number,
	panY: number,
	rotation: number,
) => {
	if (!img) return;
	const scale = zoom * getFit(img, rotation);
	img.style.transform = `translate(${panX}px, ${panY}px) scale(${scale}) rotate(${rotation}deg)`;
};

/**
 * What {@link useImageZoomPan} returns: the refs and handlers to attach to the image and its
 * container, and the zoom, rotation and keyboard controls for a viewer's buttons
 */
export interface UseImageZoomPanResult {
	/**
	 * Callback ref to attach to the zoomable image element
	 */
	imgRef: (node: HTMLImageElement | null) => void;
	/**
	 * Callback ref to attach to the container element (used for pan clamping and the wheel
	 * listener). Sets the container's inline `touch-action`, which wins over its CSS:
	 * `pan-x pan-y` at 1×, `none` while zoomed in, so a pinch over the image never zooms
	 * the page.
	 */
	containerRef: (node: HTMLDivElement | null) => void;
	/**
	 * Container event handlers — spread onto the zoom container element
	 */
	containerProps: {
		onPointerDown: React.PointerEventHandler;
		onPointerMove: React.PointerEventHandler;
		onPointerUp: React.PointerEventHandler;
		onPointerLeave: React.PointerEventHandler;
		onTouchStart: React.TouchEventHandler;
		onTouchMove: React.TouchEventHandler;
		onTouchEnd: React.TouchEventHandler;
		onDoubleClick: React.MouseEventHandler;
	};
	/**
	 * Turns the image a quarter turn counterclockwise
	 */
	rotateLeft: () => void;
	/**
	 * Turns the image a quarter turn clockwise
	 */
	rotateRight: () => void;
	/**
	 * Zooms in one step (by 1.5, up to 10×), keeping the centre of the view in view
	 */
	zoomIn: () => void;
	/**
	 * Zooms out one step (by 1.5, down to 1×), keeping the centre of the view in view
	 * as far as the image still covers it
	 */
	zoomOut: () => void;
	/**
	 * Goes back to 1×, the whole image in view and centred. Keeps the rotation.
	 */
	resetZoom: () => void;
	/**
	 * Whether the image is zoomed in (above 1×), so that dragging pans it. Changes only when
	 * the image goes from fitted to zoomed in and back, not on every zoom step.
	 */
	zoomed: boolean;
	/**
	 * Keyboard handler for the element that holds the focus while the view is open, e.g. the
	 * dialog: `+` (or `=`) zooms in, `-` zooms out, `0` resets the zoom, and while zoomed in
	 * the arrow keys pan by a tenth of the view. Calls `preventDefault()` on the keys it
	 * handles; leaves the arrow keys alone at 1×, and every key pressed with Ctrl, Alt or
	 * Meta (the browser's own zoom).
	 */
	handleKeyDown: React.KeyboardEventHandler;
}

/**
 * Hook providing zoom (mouse wheel / pinch / keys / buttons), pan (drag / arrow
 * keys) and rotation (quarter turns) for an image element inside a container.
 * Updates are imperative (ref-based) so no React re-renders occur during
 * interaction; only `zoomed` re-renders, when the image goes from fitted to
 * zoomed in and back.
 *
 * At zoom 1x, single-finger touch and single-pointer drag events are not
 * intercepted, allowing parent scroll-based interactions (e.g. swipe
 * navigation) to work normally. Pinch gestures and mouse wheel zoom always
 * work regardless of zoom level, and zoom the image only: the container's
 * `touch-action` (set by the hook) keeps the browser's own pinch and
 * double-tap zoom off over it.
 *
 * Keyboard and buttons: attach `handleKeyDown` to the element that holds the
 * focus (the dialog), and offer `zoomIn`, `zoomOut` and `resetZoom` as buttons,
 * so the view can be zoomed and panned without a pointer.
 *
 * A turned image is scaled to fit its box again, so the image is expected to
 * fill its box with `object-fit: contain`.
 *
 * @param open Whether the zoomable view is currently active. Resets zoom, pan and rotation when transitioning to true.
 * @param src The image shown. Resets zoom, pan and rotation when it changes while open, so the next image starts unzoomed and upright.
 */
const useImageZoomPan = (
	open: boolean,
	src?: string,
): UseImageZoomPanResult => {
	const imgElRef = useRef<HTMLImageElement | null>(null);
	const imgCleanupRef = useRef<(() => void) | null>(null);
	const containerElRef = useRef<HTMLDivElement | null>(null);
	const wheelCleanupRef = useRef<(() => void) | null>(null);
	const zoomRef = useRef(1);
	const panRef = useRef({ x: 0, y: 0 });
	// clockwise, in degrees: 0, 90, 180 or 270
	const rotationRef = useRef(0);
	const isPanning = useRef(false);
	const lastPointer = useRef({ x: 0, y: 0 });
	const lastPinchDist = useRef<number | null>(null);
	const lastTouchCenter = useRef({ x: 0, y: 0 });
	const [zoomed, setZoomed] = useState(false);

	const syncContainerStyle = useCallback(() => {
		const isZoomed = zoomRef.current > 1;
		// the same value again does not re-render
		setZoomed(isZoomed);
		const el = containerElRef.current;
		if (!el) return;
		el.style.touchAction = getTouchAction(zoomRef.current);
	}, []);

	const render = useCallback(() => {
		applyTransform(
			imgElRef.current,
			zoomRef.current,
			panRef.current.x,
			panRef.current.y,
			rotationRef.current,
		);
	}, []);

	// Callback ref for the image. The fit of a turned image depends on the
	// image's size and on its box, so it is recomputed once the image has
	// loaded and whenever the box resizes.
	const imgRef = useCallback(
		(node: HTMLImageElement | null) => {
			if (imgCleanupRef.current) {
				imgCleanupRef.current();
				imgCleanupRef.current = null;
			}
			imgElRef.current = node;
			if (!node) return;
			render();
			node.addEventListener("load", render);
			const resizeObserver =
				typeof ResizeObserver === "undefined"
					? null
					: new ResizeObserver(render);
			resizeObserver?.observe(node);
			imgCleanupRef.current = () => {
				node.removeEventListener("load", render);
				resizeObserver?.disconnect();
			};
		},
		[render],
	);

	// before paint, so a new image never shows with the previous one's zoom
	useLayoutEffect(() => {
		if (open) {
			zoomRef.current = 1;
			panRef.current = { x: 0, y: 0 };
			rotationRef.current = 0;
			render();
			syncContainerStyle();
		}
	}, [open, src, render, syncContainerStyle]);

	const clampPan = useCallback((x: number, y: number, currentZoom: number) => {
		if (currentZoom <= 1) return { x: 0, y: 0 };
		const container = containerElRef.current;
		if (!container) return { x, y };
		const rect = container.getBoundingClientRect();
		const maxPanX = ((currentZoom - 1) * rect.width) / 2;
		const maxPanY = ((currentZoom - 1) * rect.height) / 2;
		return {
			x: Math.max(-maxPanX, Math.min(maxPanX, x)),
			y: Math.max(-maxPanY, Math.min(maxPanY, y)),
		};
	}, []);

	const update = useCallback(
		(nextZoom: number, nextPanX: number, nextPanY: number) => {
			const clamped = clampPan(nextPanX, nextPanY, nextZoom);
			zoomRef.current = nextZoom;
			panRef.current = clamped;
			render();
			syncContainerStyle();
		},
		[clampPan, render, syncContainerStyle],
	);

	const rotate = useCallback(
		(quarterTurns: 1 | -1) => {
			const img = imgElRef.current;
			const prevFit = getFit(img, rotationRef.current);
			rotationRef.current =
				(rotationRef.current + quarterTurns * 90 + 360) % 360;
			const ratio = getFit(img, rotationRef.current) / prevFit;
			// turn the pan with the image, so the part in view stays in view
			const { x, y } = panRef.current;
			update(
				zoomRef.current,
				-y * quarterTurns * ratio,
				x * quarterTurns * ratio,
			);
		},
		[update],
	);
	const rotateLeft = useCallback(() => rotate(-1), [rotate]);
	const rotateRight = useCallback(() => rotate(1), [rotate]);

	const zoomBy = useCallback(
		(factor: number) => {
			const zoom = zoomRef.current;
			const next = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom * factor));
			// the pan grows with the zoom, so the point in the view's centre stays there
			const ratio = next / zoom;
			update(next, panRef.current.x * ratio, panRef.current.y * ratio);
		},
		[update],
	);
	const zoomIn = useCallback(() => zoomBy(ZOOM_STEP), [zoomBy]);
	const zoomOut = useCallback(() => zoomBy(1 / ZOOM_STEP), [zoomBy]);
	const resetZoom = useCallback(() => update(MIN_ZOOM, 0, 0), [update]);

	const handleKeyDown = useCallback(
		(evt: React.KeyboardEvent) => {
			if (evt.defaultPrevented || evt.ctrlKey || evt.altKey || evt.metaKey)
				return;
			switch (evt.key) {
				case "+":
				case "=":
					zoomIn();
					break;
				case "-":
					zoomOut();
					break;
				case "0":
					resetZoom();
					break;
				default: {
					const direction = ARROW_KEYS.get(evt.key);
					// at 1× there is nothing to pan to
					if (!direction || zoomRef.current <= 1) return;
					const container = containerElRef.current;
					if (!container) return;
					const { width, height } = container.getBoundingClientRect();
					// the view moves the given way, so the image moves the other
					update(
						zoomRef.current,
						panRef.current.x - direction[0] * width * PAN_STEP,
						panRef.current.y - direction[1] * height * PAN_STEP,
					);
				}
			}
			evt.preventDefault();
		},
		[zoomIn, zoomOut, resetZoom, update],
	);

	// Callback ref for the container — attaches a native wheel listener with
	// { passive: false } so preventDefault actually stops the parent
	// ScrollListener from scrolling. React registers onWheel as passive,
	// making preventDefault a no-op, so we must use a native listener.
	const containerRef = useCallback(
		(node: HTMLDivElement | null) => {
			// clean up previous listener
			if (wheelCleanupRef.current) {
				wheelCleanupRef.current();
				wheelCleanupRef.current = null;
			}
			containerElRef.current = node;
			if (!node) return;
			// also a container that mounts after the view opened, or anew while zoomed in
			node.style.touchAction = getTouchAction(zoomRef.current);
			const onWheel = (evt: WheelEvent) => {
				evt.preventDefault();
				evt.stopPropagation();
				const delta = evt.deltaY > 0 ? 0.9 : 1.1;
				const next = Math.max(
					MIN_ZOOM,
					Math.min(MAX_ZOOM, zoomRef.current * delta),
				);
				update(next, panRef.current.x, panRef.current.y);
			};
			node.addEventListener("wheel", onWheel, { passive: false });
			wheelCleanupRef.current = () =>
				node.removeEventListener("wheel", onWheel);
		},
		[update],
	);

	const handlePointerDown = useCallback((evt: React.PointerEvent) => {
		if (evt.pointerType === "touch") return;
		if (zoomRef.current <= 1) return;
		isPanning.current = true;
		lastPointer.current = { x: evt.clientX, y: evt.clientY };
	}, []);

	const handlePointerMove = useCallback(
		(evt: React.PointerEvent) => {
			if (!isPanning.current || evt.pointerType === "touch") return;
			const dx = evt.clientX - lastPointer.current.x;
			const dy = evt.clientY - lastPointer.current.y;
			lastPointer.current = { x: evt.clientX, y: evt.clientY };
			update(zoomRef.current, panRef.current.x + dx, panRef.current.y + dy);
		},
		[update],
	);

	const handlePointerUp = useCallback(() => {
		isPanning.current = false;
	}, []);

	const getPinchDistance = useCallback((touches: React.TouchList) => {
		if (touches.length < 2)
			throw new Error("getPinchDistance requires at least 2 touches");
		const t0 = touches[0];
		const t1 = touches[1];
		return Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
	}, []);

	const getTouchCenter = useCallback((touches: React.TouchList) => {
		if (touches.length < 2)
			throw new Error("getTouchCenter requires at least 2 touches");
		const t0 = touches[0];
		const t1 = touches[1];
		return {
			x: (t0.clientX + t1.clientX) / 2,
			y: (t0.clientY + t1.clientY) / 2,
		};
	}, []);

	const handleTouchStart = useCallback(
		(evt: React.TouchEvent) => {
			if (evt.touches.length === 2) {
				lastPinchDist.current = getPinchDistance(evt.touches);
				lastTouchCenter.current = getTouchCenter(evt.touches);
			} else if (evt.touches.length === 1) {
				lastPointer.current = {
					x: evt.touches[0].clientX,
					y: evt.touches[0].clientY,
				};
			}
		},
		[getPinchDistance, getTouchCenter],
	);

	const handleTouchMove = useCallback(
		(evt: React.TouchEvent) => {
			// the container's touch-action keeps the browser out of these gestures:
			// preventDefault() would be a no-op in React's passive touch listeners
			if (evt.touches.length === 2 && lastPinchDist.current !== null) {
				const dist = getPinchDistance(evt.touches);
				const scale = dist / lastPinchDist.current;
				lastPinchDist.current = dist;
				const center = getTouchCenter(evt.touches);
				const dx = center.x - lastTouchCenter.current.x;
				const dy = center.y - lastTouchCenter.current.y;
				lastTouchCenter.current = center;
				const next = Math.max(
					MIN_ZOOM,
					Math.min(MAX_ZOOM, zoomRef.current * scale),
				);
				update(next, panRef.current.x + dx, panRef.current.y + dy);
			} else if (evt.touches.length === 1 && zoomRef.current > 1) {
				// only take single-finger drag when zoomed in
				const dx = evt.touches[0].clientX - lastPointer.current.x;
				const dy = evt.touches[0].clientY - lastPointer.current.y;
				lastPointer.current = {
					x: evt.touches[0].clientX,
					y: evt.touches[0].clientY,
				};
				update(zoomRef.current, panRef.current.x + dx, panRef.current.y + dy);
			}
			// at zoom 1x with single finger: left to the page, e.g. a parent's swipe
		},
		[update, getPinchDistance, getTouchCenter],
	);

	const handleTouchEnd = useCallback((evt: React.TouchEvent) => {
		if (evt.touches.length < 2) {
			lastPinchDist.current = null;
		}
		if (evt.touches.length === 1) {
			lastPointer.current = {
				x: evt.touches[0].clientX,
				y: evt.touches[0].clientY,
			};
		}
	}, []);

	const handleDoubleClick = useCallback(() => {
		if (zoomRef.current > 1) {
			update(1, 0, 0);
		} else {
			update(2, 0, 0);
		}
	}, [update]);

	const containerProps = useMemo(
		() => ({
			onPointerDown: handlePointerDown,
			onPointerMove: handlePointerMove,
			onPointerUp: handlePointerUp,
			onPointerLeave: handlePointerUp,
			onTouchStart: handleTouchStart,
			onTouchMove: handleTouchMove,
			onTouchEnd: handleTouchEnd,
			onDoubleClick: handleDoubleClick,
		}),
		[
			handlePointerDown,
			handlePointerMove,
			handlePointerUp,
			handleTouchStart,
			handleTouchMove,
			handleTouchEnd,
			handleDoubleClick,
		],
	);

	return {
		imgRef,
		containerRef,
		containerProps,
		rotateLeft,
		rotateRight,
		zoomIn,
		zoomOut,
		resetZoom,
		zoomed,
		handleKeyDown,
	};
};

export default useImageZoomPan;
