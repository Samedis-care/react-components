import {
	afterEach,
	describe,
	expect,
	expectTypeOf,
	it,
	type Mock,
	vi,
} from "vitest";
import React, { useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
} from "@testing-library/react";
import CurrencyInput from "../../src/standalone/UIKit/InputControls/CurrencyInput";
import DecimalInputField, {
	type DecimalInputFieldProps,
} from "../../src/standalone/UIKit/InputControls/DecimalInputField";
import ccI18n from "../../src/i18n";
import userEvent from "@testing-library/user-event";
import { IconButton, InputAdornment } from "@mui/material";
import {
	computeAccessibleDescription,
	computeAccessibleName,
} from "dom-accessibility-api";
import IntegerInputField from "../../src/standalone/UIKit/InputControls/IntegerInputField";
import type { ModelDataTypeDecimalCurrencyRendererCCParams } from "../../src/backend-integration/Model/Types/Renderers/UIKit/RendererDecimalCurrency";
import type { ModelDataTypeDecimalRendererCCParams } from "../../src/backend-integration/Model/Types/Renderers/UIKit/RendererDecimal";
import type { ModelDataTypeIntegerRendererCCParams } from "../../src/backend-integration/Model/Types/Renderers/UIKit/RendererInteger";

// jsdom has "ontouchstart" on window, so isTouchDevice() would be true and
// every field with a value would get a Clear button; the tests that need one
// switch it on
const env = vi.hoisted(() => ({ touch: false }));

vi.mock("../../src/utils/isTouchDevice", () => ({
	default: () => env.touch,
}));

afterEach(async () => {
	cleanup();
	vi.restoreAllMocks();
	env.touch = false;
	if (ccI18n.language !== "en") {
		await act(async () => {
			await ccI18n.changeLanguage("en");
		});
	}
});

const noop = () => {};

/** the inputs format and parse with the language of the CC i18n instance */
const setLanguage = (lng: string) =>
	act(async () => {
		await ccI18n.changeLanguage(lng);
	});

const EUR: Intl.NumberFormatOptions = { style: "currency", currency: "EUR" };

const JPY: Intl.NumberFormatOptions = { style: "currency", currency: "JPY" };

const PERCENT: Intl.NumberFormatOptions = {
	style: "percent",
	maximumFractionDigits: 1,
};

/** expected text, built with Intl so the non-breaking spaces match */
const fmt = (locale: string, num: number, options?: Intl.NumberFormatOptions) =>
	num.toLocaleString(locale, options);

const field = (name: string) =>
	screen.getByRole<HTMLInputElement>("textbox", { name });

type NumberChange = (
	evt: React.ChangeEvent<HTMLTextAreaElement | HTMLInputElement>,
	value: number | null,
) => void;

type ValueSpy = Mock<(value: number | null, name: string) => void>;

/**
 * Keeps the value in state as a form does, and records every reported value
 * with the name of the event's target (the model renderers dispatch on it)
 */
const Controlled = function Controlled(props: {
	initial: number | null;
	onValue: ValueSpy;
	children: (value: number | null, onChange: NumberChange) => React.ReactNode;
}) {
	const { initial, onValue, children } = props;
	const [value, setValue] = useState(initial);
	const handleChange: NumberChange = (evt, next) => {
		onValue(next, evt.target.name);
		setValue(next);
	};
	return <>{children(value, handleChange)}</>;
};

const reported = (onValue: ValueSpy) =>
	onValue.mock.calls.map(([value]) => value);

/** focus and blur without typing: what tabbing through a form does */
const tabThrough = (input: HTMLElement) => {
	fireEvent.focus(input);
	fireEvent.blur(input);
};

/** the parse-error message for a number shaped as `example` */
const invalidMessage = (lng: string, example: string) =>
	lng === "de"
		? `Gib eine Zahl ein, z. B. ${example}`
		: `Enter a number, such as ${example}`;

/**
 * several . and , that don't fit the language's format, typed into a field
 * holding 1234 (de and en show it grouped as "1.234" and "1,234")
 */
const MIXED_SEPARATORS: [string, string][] = [
	// a keypad that only offers the other region's separator, after the grouping
	["de", "1.234.5"],
	["en", "1,234,5"],
	// a separator too many
	["de", "7.5."],
	// the other region's format
	["de", "1,234.5"],
	["en", "1.234,5"],
];

/** text without a digit that the user typed in place of a number */
const TEXT_WITHOUT_NUMBER: [string, string][] = [
	["en", "abc"],
	["de", "x"],
	// a minus or separators without their digits
	["en", "-"],
	["de", ".."],
];

/**
 * text with letters that the field doesn't write: the symbol of another
 * currency, also with a dot, a code where the field shows "€", or a unit
 */
const TEXT_WITH_FOREIGN_SYMBOL: [string, string][] = [
	["en", "kr. 5"],
	["en", "EUR 5"],
	["de", "5 kg"],
	["de", "Fr. 7,5"],
];

/** text with letters between the digits */
const TEXT_WITH_LETTERS_BETWEEN_DIGITS: [string, string][] = [
	["en", "5a3"],
	["de", "5 kr 3"],
];

/**
 * text with a mark that is no letter and that the field doesn't write: the
 * symbol of another currency, a percent sign, a dash that is no minus sign
 */
const TEXT_WITH_FOREIGN_MARK: [string, string][] = [
	["en", "$5"],
	["en", "£5"],
	["de", "5 ₽"],
	["en", "75%"],
	["en", "\u20135"],
];

/** text with a minus or plus sign between the digits */
const TEXT_WITH_SIGN_BETWEEN_DIGITS: [string, string][] = [
	["en", "5-3"],
	["en", "5 - 3"],
	["en", "5+3"],
	["en", "12.5-3"],
	["de", "5\u22123"],
];

