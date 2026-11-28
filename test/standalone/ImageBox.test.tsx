import React from "react";
import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import userEventLib from "@testing-library/user-event";
import { ThemeProvider, createTheme } from "@mui/material";
import ImageBox, {
	ImageBoxProps,
} from "../../src/standalone/FileUpload/MultiImage/ImageBox";
import ImageDots, {
	ImageDotsProps,
} from "../../src/standalone/FileUpload/MultiImage/ImageDots";

beforeAll(() => {
	// jsdom has no layout and no Element.scrollTo; ImageBox centres its swipe pane with it
	(Element.prototype as unknown as { scrollTo: unknown }).scrollTo ??= () =>
		undefined;
});

afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
});

const theme = createTheme();

const renderBox = (props?: Partial<ImageBoxProps>) => {
	const utils = render(
		<ThemeProvider theme={theme}>
			<ImageBox image={"walk.png"} fileName={"walk.png"} {...props} />
		</ThemeProvider>,
	);
	const root = () =>
		utils.container.querySelector<HTMLElement>('[class*="CcImageBox-root"]')!;
	return { ...utils, root };
};

const renderDots = (props?: Partial<ImageDotsProps>) => {
	const setActive = vi.fn();
	const utils = render(
		<ThemeProvider theme={theme}>
			<ImageDots total={3} active={1} setActive={setActive} {...props} />
		</ThemeProvider>,
	);
	const dots = () =>
		Array.from(
			utils.container.querySelectorAll<HTMLElement>(
				'[class*="CcImageDots-imageDot"]',
			),
		);
	return { ...utils, setActive, dots };
};

describe("ImageBox", () => {
	it("[ISSUE-3491-ITEM-2] a bare ImageBox can be opened by keyboard: it contains a button named after the image", () => {
		renderBox({ fileName: "Type plate" });
		const opener = screen.getByRole("button", { name: /Type plate/ });
		fireEvent.click(opener);
		expect(screen.getByRole("dialog")).toBeInTheDocument();
	});

	it("[ISSUE-3491-ITEM-2] the open button is named after the image, or generically without a file name", () => {
		renderBox({ fileName: "Type plate" });
		expect(screen.getByRole("button")).toHaveAccessibleName(
			"Open Type plate in full screen",
		);
		cleanup();
		renderBox({ fileName: null });
		expect(screen.getByRole("button")).toHaveAccessibleName(
			"Open image in full screen",
		);
	});

	it("[ISSUE-3491-ITEM-2] a box whose click does something else, or nothing, has no open button", () => {
		const onClick = vi.fn();
		const { root } = renderBox({ onClick });
		expect(screen.queryAllByRole("button")).toEqual([]);
		fireEvent.click(root());
		expect(onClick).toHaveBeenCalledTimes(1);
		cleanup();
		renderBox({ onClick: null });
		expect(screen.queryAllByRole("button")).toEqual([]);
	});

	it("[ISSUE-3491-ITEM-2] Enter opens the full-screen view, and Escape closes it and returns focus to the open button", async () => {
		const user = userEventLib.setup();
		renderBox({ fileName: "Type plate" });
		const opener = screen.getByRole("button", { name: /Type plate/ });
		opener.focus();
		await user.keyboard("{Enter}");
		const view = screen.getByRole("dialog");
		fireEvent.keyDown(view, { key: "Escape" });
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
		expect(opener).toHaveFocus();
	});
});

