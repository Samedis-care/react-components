import React from "react";
import { describe, expect, expectTypeOf, it } from "vitest";
import { act, render, renderHook, screen } from "@testing-library/react";
import useImageZoomPan from "../../src/utils/useImageZoomPan";
import type { UseImageZoomPanResult } from "../../src/utils/useImageZoomPan";
import type * as PackageRoot from "../../src";

/** A custom viewer built on the hook, open from the start */
const Viewer = () => {
	const { containerRef, containerProps, zoomIn, resetZoom } =
		useImageZoomPan(true);
	return (
		<>
			<div ref={containerRef} {...containerProps} data-testid="container" />
			<button onClick={zoomIn}>Zoom in</button>
			<button onClick={resetZoom}>Reset zoom</button>
		</>
	);
};

describe("useImageZoomPan", () => {
	it("[ISSUE-3490-ITEM-19] keeps the browser's pinch zoom off over the container, at 1× and zoomed in", () => {
		render(<Viewer />);
		const container = screen.getByTestId("container");
		// one finger may still pan the page (or a parent's swipe) at 1×
		expect(container.style.touchAction).toBe("pan-x pan-y");
		act(() => screen.getByRole("button", { name: "Zoom in" }).click());
		expect(container.style.touchAction).toBe("none");
		act(() => screen.getByRole("button", { name: "Reset zoom" }).click());
		expect(container.style.touchAction).toBe("pan-x pan-y");
	});

	it("[ISSUE-3490-ITEM-19] a container attached after the view opened gets the touch-action of the current zoom", () => {
		const { result } = renderHook(() => useImageZoomPan(true));
		const first = document.createElement("div");
		act(() => result.current.containerRef(first));
		expect(first.style.touchAction).toBe("pan-x pan-y");
		act(() => result.current.zoomIn());
		expect(first.style.touchAction).toBe("none");
		// the container is re-created while zoomed in
		const second = document.createElement("div");
		act(() => result.current.containerRef(second));
		expect(second.style.touchAction).toBe("none");
	});
});

describe("useImageZoomPan: exports", () => {
	it("[ISSUE-3490-ITEM-39] exports its result type from the package root, next to the hook", () => {
		// checked by tsc (tsconfig-test.json), not at runtime
		expectTypeOf<PackageRoot.UseImageZoomPanResult>().toEqualTypeOf<UseImageZoomPanResult>();
		// the type the package root names is what the hook returns
		expectTypeOf<
			ReturnType<typeof PackageRoot.useImageZoomPan>
		>().toEqualTypeOf<PackageRoot.UseImageZoomPanResult>();
	});
});