describe("IntegerInputField", () => {
	it("[ISSUE-3484-ITEM-8] does not join the digits on both sides of a decimal separator", () => {
		const onValue: ValueSpy = vi.fn();
		render(
			<Controlled initial={null} onValue={onValue}>
				{(value, onChange) => (
					<IntegerInputField label="Count" value={value} onChange={onChange} />
				)}
			</Controlled>,
		);
		// pasted
		fireEvent.change(field("Count"), { target: { value: "1.5" } });
		fireEvent.blur(field("Count"));
		expect(reported(onValue)).not.toContain(15);
	});

	/** an IntegerInputField whose value is kept in state, as a form does */
	const renderCount = (initial: number | null, onValue: ValueSpy) =>
		render(
			<Controlled initial={initial} onValue={onValue}>
				{(value, onChange) => (
					<IntegerInputField label="Count" value={value} onChange={onChange} />
				)}
			</Controlled>,
		);

	it("[ISSUE-3484-ITEM-8] keeps digits typed after a decimal separator out of the number, and drops them on blur", async () => {
		const user = userEvent.setup();
		const onValue: ValueSpy = vi.fn();
		renderCount(null, onValue);
		await user.type(field("Count"), "1.5");
		// the typed text stays, so the 5 lands after the separator
		expect(field("Count")).toHaveValue("1.5");
		await user.type(field("Count"), "0");
		expect(field("Count")).toHaveValue("1.50");
		tabThrough(field("Count"));
		expect(field("Count")).toHaveValue("1");
		expect(reported(onValue)).toEqual([1]);
	});

	it.each([
		["en", "1,234.56", 1234],
		["en", ".5", 0],
		["en", ".", null],
		["de", "7,5", 7],
		["de", "1.234,5", 1234],
		// the group separator, wherever it is: digits typed into a grouped number
		["de", "1.2345", 12345],
		["en", "12,34", 1234],
	])(
		"[ISSUE-3484-ITEM-8] reads %s text %j as %j",
		async (lng, text, expected) => {
			await setLanguage(lng);
			const onValue: ValueSpy = vi.fn();
			renderCount(null, onValue);
			fireEvent.change(field("Count"), { target: { value: text } });
			fireEvent.blur(field("Count"));
			expect(reported(onValue)).toEqual([expected]);
		},
	);

	it("[ISSUE-3484-ITEM-8] truncates a fractional value on the first keystroke instead of appending to its digits", async () => {
		const user = userEvent.setup();
		const onValue: ValueSpy = vi.fn();
		renderCount(7.5, onValue);
		expect(field("Count")).toHaveValue("7.5");
		await user.type(field("Count"), "1");
		tabThrough(field("Count"));
		expect(reported(onValue)).toEqual([7]);
	});

	it("[ISSUE-3484-ITEM-8] shows the value the parent keeps instead of the typed fraction", () => {
		const onValue: ValueSpy = vi.fn();
		render(
			<Controlled initial={10} onValue={onValue}>
				{(value, onChange) => (
					<IntegerInputField
						label="Count"
						value={value}
						onChange={(evt, next) =>
							onChange(evt, next == null ? next : Math.min(next, 10))
						}
					/>
				)}
			</Controlled>,
		);
		fireEvent.change(field("Count"), { target: { value: "15.5" } });
		fireEvent.blur(field("Count"));
		expect(reported(onValue)).toEqual([10]);
		expect(field("Count")).toHaveValue("10");
	});

	it("[ISSUE-3484-ITEM-8] still calls onBlur", () => {
		const onBlur = vi.fn();
		render(<IntegerInputField label="Count" value={1} onBlur={onBlur} />);
		tabThrough(field("Count"));
		expect(onBlur).toHaveBeenCalledTimes(1);
	});

	it("[ISSUE-3484-ITEM-3] keeps the sign of a negative number", () => {
		const onValue: ValueSpy = vi.fn();
		render(
			<Controlled initial={-5} onValue={onValue}>
				{(value, onChange) => (
					<IntegerInputField label="Count" value={value} onChange={onChange} />
				)}
			</Controlled>,
		);
		expect(field("Count")).toHaveValue("-5");
		fireEvent.change(field("Count"), { target: { value: "-56" } });
		fireEvent.blur(field("Count"));
		// -56, or the minus refused visibly: never the flipped number
		expect(reported(onValue)).not.toContain(56);
	});

	it("[ISSUE-3484-ITEM-3] takes a minus typed key by key, and shows it until a digit follows", async () => {
		const user = userEvent.setup();
		const onValue: ValueSpy = vi.fn();
		renderCount(null, onValue);
		await user.type(field("Count"), "-");
		expect(field("Count")).toHaveValue("-");
		await user.type(field("Count"), "1234");
		expect(field("Count")).toHaveValue("-1,234");
		await user.type(field("Count"), ".5");
		expect(field("Count")).toHaveValue("-1,234.5");
		tabThrough(field("Count"));
		expect(reported(onValue)).toEqual([-1234]);
	});

	it("[ISSUE-3484-ITEM-3] drops a lone minus on blur, and reads -0 as 0", async () => {
		const user = userEvent.setup();
		const onValue: ValueSpy = vi.fn();
		renderCount(null, onValue);
		await user.type(field("Count"), "-");
		tabThrough(field("Count"));
		expect(field("Count")).toHaveValue("");
		expect(reported(onValue)).toEqual([null]);
		await user.type(field("Count"), "-0");
		expect(field("Count")).toHaveValue("-0");
		await user.type(field("Count"), "7");
		expect(field("Count")).toHaveValue("-7");
		await user.clear(field("Count"));
		await user.type(field("Count"), "-0");
		tabThrough(field("Count"));
		expect(reported(onValue).at(-1)).toBe(0);
		expect(Object.is(reported(onValue).at(-1), -0)).toBe(false);
		expect(field("Count")).toHaveValue("0");
	});

	it.each([
		["en", "\u22125", -5],
		["de", "-1.234", -1234],
		["de", "-7,5", -7],
		["en", "5-", 5],
	])(
		"[ISSUE-3484-ITEM-3] reads %s text %j as %j",
		async (lng, text, expected) => {
			await setLanguage(lng);
			const onValue: ValueSpy = vi.fn();
			renderCount(null, onValue);
			fireEvent.change(field("Count"), { target: { value: text } });
			fireEvent.blur(field("Count"));
			expect(reported(onValue)).toEqual([expected]);
		},
	);

	it("[ISSUE-3484-ITEM-14] never shows a large value in exponent form", () => {
		render(<IntegerInputField label="Count" value={1e21} noFormat />);
		expect(field("Count").value).not.toMatch(/e/i);
	});

	describe("numbers beyond Number.MAX_SAFE_INTEGER", () => {
		const MAX = Number.MAX_SAFE_INTEGER;
		const NO_GROUPING: Intl.NumberFormatOptions = { useGrouping: false };
		/** the message for a number out of range, in en */
		const outOfRange = (options?: Intl.NumberFormatOptions) =>
			`Enter a number from ${fmt("en", -MAX, options)} to ${fmt("en", MAX, options)}`;

		it("[ISSUE-3484-ITEM-14] shows every digit of a large value, grouped or not", () => {
			const { rerender } = render(
				<IntegerInputField label="Count" value={1e21} noFormat />,
			);
			expect(field("Count")).toHaveValue("1000000000000000000000");
			rerender(<IntegerInputField label="Count" value={-1e21} noFormat />);
			expect(field("Count")).toHaveValue("-1000000000000000000000");
			rerender(<IntegerInputField label="Count" value={1e21} />);
			expect(field("Count")).toHaveValue("1,000,000,000,000,000,000,000");
		});

		it("[ISSUE-3484-ITEM-14] flags a digit typed past Number.MAX_SAFE_INTEGER instead of changing the digits", async () => {
			const user = userEvent.setup();
			const onValue: ValueSpy = vi.fn();
			renderCount(null, onValue);
			await user.type(field("Count"), "1234567890123456");
			expect(field("Count")).toHaveValue("1,234,567,890,123,456");
			expect(field("Count")).toHaveAttribute("aria-invalid", "false");
			await user.type(field("Count"), "7");
			expect(field("Count")).toHaveValue("1,234,567,890,123,4567");
			expect(field("Count")).toHaveAttribute("aria-invalid", "true");
			expect(field("Count")).toHaveAccessibleDescription(outOfRange());
			// not reported: the parent keeps the value it has
			tabThrough(field("Count"));
			expect(reported(onValue)).toEqual([]);
		});

		it("[ISSUE-3484-ITEM-14] flags a digit typed after a large value instead of reading its exponent", async () => {
			const user = userEvent.setup();
			const onValue: ValueSpy = vi.fn();
			render(
				<Controlled initial={1e21} onValue={onValue}>
					{(value, onChange) => (
						<IntegerInputField
							label="Count"
							value={value}
							onChange={onChange}
							noFormat
						/>
					)}
				</Controlled>,
			);
			await user.type(field("Count"), "5");
			expect(reported(onValue)).toEqual([]);
			expect(field("Count")).toHaveValue("10000000000000000000005");
			expect(field("Count")).toHaveAccessibleDescription(
				outOfRange(NO_GROUPING),
			);
		});

		it("[ISSUE-3484-ITEM-14] keeps the flagged text on blur, in place of the helper text, until a valid edit", async () => {
			const user = userEvent.setup();
			const onValue: ValueSpy = vi.fn();
			render(
				<Controlled initial={1234567890123456} onValue={onValue}>
					{(value, onChange) => (
						<IntegerInputField
							label="Count"
							value={value}
							onChange={onChange}
							helperText="Pieces"
						/>
					)}
				</Controlled>,
			);
			expect(field("Count")).toHaveAccessibleDescription("Pieces");
			await user.type(field("Count"), "7");
			tabThrough(field("Count"));
			expect(field("Count")).toHaveValue("1,234,567,890,123,4567");
			expect(field("Count")).toHaveAttribute("aria-invalid", "true");
			expect(field("Count")).toHaveAccessibleDescription(outOfRange());
			await user.type(field("Count"), "{Backspace}");
			expect(field("Count")).toHaveValue("1,234,567,890,123,456");
			expect(field("Count")).toHaveAttribute("aria-invalid", "false");
			expect(field("Count")).toHaveAccessibleDescription("Pieces");
			tabThrough(field("Count"));
			expect(reported(onValue)).toEqual([1234567890123456]);
		});

		it("[ISSUE-3484-ITEM-14] a new value replaces the flagged text", () => {
			const { rerender } = render(
				<IntegerInputField label="Count" value={3} onChange={noop} />,
			);
			fireEvent.change(field("Count"), {
				target: { value: "12345678901234567" },
			});
			fireEvent.blur(field("Count"));
			expect(field("Count")).toHaveAttribute("aria-invalid", "true");
			// e.g. the form is reset, or the record is reloaded
			rerender(<IntegerInputField label="Count" value={9} onChange={noop} />);
			expect(field("Count")).toHaveValue("9");
			expect(field("Count")).toHaveAttribute("aria-invalid", "false");
			// and does not come back with the value it was typed over
			rerender(<IntegerInputField label="Count" value={3} onChange={noop} />);
			expect(field("Count")).toHaveValue("3");
			expect(field("Count")).toHaveAttribute("aria-invalid", "false");
		});

		it.each([
			["9007199254740991", 9007199254740991],
			["-9007199254740991", -9007199254740991],
			["9,007,199,254,740,991.5", 9007199254740991],
			["00009007199254740991", 9007199254740991],
			["9007199254740992", undefined],
			["-9007199254740992", undefined],
			["12345678901234567.5", undefined],
			["9".repeat(25), undefined],
		])("[ISSUE-3484-ITEM-14] reads text %j as %j", (text, expected) => {
			const onValue: ValueSpy = vi.fn();
			renderCount(null, onValue);
			fireEvent.change(field("Count"), { target: { value: text } });
			fireEvent.blur(field("Count"));
			expect(reported(onValue)).toEqual(
				expected === undefined ? [] : [expected],
			);
			expect(field("Count")).toHaveAttribute(
				"aria-invalid",
				String(expected === undefined),
			);
			if (expected === undefined) expect(field("Count")).toHaveValue(text);
		});

		it("[ISSUE-3484-ITEM-14] names the range in the field's format, in the CC language", async () => {
			await setLanguage("de");
			const { rerender } = render(
				<IntegerInputField label="Count" value={null} onChange={noop} />,
			);
			fireEvent.change(field("Count"), {
				target: { value: "12345678901234567" },
			});
			expect(field("Count")).toHaveAccessibleDescription(
				`Gib eine Zahl von ${fmt("de", -MAX)} bis ${fmt("de", MAX)} ein`,
			);
			rerender(
				<IntegerInputField
					label="Count"
					value={null}
					onChange={noop}
					noFormat
				/>,
			);
			expect(field("Count")).toHaveAccessibleDescription(
				`Gib eine Zahl von ${fmt("de", -MAX, NO_GROUPING)} bis ${fmt("de", MAX, NO_GROUPING)} ein`,
			);
		});
	});

	it("[ISSUE-3484-ITEM-18] renders the TextField as its root, which className, sx and ref reach", () => {
		const ref = React.createRef<HTMLDivElement>();
		const { container } = render(
			<IntegerInputField
				label="Count"
				value={1}
				className="custom"
				sx={{ marginTop: "7px" }}
				ref={ref}
			/>,
		);
		const root = container.firstElementChild;
		expect(root).toHaveClass("MuiFormControl-root", "custom");
		expect(root).toHaveStyle({ marginTop: "7px" });
		expect(ref.current).toBe(root);
	});

	it("[ISSUE-3484-ITEM-15] sets a ref passed through slotProps.htmlInput", () => {
		const ref = React.createRef<HTMLInputElement>();
		render(
			<IntegerInputField
				label="Count"
				value={3}
				onChange={noop}
				slotProps={{ htmlInput: { ref } }}
			/>,
		);
		expect(ref.current).toBe(field("Count"));
	});

	it("[ISSUE-3484-ITEM-15] keeps the caret after a typed digit while the caller's inputRef and htmlInput ref are set too", async () => {
		const user = userEvent.setup();
		const inputRef = React.createRef<HTMLInputElement>();
		const htmlInputRef = React.createRef<HTMLInputElement>();
		render(
			<Controlled initial={1234} onValue={vi.fn()}>
				{(value, onChange) => (
					<IntegerInputField
						label="Count"
						value={value}
						onChange={onChange}
						inputRef={inputRef}
						slotProps={{ htmlInput: { ref: htmlInputRef } }}
					/>
				)}
			</Controlled>,
		);
		const input = field("Count");
		expect(inputRef.current).toBe(input);
		expect(htmlInputRef.current).toBe(input);
		input.focus();
		// between the 2 and the 3 of "1,234"
		input.setSelectionRange(3, 3);
		await user.keyboard("5");
		expect(input).toHaveValue("12,534");
		expect(input.selectionStart).toBe(4);
	});

	describe("caret", () => {
		const renderCount = (initial: number) =>
			render(
				<Controlled initial={initial} onValue={vi.fn()}>
					{(value, onChange) => (
						<IntegerInputField
							label="Count"
							value={value}
							onChange={onChange}
						/>
					)}
				</Controlled>,
			);

		it("stays after a digit typed into a grouped number", async () => {
			const user = userEvent.setup();
			renderCount(1234);
			const input = field("Count");
			input.focus();
			input.setSelectionRange(3, 3);
			await user.keyboard("5");
			expect(input).toHaveValue("12,534");
			expect(input.selectionStart).toBe(4);
		});

		it("stays where a digit was removed with Backspace", async () => {
			const user = userEvent.setup();
			renderCount(12345);
			const input = field("Count");
			input.focus();
			input.setSelectionRange(4, 4);
			await user.keyboard("{Backspace}");
			expect(input).toHaveValue("1,245");
			expect(input.selectionStart).toBe(3);
		});

		it("[ISSUE-3484-ITEM-22] stays in place when Backspace hits a group separator", async () => {
			const user = userEvent.setup();
			renderCount(1234567);
			const input = field("Count");
			input.focus();
			// right after the first ","
			input.setSelectionRange(2, 2);
			await user.keyboard("{Backspace}");
			expect(input.selectionStart).toBeLessThanOrEqual(2);
		});

		it("[ISSUE-3484-ITEM-22] stays in place when a letter is typed, so the next digit lands there", async () => {
			const user = userEvent.setup();
			renderCount(1234567);
			const input = field("Count");
			input.focus();
			// between the 2 and the 3
			input.setSelectionRange(3, 3);
			await user.keyboard("a");
			expect(input).toHaveValue("1,234,567");
			expect(input.selectionStart).toBe(3);
			expect(input.selectionEnd).toBe(3);
			await user.keyboard("8");
			expect(input).toHaveValue("12,834,567");
			expect(input.selectionStart).toBe(4);
		});

		it("[ISSUE-3484-ITEM-22] stays after a digit that the grouping puts before a new separator", async () => {
			const user = userEvent.setup();
			renderCount(123);
			const input = field("Count");
			input.focus();
			input.setSelectionRange(0, 0);
			await user.keyboard("4");
			expect(input).toHaveValue("4,123");
			expect(input.selectionStart).toBe(1);
		});

		it("[ISSUE-3484-ITEM-22] Backspace on a group separator steps over it, so the next Backspace deletes the digit before it", async () => {
			const user = userEvent.setup();
			renderCount(1234567);
			const input = field("Count");
			input.focus();
			input.setSelectionRange(2, 2);
			await user.keyboard("{Backspace}");
			expect(input).toHaveValue("1,234,567");
			expect(input.selectionStart).toBe(1);
			await user.keyboard("{Backspace}");
			expect(input).toHaveValue("234,567");
			expect(input.selectionStart).toBe(0);
		});

		it("[ISSUE-3484-ITEM-22] Delete on a group separator steps over it, so the next Delete deletes the digit after it", async () => {
			const user = userEvent.setup();
			renderCount(1234567);
			const input = field("Count");
			input.focus();
			// right before the first ","
			input.setSelectionRange(1, 1);
			await user.keyboard("{Delete}");
			expect(input).toHaveValue("1,234,567");
			expect(input.selectionStart).toBe(2);
			await user.keyboard("{Delete}");
			expect(input).toHaveValue("134,567");
			expect(input.selectionStart).toBe(1);
		});

		it("[ISSUE-3484-ITEM-22] stays in place when a digit typed in front of the number leaves it unchanged", async () => {
			const user = userEvent.setup();
			renderCount(1234);
			const input = field("Count");
			input.focus();
			input.setSelectionRange(0, 0);
			await user.keyboard("0");
			expect(input).toHaveValue("1,234");
			expect(input.selectionStart).toBe(0);
		});

		it("[ISSUE-3484-ITEM-22] stays in place in a field without onChange, which ignores typing", async () => {
			const user = userEvent.setup();
			render(<IntegerInputField label="Count" value={1234} />);
			const input = field("Count");
			input.focus();
			input.setSelectionRange(3, 3);
			await user.keyboard("5");
			expect(input).toHaveValue("1,234");
			expect(input.selectionStart).toBe(3);
		});
	});
});

