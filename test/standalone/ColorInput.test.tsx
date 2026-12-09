import { afterEach, describe, expect, it, vi } from "vitest";
import React, { useState } from "react";
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
	InputAdornment,
	ThemeProvider,
	createTheme,
	getContrastRatio,
} from "@mui/material";
import { computeAccessibleName } from "dom-accessibility-api";
import ColorInput from "../../src/standalone/UIKit/InputControls/ColorInput";
import ccI18n, { langs } from "../../src/i18n";

/**
 * ColorInput: a TextFieldWithHelp holding a color string, with react-color's
 * ChromePicker in a MUI Popover that a click on the field opens.
 */

// jsdom has "ontouchstart" on window, so isTouchDevice() is true unless mocked
const env = vi.hoisted(() => ({ touch: false }));
vi.mock("../../src/utils/isTouchDevice", () => ({
	default: () => env.touch,
}));

const theme = createTheme();
const wrap = (ui: React.ReactElement) =>
	render(<ThemeProvider theme={theme}>{ui}</ThemeProvider>);

afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
	env.touch = false;
});

/** Records the first error a render throws, so a crash fails an assertion */
class Boundary extends React.Component<
	{ children: React.ReactNode },
	{ error: string | null }
> {
	state = { error: null as string | null };
	static getDerivedStateFromError(error: Error) {
		return { error: String(error?.message ?? error) };
	}
	render() {
		return this.state.error ? (
			<div data-testid="crash">{this.state.error}</div>
		) : (
			this.props.children
		);
	}
}

type ColorInputProps = React.ComponentProps<typeof ColorInput>;

/** Holds the value the way a form does, so a report shows in the field */
const Host = ({
	initial = "#336699",
	onChange,
	...rest
}: { initial?: string | null } & Partial<ColorInputProps>) => {
	const [value, setValue] = useState(initial as string);
	return (
		<ColorInput
			label="Color"
			{...rest}
			value={value}
			onChange={(next) => {
				onChange?.(next);
				setValue(next);
			}}
		/>
	);
};

/** The field's input; hidden: true, as the open popover hides its siblings */
const field = () =>
	screen.getByRole<HTMLInputElement>("textbox", {
		name: "Color",
		hidden: true,
	});
const picker = () => document.querySelector<HTMLElement>(".chrome-picker");
/** The picker's text fields, in DOM order (hex view: just the hex field) */
const pickerFields = () =>
	Array.from(picker()?.querySelectorAll<HTMLInputElement>("input") ?? []);
/** react-color's view toggle (hex / rgb / hsl): the div around its svg */
const viewToggle = () => picker()?.querySelector("svg")?.parentElement;

/** Clicks into the field as a pointer does: focus first, then the click */
const clickField = () => {
	const input = field();
	act(() => input.focus());
	fireEvent.mouseDown(input);
	fireEvent.click(input);
};

/** Is the element rendered (no display: none on it or an ancestor)? */
const isDisplayed = (element: HTMLElement) => {
	for (
		let node: HTMLElement | null = element;
		node;
		node = node.parentElement
	) {
		if (getComputedStyle(node).display === "none") return false;
	}
	return true;
};

