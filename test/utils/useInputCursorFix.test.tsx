import { afterEach, describe, expect, it } from "vitest";
import React, { useCallback, useState } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import useInputCursorFix from "../../src/utils/useInputCursorFix";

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