describe("CurrencyInput", () => {
	describe("commit", () => {
		it("[ISSUE-3484-ITEM-10] reports an emptied field once", () => {
			const onValue: ValueSpy = vi.fn();
			render(
				<Controlled initial={3} onValue={onValue}>
					{(value, onChange) => (
						<CurrencyInput
							label="Amount"
							currency="EUR"
							value={value}
							onChange={onChange}
						/>
					)}
				</Controlled>,
			);
			fireEvent.focus(field("Amount"));
			fireEvent.change(field("Amount"), { target: { value: "" } });
			fireEvent.blur(field("Amount"));
			expect(reported(onValue)).toEqual([null]);
		});

		it("[ISSUE-3484-ITEM-10] the touch Clear empties the field, and the blur reports null once", () => {
			env.touch = true;
			const onValue: ValueSpy = vi.fn();
			render(
				<Controlled initial={3} onValue={onValue}>
					{(value, onChange) => (
						<CurrencyInput
							label="Amount"
							currency="EUR"
							value={value}
							onChange={onChange}
						/>
					)}
				</Controlled>,
			);
			fireEvent.focus(field("Amount"));
			fireEvent.click(screen.getByRole("button", { name: "Clear" }));
			expect(field("Amount")).toHaveValue("");
			expect(reported(onValue)).toEqual([]);
			fireEvent.blur(field("Amount"));
			expect(reported(onValue)).toEqual([null]);
			expect(field("Amount")).toHaveValue("");
		});

		it("[ISSUE-3484-ITEM-26] shows the amount in a currency or language that changes while the user types, and reports nothing", async () => {
			const onChange = vi.fn<NumberChange>();
			const { rerender } = render(
				<CurrencyInput
					label="Amount"
					currency="EUR"
					value={3.45}
					onChange={onChange}
				/>,
			);
			fireEvent.change(field("Amount"), { target: { value: "45" } });
			rerender(
				<CurrencyInput
					label="Amount"
					currency="JPY"
					value={3.45}
					onChange={onChange}
				/>,
			);
			expect(field("Amount")).toHaveValue(fmt("en", 3.45, JPY));
			fireEvent.blur(field("Amount"));
			expect(onChange).not.toHaveBeenCalled();

			fireEvent.change(field("Amount"), { target: { value: "45" } });
			await setLanguage("de");
			expect(field("Amount")).toHaveValue(fmt("de", 3.45, JPY));
			fireEvent.blur(field("Amount"));
			expect(onChange).not.toHaveBeenCalled();
		});
	});

	describe("locales and currencies", () => {
		it("[ISSUE-3484-ITEM-1] reads back a grouped yen amount in Spanish", async () => {
			await setLanguage("es");
			const onValue: ValueSpy = vi.fn();
			render(
				<Controlled initial={12345} onValue={onValue}>
					{(value, onChange) => (
						<CurrencyInput
							label="Amount"
							currency="JPY"
							value={value}
							onChange={onChange}
						/>
					)}
				</Controlled>,
			);
			expect(field("Amount")).toHaveValue(fmt("es", 12345, JPY));
			fireEvent.change(field("Amount"), {
				target: { value: fmt("es", 12346, JPY) },
			});
			fireEvent.blur(field("Amount"));
			expect(reported(onValue)).toEqual([12346]);
		});

		it("[ISSUE-3484-ITEM-11] keeps a typed amount in a currency whose symbol contains a dot (XCG, Cg.)", () => {
			const onValue: ValueSpy = vi.fn();
			render(
				<Controlled initial={null} onValue={onValue}>
					{(value, onChange) => (
						<CurrencyInput
							label="Amount"
							currency="XCG"
							value={value}
							onChange={onChange}
						/>
					)}
				</Controlled>,
			);
			fireEvent.change(field("Amount"), { target: { value: "5" } });
			fireEvent.blur(field("Amount"));
			expect(reported(onValue)).toEqual([5]);
		});

		it("[ISSUE-3484-ITEM-11] shows a typed XCG amount as Cg. 5.00, and reads an edit of that text back", () => {
			const XCG: Intl.NumberFormatOptions = {
				style: "currency",
				currency: "XCG",
			};
			const onValue: ValueSpy = vi.fn();
			render(
				<Controlled initial={null} onValue={onValue}>
					{(value, onChange) => (
						<CurrencyInput
							label="Amount"
							currency="XCG"
							value={value}
							onChange={onChange}
						/>
					)}
				</Controlled>,
			);
			fireEvent.change(field("Amount"), { target: { value: "5" } });
			fireEvent.blur(field("Amount"));
			expect(field("Amount")).toHaveValue(fmt("en", 5, XCG));
			fireEvent.change(field("Amount"), {
				target: { value: fmt("en", -1234.5, XCG) },
			});
			fireEvent.blur(field("Amount"));
			expect(reported(onValue)).toEqual([5, -1234.5]);
			expect(field("Amount")).toHaveValue(fmt("en", -1234.5, XCG));
		});

		it.each([
			["en", "CHF"],
			["de", "CHF"],
			["en", "XYZ"],
			["en", "XCG"],
			["de", "EUR"],
			// a malformed currency, shown where the language puts a code
			["en", "EURO"],
		])(
			"[ISSUE-3484-ITEM-36] reads back an edit of the amount it shows in %s with %s, letters included",
			async (lng, currency) => {
				await setLanguage(lng);
				const onValue: ValueSpy = vi.fn();
				render(
					<Controlled initial={5} onValue={onValue}>
						{(value, onChange) => (
							<CurrencyInput
								label="Amount"
								currency={currency}
								disableErrorReporting
								value={value}
								onChange={onChange}
							/>
						)}
					</Controlled>,
				);
				const edited = field("Amount").value.replace("5", "6");
				fireEvent.change(field("Amount"), { target: { value: edited } });
				fireEvent.blur(field("Amount"));
				expect(reported(onValue)).toEqual([6]);
				expect(field("Amount")).toHaveValue(edited);
				expect(field("Amount")).toHaveAttribute("aria-invalid", "false");
			},
		);

		it.each([
			["en", "USD"],
			["de", "GBP"],
			["ru", "RUB"],
			["de-CH", "CHF"],
			// a malformed currency, shown where the language puts a code
			["en", "€"],
		])(
			"[ISSUE-3484-ITEM-39] reads back an edit of the amount it shows in %s with %s, its marks included",
			async (lng, currency) => {
				await setLanguage(lng);
				const onValue: ValueSpy = vi.fn();
				render(
					<Controlled initial={-1234.5} onValue={onValue}>
						{(value, onChange) => (
							<CurrencyInput
								label="Amount"
								currency={currency}
								disableErrorReporting
								value={value}
								onChange={onChange}
							/>
						)}
					</Controlled>,
				);
				const edited = field("Amount").value.replace("5", "6");
				fireEvent.change(field("Amount"), { target: { value: edited } });
				fireEvent.blur(field("Amount"));
				expect(reported(onValue)).toEqual([-1234.6]);
				expect(field("Amount")).toHaveValue(edited);
				expect(field("Amount")).toHaveAttribute("aria-invalid", "false");
			},
		);

		it("[ISSUE-3484-ITEM-12] renders without throwing while the currency is empty", () => {
			vi.spyOn(console, "error").mockImplementation(noop);
			expect(() =>
				render(<CurrencyInput label="Amount" currency="" value={3} />),
			).not.toThrow();
		});

		it("[ISSUE-3484-ITEM-12] shows a malformed currency where the language puts a code, and the plain amount while the currency is missing", async () => {
			vi.spyOn(console, "error").mockImplementation(noop);
			// the currency, the text in en, the text in de
			const cases: [string, string, string][] = [
				["", "1,234.50", "1.234,50"],
				// untyped data
				[undefined as unknown as string, "1,234.50", "1.234,50"],
				[null as unknown as string, "1,234.50", "1.234,50"],
				["EURO", "EURO 1,234.50", "1.234,50 EURO"],
				["€", "€ 1,234.50", "1.234,50 €"],
				// well-formed, but unknown to Intl: as before
				["XYZ", "XYZ 1,234.50", "1.234,50 XYZ"],
			];
			render(
				<>
					{cases.map(([currency], index) => (
						<CurrencyInput
							key={index}
							label={`Amount ${index}`}
							currency={currency}
							value={1234.5}
							onChange={noop}
						/>
					))}
				</>,
			);
			// Intl puts a no-break space between a code and the number
			const texts = () =>
				cases.map((_, index) =>
					field(`Amount ${index}`).value.replace(/\s/g, " "),
				);
			expect(texts()).toEqual(cases.map(([, en]) => en));
			await setLanguage("de");
			expect(texts()).toEqual(cases.map(([, , de]) => de));
		});

		it.each([
			["", "5.00", "1,234.57", "1,234.56"],
			["EURO", "EURO 5.00", "EURO 1,234.57", "EURO 1,234.56"],
		])(
			"[ISSUE-3484-ITEM-12] commits amounts typed while the currency is %j, rounded to two decimals",
			(currency, five, rounded, example) => {
				vi.spyOn(console, "error").mockImplementation(noop);
				const onValue: ValueSpy = vi.fn();
				render(
					<Controlled initial={null} onValue={onValue}>
						{(value, onChange) => (
							<CurrencyInput
								label="Amount"
								currency={currency}
								value={value}
								onChange={onChange}
							/>
						)}
					</Controlled>,
				);
				const text = () => field("Amount").value.replace(/\s/g, " ");
				fireEvent.change(field("Amount"), { target: { value: "5" } });
				fireEvent.blur(field("Amount"));
				expect(text()).toBe(five);
				fireEvent.change(field("Amount"), { target: { value: "1234.567" } });
				fireEvent.blur(field("Amount"));
				expect(text()).toBe(rounded);
				// no number: flagged, with an example in the field's format
				fireEvent.change(field("Amount"), { target: { value: "x" } });
				fireEvent.blur(field("Amount"));
				expect(field("Amount")).toHaveAttribute("aria-invalid", "true");
				expect(
					screen.getByText(`Enter a number, such as ${example}`),
				).toBeInTheDocument();
				fireEvent.change(field("Amount"), { target: { value: "" } });
				fireEvent.blur(field("Amount"));
				expect(reported(onValue)).toEqual([5, 1234.57, null]);
			},
		);

		it.each([
			// language, currency, the text the field shows for the amount, the amount
			["en", "Cg.", "Cg. 5.00", 5],
			["de", "Cg.", "5,00 Cg.", 5],
			["en", "978", "978 1,978.00", 1978],
			["de", "978", "1.978,00 978", 1978],
			["en", "EURO", "-EURO 5.00", -5],
			["de", "EURO", "-5,00 EURO", -5],
			// nothing but the currency left
			["en", "EURO", "EURO ", null],
		])(
			"[ISSUE-3484-ITEM-12] in %s, reads the text it shows for the malformed currency %j back: %j",
			async (lng, currency, shown, amount) => {
				vi.spyOn(console, "error").mockImplementation(noop);
				await setLanguage(lng);
				const onValue: ValueSpy = vi.fn();
				render(
					<Controlled initial={1} onValue={onValue}>
						{(value, onChange) => (
							<CurrencyInput
								label="Amount"
								currency={currency}
								value={value}
								onChange={onChange}
							/>
						)}
					</Controlled>,
				);
				fireEvent.change(field("Amount"), { target: { value: shown } });
				fireEvent.blur(field("Amount"));
				expect(reported(onValue)).toEqual([amount]);
				expect(field("Amount").value.replace(/\s/g, " ")).toBe(
					amount === null ? "" : shown,
				);
			},
		);

		it("[ISSUE-3484-ITEM-3] keeps the sign of a negative amount", () => {
			const onValue: ValueSpy = vi.fn();
			render(
				<Controlled initial={-5} onValue={onValue}>
					{(value, onChange) => (
						<CurrencyInput
							label="Amount"
							currency="EUR"
							value={value}
							onChange={onChange}
						/>
					)}
				</Controlled>,
			);
			expect(field("Amount")).toHaveValue("-€5.00");
			fireEvent.change(field("Amount"), { target: { value: "-€5.50" } });
			fireEvent.blur(field("Amount"));
			// -5.5, or the minus refused visibly: never the flipped amount
			expect(reported(onValue)).not.toContain(5.5);
		});

		it.each(["en", "de", "es", "fr", "it", "nl", "ru", "uz", "de-CH", "it-CH"])(
			"[ISSUE-3484-ITEM-3] reads back a negative amount as %s shows it",
			async (lng) => {
				await setLanguage(lng);
				const onValue: ValueSpy = vi.fn();
				render(
					<Controlled initial={-1} onValue={onValue}>
						{(value, onChange) => (
							<CurrencyInput
								label="Amount"
								currency="EUR"
								value={value}
								onChange={onChange}
							/>
						)}
					</Controlled>,
				);
				const shown = fmt(lng, -1234.56, EUR);
				fireEvent.change(field("Amount"), { target: { value: shown } });
				fireEvent.blur(field("Amount"));
				expect(reported(onValue)).toEqual([-1234.56]);
				expect(field("Amount")).toHaveValue(shown);
			},
		);

		it("[ISSUE-3484-ITEM-3] takes a typed minus, and saves an amount that rounds to zero as 0", () => {
			const onValue: ValueSpy = vi.fn();
			render(
				<Controlled initial={null} onValue={onValue}>
					{(value, onChange) => (
						<CurrencyInput
							label="Amount"
							currency="EUR"
							value={value}
							onChange={onChange}
						/>
					)}
				</Controlled>,
			);
			fireEvent.change(field("Amount"), { target: { value: "-19.99" } });
			fireEvent.blur(field("Amount"));
			expect(reported(onValue)).toEqual([-19.99]);
			expect(field("Amount")).toHaveValue("-€19.99");
			fireEvent.change(field("Amount"), { target: { value: "-0.001" } });
			fireEvent.blur(field("Amount"));
			expect(Object.is(reported(onValue).at(-1), 0)).toBe(true);
			expect(field("Amount")).toHaveValue("€0.00");
		});

		it("[ISSUE-3484-ITEM-24] tells which currency an empty field takes", () => {
			render(
				<CurrencyInput
					label="Price"
					currency="EUR"
					value={null}
					onChange={noop}
				/>,
			);
			const input = field("Price");
			expect(
				`${computeAccessibleName(input)} ${computeAccessibleDescription(input)}`,
			).toMatch(/€|EUR/);
		});

		it("[ISSUE-3484-ITEM-24] shows the currency of an empty field beside the input, where the language puts it", async () => {
			render(
				<CurrencyInput
					label="Price"
					currency="EUR"
					value={null}
					onChange={noop}
				/>,
			);
			expect(field("Price")).toHaveAccessibleDescription("€");
			// en: before the number
			expect(
				screen.getByText("€").compareDocumentPosition(field("Price")) &
					Node.DOCUMENT_POSITION_FOLLOWING,
			).toBeTruthy();
			await setLanguage("de");
			expect(field("Price")).toHaveAccessibleDescription("€");
			// de: after it
			expect(
				screen.getByText("€").compareDocumentPosition(field("Price")) &
					Node.DOCUMENT_POSITION_PRECEDING,
			).toBeTruthy();
		});

		it("[ISSUE-3484-ITEM-24] keeps the currency beside the typed text until the amount is committed, which then names it", () => {
			const onValue: ValueSpy = vi.fn();
			const { rerender } = render(
				<Controlled initial={null} onValue={onValue}>
					{(value, onChange) => (
						<CurrencyInput
							label="Price"
							currency="EUR"
							value={value}
							onChange={onChange}
						/>
					)}
				</Controlled>,
			);
			fireEvent.change(field("Price"), { target: { value: "5" } });
			expect(screen.getByText("€")).toBeInTheDocument();
			expect(field("Price")).toHaveAccessibleDescription("€");
			fireEvent.blur(field("Price"));
			expect(reported(onValue)).toEqual([5]);
			expect(field("Price")).toHaveValue("€5.00");
			expect(screen.queryByText("€")).toBeNull();
			expect(field("Price")).not.toHaveAttribute("aria-describedby");
			// an amount from the parent too, and null brings the currency back
			rerender(
				<CurrencyInput
					label="Price"
					currency="EUR"
					value={7}
					onChange={noop}
				/>,
			);
			expect(screen.queryByText("€")).toBeNull();
			rerender(
				<CurrencyInput
					label="Price"
					currency="EUR"
					value={null}
					onChange={noop}
				/>,
			);
			expect(field("Price")).toHaveAccessibleDescription("€");
		});

		it.each([
			["an object", { "aria-describedby": "form-message" }],
			["a function", () => ({ "aria-describedby": "form-message" })],
		])(
			"[ISSUE-3484-ITEM-24] names the currency after the helper text and before the caller's description, given in slotProps.htmlInput as %s",
			(_, htmlInput) => {
				render(
					<>
						<CurrencyInput
							label="Price"
							currency="JPY"
							value={null}
							onChange={noop}
							helperText="Net of tax"
							slotProps={{ htmlInput }}
						/>
						<span id="form-message">Too high</span>
					</>,
				);
				expect(field("Price")).toHaveAccessibleDescription(
					"Net of tax ¥ Too high",
				);
			},
		);

		it.each([
			["XYZ", "XYZ"],
			["EURO", "EURO"],
		])(
			"[ISSUE-3484-ITEM-24] shows the currency %j of an empty field as %j",
			(currency, shown) => {
				render(
					<CurrencyInput
						label="Price"
						currency={currency}
						value={null}
						onChange={noop}
					/>,
				);
				expect(field("Price")).toHaveAccessibleDescription(shown);
				expect(screen.getByText(shown)).toBeInTheDocument();
			},
		);

		it("[ISSUE-3484-ITEM-24] shows nothing beside an empty field while the currency is missing", () => {
			render(
				<CurrencyInput
					label="Price"
					currency=""
					value={null}
					onChange={noop}
				/>,
			);
			expect(field("Price")).not.toHaveAttribute("aria-describedby");
			expect(document.querySelector(".MuiInputAdornment-root")).toBeNull();
		});

		it("[ISSUE-3484-ITEM-24] puts the currency next to the text, inside the caller's start adornment and before the content of its end adornment", async () => {
			render(
				<CurrencyInput
					label="Price"
					currency="EUR"
					value={null}
					onChange={noop}
					slotProps={{
						input: {
							startAdornment: (
								<InputAdornment position="start">Net</InputAdornment>
							),
						},
					}}
				/>,
			);
			// en: the caller's start adornment, the currency, the input
			expect(
				screen.getByText("Net").compareDocumentPosition(screen.getByText("€")) &
					Node.DOCUMENT_POSITION_FOLLOWING,
			).toBeTruthy();
			expect(field("Price")).toHaveAccessibleDescription("€");
			cleanup();
			await setLanguage("de");
			render(
				<CurrencyInput
					label="Price"
					currency="EUR"
					value={null}
					onChange={noop}
					// a function, as a slot may be given
					slotProps={{
						input: () => ({
							endAdornment: (
								<InputAdornment position="end">
									<IconButton aria-label="Edit">x</IconButton>
								</InputAdornment>
							),
						}),
					}}
				/>,
			);
			// de: the input, the currency, the caller's button, in one adornment
			const edit = screen.getByRole("button", { name: "Edit" });
			expect(
				screen.getByText("€").compareDocumentPosition(edit) &
					Node.DOCUMENT_POSITION_FOLLOWING,
			).toBeTruthy();
			expect(document.querySelectorAll(".MuiInputAdornment-root")).toHaveLength(
				1,
			);
			expect(field("Price")).toHaveAccessibleDescription("€");
		});
	});
	describe("text that does not parse", () => {
		it("[ISSUE-3484-ITEM-20] says in text why the amount is invalid", () => {
			render(
				<CurrencyInput
					label="Amount"
					currency="EUR"
					value={3}
					onChange={noop}
				/>,
			);
			const input = field("Amount");
			fireEvent.change(input, { target: { value: "." } });
			fireEvent.blur(input);
			expect(input).toHaveAttribute("aria-invalid", "true");
			expect(input).toHaveAccessibleDescription(/\S/);
		});

		it("[ISSUE-3484-ITEM-20] drops the parse error when a new value arrives", () => {
			const { rerender } = render(
				<CurrencyInput
					label="Amount"
					currency="EUR"
					value={3}
					onChange={noop}
				/>,
			);
			fireEvent.change(field("Amount"), { target: { value: "." } });
			fireEvent.blur(field("Amount"));
			expect(field("Amount")).toHaveAttribute("aria-invalid", "true");
			// e.g. the form is reset, or the record is reloaded
			rerender(
				<CurrencyInput
					label="Amount"
					currency="EUR"
					value={9}
					onChange={noop}
				/>,
			);
			expect(field("Amount")).toHaveValue("€9.00");
			expect(field("Amount")).toHaveAttribute("aria-invalid", "false");
		});

		it("[ISSUE-3484-ITEM-20] names a number in the field's format, in the CC language", async () => {
			await setLanguage("de");
			render(
				<CurrencyInput
					label="Amount"
					currency="EUR"
					value={3}
					onChange={noop}
				/>,
			);
			fireEvent.change(field("Amount"), { target: { value: "," } });
			fireEvent.blur(field("Amount"));
			expect(field("Amount")).toHaveAccessibleDescription(
				`Gib eine Zahl ein, z. B. ${fmt("de", 1234.56, EUR)}`,
			);
		});

		it("[ISSUE-3484-ITEM-20] shows the message in place of the helper text until a valid edit", () => {
			render(
				<CurrencyInput
					label="Amount"
					currency="EUR"
					value={3}
					onChange={noop}
					helperText="Net amount"
				/>,
			);
			const input = field("Amount");
			expect(input).toHaveAccessibleDescription("Net amount");
			fireEvent.change(input, { target: { value: "." } });
			fireEvent.blur(input);
			expect(input).toHaveAccessibleDescription(
				`Enter a number, such as ${fmt("en", 1234.56, EUR)}`,
			);
			// still invalid while it is edited, until the next blur
			fireEvent.change(input, { target: { value: "5" } });
			expect(input).toHaveAttribute("aria-invalid", "true");
			fireEvent.blur(input);
			expect(input).toHaveAttribute("aria-invalid", "false");
			expect(input).toHaveAccessibleDescription("Net amount");
		});

		it("[ISSUE-3484-ITEM-20] drops the parse error on a currency or language switch", async () => {
			const { rerender } = render(
				<CurrencyInput
					label="Amount"
					currency="EUR"
					value={3}
					onChange={noop}
				/>,
			);
			fireEvent.change(field("Amount"), { target: { value: "." } });
			fireEvent.blur(field("Amount"));
			rerender(
				<CurrencyInput
					label="Amount"
					currency="JPY"
					value={3}
					onChange={noop}
				/>,
			);
			expect(field("Amount")).toHaveValue(fmt("en", 3, JPY));
			expect(field("Amount")).toHaveAttribute("aria-invalid", "false");
			expect(field("Amount")).toHaveAccessibleDescription("");

			fireEvent.change(field("Amount"), { target: { value: "." } });
			fireEvent.blur(field("Amount"));
			expect(field("Amount")).toHaveAttribute("aria-invalid", "true");
			await setLanguage("de");
			expect(field("Amount")).toHaveValue(fmt("de", 3, JPY));
			expect(field("Amount")).toHaveAttribute("aria-invalid", "false");
			expect(field("Amount")).toHaveAccessibleDescription("");
		});

		it.each(MIXED_SEPARATORS)(
			"[ISSUE-3484-ITEM-5] flags %s text %j whose separators don't fit the language's format, and keeps the amount",
			async (lng, text) => {
				await setLanguage(lng);
				const onValue: ValueSpy = vi.fn();
				render(
					<Controlled initial={1234} onValue={onValue}>
						{(value, onChange) => (
							<CurrencyInput
								label="Amount"
								currency="EUR"
								value={value}
								onChange={onChange}
							/>
						)}
					</Controlled>,
				);
				fireEvent.change(field("Amount"), { target: { value: text } });
				fireEvent.blur(field("Amount"));
				expect(reported(onValue)).toEqual([]);
				expect(field("Amount")).toHaveValue(text);
				expect(field("Amount")).toHaveAttribute("aria-invalid", "true");
				expect(field("Amount")).toHaveAccessibleDescription(
					invalidMessage(lng, fmt(lng, 1234.56, EUR)),
				);
			},
		);

		it("[ISSUE-3484-ITEM-21] flags text without a number instead of silently clearing the amount", () => {
			const onValue: ValueSpy = vi.fn();
			render(
				<Controlled initial={3} onValue={onValue}>
					{(value, onChange) => (
						<CurrencyInput
							label="Amount"
							currency="EUR"
							value={value}
							onChange={onChange}
						/>
					)}
				</Controlled>,
			);
			fireEvent.change(field("Amount"), { target: { value: "abc" } });
			fireEvent.blur(field("Amount"));
			expect(field("Amount")).toHaveAttribute("aria-invalid", "true");
		});

		it.each(TEXT_WITHOUT_NUMBER)(
			"[ISSUE-3484-ITEM-21] keeps the amount and says why for %s text %j without a number",
			async (lng, text) => {
				await setLanguage(lng);
				const onValue: ValueSpy = vi.fn();
				render(
					<Controlled initial={3} onValue={onValue}>
						{(value, onChange) => (
							<CurrencyInput
								label="Amount"
								currency="EUR"
								value={value}
								onChange={onChange}
							/>
						)}
					</Controlled>,
				);
				fireEvent.change(field("Amount"), { target: { value: text } });
				fireEvent.blur(field("Amount"));
				expect(reported(onValue)).toEqual([]);
				expect(field("Amount")).toHaveValue(text);
				expect(field("Amount")).toHaveAttribute("aria-invalid", "true");
				expect(field("Amount")).toHaveAccessibleDescription(
					invalidMessage(lng, fmt(lng, 1234.56, EUR)),
				);
			},
		);

		it.each([
			["en", "€"],
			["de", " €"],
			["en", " "],
		])(
			"[ISSUE-3484-ITEM-21] empties the amount when only %s text %j is left",
			async (lng, text) => {
				await setLanguage(lng);
				const onValue: ValueSpy = vi.fn();
				render(
					<Controlled initial={3} onValue={onValue}>
						{(value, onChange) => (
							<CurrencyInput
								label="Amount"
								currency="EUR"
								value={value}
								onChange={onChange}
							/>
						)}
					</Controlled>,
				);
				fireEvent.change(field("Amount"), { target: { value: text } });
				fireEvent.blur(field("Amount"));
				expect(reported(onValue)).toEqual([null]);
				expect(field("Amount")).toHaveValue("");
				expect(field("Amount")).toHaveAttribute("aria-invalid", "false");
			},
		);

		/** types text into a CurrencyInput holding 3, and expects it flagged */
		const expectAmountKept = async (lng: string, text: string) => {
			await setLanguage(lng);
			const onValue: ValueSpy = vi.fn();
			render(
				<Controlled initial={3} onValue={onValue}>
					{(value, onChange) => (
						<CurrencyInput
							label="Amount"
							currency="EUR"
							value={value}
							onChange={onChange}
						/>
					)}
				</Controlled>,
			);
			fireEvent.change(field("Amount"), { target: { value: text } });
			fireEvent.blur(field("Amount"));
			expect(reported(onValue)).toEqual([]);
			expect(field("Amount")).toHaveValue(text);
			expect(field("Amount")).toHaveAttribute("aria-invalid", "true");
			expect(field("Amount")).toHaveAccessibleDescription(
				invalidMessage(lng, fmt(lng, 1234.56, EUR)),
			);
		};

		it.each(TEXT_WITH_FOREIGN_SYMBOL)(
			"[ISSUE-3484-ITEM-36] keeps the amount and says why for %s text %j with a symbol it doesn't show",
			expectAmountKept,
		);

		it.each(TEXT_WITH_LETTERS_BETWEEN_DIGITS)(
			"[ISSUE-3484-ITEM-38] keeps the amount and says why for %s text %j with letters between the digits",
			expectAmountKept,
		);

		it.each(TEXT_WITH_FOREIGN_MARK)(
			"[ISSUE-3484-ITEM-39] keeps the amount and says why for %s text %j with a mark it doesn't show",
			expectAmountKept,
		);

		it.each<[string, string]>([
			...TEXT_WITH_SIGN_BETWEEN_DIGITS,
			["de", "5-3 \u20ac"],
		])(
			"[ISSUE-3484-ITEM-41] keeps the amount and says why for %s text %j with a sign between the digits",
			expectAmountKept,
		);
	});
});