describe("ImageBox full-screen zoom", () => {
	it("[ISSUE-3490-ITEM-8] the full-screen view has named zoom in, zoom out and reset zoom buttons, also without rotation, and they take their classes", () => {
		renderBox({
			classes: {
				fullScreenToolbar: "my-toolbar",
				fullScreenZoomButtons: "my-zoom-buttons",
				zoomInBtn: "my-zoom-in",
				zoomOutBtn: "my-zoom-out",
				resetZoomBtn: "my-reset-zoom",
			},
		});
		fireEvent.click(screen.getByRole("button", { name: /walk\.png/ }));
		const zoomIn = screen.getByRole("button", { name: "Zoom in" });
		expect(zoomIn).toHaveClass("my-zoom-in");
		expect(screen.getByRole("button", { name: "Zoom out" })).toHaveClass(
			"my-zoom-out",
		);
		expect(screen.getByRole("button", { name: "Reset zoom" })).toHaveClass(
			"my-reset-zoom",
		);
		expect(zoomIn.parentElement).toHaveClass("my-zoom-buttons");
		const toolbar = zoomIn.parentElement?.parentElement;
		expect(toolbar).toHaveClass("my-toolbar");
		expect(toolbar).toContainElement(
			screen.getByRole("button", { name: "Rotate right" }),
		);
		cleanup();
		renderBox({ disableRotation: true });
		fireEvent.click(screen.getByRole("button", { name: /walk\.png/ }));
		expect(screen.queryByRole("button", { name: "Rotate right" })).toBeNull();
		expect(
			screen.getByRole("button", { name: "Reset zoom" }),
		).toBeInTheDocument();
	});

	it("[ISSUE-3490-ITEM-8] the buttons and keys zoom the full-screen image, and its container is marked zoomed while it is", () => {
		renderBox({ classes: { fullScreenZoomContainer: "my-container" } });
		fireEvent.click(screen.getByRole("button", { name: /walk\.png/ }));
		const dialog = screen.getByRole("dialog");
		const image = dialog.querySelector("img")!;
		const container = image.parentElement!;
		expect(container).toHaveClass("my-container");
		expect(container).not.toHaveClass("CcImageBox-zoomed");
		fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
		expect(image.style.transform).toContain("scale(1.5)");
		expect(container).toHaveClass("my-container");
		expect(container).toHaveClass("CcImageBox-zoomed");
		fireEvent.keyDown(dialog, { key: "+" });
		expect(image.style.transform).toContain("scale(2.25)");
		fireEvent.click(screen.getByRole("button", { name: "Zoom out" }));
		expect(image.style.transform).toContain("scale(1.5)");
		fireEvent.click(screen.getByRole("button", { name: "Reset zoom" }));
		expect(image.style.transform).toContain("scale(1)");
		expect(container).not.toHaveClass("CcImageBox-zoomed");
		fireEvent.keyDown(dialog, { key: "+" });
		fireEvent.keyDown(dialog, { key: "0" });
		expect(image.style.transform).toContain("scale(1)");
	});
});