describe("ColorInput", () => {
	describe("bugs", () => {
		it("[ISSUE-3485-ITEM-1] opens the picker on a null value without crashing", () => {
			vi.spyOn(console, "error").mockImplementation(() => {});
			wrap(
				<Boundary>
					<Host initial={null} />
				</Boundary>,
			);
			fireEvent.click(screen.getByRole("textbox"));
			expect(screen.queryByTestId("crash")?.textContent ?? null).toBeNull();
			expect(picker()).not.toBeNull();
		});

		it("[ISSUE-3485-ITEM-1] shows null and undefined like an empty value, in the field and in the picker", () => {
			vi.spyOn(console, "error").mockImplementation(() => {});
			/** The field's text, and the picker's hex field once it is open */
			const shown = (value: string | null | undefined) => {
				const { unmount } = wrap(
					<ColorInput
						label="Color"
						value={value as string}
						onChange={vi.fn()}
					/>,
				);
				const input = screen.getByRole<HTMLInputElement>("textbox", {
					name: "Color",
				});
				const text = input.value;
				fireEvent.click(input);
				const hex = picker()?.querySelector("input")?.value;
				unmount();
				return { text, hex };
			};
			const empty = shown("");
			expect(empty.text).toBe("");
			expect(shown(null)).toEqual(empty);
			expect(shown(undefined)).toEqual(empty);
		});

		it("[ISSUE-3485-ITEM-1] keeps the field controlled on a null or undefined value", () => {
			vi.spyOn(console, "error").mockImplementation(() => {});
			const values: (string | null | undefined)[] = [null, undefined];
			for (const value of values) {
				const onChange = vi.fn();
				const { unmount } = wrap(
					<ColorInput
						label="Color"
						value={value as string}
						onChange={onChange}
					/>,
				);
				const input = screen.getByRole("textbox", { name: "Color" });
				fireEvent.change(input, { target: { value: "#ff0000" } });
				expect(onChange.mock.calls).toEqual([["#ff0000"]]);
				// the parent did not pass the text back, so the field still shows its value
				expect(input, String(value)).toHaveValue("");
				unmount();
			}
		});

		it("[ISSUE-3485-ITEM-8] does only openInfo when the info button is clicked", () => {
			const openInfo = vi.fn();
			wrap(<Host openInfo={openInfo} />);
			fireEvent.click(screen.getByRole("button", { name: "More information" }));
			expect(openInfo).toHaveBeenCalledTimes(1);
			expect(picker()).toBeNull();
		});

		it("[ISSUE-3485-ITEM-9] opens no picker on a read-only field", () => {
			const onChange = vi.fn();
			wrap(
				<Host
					onChange={onChange}
					slotProps={{ htmlInput: { readOnly: true } }}
				/>,
			);
			fireEvent.click(field());
			expect(picker()).toBeNull();
			expect(onChange).not.toHaveBeenCalled();
		});

		it.each([
			["slotProps.htmlInput.readOnly", { htmlInput: { readOnly: true } }],
			["slotProps.input.readOnly", { input: { readOnly: true } }],
			[
				"a slotProps.htmlInput function",
				{ htmlInput: () => ({ readOnly: true }) },
			],
			["slotProps.htmlInput.disabled", { htmlInput: { disabled: true } }],
		] satisfies [string, ColorInputProps["slotProps"]][])(
			"[ISSUE-3485-ITEM-9] disables the picker button, and no click in the field opens the picker, with %s",
			(_, slotProps) => {
				wrap(<Host slotProps={slotProps} helperText="A hex code" />);
				const opener = screen.getByRole("button", { name: "Choose color" });
				expect(opener).toBeDisabled();
				// MUI's disabled button lets a click through to the field below it;
				// neither that click nor one on the helper text moves focus, as in
				// MUI's TextField
				fireEvent.click(opener);
				fireEvent.click(screen.getByText("A hex code"));
				expect(document.body).toHaveFocus();
				fireEvent.click(field());
				fireEvent.click(screen.getByText("Color", { selector: "label" }));
				expect(picker()).toBeNull();
			},
		);

		it("[ISSUE-3485-ITEM-9] closes the picker when the field becomes read-only, gives focus to the input, and opens it again once the field is editable", async () => {
			const onBlur = vi.fn();
			const onChange = vi.fn();
			const readOnly: ColorInputProps["slotProps"] = {
				htmlInput: { readOnly: true },
			};
			const { rerender } = wrap(
				<ColorInput
					label="Color"
					value="#336699"
					onChange={onChange}
					onBlur={onBlur}
				/>,
			);
			const opener = screen.getByRole("button", { name: "Choose color" });
			act(() => opener.focus());
			fireEvent.click(opener);
			const hex = picker()?.querySelector("input") as HTMLInputElement;
			act(() => hex.focus());
			rerender(
				<ThemeProvider theme={theme}>
					<ColorInput
						label="Color"
						value="#336699"
						onChange={onChange}
						onBlur={onBlur}
						slotProps={readOnly}
					/>
				</ThemeProvider>,
			);
			await waitFor(() => expect(picker()).toBeNull());
			// the palette button it opened from is disabled now
			expect(field()).toHaveFocus();
			expect(onBlur).not.toHaveBeenCalled();
			expect(onChange).not.toHaveBeenCalled();

			rerender(
				<ThemeProvider theme={theme}>
					<ColorInput
						label="Color"
						value="#336699"
						onChange={onChange}
						onBlur={onBlur}
					/>
				</ThemeProvider>,
			);
			expect(picker()).toBeNull();
			fireEvent.click(field());
			expect(picker()).not.toBeNull();
		});

		it("[ISSUE-3485-ITEM-10] keeps an alpha entered in the picker, or offers no alpha field", () => {
			const onChange = vi.fn();
			wrap(<Host onChange={onChange} />);
			clickField();
			// the rgb view lists r, g, b and, while alpha is offered, a fourth field
			fireEvent.click(viewToggle() as HTMLElement);
			const alpha = pickerFields().filter(isDisplayed)[3];
			if (alpha) fireEvent.change(alpha, { target: { value: "0.5" } });
			const reported = onChange.mock.lastCall?.[0] as string | undefined;
			// either fix passes: no alpha field, or a report that is not plain opaque #336699
			expect(
				alpha === undefined || reported !== "#336699",
				`alpha field: ${String(!!alpha)}, reported: ${String(reported)}`,
			).toBe(true);
		});

		it("[ISSUE-3485-ITEM-10] reports a color with an alpha below 1 as lowercase #rrggbbaa, and an opaque one as #rrggbb", () => {
			const onChange = vi.fn();
			wrap(<Host onChange={onChange} />);
			clickField();
			fireEvent.click(viewToggle() as HTMLElement);
			const alpha = () => pickerFields().filter(isDisplayed)[3];
			fireEvent.change(alpha(), { target: { value: "0.5" } });
			expect(onChange).toHaveBeenLastCalledWith("#33669980");
			expect(field()).toHaveValue("#33669980");
			// the picker stays on the alpha it reported, in its own hundredths
			expect(alpha()).toHaveValue("0.5");
			fireEvent.change(alpha(), { target: { value: "1" } });
			expect(onChange).toHaveBeenLastCalledWith("#336699");
			expect(field()).toHaveValue("#336699");
		});

		it("[ISSUE-3485-ITEM-10] reports black at alpha 0 as #00000000, not as transparent", () => {
			const onChange = vi.fn();
			wrap(<Host initial="#000000" onChange={onChange} />);
			clickField();
			fireEvent.click(viewToggle() as HTMLElement);
			fireEvent.change(pickerFields().filter(isDisplayed)[3], {
				target: { value: "0" },
			});
			expect(onChange).toHaveBeenLastCalledWith("#00000000");
		});

		it.each([
			["#33669980", "0.5", "80"],
			["#3698", "0.53", "87"],
			["rgba(51, 102, 153, 0.25)", "0.25", "40"],
		])(
			"[ISSUE-3485-ITEM-10] opens the picker on the alpha of %s, and keeps it on a hue change",
			(initial, shown, reportedAlpha) => {
				const onChange = vi.fn();
				wrap(<Host initial={initial} onChange={onChange} />);
				clickField();
				// a color with an alpha opens in the rgb view: r, g, b and a
				expect(
					pickerFields()
						.filter(isDisplayed)
						.map((input) => input.value),
				).toEqual(["51", "102", "153", shown]);
				const hue = picker()?.querySelector(".hue-horizontal") as HTMLElement;
				// jsdom has no layout: any point right of the track's start is its end
				fireEvent.mouseDown(hue, { clientX: 10 });
				fireEvent.mouseUp(window);
				expect(onChange).toHaveBeenCalledTimes(1);
				const reported = onChange.mock.lastCall?.[0] as string;
				expect(reported).toMatch(/^#[0-9a-f]{8}$/);
				expect(reported.slice(1, 7)).not.toBe("336699");
				expect(reported.slice(7)).toBe(reportedAlpha);
			},
		);

		it("[ISSUE-3485-ITEM-10] reports an alpha that rounds to ff as opaque #rrggbb", () => {
			const onChange = vi.fn();
			wrap(<Host initial="rgba(51, 102, 153, 0.999)" onChange={onChange} />);
			clickField();
			fireEvent.mouseDown(
				picker()?.querySelector(".hue-horizontal") as HTMLElement,
				{ clientX: 10 },
			);
			fireEvent.mouseUp(window);
			expect(onChange.mock.lastCall?.[0]).toMatch(/^#[0-9a-f]{6}$/);
		});

		it("[ISSUE-3485-ITEM-10] hides the picker's alpha slider and field with disableAlpha, and keeps a value's own alpha", () => {
			const error = vi.spyOn(console, "error");
			const onChange = vi.fn();
			const { unmount } = wrap(<Host disableAlpha />);
			clickField();
			const alphaSlider = () =>
				picker()?.querySelector(".hue-horizontal")?.parentElement?.parentElement
					?.nextElementSibling as HTMLElement;
			expect(isDisplayed(alphaSlider())).toBe(false);
			fireEvent.click(viewToggle() as HTMLElement);
			expect(pickerFields().filter(isDisplayed)).toHaveLength(3);
			unmount();

			wrap(<Host initial="#33669980" disableAlpha onChange={onChange} />);
			clickField();
			fireEvent.mouseDown(
				picker()?.querySelector(".hue-horizontal") as HTMLElement,
				{ clientX: 10 },
			);
			fireEvent.mouseUp(window);
			expect(onChange.mock.lastCall?.[0]).toMatch(/^#[0-9a-f]{6}80$/);
			// the prop stays with the picker, off the field's elements
			expect(
				error.mock.calls.filter((call) => /disableAlpha/i.test(String(call))),
			).toEqual([]);
		});

		it("[ISSUE-3485-ITEM-10] offers the picker's alpha slider by default", () => {
			wrap(<Host />);
			clickField();
			const alphaSlider = picker()?.querySelector(".hue-horizontal")
				?.parentElement?.parentElement?.nextElementSibling as HTMLElement;
			expect(isDisplayed(alphaSlider)).toBe(true);
		});

		it("[ISSUE-3485-ITEM-11] opens the picker from a named button that says it opens a dialog", async () => {
			wrap(<Host />);
			const opener = screen.getByRole("button", { name: "Choose color" });
			expect(opener).toHaveAttribute("aria-haspopup", "dialog");
			expect(opener).toHaveAttribute("aria-expanded", "false");
			expect(opener).not.toHaveAttribute("aria-controls");
			act(() => opener.focus());
			fireEvent.click(opener);
			const dialog = screen.getByRole("dialog", { name: "Color" });
			expect(dialog).toHaveAttribute("aria-modal", "true");
			expect(dialog).toContainElement(picker());
			expect(opener).toHaveAttribute("aria-expanded", "true");
			expect(opener).toHaveAttribute("aria-controls", dialog.id);

			fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });
			await waitFor(() => expect(picker()).toBeNull());
			expect(opener).toHaveAttribute("aria-expanded", "false");
			expect(opener).not.toHaveAttribute("aria-controls");
			expect(document.activeElement).toBe(opener);
		});

		it("[ISSUE-3485-ITEM-11] names the picker after the field's label, with a caller's id too, and after its button without a label", () => {
			const { unmount } = wrap(<Host id="primary-color" />);
			fireEvent.click(screen.getByRole("button", { name: "Choose color" }));
			expect(screen.getByRole("dialog")).toHaveAccessibleName("Color");
			unmount();

			wrap(<Host label={undefined} />);
			fireEvent.click(screen.getByRole("button", { name: "Choose color" }));
			expect(screen.getByRole("dialog")).toHaveAccessibleName("Choose color");
		});

		it("[ISSUE-3485-ITEM-11] disables the picker button with the field", () => {
			const { rerender } = wrap(
				<ColorInput
					label="Color"
					value="#336699"
					onChange={vi.fn()}
					disabled
				/>,
			);
			const opener = screen.getByRole("button", { name: "Choose color" });
			expect(opener).toBeDisabled();
			rerender(
				<ThemeProvider theme={theme}>
					<ColorInput label="Color" value="#336699" onChange={vi.fn()} />
				</ThemeProvider>,
			);
			expect(opener).toBeEnabled();
		});

		it("[ISSUE-3485-ITEM-11] keeps the caller's input slot props and end adornment beside the picker button", () => {
			wrap(
				<Host
					slotProps={{
						input: {
							className: "own-input",
							endAdornment: (
								<InputAdornment position="end">
									<span data-testid="own-end">px</span>
								</InputAdornment>
							),
						},
					}}
				/>,
			);
			const opener = screen.getByRole("button", { name: "Choose color" });
			const own = screen.getByTestId("own-end");
			expect(opener.closest(".MuiInputBase-root")).toHaveClass("own-input");
			// one adornment, the caller's content first
			expect(own.parentElement).toBe(opener.parentElement);
			expect(
				own.compareDocumentPosition(opener) & Node.DOCUMENT_POSITION_FOLLOWING,
			).toBeTruthy();
		});

		it.each(["a click into the text", "its button"] as const)(
			"[ISSUE-3485-ITEM-12] calls onBlur once focus leaves the field, after the color picked in the picker opened by %s",
			async (opening) => {
				const calls: { name: string | null; target: EventTarget }[] = [];
				const onBlur = vi.fn((event: React.FocusEvent<HTMLElement>) =>
					calls.push({
						name: event.currentTarget.getAttribute("data-name"),
						target: event.target,
					}),
				);
				const onChange = vi.fn();
				wrap(
					<>
						<Host name="primary" onBlur={onBlur} onChange={onChange} />
						<button>Next</button>
					</>,
				);
				const input = screen.getByRole("textbox", { name: "Color" });
				const opener = screen.getByRole("button", { name: "Choose color" });
				const next = screen.getByRole("button", { name: "Next" });
				const from = opening === "its button" ? opener : input;
				act(() => input.focus());
				act(() => from.focus());
				expect(onBlur).not.toHaveBeenCalled();

				fireEvent.click(from);
				const dialog = screen.getByRole("dialog", { name: "Color" });
				expect(dialog).toHaveFocus();
				const hex = picker()?.querySelector("input") as HTMLInputElement;
				act(() => hex.focus());
				fireEvent.change(hex, { target: { value: "#FF0000" } });
				fireEvent.keyDown(hex, { key: "Escape" });
				await waitFor(() => expect(picker()).toBeNull());
				expect(from).toHaveFocus();
				expect(onBlur).not.toHaveBeenCalled();

				act(() => next.focus());
				expect(onChange.mock.calls).toEqual([["#ff0000"]]);
				expect(onBlur).toHaveBeenCalledTimes(1);
				// the field's input root, named after the field; target lost focus
				expect(calls).toEqual([{ name: "primary", target: from }]);
				expect(
					onChange.mock.invocationCallOrder[0] <
						onBlur.mock.invocationCallOrder[0],
				).toBe(true);
			},
		);

		it("[ISSUE-3485-ITEM-12] calls onBlur once when focus leaves from the input, and keeps a blur handler the caller set on the input root", () => {
			const onBlur = vi.fn();
			const onRootBlur = vi.fn();
			wrap(
				<>
					<Host
						onBlur={onBlur}
						slotProps={{
							input: { slotProps: { root: { onBlur: onRootBlur } } },
						}}
					/>
					<button>Next</button>
				</>,
			);
			const input = screen.getByRole("textbox", { name: "Color" });
			act(() => input.focus());
			act(() => screen.getByRole("button", { name: "Choose color" }).focus());
			act(() => input.focus());
			act(() => screen.getByRole("button", { name: "Next" }).focus());
			expect(onBlur).toHaveBeenCalledTimes(1);
			// the caller's own handler still sees every blur of the root
			expect(onRootBlur).toHaveBeenCalledTimes(3);
		});

		it("[ISSUE-3485-ITEM-12] calls onBlur when focus moves on into the picker while it closes", async () => {
			const onBlur = vi.fn();
			wrap(<Host onBlur={onBlur} />);
			const opener = screen.getByRole("button", { name: "Choose color" });
			act(() => opener.focus());
			fireEvent.click(opener);
			const hex = picker()?.querySelector("input") as HTMLInputElement;
			fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
			expect(opener).toHaveFocus();
			// a Tab right after Escape: the closing picker is still in the page
			act(() => hex.focus());
			expect(onBlur).toHaveBeenCalledTimes(1);
			await waitFor(() => expect(picker()).toBeNull());
		});

		it.each(["label", "helper text"] as const)(
			"[ISSUE-3485-ITEM-12] keeps focus in the field when a press on its %s opens the picker",
			async (part) => {
				const user = userEvent.setup();
				const onBlur = vi.fn();
				wrap(<Host helperText="A hex code or a color name" onBlur={onBlur} />);
				const input = screen.getByRole("textbox", { name: "Color" });
				const pressed =
					part === "label"
						? screen.getByText("Color", { selector: "label" })
						: screen.getByText("A hex code or a color name");
				act(() => input.focus());
				await user.click(pressed);
				expect(screen.getByRole("dialog", { name: "Color" })).toHaveFocus();
				await user.keyboard("{Escape}");
				await waitFor(() => expect(picker()).toBeNull());
				expect(input).toHaveFocus();
				expect(onBlur).not.toHaveBeenCalled();
			},
		);

		it("[ISSUE-3485-ITEM-14] makes the picker's color areas sliders a keyboard can reach", () => {
			wrap(<Host />);
			clickField();
			const sliders = screen.queryAllByRole("slider");
			// hue, and saturation/brightness, at the least
			expect(sliders.length).toBeGreaterThanOrEqual(2);
			for (const slider of sliders) {
				expect(slider.tabIndex).toBe(0);
				expect(computeAccessibleName(slider)).not.toBe("");
			}
		});

		it("[ISSUE-3485-ITEM-14] gives the picker's sliders their names and values, in the order of the picker", () => {
			// #336699: hue 210, saturation 67 %, brightness 60 %
			wrap(<Host />);
			clickField();
			const area = screen.getByRole("slider", {
				name: "Saturation and brightness",
			});
			expect(area).toHaveAttribute("aria-valuemin", "0");
			expect(area).toHaveAttribute("aria-valuemax", "100");
			expect(area).toHaveAttribute("aria-valuenow", "67");
			expect(area).toHaveAttribute(
				"aria-valuetext",
				"Saturation 67%, brightness 60%",
			);
			const hue = screen.getByRole("slider", { name: "Hue" });
			expect(hue).toHaveAttribute("aria-valuemin", "0");
			expect(hue).toHaveAttribute("aria-valuemax", "359");
			expect(hue).toHaveAttribute("aria-valuenow", "210");
			const opacity = screen.getByRole("slider", { name: "Opacity" });
			expect(opacity).toHaveAttribute("aria-valuemin", "0");
			expect(opacity).toHaveAttribute("aria-valuemax", "100");
			expect(opacity).toHaveAttribute("aria-valuenow", "100");
			expect(opacity).toHaveAttribute("aria-valuetext", "100%");
			expect(screen.getAllByRole("slider")).toEqual([area, hue, opacity]);
		});

		it("[ISSUE-3485-ITEM-14] moves the saturation with Left, Right, Home and End and the brightness with Up, Down and the page keys, and reports the color", () => {
			const onChange = vi.fn();
			wrap(<Host onChange={onChange} />);
			clickField();
			const area = screen.getByRole("slider", {
				name: "Saturation and brightness",
			});
			const press = (key: string, shiftKey = false) =>
				fireEvent.keyDown(area, { key, shiftKey });
			const steps: [string, boolean, string, string][] = [
				["ArrowRight", false, "Saturation 68%, brightness 60%", "#316599"],
				["ArrowUp", false, "Saturation 68%, brightness 61%", "#32679c"],
				["ArrowLeft", true, "Saturation 58%, brightness 61%", "#416e9c"],
				["PageDown", false, "Saturation 58%, brightness 51%", "#375c82"],
				["Home", false, "Saturation 0%, brightness 51%", "#828282"],
				["End", false, "Saturation 100%, brightness 51%", "#004182"],
			];
			for (const [key, shiftKey, text, reported] of steps) {
				// handled: no scrolling of the page
				expect(press(key, shiftKey), key).toBe(false);
				expect(area, key).toHaveAttribute("aria-valuetext", text);
				expect(onChange, key).toHaveBeenLastCalledWith(reported);
				expect(field(), key).toHaveValue(reported);
			}
			expect(area).toHaveAttribute("aria-valuenow", "100");
			// at the end already: nothing to report
			press("ArrowRight");
			expect(onChange).toHaveBeenCalledTimes(steps.length);
		});

		it("[ISSUE-3485-ITEM-14] moves the hue by a degree per arrow key, ten with Shift, and to its ends with Home and End", () => {
			const onChange = vi.fn();
			wrap(<Host onChange={onChange} />);
			clickField();
			const hue = screen.getByRole("slider", { name: "Hue" });
			const steps: [string, boolean, string, string][] = [
				["ArrowRight", false, "211", "#336499"],
				["ArrowDown", true, "201", "#337599"],
				["End", false, "359", "#993335"],
				["Home", false, "0", "#993333"],
			];
			for (const [key, shiftKey, now, reported] of steps) {
				expect(fireEvent.keyDown(hue, { key, shiftKey }), key).toBe(false);
				expect(hue, key).toHaveAttribute("aria-valuenow", now);
				expect(onChange, key).toHaveBeenLastCalledWith(reported);
			}
			fireEvent.keyDown(hue, { key: "ArrowLeft" });
			fireEvent.keyDown(hue, { key: "PageDown" });
			expect(hue).toHaveAttribute("aria-valuenow", "0");
			expect(onChange).toHaveBeenCalledTimes(steps.length);
		});

		it("[ISSUE-3485-ITEM-14] moves the opacity by a percent per arrow key, and reports it as the alpha", () => {
			const onChange = vi.fn();
			wrap(<Host onChange={onChange} />);
			clickField();
			const opacity = screen.getByRole("slider", { name: "Opacity" });
			const steps: [string, string, string][] = [
				["ArrowLeft", "99%", "#336699fc"],
				["PageDown", "89%", "#336699e3"],
				["Home", "0%", "#33669900"],
				["End", "100%", "#336699"],
			];
			for (const [key, text, reported] of steps) {
				fireEvent.keyDown(opacity, { key });
				expect(opacity, key).toHaveAttribute("aria-valuetext", text);
				expect(onChange, key).toHaveBeenLastCalledWith(reported);
			}
		});

		it("[ISSUE-3485-ITEM-14] leaves keys with Ctrl, Alt or Meta, and other keys, to the page", () => {
			const onChange = vi.fn();
			wrap(<Host onChange={onChange} />);
			clickField();
			for (const slider of screen.getAllByRole("slider")) {
				for (const modifier of ["ctrlKey", "altKey", "metaKey"])
					expect(
						fireEvent.keyDown(slider, { key: "ArrowLeft", [modifier]: true }),
					).toBe(true);
				expect(fireEvent.keyDown(slider, { key: "a" })).toBe(true);
			}
			expect(onChange).not.toHaveBeenCalled();
		});

		it("[ISSUE-3485-ITEM-14] moves the hue of a dark color one degree per key, although its report stays the same", () => {
			// a degree of hue moves this color by a fraction of a channel
			const onChange = vi.fn();
			wrap(<Host initial="#201e1e" onChange={onChange} />);
			clickField();
			const hue = screen.getByRole("slider", { name: "Hue" });
			for (let press = 1; press <= 3; press++) {
				fireEvent.keyDown(hue, { key: "ArrowRight" });
				expect(hue).toHaveAttribute("aria-valuenow", String(press));
			}
			expect(onChange.mock.calls).toEqual([
				["#201e1e"],
				["#201e1e"],
				["#201e1e"],
			]);
		});

		it("[ISSUE-3485-ITEM-14] offers no opacity slider with disableAlpha", () => {
			wrap(<Host disableAlpha />);
			clickField();
			expect(
				screen.getAllByRole("slider").map((slider) => slider.ariaLabel),
			).toEqual(["Saturation and brightness", "Hue"]);
		});

		it("[ISSUE-3485-ITEM-14] switches the picker's fields between hex, rgb and hsl with a named button, whose icon is hidden", () => {
			wrap(<Host />);
			clickField();
			const toggle = screen.getByRole("button", {
				name: "Change color format",
			});
			expect(toggle.tagName).toBe("BUTTON");
			expect(toggle.querySelector("svg")).toHaveAttribute(
				"aria-hidden",
				"true",
			);
			const shown = () =>
				pickerFields()
					.filter(isDisplayed)
					.map((input) => input.value);
			expect(shown()).toEqual(["#336699"]);
			fireEvent.click(toggle);
			expect(shown()).toEqual(["51", "102", "153", "1"]);
			fireEvent.click(toggle);
			expect(shown()).toEqual(["210", "50%", "40%", "1"]);
			fireEvent.click(toggle);
			expect(shown()).toEqual(["#336699"]);
		});

		it.each([
			// a color with an alpha opens in the rgb view: r, g, b and a
			["rgb", "r", "200", "#c8669980"],
			["rgb", "g", "200", "#33c89980"],
			["rgb", "b", "200", "#3366c880"],
			// one click on: h, s, l and a
			["hsl", "h", "120", "#33993380"],
			["hsl", "s", "80%", "#1466b880"],
			["hsl", "l", "60%", "#6699cc80"],
		])(
			"[ISSUE-3485-ITEM-30] keeps the alpha when a value is typed into the %s view's %s field",
			(view, channel, typed, reported) => {
				const onChange = vi.fn();
				wrap(<Host initial="#33669980" onChange={onChange} />);
				clickField();
				if (view === "hsl")
					fireEvent.click(
						screen.getByRole("button", { name: "Change color format" }),
					);
				fireEvent.change(screen.getByLabelText(channel), {
					target: { value: typed },
				});
				expect(onChange).toHaveBeenLastCalledWith(reported);
				expect(field()).toHaveValue(reported);
				expect(screen.getByLabelText("a")).toHaveValue("0.5");
				expect(screen.getByRole("slider", { name: "Opacity" })).toHaveAttribute(
					"aria-valuenow",
					"50",
				);
			},
		);

		it("[ISSUE-3485-ITEM-30] keeps the alpha when an arrow key changes a channel", () => {
			const onChange = vi.fn();
			wrap(<Host initial="#33669980" onChange={onChange} />);
			clickField();
			fireEvent.keyDown(screen.getByLabelText("r"), {
				key: "ArrowUp",
				keyCode: 38,
			});
			expect(onChange).toHaveBeenLastCalledWith("#34669980");
		});

		it("[ISSUE-3485-ITEM-30] keeps an alpha of 0 when a channel is typed", () => {
			const onChange = vi.fn();
			wrap(<Host initial="#33669900" onChange={onChange} />);
			clickField();
			fireEvent.change(screen.getByLabelText("r"), {
				target: { value: "200" },
			});
			expect(onChange).toHaveBeenLastCalledWith("#c8669900");
		});

		it("[ISSUE-3485-ITEM-30] keeps a value's own alpha when a channel is typed with disableAlpha", () => {
			const onChange = vi.fn();
			wrap(<Host initial="#33669980" disableAlpha onChange={onChange} />);
			clickField();
			fireEvent.change(screen.getByLabelText("r"), {
				target: { value: "200" },
			});
			expect(onChange).toHaveBeenLastCalledWith("#c8669980");
		});

		it("[ISSUE-3485-ITEM-30] offers the hex field only for an opaque color, as a hex value it takes has no alpha", () => {
			wrap(<Host initial="#33669980" />);
			clickField();
			const toggle = screen.getByRole("button", {
				name: "Change color format",
			});
			for (let click = 1; click <= 3; click++) {
				fireEvent.click(toggle);
				expect(screen.queryByLabelText("hex"), `click ${click}`).toBeNull();
			}
		});
	});
});

describe("ColorInput's picker fields", () => {
	it("[ISSUE-3485-ITEM-15] names the picker's fields in words, not single letters", () => {
		wrap(<Host />);
		clickField();
		fireEvent.click(viewToggle() as HTMLElement);
		const names = pickerFields()
			.filter(isDisplayed)
			.map((input) => computeAccessibleName(input));
		expect(names.length).toBeGreaterThan(0);
		for (const name of names) expect(name).not.toMatch(/^\w$/);
	});

	/** The names of the shown fields, and their captions */
	const shownFields = () =>
		pickerFields()
			.filter(isDisplayed)
			.map((input) => [
				computeAccessibleName(input),
				input.labels?.[0]?.textContent,
			]);

	it("[ISSUE-3485-ITEM-15] names each field of the hex, rgb and hsl views in words, with its abbreviation as a caption hidden from assistive technology", () => {
		wrap(<Host />);
		clickField();
		const toggle = screen.getByRole("button", { name: "Change color format" });
		expect(shownFields()).toEqual([["Hex code", "hex"]]);
		fireEvent.click(toggle);
		expect(shownFields()).toEqual([
			["Red", "r"],
			["Green", "g"],
			["Blue", "b"],
			["Alpha", "a"],
		]);
		fireEvent.click(toggle);
		expect(shownFields()).toEqual([
			["Hue", "h"],
			["Saturation", "s"],
			["Lightness", "l"],
			["Alpha", "a"],
		]);
		const captions = picker()?.querySelectorAll("label") ?? [];
		expect(captions).toHaveLength(4);
		for (const caption of captions)
			expect(caption).toHaveAttribute("aria-hidden", "true");
	});

	it("[ISSUE-3485-ITEM-15] names the fields in the library's language, also when it changes while the picker is open", async () => {
		const initial = ccI18n.language;
		try {
			wrap(<Host />);
			clickField();
			fireEvent.click(
				screen.getByRole("button", { name: "Change color format" }),
			);
			expect(shownFields().map(([name]) => name)).toEqual([
				"Red",
				"Green",
				"Blue",
				"Alpha",
			]);
			await act(() => ccI18n.changeLanguage("de"));
			expect(shownFields().map(([name]) => name)).toEqual([
				"Rot",
				"Grün",
				"Blau",
				"Alpha",
			]);
			fireEvent.click(
				screen.getByRole("button", { name: "Farbformat wechseln" }),
			);
			expect(shownFields().map(([name]) => name)).toEqual([
				"Farbton",
				"Sättigung",
				"Helligkeit",
				"Alpha",
			]);
		} finally {
			await act(() => ccI18n.changeLanguage(initial));
		}
	});

	it("[ISSUE-3485-ITEM-15] every locale names each of the picker's fields", async () => {
		await ccI18n.loadLanguages(langs);
		const fields = [
			"hex",
			"red",
			"green",
			"blue",
			"alpha",
			"hue",
			"saturation",
			"lightness",
		];
		const missing = langs.flatMap((lng) =>
			fields
				.filter(
					(key) =>
						!ccI18n.getResource(
							lng.split("-")[0],
							"translation",
							`standalone.uikit.color-input.fields.${key}`,
						),
				)
				.map((key) => `${lng}: ${key}`),
		);
		expect(missing, "names missing in a locale").toEqual([]);
	});

	it("[ISSUE-3485-ITEM-15] shows a field's value in upper case, and what was typed while it has focus, until focus leaves", () => {
		const onChange = vi.fn();
		wrap(<Host initial="#aabbcc" onChange={onChange} />);
		clickField();
		const hex = screen.getByRole("textbox", { name: "Hex code" });
		expect(hex).toHaveValue("#AABBCC");
		act(() => hex.focus());
		// no color yet: nothing is reported, and the text stays
		fireEvent.change(hex, { target: { value: "#ff00a" } });
		expect(hex).toHaveValue("#ff00a");
		expect(onChange).not.toHaveBeenCalled();
		fireEvent.change(hex, { target: { value: "#ff00aa" } });
		expect(onChange).toHaveBeenLastCalledWith("#ff00aa");
		expect(hex).toHaveValue("#ff00aa");
		fireEvent.change(hex, { target: { value: "#ff00a" } });
		act(() => hex.blur());
		expect(hex).toHaveValue("#FF00AA");
		expect(onChange).toHaveBeenCalledTimes(1);
		// a change without focus (autofill, a script) shows the color it made
		fireEvent.change(hex, { target: { value: "#0af" } });
		expect(onChange).toHaveBeenLastCalledWith("#00aaff");
		expect(hex).toHaveValue("#00AAFF");
	});

	it("[ISSUE-3485-ITEM-15] changes a channel by 1 and the alpha by 0.01 with ArrowUp and ArrowDown", () => {
		const onChange = vi.fn();
		wrap(<Host onChange={onChange} />);
		clickField();
		fireEvent.click(
			screen.getByRole("button", { name: "Change color format" }),
		);
		const red = screen.getByRole("textbox", { name: "Red" });
		fireEvent.keyDown(red, { key: "ArrowUp", keyCode: 38 });
		expect(onChange).toHaveBeenLastCalledWith("#346699");
		expect(red).toHaveValue("52");
		fireEvent.keyDown(screen.getByRole("textbox", { name: "Green" }), {
			key: "ArrowDown",
			keyCode: 40,
		});
		expect(onChange).toHaveBeenLastCalledWith("#346599");
		const alpha = screen.getByRole("textbox", { name: "Alpha" });
		fireEvent.keyDown(alpha, { key: "ArrowDown", keyCode: 40 });
		expect(onChange).toHaveBeenLastCalledWith("#346599fc");
		expect(alpha).toHaveValue("0.99");
		// other keys are left to the input
		fireEvent.keyDown(red, { key: "ArrowLeft", keyCode: 37 });
		expect(onChange).toHaveBeenCalledTimes(3);
	});

	it("[ISSUE-3485-ITEM-16] draws the picker's input borders at 3:1 or more against the paper", () => {
		wrap(<Host />);
		clickField();
		const border = getComputedStyle(pickerFields()[0]).boxShadow;
		const color = /#[0-9a-f]{3,6}|rgba?\([^)]*\)/i.exec(border)?.[0];
		expect(color, `border color in "${border}"`).toBeTruthy();
		expect(getContrastRatio(color as string, "#fff")).toBeGreaterThanOrEqual(3);
	});

	it("[ISSUE-3485-ITEM-16] draws the picker's field captions at 4.5:1 or more against the paper", () => {
		wrap(<Host />);
		clickField();
		const caption = picker()?.querySelector("label") as HTMLElement;
		expect(caption).toHaveTextContent("hex");
		expect(
			getContrastRatio(getComputedStyle(caption).color, "#fff"),
		).toBeGreaterThanOrEqual(4.5);
	});
});