describe("DecimalInputField", () => {
	describe("display", () => {
		it("[ISSUE-3484-ITEM-13] treats an undefined value like null instead of throwing", () => {
			vi.spyOn(console, "error").mockImplementation(noop);
			expect(() =>
				render(
					<DecimalInputField
						label="Hours"
						value={undefined as unknown as null}
					/>,
				),
			).not.toThrow();
		});

		it("[ISSUE-3484-ITEM-13] shows an undefined value as an empty field, and keeps the typed text when it turns into null", () => {
			const onValue: ValueSpy = vi.fn();
			const handleChange: NumberChange = (evt, value) =>
				onValue(value, evt.target.name);
			const { rerender } = render(
				<DecimalInputField
					label="Hours"
					value={undefined as unknown as null}
					onChange={handleChange}
				/>,
			);
			expect(field("Hours")).toHaveValue("");
			fireEvent.focus(field("Hours"));
			fireEvent.change(field("Hours"), { target: { value: "7.5" } });
			rerender(
				<DecimalInputField
					label="Hours"
					value={null}
					onChange={handleChange}
				/>,
			);
			expect(field("Hours")).toHaveValue("7.5");
			fireEvent.blur(field("Hours"));
			expect(reported(onValue)).toEqual([7.5]);
		});

		it("[ISSUE-3484-ITEM-13] has the value in its first render", () => {
			// jsdom flushes the effect that fills the field before anyone looks, so
			// the empty first commit shows only in server markup
			expect(
				renderToStaticMarkup(<DecimalInputField label="Hours" value={5} />),
			).toMatch(/<input[^>]*value="5"/);
		});
	});

	describe("locale and format changes", () => {
		it("[ISSUE-3484-ITEM-1] keeps a whole number the Italian locale shows grouped", async () => {
			await setLanguage("it");
			const onValue: ValueSpy = vi.fn();
			render(
				<Controlled initial={12345} onValue={onValue}>
					{(value, onChange) => (
						<DecimalInputField
							label="Hours"
							value={value}
							onChange={onChange}
						/>
					)}
				</Controlled>,
			);
			expect(field("Hours")).toHaveValue("12.345");
			tabThrough(field("Hours"));
			expect(reported(onValue).filter((value) => value !== 12345)).toEqual([]);
		});

		it("[ISSUE-3484-ITEM-4] re-formats on a language switch and keeps the value on the next blur", async () => {
			const onValue: ValueSpy = vi.fn();
			render(
				<Controlled initial={1234.5} onValue={onValue}>
					{(value, onChange) => (
						<DecimalInputField
							label="Hours"
							value={value}
							onChange={onChange}
						/>
					)}
				</Controlled>,
			);
			expect(field("Hours")).toHaveValue("1,234.5");
			await setLanguage("de");
			expect(field("Hours")).toHaveValue(fmt("de", 1234.5));
			tabThrough(field("Hours"));
			expect(reported(onValue).filter((value) => value !== 1234.5)).toEqual([]);
		});

		it("[ISSUE-3484-ITEM-4] shows a new format at once", () => {
			const { rerender } = render(
				<DecimalInputField
					label="Hours"
					value={7.25}
					onChange={noop}
					format={{ maximumFractionDigits: 0 }}
				/>,
			);
			expect(field("Hours")).toHaveValue("7");
			rerender(
				<DecimalInputField
					label="Hours"
					value={7.25}
					onChange={noop}
					format={{ maximumFractionDigits: 2 }}
				/>,
			);
			expect(field("Hours")).toHaveValue("7.25");
		});

		it("[ISSUE-3484-ITEM-4] shows the value the parent keeps after a commit", () => {
			// an app that clamps the number in onChange (at most 10)
			const Clamped = function Clamped() {
				const [value, setValue] = useState<number | null>(10);
				return (
					<DecimalInputField
						label="Hours"
						value={value}
						onChange={(_evt, next) =>
							setValue(next == null ? null : Math.min(next, 10))
						}
					/>
				);
			};
			render(<Clamped />);
			fireEvent.change(field("Hours"), { target: { value: "15" } });
			fireEvent.blur(field("Hours"));
			expect(field("Hours")).toHaveValue("10");
		});

		it("[ISSUE-3484-ITEM-9] keeps a percentage on a blur", () => {
			const onValue: ValueSpy = vi.fn();
			render(
				<Controlled initial={0.75} onValue={onValue}>
					{(value, onChange) => (
						<DecimalInputField
							label="Rate"
							value={value}
							onChange={onChange}
							format={{ style: "percent" }}
						/>
					)}
				</Controlled>,
			);
			expect(field("Rate")).toHaveValue("75%");
			tabThrough(field("Rate"));
			expect(reported(onValue).filter((value) => value !== 0.75)).toEqual([]);
		});

		/** a percentage field, holding its value as a form does */
		const Rate = (props: { initial: number | null; onValue: ValueSpy }) => (
			<Controlled {...props}>
				{(value, onChange) => (
					<DecimalInputField
						label="Rate"
						value={value}
						onChange={onChange}
						format={PERCENT}
					/>
				)}
			</Controlled>
		);

		it("[ISSUE-3484-ITEM-9] reads an edited percentage back as the fraction it shows", () => {
			const onValue: ValueSpy = vi.fn();
			render(<Rate initial={0.75} onValue={onValue} />);
			fireEvent.change(field("Rate"), { target: { value: "80%" } });
			fireEvent.blur(field("Rate"));
			expect(field("Rate")).toHaveValue("80%");
			// the percent sign may be left out
			fireEvent.change(field("Rate"), { target: { value: "12.5" } });
			fireEvent.blur(field("Rate"));
			expect(field("Rate")).toHaveValue("12.5%");
			expect(reported(onValue)).toEqual([0.8, 0.125]);
		});

		it("[ISSUE-3484-ITEM-9] reads an edited percentage in the CC language", async () => {
			await setLanguage("de");
			const onValue: ValueSpy = vi.fn();
			render(<Rate initial={0.75} onValue={onValue} />);
			expect(field("Rate")).toHaveValue(fmt("de", 0.75, PERCENT));
			fireEvent.change(field("Rate"), { target: { value: "1.234,5 %" } });
			fireEvent.blur(field("Rate"));
			expect(reported(onValue)).toEqual([12.345]);
			expect(field("Rate")).toHaveValue(fmt("de", 12.345, PERCENT));
		});

		it("[ISSUE-3484-ITEM-9] reads a field left with nothing but the percent sign as empty", () => {
			const onValue: ValueSpy = vi.fn();
			render(<Rate initial={0.75} onValue={onValue} />);
			// the digits deleted, the sign left
			fireEvent.change(field("Rate"), { target: { value: "%" } });
			fireEvent.blur(field("Rate"));
			expect(reported(onValue)).toEqual([null]);
			expect(field("Rate")).toHaveValue("");
			expect(field("Rate")).not.toHaveAttribute("aria-invalid", "true");
		});

		it("[ISSUE-3484-ITEM-9] takes no format whose text does not read back as its number", () => {
			type Format = NonNullable<DecimalInputFieldProps["format"]>;
			// "1.2K" and "1.2E3" would be read as 1.2, "($5.00)" as 5
			expectTypeOf<Format>().not.toHaveProperty("notation");
			expectTypeOf<Format>().not.toHaveProperty("compactDisplay");
			expectTypeOf<Format>().not.toHaveProperty("currencySign");
			expectTypeOf<Format>().toHaveProperty("style");
		});

		it("[ISSUE-3484-ITEM-4] shows the value again after a commit of text that parses to it", () => {
			const onValue: ValueSpy = vi.fn();
			render(
				<Controlled initial={1.2} onValue={onValue}>
					{(value, onChange) => (
						<DecimalInputField
							label="Hours"
							value={value}
							onChange={onChange}
						/>
					)}
				</Controlled>,
			);
			fireEvent.change(field("Hours"), { target: { value: "1.20" } });
			fireEvent.blur(field("Hours"));
			expect(reported(onValue)).toEqual([1.2]);
			expect(field("Hours")).toHaveValue("1.2");
		});

		it("[ISSUE-3484-ITEM-4] keeps the typed text over a new format while it is edited, and commits it", () => {
			const onChange = vi.fn<NumberChange>();
			const { rerender } = render(
				<DecimalInputField
					label="Hours"
					value={7.25}
					onChange={onChange}
					format={{ maximumFractionDigits: 0 }}
				/>,
			);
			fireEvent.change(field("Hours"), { target: { value: "8.5" } });
			rerender(
				<DecimalInputField
					label="Hours"
					value={7.25}
					onChange={onChange}
					format={{ maximumFractionDigits: 2 }}
				/>,
			);
			expect(field("Hours")).toHaveValue("8.5");
			fireEvent.blur(field("Hours"));
			expect(onChange.mock.calls.map(([, value]) => value)).toEqual([8.5]);
		});

		it("[ISSUE-3484-ITEM-4] a new value replaces the typed text, and the blur then commits nothing", () => {
			const onChange = vi.fn<NumberChange>();
			const { rerender } = render(
				<DecimalInputField label="Hours" value={1} onChange={onChange} />,
			);
			fireEvent.change(field("Hours"), { target: { value: "45" } });
			// e.g. the form is reset, or the record is reloaded
			rerender(
				<DecimalInputField label="Hours" value={0.12345} onChange={onChange} />,
			);
			expect(field("Hours")).toHaveValue("0.123");
			fireEvent.blur(field("Hours"));
			expect(onChange).not.toHaveBeenCalled();
			// the next edit is committed again
			fireEvent.change(field("Hours"), { target: { value: "2" } });
			fireEvent.blur(field("Hours"));
			expect(onChange.mock.calls.map(([, value]) => value)).toEqual([2]);
		});

		it("[ISSUE-3484-ITEM-4] the touch Clear empties the field, and a blur commits null once", () => {
			env.touch = true;
			const onValue: ValueSpy = vi.fn();
			render(
				<Controlled initial={5} onValue={onValue}>
					{(value, onChange) => (
						<DecimalInputField
							label="Hours"
							value={value}
							onChange={onChange}
						/>
					)}
				</Controlled>,
			);
			fireEvent.focus(field("Hours"));
			fireEvent.click(screen.getByRole("button", { name: "Clear" }));
			expect(field("Hours")).toHaveValue("");
			fireEvent.blur(field("Hours"));
			expect(reported(onValue)).toEqual([null]);
			expect(field("Hours")).toHaveValue("");
		});

		it("[ISSUE-3484-ITEM-4] renders a NaN value again without looping", () => {
			const { rerender } = render(
				<DecimalInputField label="Hours" value={NaN} onChange={noop} />,
			);
			rerender(<DecimalInputField label="Hours" value={NaN} onChange={noop} />);
			expect(field("Hours")).toBeInTheDocument();
		});
	});
	describe("commit", () => {
		it("[ISSUE-3484-ITEM-2] keeps the value on a blur without an edit instead of rounding it to the shown digits", () => {
			const onValue: ValueSpy = vi.fn();
			render(
				<Controlled initial={0.12345} onValue={onValue}>
					{(value, onChange) => (
						<DecimalInputField
							label="Hours"
							value={value}
							onChange={onChange}
						/>
					)}
				</Controlled>,
			);
			expect(field("Hours")).toHaveValue("0.123");
			tabThrough(field("Hours"));
			expect(reported(onValue).filter((value) => value !== 0.12345)).toEqual(
				[],
			);
		});

		it("[ISSUE-3484-ITEM-6] calls onBlur", () => {
			const onBlur = vi.fn();
			render(
				<DecimalInputField
					label="Hours"
					value={1}
					onChange={noop}
					onBlur={onBlur}
				/>,
			);
			tabThrough(field("Hours"));
			expect(onBlur).toHaveBeenCalledTimes(1);
		});

		it("[ISSUE-3484-ITEM-2] keeps the value on a blur without an edit with a format, and while read-only", () => {
			const onRounded: ValueSpy = vi.fn();
			const onReadOnly: ValueSpy = vi.fn();
			render(
				<>
					<Controlled initial={7.5} onValue={onRounded}>
						{(value, onChange) => (
							<DecimalInputField
								label="Rounded"
								format={{ maximumFractionDigits: 0 }}
								value={value}
								onChange={onChange}
							/>
						)}
					</Controlled>
					<Controlled initial={0.12345} onValue={onReadOnly}>
						{(value, onChange) => (
							<DecimalInputField
								label="Read-only"
								value={value}
								onChange={onChange}
								slotProps={{ input: { readOnly: true } }}
							/>
						)}
					</Controlled>
				</>,
			);
			expect(field("Rounded")).toHaveValue("8");
			tabThrough(field("Rounded"));
			expect(reported(onRounded).filter((value) => value !== 7.5)).toEqual([]);
			tabThrough(field("Read-only"));
			expect(reported(onReadOnly).filter((value) => value !== 0.12345)).toEqual(
				[],
			);
		});

		it("[ISSUE-3484-ITEM-2] commits an edit once, on the blur after it", () => {
			const onValue: ValueSpy = vi.fn();
			render(
				<Controlled initial={0.12345} onValue={onValue}>
					{(value, onChange) => (
						<DecimalInputField
							label="Hours"
							value={value}
							onChange={onChange}
						/>
					)}
				</Controlled>,
			);
			const input = field("Hours");
			fireEvent.focus(input);
			fireEvent.change(input, { target: { value: "7.5" } });
			expect(reported(onValue)).toEqual([]);
			fireEvent.blur(input);
			expect(reported(onValue)).toEqual([7.5]);
			tabThrough(input);
			expect(reported(onValue)).toEqual([7.5]);
			expect(input).toHaveValue("7.5");
		});

		it("[ISSUE-3484-ITEM-6] calls onBlur on every blur, before onChange after an edit", () => {
			const onBlur = vi.fn();
			const onChange = vi.fn();
			render(
				<DecimalInputField
					label="Hours"
					value={1}
					onChange={onChange}
					onBlur={onBlur}
				/>,
			);
			const input = field("Hours");
			fireEvent.focus(input);
			fireEvent.change(input, { target: { value: "2" } });
			fireEvent.blur(input);
			tabThrough(input);
			expect(onBlur).toHaveBeenCalledTimes(2);
			expect(onChange).toHaveBeenCalledTimes(1);
			expect(onBlur.mock.invocationCallOrder[0]).toBeLessThan(
				onChange.mock.invocationCallOrder[0],
			);
		});

		it("[ISSUE-3484-ITEM-3] keeps the sign of a stored negative number on a blur", () => {
			const onValue: ValueSpy = vi.fn();
			render(
				<Controlled initial={-5} onValue={onValue}>
					{(value, onChange) => (
						<DecimalInputField
							label="Hours"
							value={value}
							onChange={onChange}
						/>
					)}
				</Controlled>,
			);
			expect(field("Hours")).toHaveValue("-5");
			tabThrough(field("Hours"));
			expect(reported(onValue).filter((value) => value !== -5)).toEqual([]);
		});

		it("[ISSUE-3484-ITEM-5] reads a fraction typed with the other region's separator after group separators", async () => {
			await setLanguage("de");
			const onValue: ValueSpy = vi.fn();
			render(
				<Controlled initial={1234} onValue={onValue}>
					{(value, onChange) => (
						<DecimalInputField
							label="Hours"
							value={value}
							onChange={onChange}
						/>
					)}
				</Controlled>,
			);
			expect(field("Hours")).toHaveValue("1.234");
			// a keypad that only offers "." appends ".5"
			fireEvent.change(field("Hours"), { target: { value: "1.234.5" } });
			fireEvent.blur(field("Hours"));
			// 1234.5, or nothing while the text is flagged
			expect(reported(onValue).filter((value) => value !== 1234.5)).toEqual([]);
		});

		it.each([
			["en", "-3.5", -3.5],
			["en", "-5", -5],
			["en", "-.5", -0.5],
			["en", "-0", 0],
			["de", "-1.234,5", -1234.5],
			["de", "-7.5", -7.5],
		])(
			"[ISSUE-3484-ITEM-3] commits %s text %j as %j",
			async (lng, text, expected) => {
				await setLanguage(lng);
				const onValue: ValueSpy = vi.fn();
				render(
					<Controlled initial={1} onValue={onValue}>
						{(value, onChange) => (
							<DecimalInputField
								label="Hours"
								value={value}
								onChange={onChange}
							/>
						)}
					</Controlled>,
				);
				fireEvent.change(field("Hours"), { target: { value: text } });
				fireEvent.blur(field("Hours"));
				expect(reported(onValue)).toHaveLength(1);
				expect(Object.is(reported(onValue)[0], expected)).toBe(true);
			},
		);

		it("[ISSUE-3484-ITEM-17] still shows its value, and keeps it on a blur, when given type=number", () => {
			const onValue: ValueSpy = vi.fn();
			render(
				<Controlled initial={1234.5} onValue={onValue}>
					{(value, onChange) => (
						<DecimalInputField
							label="Hours"
							// @ts-expect-error -- the props type leaves type out; a spread or untyped props can still pass it
							type="number"
							value={value}
							onChange={onChange}
						/>
					)}
				</Controlled>,
			);
			const input = screen.getByLabelText("Hours");
			expect(input).not.toHaveValue(null);
			tabThrough(input);
			expect(reported(onValue).filter((value) => value !== 1234.5)).toEqual([]);
		});

		it.each(["en", "ru"])(
			"[ISSUE-3484-ITEM-36] reads back the name of its format's unit in %s in each of its forms",
			async (lng) => {
				await setLanguage(lng);
				const HOURS: Intl.NumberFormatOptions = {
					style: "unit",
					unit: "hour",
					unitDisplay: "long",
				};
				const onValue: ValueSpy = vi.fn();
				render(
					<Controlled initial={1} onValue={onValue}>
						{(value, onChange) => (
							<DecimalInputField
								label="Hours"
								format={HOURS}
								value={value}
								onChange={onChange}
							/>
						)}
					</Controlled>,
				);
				// "1 hour": the form of 1, also after another number
				const one = fmt(lng, 1, HOURS);
				expect(field("Hours")).toHaveValue(one);
				fireEvent.change(field("Hours"), {
					target: { value: one.replace("1", "2") },
				});
				fireEvent.blur(field("Hours"));
				// "5 hours", "5 часов"
				fireEvent.change(field("Hours"), {
					target: { value: fmt(lng, 5, HOURS) },
				});
				fireEvent.blur(field("Hours"));
				expect(reported(onValue)).toEqual([2, 5]);
				expect(field("Hours")).toHaveAttribute("aria-invalid", "false");
			},
		);
	});
	describe("text that does not parse", () => {
		it("[ISSUE-3484-ITEM-7] neither reports NaN nor shows it for a lone separator", () => {
			const onValue: ValueSpy = vi.fn();
			render(
				<Controlled initial={null} onValue={onValue}>
					{(value, onChange) => (
						<DecimalInputField
							label="Hours"
							value={value}
							onChange={onChange}
						/>
					)}
				</Controlled>,
			);
			fireEvent.change(field("Hours"), { target: { value: "." } });
			fireEvent.blur(field("Hours"));
			expect(reported(onValue).filter((value) => Number.isNaN(value))).toEqual(
				[],
			);
			expect(field("Hours")).not.toHaveValue("NaN");
		});

		it.each([
			["en", "."],
			["en", ","],
			["de", ","],
			["de", "."],
		])(
			"[ISSUE-3484-ITEM-7] flags a lone separator in %s (%j), and reports nothing",
			async (lng, text) => {
				await setLanguage(lng);
				const onValue: ValueSpy = vi.fn();
				render(
					<Controlled initial={3} onValue={onValue}>
						{(value, onChange) => (
							<DecimalInputField
								label="Hours"
								value={value}
								onChange={onChange}
							/>
						)}
					</Controlled>,
				);
				fireEvent.change(field("Hours"), { target: { value: text } });
				fireEvent.blur(field("Hours"));
				expect(reported(onValue)).toEqual([]);
				expect(field("Hours")).toHaveValue(text);
				expect(field("Hours")).toHaveAttribute("aria-invalid", "true");
			},
		);

		it("[ISSUE-3484-ITEM-7] says in text why the number is invalid", () => {
			render(<DecimalInputField label="Hours" value={3} onChange={noop} />);
			const input = field("Hours");
			fireEvent.change(input, { target: { value: "." } });
			fireEvent.blur(input);
			expect(input).toHaveAccessibleDescription(
				`Enter a number, such as ${fmt("en", 1234.56)}`,
			);
		});

		it("[ISSUE-3484-ITEM-7] names a number in the field's format, in the CC language", async () => {
			await setLanguage("de");
			render(
				<DecimalInputField
					label="Hours"
					value={3}
					onChange={noop}
					format={{ useGrouping: false }}
				/>,
			);
			fireEvent.change(field("Hours"), { target: { value: "," } });
			fireEvent.blur(field("Hours"));
			expect(field("Hours")).toHaveAccessibleDescription(
				"Gib eine Zahl ein, z. B. 1234,56",
			);
		});

		it("[ISSUE-3484-ITEM-7] keeps the value and shows the message in place of the helper text until a valid edit", () => {
			const onValue: ValueSpy = vi.fn();
			render(
				<Controlled initial={3} onValue={onValue}>
					{(value, onChange) => (
						<DecimalInputField
							label="Hours"
							value={value}
							onChange={onChange}
							helperText="Working hours"
						/>
					)}
				</Controlled>,
			);
			const input = field("Hours");
			expect(input).toHaveAccessibleDescription("Working hours");
			fireEvent.change(input, { target: { value: "." } });
			fireEvent.blur(input);
			// a Tab through the field keeps the text and its error
			tabThrough(input);
			expect(reported(onValue)).toEqual([]);
			expect(input).toHaveValue(".");
			expect(input).toHaveAttribute("aria-invalid", "true");
			// still invalid while it is edited, until the next blur, also when the
			// edit commits the value the field already holds
			fireEvent.change(input, { target: { value: "3" } });
			expect(input).toHaveAttribute("aria-invalid", "true");
			fireEvent.blur(input);
			expect(reported(onValue)).toEqual([3]);
			expect(input).toHaveValue("3");
			expect(input).toHaveAttribute("aria-invalid", "false");
			expect(input).toHaveAccessibleDescription("Working hours");
		});

		it("[ISSUE-3484-ITEM-7] commits an emptied field as null after the error", () => {
			const onValue: ValueSpy = vi.fn();
			render(
				<Controlled initial={3} onValue={onValue}>
					{(value, onChange) => (
						<DecimalInputField
							label="Hours"
							value={value}
							onChange={onChange}
						/>
					)}
				</Controlled>,
			);
			fireEvent.change(field("Hours"), { target: { value: "." } });
			fireEvent.blur(field("Hours"));
			fireEvent.change(field("Hours"), { target: { value: "" } });
			fireEvent.blur(field("Hours"));
			expect(reported(onValue)).toEqual([null]);
			expect(field("Hours")).toHaveValue("");
			expect(field("Hours")).toHaveAttribute("aria-invalid", "false");
		});

		it("[ISSUE-3484-ITEM-7] drops the parse error when a new value arrives", () => {
			const { rerender } = render(
				<DecimalInputField label="Hours" value={3} onChange={noop} />,
			);
			fireEvent.change(field("Hours"), { target: { value: "." } });
			fireEvent.blur(field("Hours"));
			expect(field("Hours")).toHaveAttribute("aria-invalid", "true");
			// e.g. the form is reset, or the record is reloaded
			rerender(<DecimalInputField label="Hours" value={9} onChange={noop} />);
			expect(field("Hours")).toHaveValue("9");
			expect(field("Hours")).toHaveAttribute("aria-invalid", "false");
			expect(field("Hours")).toHaveAccessibleDescription("");
		});

		it.each(MIXED_SEPARATORS)(
			"[ISSUE-3484-ITEM-5] flags %s text %j whose separators don't fit the language's format, and keeps the value",
			async (lng, text) => {
				await setLanguage(lng);
				const onValue: ValueSpy = vi.fn();
				render(
					<Controlled initial={1234} onValue={onValue}>
						{(value, onChange) => (
							<DecimalInputField
								label="Hours"
								value={value}
								onChange={onChange}
							/>
						)}
					</Controlled>,
				);
				fireEvent.change(field("Hours"), { target: { value: text } });
				fireEvent.blur(field("Hours"));
				expect(reported(onValue)).toEqual([]);
				expect(field("Hours")).toHaveValue(text);
				expect(field("Hours")).toHaveAttribute("aria-invalid", "true");
				expect(field("Hours")).toHaveAccessibleDescription(
					invalidMessage(lng, fmt(lng, 1234.56)),
				);
			},
		);

		it("[ISSUE-3484-ITEM-21] flags text without a number instead of keeping it over an empty value", () => {
			const onValue: ValueSpy = vi.fn();
			render(
				<Controlled initial={null} onValue={onValue}>
					{(value, onChange) => (
						<DecimalInputField
							label="Hours"
							value={value}
							onChange={onChange}
						/>
					)}
				</Controlled>,
			);
			fireEvent.change(field("Hours"), { target: { value: "abc" } });
			fireEvent.blur(field("Hours"));
			expect(field("Hours")).toHaveAttribute("aria-invalid", "true");
		});

		it.each(TEXT_WITHOUT_NUMBER)(
			"[ISSUE-3484-ITEM-21] keeps the value and says why for %s text %j without a number",
			async (lng, text) => {
				await setLanguage(lng);
				const onValue: ValueSpy = vi.fn();
				render(
					<Controlled initial={3} onValue={onValue}>
						{(value, onChange) => (
							<DecimalInputField
								label="Hours"
								value={value}
								onChange={onChange}
							/>
						)}
					</Controlled>,
				);
				fireEvent.change(field("Hours"), { target: { value: text } });
				fireEvent.blur(field("Hours"));
				expect(reported(onValue)).toEqual([]);
				expect(field("Hours")).toHaveValue(text);
				expect(field("Hours")).toHaveAttribute("aria-invalid", "true");
				expect(field("Hours")).toHaveAccessibleDescription(
					invalidMessage(lng, fmt(lng, 1234.56)),
				);
			},
		);

		/** types text into a DecimalInputField holding 3, and expects it flagged */
		const expectValueKept = async (lng: string, text: string) => {
			await setLanguage(lng);
			const onValue: ValueSpy = vi.fn();
			render(
				<Controlled initial={3} onValue={onValue}>
					{(value, onChange) => (
						<DecimalInputField
							label="Hours"
							value={value}
							onChange={onChange}
						/>
					)}
				</Controlled>,
			);
			fireEvent.change(field("Hours"), { target: { value: text } });
			fireEvent.blur(field("Hours"));
			expect(reported(onValue)).toEqual([]);
			expect(field("Hours")).toHaveValue(text);
			expect(field("Hours")).toHaveAttribute("aria-invalid", "true");
			expect(field("Hours")).toHaveAccessibleDescription(
				invalidMessage(lng, fmt(lng, 1234.56)),
			);
		};

		it.each(TEXT_WITH_FOREIGN_SYMBOL)(
			"[ISSUE-3484-ITEM-36] keeps the value and says why for %s text %j with a symbol its format doesn't write",
			expectValueKept,
		);

		it.each(TEXT_WITH_LETTERS_BETWEEN_DIGITS)(
			"[ISSUE-3484-ITEM-38] keeps the value and says why for %s text %j with letters between the digits",
			expectValueKept,
		);

		it.each(TEXT_WITH_FOREIGN_MARK)(
			"[ISSUE-3484-ITEM-39] keeps the value and says why for %s text %j with a mark its format doesn't write",
			expectValueKept,
		);

		it.each(TEXT_WITH_SIGN_BETWEEN_DIGITS)(
			"[ISSUE-3484-ITEM-41] keeps the value and says why for %s text %j with a sign between the digits",
			expectValueKept,
		);

		it.each([
			["en", "5-", 5],
			["en", "12.5 +", 12.5],
			["de", "-7,5-", -7.5],
		])(
			"[ISSUE-3484-ITEM-41] commits %s text %j with a sign after the last digit as %j",
			async (lng, text, expected) => {
				await setLanguage(lng);
				const onValue: ValueSpy = vi.fn();
				render(
					<Controlled initial={3} onValue={onValue}>
						{(value, onChange) => (
							<DecimalInputField
								label="Hours"
								value={value}
								onChange={onChange}
							/>
						)}
					</Controlled>,
				);
				fireEvent.change(field("Hours"), { target: { value: text } });
				fireEvent.blur(field("Hours"));
				expect(reported(onValue)).toEqual([expected]);
				expect(field("Hours")).toHaveAttribute("aria-invalid", "false");
			},
		);
	});
});