describe("ImageBox swiping", () => {
	afterEach(() => {
		vi.useRealTimers();
	});

	// An ImageBox between a previous and a next image, held by an owner that shows another
	// image on a switch, with the same callbacks. jsdom has no layout: Element.scrollTo sets
	// scrollLeft as a browser would, and the tests fire the scroll events a browser fires.
	const renderSwipeBox = () => {
		vi.spyOn(Element.prototype, "scrollTo").mockImplementation(function (
			this: Element,
			x?: number | ScrollToOptions,
		) {
			if (typeof x === "number") this.scrollLeft = x;
		});
		const onPrevImage = vi.fn();
		const onNextImage = vi.fn();
		const tree = (image: string) => (
			<ThemeProvider theme={theme}>
				<ImageBox
					image={image}
					fileName={image}
					onPrevImage={onPrevImage}
					onNextImage={onNextImage}
				/>
			</ThemeProvider>
		);
		const utils = render(tree("photo-2.png"));
		const pane = utils.container.querySelector<HTMLElement>(
			'[class*="CcImageBox-swipeListener"]',
		)!;
		const showImage = (image: string) => utils.rerender(tree(image));
		const scrollPaneTo = (x: number) => {
			pane.scrollLeft = x;
			fireEvent.scroll(pane);
		};
		return { pane, onPrevImage, onNextImage, showImage, scrollPaneTo };
	};

	it("[ISSUE-3491-ITEM-7] every scroll to an edge shows the next or previous image: the pane is centred again after each switch, also while the callbacks stay the same", () => {
		const { pane, onPrevImage, onNextImage, showImage, scrollPaneTo } =
			renderSwipeBox();
		expect(pane.scrollLeft).toBe(30);
		for (let shown = 1; shown <= 3; shown++) {
			scrollPaneTo(60);
			expect(onNextImage).toHaveBeenCalledTimes(shown);
			showImage(`photo-${shown + 2}.png`);
			expect(pane.scrollLeft).toBe(30);
		}
		scrollPaneTo(0);
		expect(onPrevImage).toHaveBeenCalledTimes(1);
		showImage("photo-4.png");
		expect(pane.scrollLeft).toBe(30);
	});

	it("[ISSUE-3491-ITEM-7] a trackpad swipe shows one image: the wheel events that keep coming while the pane rests at its edge hold it there, and it is centred 200ms after the last one", () => {
		vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
		const { pane, onNextImage, showImage, scrollPaneTo } = renderSwipeBox();
		fireEvent.wheel(pane, { deltaX: 30 });
		scrollPaneTo(60);
		expect(onNextImage).toHaveBeenCalledTimes(1);
		showImage("photo-3.png");
		// the momentum of the swipe: wheel events for a second, the pane clamped at its edge
		for (let i = 0; i < 20; i++) {
			act(() => {
				vi.advanceTimersByTime(50);
			});
			fireEvent.wheel(pane, { deltaX: 5 });
			if (i === 10) scrollPaneTo(60);
		}
		expect(onNextImage).toHaveBeenCalledTimes(1);
		expect(pane.scrollLeft).toBe(60);
		act(() => {
			vi.advanceTimersByTime(199);
		});
		expect(pane.scrollLeft).toBe(60);
		act(() => {
			vi.advanceTimersByTime(1);
		});
		expect(pane.scrollLeft).toBe(30);
		// the next swipe shows the next image
		fireEvent.wheel(pane, { deltaX: 30 });
		scrollPaneTo(60);
		expect(onNextImage).toHaveBeenCalledTimes(2);
	});

	it("[ISSUE-3491-ITEM-7] a touch swipe shows one image: the pane stays where the finger holds it until the finger lifts", () => {
		vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
		const { pane, onNextImage, showImage, scrollPaneTo } = renderSwipeBox();
		const finger = { touches: [{ clientX: 200, clientY: 50 }] };
		fireEvent.touchStart(pane, finger);
		scrollPaneTo(60);
		expect(onNextImage).toHaveBeenCalledTimes(1);
		showImage("photo-3.png");
		act(() => {
			vi.advanceTimersByTime(1000);
		});
		scrollPaneTo(60);
		act(() => {
			vi.advanceTimersByTime(1000);
		});
		expect(onNextImage).toHaveBeenCalledTimes(1);
		expect(pane.scrollLeft).toBe(60);
		fireEvent.touchEnd(pane, { touches: [] });
		expect(pane.scrollLeft).toBe(30);
		fireEvent.touchStart(pane, finger);
		scrollPaneTo(60);
		expect(onNextImage).toHaveBeenCalledTimes(2);
	});

	it("[ISSUE-3491-ITEM-7] the full-screen view's pane is centred again after each switch too", () => {
		const { onNextImage, showImage } = renderSwipeBox();
		fireEvent.click(
			screen.getByRole("button", { name: "Open photo-2.png in full screen" }),
		);
		const pane = screen
			.getByRole("dialog")
			.querySelector<HTMLElement>('[class*="CcImageBox-swipeListener"]')!;
		for (let shown = 1; shown <= 2; shown++) {
			pane.scrollLeft = 60;
			fireEvent.scroll(pane);
			expect(onNextImage).toHaveBeenCalledTimes(shown);
			showImage(`photo-${shown + 2}.png`);
			expect(pane.scrollLeft).toBe(30);
		}
	});
});

describe("ImageDots", () => {
	it("[ISSUE-3491-ITEM-2] the dots are buttons named after their image's position, the active one marked current", () => {
		const { dots } = renderDots();
		expect(screen.getAllByRole("button")).toEqual(dots());
		expect(dots().map((dot) => dot.getAttribute("aria-label"))).toEqual([
			"Image 1 of 3",
			"Image 2 of 3",
			"Image 3 of 3",
		]);
		expect(dots().map((dot) => dot.getAttribute("aria-current"))).toEqual([
			null,
			"true",
			null,
		]);
		// a dot inside a form does not submit it
		for (const dot of dots()) expect(dot).toHaveAttribute("type", "button");
	});

	it("[ISSUE-3491-ITEM-2] Enter and Space on a dot show its image", async () => {
		const user = userEventLib.setup();
		const { dots, setActive } = renderDots();
		dots()[2].focus();
		await user.keyboard("{Enter}");
		dots()[0].focus();
		await user.keyboard(" ");
		expect(setActive.mock.calls).toEqual([[2], [0]]);
	});
});
