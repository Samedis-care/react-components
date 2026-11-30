import { afterEach, describe, expect, expectTypeOf, it } from "vitest";
import React, { useCallback, useState } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import useInputCursorFix from "../../src/utils/useInputCursorFix";
import type { InputCursorFixHook } from "../../src/utils/useInputCursorFix";
import type * as PackageRoot from "../../src";

afterEach(cleanup);

/** an input that renders again only when its props change */
const MemoInput = React.memo(function MemoInput(
	props: React.ComponentProps<"input">,
) {
	return <input {...props} />;
});

/** upper-case letters in groups of three: "ABC DEF G" */
const formatCode = (text: string) =>
	text
		.toUpperCase()
		.replace(/[^A-Z]/g, "")
		.replace(/(.{3})(?=.)/g, "$1 ");

const Code = function Code(props: { initial: string }) {
	const [value, setValue] = useState(props.initial);
	const { handleCursorChange, cursorInputRef } = useInputCursorFix(value);
	const handleChange = useCallback(
		(evt: React.ChangeEvent<HTMLInputElement>) => {
			handleCursorChange(evt);
			setValue(formatCode(evt.target.value));
		},
		[handleCursorChange],
	);
	return (
		<MemoInput
			aria-label="Code"
			ref={cursorInputRef}
			value={value}
			onChange={handleChange}
		/>
	);
};

const codeInput = () => screen.getByRole<HTMLInputElement>("textbox");

describe("useInputCursorFix", () => {
	it("[ISSUE-3484-ITEM-22] keeps the letters and digits before the caret by default", async () => {
		const user = userEvent.setup();
		render(<Code initial="ABC" />);
		const input = codeInput();
		input.focus();
		input.setSelectionRange(0, 0);
		await user.keyboard("x");
		expect(input).toHaveValue("XAB C");
		expect(input.selectionStart).toBe(1);
	});

	it("[ISSUE-3484-ITEM-22] keeps the caret in place on a key the formatting drops, also while the input does not render again", async () => {
		const user = userEvent.setup();
		render(<Code initial="ABC DEF" />);
		const input = codeInput();
		input.focus();
		input.setSelectionRange(2, 2);
		await user.keyboard("1");
		expect(input).toHaveValue("ABC DEF");
		expect(input.selectionStart).toBe(2);
		expect(input.selectionEnd).toBe(2);
	});
});

describe("useInputCursorFix: package root", () => {
	it("[TOOLING-MODEL-TYPES-ROOT-EXPORTS-2] exports the type of its result, InputCursorFixHook, from the package root", () => {
		// checked by tsc (tsconfig-test.json), not at runtime
		expectTypeOf<PackageRoot.InputCursorFixHook>().toEqualTypeOf<InputCursorFixHook>();
		expectTypeOf<typeof PackageRoot.useInputCursorFix>().toEqualTypeOf<
			typeof useInputCursorFix
		>();
		expectTypeOf<
			ReturnType<typeof PackageRoot.useInputCursorFix>
		>().toEqualTypeOf<PackageRoot.InputCursorFixHook>();
	});
});