type CommonProps = Omit<
	React.ComponentProps<typeof DecimalInputField>,
	"format"
>;
const INPUTS: [
	string,
	(props: CommonProps) => React.ReactElement,
	"decimal" | "numeric",
][] = [
	[
		"CurrencyInput",
		(props) => <CurrencyInput currency="EUR" {...props} />,
		"decimal",
	],
	["DecimalInputField", (props) => <DecimalInputField {...props} />, "decimal"],
	["IntegerInputField", (props) => <IntegerInputField {...props} />, "numeric"],
];

describe("all three number inputs", () => {
	describe.each(INPUTS)("%s", (_name, make, inputMode) => {
		it("is a text box named by its label, with required, helper text and error on the input", () => {
			render(
				make({
					label: "Qty",
					value: 5,
					required: true,
					helperText: "Per month",
					error: true,
					onChange: noop,
				}),
			);
			const input = field("Qty");
			expect(input).toHaveAttribute("type", "text");
			expect(input).toHaveAttribute("inputmode", inputMode);
			expect(input).toBeRequired();
			expect(input).toHaveAccessibleDescription("Per month");
			expect(input).toHaveAttribute("aria-invalid", "true");
		});

		it("keeps the caller's htmlInput attributes next to its inputmode, so aria-labelledby names a field without a label", () => {
			render(
				<>
					<span id="qty-column">Quantity</span>
					{make({
						value: 2,
						onChange: noop,
						slotProps: {
							htmlInput: { "aria-labelledby": "qty-column", "data-row": "1" },
						},
					})}
				</>,
			);
			const input = field("Quantity");
			expect(input).toHaveAttribute("data-row", "1");
			expect(input).toHaveAttribute("inputmode", inputMode);
		});

		it("is disabled with the field, and has no Clear button then", () => {
			env.touch = true;
			render(make({ label: "Qty", value: 5, disabled: true, onChange: noop }));
			expect(field("Qty")).toBeDisabled();
			expect(screen.queryByRole("button", { name: "Clear" })).toBeNull();
		});

		it("[ISSUE-3484-ITEM-15] passes a function-form slotProps.htmlInput on to the input", () => {
			render(
				make({
					label: "Qty",
					value: 2,
					onChange: noop,
					slotProps: { htmlInput: () => ({ "data-row": "1" }) },
				}),
			);
			expect(field("Qty")).toHaveAttribute("data-row", "1");
		});

		it("[ISSUE-3484-ITEM-15] calls a function-form slotProps.htmlInput with the field's state, and sets the ref it returns next to its inputmode", () => {
			const ref = React.createRef<HTMLInputElement>();
			const htmlInput = vi.fn(() => ({ ref }));
			render(
				make({
					label: "Qty",
					value: 2,
					disabled: true,
					onChange: noop,
					slotProps: { htmlInput },
				}),
			);
			const input = field("Qty");
			expect(ref.current).toBe(input);
			expect(input).toHaveAttribute("inputmode", inputMode);
			expect(htmlInput).toHaveBeenCalledWith(
				expect.objectContaining({ disabled: true }),
			);
		});

		it("[ISSUE-3484-ITEM-16] gives a ref the field's root, as MUI's TextField does, and inputRef the input", () => {
			const ref = React.createRef<HTMLDivElement>();
			const inputRef = React.createRef<HTMLInputElement>();
			const { container } = render(
				make({ label: "Qty", value: 2, onChange: noop, ref, inputRef }),
			);
			const root = container.firstElementChild;
			expect(root).toHaveClass("MuiFormControl-root");
			expect(ref.current).toBe(root);
			expect(inputRef.current).toBe(field("Qty"));
		});

		// props a spread of TextFieldProps or untyped props can still pass
		it.each<[string, object]>([
			["type=number", { type: "number" }],
			[
				"slotProps.htmlInput.type=number",
				{ slotProps: { htmlInput: { type: "number" } } },
			],
			["multiline", { multiline: true }],
			["select", { select: true }],
		])(
			"[ISSUE-3484-ITEM-17] stays a single-line text box that shows its value when given %s",
			(_prop, notForNumbers) => {
				render(
					<>
						{make({ label: "Plain", value: 1234, onChange: noop })}
						{make({
							label: "Qty",
							value: 1234,
							onChange: noop,
							...notForNumbers,
						})}
					</>,
				);
				const input = screen.getByLabelText("Qty");
				expect(input.tagName).toBe("INPUT");
				expect(input).toHaveAttribute("type", "text");
				expect(input).toHaveValue(field("Plain").value);
			},
		);
	});

	describe("one commit model", () => {
		describe.each(INPUTS)("%s", (_name, make) => {
			/** a field holding 1, whose value is kept in state as a form does */
			const renderQty = (onValue: ValueSpy) =>
				render(
					<Controlled initial={1} onValue={onValue}>
						{(value, onChange) =>
							make({ label: "Qty", name: "qty", value, onChange })
						}
					</Controlled>,
				);

			it("[ISSUE-3484-ITEM-25] reports nothing while the user types, and the typed number once when the user leaves the field", async () => {
				const user = userEvent.setup();
				const onValue: ValueSpy = vi.fn();
				renderQty(onValue);
				await user.clear(field("Qty"));
				await user.type(field("Qty"), "75");
				expect(reported(onValue)).toEqual([]);
				await user.tab();
				expect(reported(onValue)).toEqual([75]);
				// leaving it again without an edit reports nothing
				await user.click(field("Qty"));
				await user.tab();
				expect(reported(onValue)).toEqual([75]);
			});

			it("[ISSUE-3484-ITEM-25] reports the typed number once on Enter, and nothing on the blur after it", async () => {
				const user = userEvent.setup();
				const onValue: ValueSpy = vi.fn();
				renderQty(onValue);
				await user.clear(field("Qty"));
				await user.type(field("Qty"), "75");
				expect(reported(onValue)).toEqual([]);
				await user.keyboard("{Enter}");
				expect(reported(onValue)).toEqual([75]);
				await user.tab();
				expect(reported(onValue)).toEqual([75]);
			});

			it("[ISSUE-3484-ITEM-25] passes the last change event of the edit, whose target is the input, on a blur and on Enter", () => {
				const onChange = vi.fn<NumberChange>();
				render(make({ label: "Qty", name: "qty", value: 1, onChange }));
				const input = field("Qty");
				fireEvent.focus(input);
				fireEvent.change(input, { target: { value: "75" } });
				fireEvent.blur(input);
				fireEvent.focus(input);
				fireEvent.change(input, { target: { value: "8" } });
				fireEvent.keyDown(input, { key: "Enter" });
				const lastChange: unknown = expect.objectContaining({
					type: "change",
					target: input,
				});
				expect(onChange.mock.calls).toEqual([
					[lastChange, 75],
					[lastChange, 8],
				]);
			});

			it("[ISSUE-3484-ITEM-25] the touch Clear empties the field as an edit, which the blur after it reports as null once", () => {
				env.touch = true;
				const onValue: ValueSpy = vi.fn();
				renderQty(onValue);
				fireEvent.focus(field("Qty"));
				fireEvent.click(screen.getByRole("button", { name: "Clear" }));
				expect(field("Qty")).toHaveValue("");
				expect(reported(onValue)).toEqual([]);
				fireEvent.blur(field("Qty"));
				expect(reported(onValue)).toEqual([null]);
				expect(field("Qty")).toHaveValue("");
			});

			it("[ISSUE-3484-ITEM-25] is read-only without onChange: typing changes nothing, and there is no Clear button", async () => {
				env.touch = true;
				const user = userEvent.setup();
				render(make({ label: "Qty", value: 5 }));
				const input = field("Qty");
				const shown = input.value;
				expect(input).toHaveAttribute("readonly");
				expect(screen.queryByRole("button", { name: "Clear" })).toBeNull();
				await user.type(input, "7");
				expect(input).toHaveValue(shown);
				// a change that reaches the input anyway
				fireEvent.change(input, { target: { value: "8" } });
				fireEvent.blur(input);
				expect(input).toHaveValue(shown);
			});

			it("[ISSUE-3484-ITEM-25] shows the value again and turns read-only when onChange is removed during an edit", () => {
				const onChange = vi.fn<NumberChange>();
				const { rerender } = render(make({ label: "Qty", value: 5, onChange }));
				const input = field("Qty");
				const shown = input.value;
				fireEvent.focus(input);
				fireEvent.change(input, { target: { value: "75" } });
				rerender(make({ label: "Qty", value: 5 }));
				expect(input).toHaveValue(shown);
				expect(input).toHaveAttribute("readonly");
				// the typed text does not come back with onChange
				rerender(make({ label: "Qty", value: 5, onChange }));
				expect(input).toHaveValue(shown);
				expect(input).not.toHaveAttribute("readonly");
				fireEvent.blur(input);
				expect(onChange).not.toHaveBeenCalled();
			});

			it.each<[string, (input: HTMLInputElement, unmount: () => void) => void]>(
				[
					["a blur", (input) => fireEvent.blur(input)],
					["Enter", (input) => fireEvent.keyDown(input, { key: "Enter" })],
					["an unmount", (_input, unmount) => unmount()],
				],
			)(
				"[ISSUE-3484-ITEM-26] shows a new value that arrives while the user types in place of the typed text, and reports nothing on %s",
				(_end, end) => {
					const onChange = vi.fn<NumberChange>();
					const view = (value: number) => (
						<>
							{make({ label: "Nine", value: 9, onChange: noop })}
							{make({ label: "Qty", name: "qty", value, onChange })}
						</>
					);
					const { rerender, unmount } = render(view(3));
					const input = field("Qty");
					act(() => input.focus());
					fireEvent.change(input, { target: { value: "45" } });
					expect(input).toHaveValue("45");
					// e.g. a background refetch, or an app that sets the field
					rerender(view(9));
					expect(input).toHaveValue(field("Nine").value);
					end(input, unmount);
					expect(onChange).not.toHaveBeenCalled();
				},
			);

			it("[ISSUE-3484-ITEM-26] reports the next edit after a new value replaced the typed text", () => {
				const onChange = vi.fn<NumberChange>();
				const { rerender } = render(make({ label: "Qty", value: 3, onChange }));
				const input = field("Qty");
				fireEvent.focus(input);
				fireEvent.change(input, { target: { value: "45" } });
				rerender(make({ label: "Qty", value: 9, onChange }));
				fireEvent.change(input, { target: { value: "2" } });
				fireEvent.blur(input);
				expect(onChange.mock.calls.map(([, value]) => value)).toEqual([2]);
			});
		});

		describe("IntegerInputField when it unmounts during an edit", () => {
			const host = (shown: boolean, onValue: ValueSpy, onBlur: () => void) => (
				<Controlled initial={1} onValue={onValue}>
					{(value, onChange) =>
						shown ? (
							<IntegerInputField
								label="Qty"
								name="qty"
								value={value}
								onChange={onChange}
								onBlur={onBlur}
							/>
						) : null
					}
				</Controlled>
			);

			it("[ISSUE-3484-ITEM-25] commits the edit once, without a blur, and the parent keeps it", () => {
				const onValue: ValueSpy = vi.fn();
				const onBlur = vi.fn();
				const { rerender } = render(host(true, onValue, onBlur));
				const input = field("Qty");
				act(() => input.focus());
				fireEvent.change(input, { target: { value: "75" } });
				expect(reported(onValue)).toEqual([]);
				rerender(host(false, onValue, onBlur));
				// the event's target is the input, as the model renderers read its name
				expect(onValue.mock.calls).toEqual([[75, "qty"]]);
				expect(onBlur).not.toHaveBeenCalled();
				rerender(host(true, onValue, onBlur));
				expect(field("Qty")).toHaveValue("75");
			});

			it("[ISSUE-3484-ITEM-25] commits with the onChange of its last render, also in StrictMode", () => {
				const first = vi.fn();
				const last = vi.fn();
				// StrictMode unmounts and mounts the field once more at mount, without an edit
				const { rerender, unmount } = render(
					<React.StrictMode>
						<IntegerInputField label="Qty" value={1} onChange={first} />
					</React.StrictMode>,
				);
				const input = field("Qty");
				fireEvent.change(input, { target: { value: "75" } });
				rerender(
					<React.StrictMode>
						<IntegerInputField label="Qty" value={1} onChange={last} />
					</React.StrictMode>,
				);
				unmount();
				expect(first).not.toHaveBeenCalled();
				expect(last).toHaveBeenCalledTimes(1);
				expect(last).toHaveBeenCalledWith(
					expect.objectContaining({ target: input }),
					75,
				);
			});

			it("[ISSUE-3484-ITEM-25] commits nothing without an edit, after a committed edit, or with a number out of range", () => {
				const onChange = vi.fn<NumberChange>();
				render(
					<IntegerInputField label="Qty" value={1} onChange={onChange} />,
				).unmount();
				// after the blur committed the edit
				const committed = render(
					<IntegerInputField label="Qty" value={1} onChange={onChange} />,
				);
				fireEvent.change(field("Qty"), { target: { value: "75" } });
				fireEvent.blur(field("Qty"));
				committed.unmount();
				// a number out of range: the parent keeps the previous value, as on a blur
				const outOfRange = render(
					<IntegerInputField label="Qty" value={1} onChange={onChange} />,
				);
				fireEvent.change(field("Qty"), {
					target: { value: "12345678901234567" },
				});
				outOfRange.unmount();
				expect(onChange.mock.calls.map(([, value]) => value)).toEqual([75]);
			});
		});
	});

	it("[ISSUE-3484-ITEM-16] forward refs on React 18 too: the inputs are memo(forwardRef(...))", () => {
		// React 18 passes no ref to a plain function component;
		// the tests run React 19, where ref is a prop
		type MemoShape = { type: { $$typeof?: symbol } };
		const inputs = { CurrencyInput, DecimalInputField, IntegerInputField };
		const dropRefOnReact18 = Object.entries(inputs)
			.filter(
				([, component]) =>
					(component as unknown as MemoShape).type.$$typeof !==
					Symbol.for("react.forward_ref"),
			)
			.map(([name]) => name);
		expect(dropRefOnReact18).toEqual([]);
	});

	it("[ISSUE-3484-ITEM-17] take no type, multiline or select, nor do their model renderers", () => {
		// the formatted text ("1,234.5", "€19.99") is no value of a number input
		type NotForNumbers<Props> = Props extends unknown
			? Extract<keyof Props, "type" | "multiline" | "select">
			: never;
		type Inputs = [
			React.ComponentProps<typeof CurrencyInput>,
			React.ComponentProps<typeof DecimalInputField>,
			React.ComponentProps<typeof IntegerInputField>,
			ModelDataTypeDecimalCurrencyRendererCCParams,
			ModelDataTypeDecimalRendererCCParams,
			ModelDataTypeIntegerRendererCCParams,
		];
		expectTypeOf<NotForNumbers<Inputs[number]>>().toEqualTypeOf<never>();
	});

	describe("Enter in a form", () => {
		/** a form with a submit button that records the value it submits */
		const SubmitHost = function SubmitHost(props: {
			make: (props: CommonProps) => React.ReactElement;
			onSubmit: (value: number | null) => void;
		}) {
			const { make, onSubmit } = props;
			const [value, setValue] = useState<number | null>(1);
			return (
				<form
					onSubmit={(evt) => {
						evt.preventDefault();
						onSubmit(value);
					}}
				>
					{make({
						label: "Qty",
						value,
						onChange: (_evt, next) => setValue(next),
					})}
					<button type="submit">Save</button>
				</form>
			);
		};

		it("IntegerInputField submits the typed number", async () => {
			const user = userEvent.setup();
			const onSubmit = vi.fn();
			render(<SubmitHost make={INPUTS[2][1]} onSubmit={onSubmit} />);
			await user.clear(field("Qty"));
			await user.type(field("Qty"), "75{Enter}");
			expect(onSubmit).toHaveBeenCalledWith(75);
		});

		it.each(INPUTS.slice(0, 2))(
			"[ISSUE-3484-ITEM-19] %s submits the typed number",
			async (_name, make) => {
				const user = userEvent.setup();
				const onSubmit = vi.fn();
				render(<SubmitHost make={make} onSubmit={onSubmit} />);
				await user.clear(field("Qty"));
				await user.type(field("Qty"), "7.5{Enter}");
				expect(onSubmit).toHaveBeenCalledWith(7.5);
			},
		);

		const COMMITTED: [
			string,
			(props: CommonProps) => React.ReactElement,
			string,
		][] = [
			["CurrencyInput", INPUTS[0][1], "€7.50"],
			["DecimalInputField", INPUTS[1][1], "7.5"],
		];

		it.each(COMMITTED)(
			"[ISSUE-3484-ITEM-19] %s commits an edit once on Enter, without onBlur, and shows the value the parent keeps",
			(_name, make, shown) => {
				const onValue: ValueSpy = vi.fn();
				const onBlur = vi.fn();
				render(
					<Controlled initial={1} onValue={onValue}>
						{(value, onChange) =>
							make({ label: "Qty", name: "qty", value, onChange, onBlur })
						}
					</Controlled>,
				);
				const input = field("Qty");
				fireEvent.focus(input);
				fireEvent.change(input, { target: { value: "7.5" } });
				fireEvent.keyDown(input, { key: "Enter" });
				// the event's target is the input, as the model renderers read its name
				expect(onValue.mock.calls).toEqual([[7.5, "qty"]]);
				expect(onBlur).not.toHaveBeenCalled();
				expect(input).toHaveValue(shown);
				// a second Enter and the blur after it have no edit to commit
				fireEvent.keyDown(input, { key: "Enter" });
				fireEvent.blur(input);
				expect(reported(onValue)).toEqual([7.5]);
				expect(onBlur).toHaveBeenCalledTimes(1);
			},
		);

		it.each(INPUTS.slice(0, 2))(
			"[ISSUE-3484-ITEM-19] %s commits nothing on Enter that ends an IME composition or presses the touch Clear, and passes every keydown on",
			(_name, make) => {
				env.touch = true;
				const onValue: ValueSpy = vi.fn();
				const onKeyDown = vi.fn();
				render(
					<Controlled initial={1} onValue={onValue}>
						{(value, onChange) =>
							make({ label: "Qty", value, onChange, onKeyDown })
						}
					</Controlled>,
				);
				const input = field("Qty");
				fireEvent.change(input, { target: { value: "7.5" } });
				fireEvent.keyDown(input, { key: "Enter", isComposing: true });
				fireEvent.keyDown(screen.getByRole("button", { name: "Clear" }), {
					key: "Enter",
				});
				expect(reported(onValue)).toEqual([]);
				expect(input).toHaveValue("7.5");
				fireEvent.keyDown(input, { key: "Enter" });
				expect(reported(onValue)).toEqual([7.5]);
				expect(onKeyDown).toHaveBeenCalledTimes(3);
			},
		);
	});

	describe("unmount during an edit", () => {
		/** keeps the value while the field is shown and removed, as a form that hides a field */
		const UnmountHost = function UnmountHost(props: {
			make: (props: CommonProps) => React.ReactElement;
			shown: boolean;
			onValue: ValueSpy;
			onBlur: () => void;
		}) {
			const { make, shown, onValue, onBlur } = props;
			return (
				<Controlled initial={1} onValue={onValue}>
					{(value, onChange) =>
						shown
							? make({ label: "Qty", name: "qty", value, onChange, onBlur })
							: null
					}
				</Controlled>
			);
		};

		const EDITED: [
			string,
			(props: CommonProps) => React.ReactElement,
			string,
		][] = [
			["CurrencyInput", INPUTS[0][1], "€7.50"],
			["DecimalInputField", INPUTS[1][1], "7.5"],
		];

		it.each(EDITED)(
			"[ISSUE-3484-ITEM-35] %s commits an edit once when it unmounts with the focus, without a blur, and the parent keeps it",
			(_name, make, shown) => {
				const onValue: ValueSpy = vi.fn();
				const onBlur = vi.fn();
				const host = (visible: boolean) => (
					<UnmountHost
						make={make}
						shown={visible}
						onValue={onValue}
						onBlur={onBlur}
					/>
				);
				const { rerender } = render(host(true));
				const input = field("Qty");
				act(() => input.focus());
				fireEvent.change(input, { target: { value: "7.5" } });
				rerender(host(false));
				// the event's target is the input, as the model renderers read its name
				expect(onValue.mock.calls).toEqual([[7.5, "qty"]]);
				expect(onBlur).not.toHaveBeenCalled();
				rerender(host(true));
				expect(field("Qty")).toHaveValue(shown);
			},
		);

		it.each(INPUTS.slice(0, 2))(
			"[ISSUE-3484-ITEM-35] %s commits an edit on unmount with the onChange of its last render, also in StrictMode",
			(_name, make) => {
				const first = vi.fn();
				const last = vi.fn();
				// StrictMode unmounts and mounts the field once more at mount, without an edit
				const { rerender, unmount } = render(
					<React.StrictMode>
						{make({ label: "Qty", value: 1, onChange: first })}
					</React.StrictMode>,
				);
				const input = field("Qty");
				fireEvent.change(input, { target: { value: "7.5" } });
				rerender(
					<React.StrictMode>
						{make({ label: "Qty", value: 1, onChange: last })}
					</React.StrictMode>,
				);
				unmount();
				expect(first).not.toHaveBeenCalled();
				expect(last).toHaveBeenCalledTimes(1);
				expect(last).toHaveBeenCalledWith(
					expect.objectContaining({ target: input }),
					7.5,
				);
			},
		);

		it.each(INPUTS.slice(0, 2))(
			"[ISSUE-3484-ITEM-35] %s commits nothing on unmount without an edit, after a committed edit, or with text that does not parse",
			(_name, make) => {
				const onChange = vi.fn<NumberChange>();
				// without an edit: the shown, rounded text is not stored in place of the value
				render(make({ label: "Qty", value: 1.23456, onChange })).unmount();
				// after the blur committed the edit
				const committed = render(make({ label: "Qty", value: 1, onChange }));
				fireEvent.change(field("Qty"), { target: { value: "7.5" } });
				fireEvent.blur(field("Qty"));
				committed.unmount();
				// text that does not parse: the parent keeps the previous value, as on a blur
				const invalid = render(make({ label: "Qty", value: 1, onChange }));
				fireEvent.change(field("Qty"), { target: { value: "abc" } });
				invalid.unmount();
				expect(onChange.mock.calls.map(([, value]) => value)).toEqual([7.5]);
			},
		);
	});

	it("[ISSUE-3484-ITEM-23] shows no Clear button on a touch device while the input is disabled through slotProps.htmlInput", () => {
		env.touch = true;
		// SCF's display-only cost total (DeviceTaskCostFields)
		render(
			<CurrencyInput
				label="Total"
				currency="EUR"
				value={120}
				slotProps={{ htmlInput: { disabled: true } }}
			/>,
		);
		expect(field("Total")).toBeDisabled();
		expect(screen.queryByRole("button", { name: "Clear" })).toBeNull();
	});
});

describe("text a number input flags", () => {
	const MAX = Number.MAX_SAFE_INTEGER;
	type ErrorSpy = Mock<(message: string | null) => void>;
	/**
	 * each input, text it flags (it keeps the text and the previous value, is
	 * marked invalid and says why) and the message it shows for that text, in en
	 */
	const FLAGGED: [
		string,
		(props: CommonProps) => React.ReactElement,
		string,
		string,
	][] = [
		[
			"CurrencyInput",
			INPUTS[0][1],
			"5a3",
			`Enter a number, such as ${fmt("en", 1234.56, EUR)}`,
		],
		[
			"DecimalInputField",
			INPUTS[1][1],
			"5a3",
			`Enter a number, such as ${fmt("en", 1234.56)}`,
		],
		[
			"IntegerInputField",
			INPUTS[2][1],
			"99999999999999999",
			`Enter a number from ${fmt("en", -MAX)} to ${fmt("en", MAX)}`,
		],
	];

	/** types the text into the field labelled "Qty" and leaves it */
	const enter = (text: string) => {
		const input = field("Qty");
		fireEvent.focus(input);
		fireEvent.change(input, { target: { value: text } });
		fireEvent.blur(input);
	};

	const messages = (onError: ErrorSpy) =>
		onError.mock.calls.map(([message]) => message);

	it.each(FLAGGED)(
		"[ISSUE-3484-ITEM-42] %s reports the message it shows to onError, and null once a valid edit is committed",
		(_name, make, text, message) => {
			const onValue: ValueSpy = vi.fn();
			const onError: ErrorSpy = vi.fn();
			render(
				<Controlled initial={5} onValue={onValue}>
					{(value, onChange) =>
						make({ label: "Qty", value, onChange, onError })
					}
				</Controlled>,
			);
			enter(text);
			expect(field("Qty")).toHaveAccessibleDescription(message);
			expect(messages(onError)).toEqual([message]);
			// a Tab through the field and more text it flags leave the message as it is
			tabThrough(field("Qty"));
			enter(text + "1");
			expect(messages(onError)).toEqual([message]);
			enter("7");
			expect(reported(onValue)).toEqual([7]);
			expect(messages(onError)).toEqual([message, null]);
		},
	);

	it.each(FLAGGED)(
		"[ISSUE-3484-ITEM-42] %s reports nothing for text it reads",
		(_name, make) => {
			const onError: ErrorSpy = vi.fn();
			const { unmount } = render(
				make({ label: "Qty", value: 5, onChange: noop, onError }),
			);
			enter("7");
			tabThrough(field("Qty"));
			unmount();
			expect(onError).not.toHaveBeenCalled();
		},
	);

	it.each(FLAGGED)(
		"[ISSUE-3484-ITEM-42] %s reports null when a new value replaces the flagged text, and when it unmounts with it",
		(_name, make, text, message) => {
			const onError: ErrorSpy = vi.fn();
			const qty = (value: number) =>
				make({ label: "Qty", value, onChange: noop, onError });
			const { rerender, unmount } = render(qty(5));
			enter(text);
			rerender(qty(6));
			expect(field("Qty")).toHaveAttribute("aria-invalid", "false");
			expect(messages(onError)).toEqual([message, null]);
			enter(text);
			// the text goes with the field, and the parent keeps the value it has
			unmount();
			expect(messages(onError)).toEqual([message, null, message, null]);
		},
	);

	it.each(FLAGGED)(
		"[ISSUE-3484-ITEM-42] %s calls the onError of its last render, once per change also in StrictMode",
		(_name, make, text, message) => {
			const first: ErrorSpy = vi.fn();
			const last: ErrorSpy = vi.fn();
			const qty = (value: number, onError: ErrorSpy) => (
				<React.StrictMode>
					{make({ label: "Qty", value, onChange: noop, onError })}
				</React.StrictMode>
			);
			const { rerender, unmount } = render(qty(5, first));
			enter(text);
			// a new onError alone reports nothing; the next change goes to it
			rerender(qty(5, last));
			expect(messages(last)).toEqual([]);
			unmount();
			expect(messages(first)).toEqual([message]);
			expect(messages(last)).toEqual([null]);
		},
	);

	it.each([
		// a new language ends the edit of a CurrencyInput, which then shows the amount
		[...FLAGGED[0], null],
		[...FLAGGED[1], `Gib eine Zahl ein, z. B. ${fmt("de", 1234.56)}`],
		[
			...FLAGGED[2],
			`Gib eine Zahl von ${fmt("de", -MAX)} bis ${fmt("de", MAX)} ein`,
		],
	] as const)(
		"[ISSUE-3484-ITEM-42] %s reports the message it shows in a new language",
		async (_name, make, text, message, next) => {
			const onError: ErrorSpy = vi.fn();
			render(make({ label: "Qty", value: 5, onChange: noop, onError }));
			enter(text);
			await setLanguage("de");
			expect(messages(onError)).toEqual([message, next]);
		},
	);

	it.each(FLAGGED)(
		"[ISSUE-3484-ITEM-42] %s shows the caller's helperText in place of its own message while the caller marks it invalid",
		(_name, make, text, message) => {
			const qty = (error: boolean) =>
				make({
					label: "Qty",
					value: 5,
					onChange: noop,
					error,
					helperText: "Not in stock",
				});
			const { rerender } = render(qty(false));
			enter(text);
			expect(field("Qty")).toHaveAccessibleDescription(message);
			rerender(qty(true));
			expect(field("Qty")).toHaveAttribute("aria-invalid", "true");
			expect(field("Qty")).toHaveAccessibleDescription("Not in stock");
			expect(screen.queryByText(message)).toBeNull();
			// the field still keeps the text, and shows its message once the caller's error goes
			rerender(qty(false));
			expect(field("Qty")).toHaveAccessibleDescription(message);
		},
	);
});

describe("a unit beside a number input", () => {
	it.each([
		[
			"DecimalInputField",
			(
				slotProps: React.ComponentProps<typeof DecimalInputField>["slotProps"],
			) => (
				<DecimalInputField
					label="Timeout"
					value={null}
					onChange={noop}
					helperText="At least 1"
					slotProps={slotProps}
				/>
			),
		],
		[
			"IntegerInputField",
			(
				slotProps: React.ComponentProps<typeof IntegerInputField>["slotProps"],
			) => (
				<IntegerInputField
					label="Timeout"
					value={null}
					onChange={noop}
					helperText="At least 1"
					slotProps={slotProps}
				/>
			),
		],
	])(
		"[ISSUE-3484-ITEM-24] %s: a unit tied as documented follows the helper text in the input's description",
		(_name, renderField) => {
			render(
				renderField({
					input: {
						endAdornment: (
							<InputAdornment position="end">
								<span id="timeout-unit">s</span>
							</InputAdornment>
						),
					},
					htmlInput: { "aria-describedby": "timeout-unit" },
				}),
			);
			expect(field("Timeout")).toHaveAccessibleDescription("At least 1 s");
		},
	);
});
