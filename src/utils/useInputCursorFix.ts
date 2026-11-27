import React, { useCallback, useLayoutEffect, useRef, useState } from "react";

/**
 * The result of useInputCursorFix: what the input needs to keep its cursor
 */
export interface InputCursorFixHook {
	/**
	 * Call it in the input's `onChange` handler, with the change event, before the new value is
	 * set
	 * @param event The change event
	 */
	handleCursorChange: (
		event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
	) => void;
	/**
	 * Pass it to the input's `ref` (MUI's TextField: `inputRef`)
	 */
	cursorInputRef: React.RefObject<HTMLInputElement | null>;
}

/** An edit of the user, as the input held it before the formatting */
interface InputEdit {
	/** The text before the edit */
	before: string;
	/** The text right after the edit */
	text: string;
	/** The selection right after the edit: its start, end and direction */
	start: number;
	end: number;
	direction: HTMLInputElement["selectionDirection"];
	/** Whether it deleted forward (Delete) rather than backward (Backspace) */
	forward: boolean;
}

/** Letters and digits make up a value, everything else is formatting */
const isLetterOrDigit = (char: string): boolean => /[\p{L}\p{N}]/u.test(char);

/** The index right after the `count`th value character of `text`, its length if it has fewer */
const indexAfterValueChars = (
	text: string,
	count: number,
	isValueChar: (char: string) => boolean,
): number => {
	if (count === 0) return 0;
	let seen = 0;
	for (let i = 0; i < text.length; i++) {
		if (isValueChar(text[i]) && ++seen === count) return i + 1;
	}
	return text.length;
};

/** The index of the first value character of `text` from `from` on, its length if none */
const indexOfValueChar = (
	text: string,
	from: number,
	isValueChar: (char: string) => boolean,
): number => {
	let i = from;
	while (i < text.length && !isValueChar(text[i])) i++;
	return i;
};

/**
 * Where a position in the text of an edit lands in the formatted text: after as many value
 * characters. Between two value characters, it keeps its distance to the one before it, or to
 * the one after it for a forward deletion, as far as the formatting characters there allow
 */
const formattedPosition = (
	edit: InputEdit,
	position: number,
	formatted: string,
	isValueChar: (char: string) => boolean,
): number => {
	const { text } = edit;
	let count = 0;
	for (let i = 0; i < position; i++) {
		if (isValueChar(text[i])) count++;
	}
	const after = indexAfterValueChars(formatted, count, isValueChar);
	const next = indexOfValueChar(formatted, after, isValueChar);
	if (edit.forward) {
		const toNext = indexOfValueChar(text, position, isValueChar) - position;
		return Math.max(next - toNext, after);
	}
	const fromLast = position - indexAfterValueChars(text, count, isValueChar);
	return Math.min(after + fromLast, next);
};

/**
 * Where a position in the text of an edit lands once the formatting took the edit back: where
 * the edit was, past a deletion in its direction, so the next Backspace or Delete deletes what
 * comes after it (a digit behind a group separator) instead of the same again
 */
const positionBeforeEdit = (edit: InputEdit, position: number): number => {
	const { before, text } = edit;
	// the edit ends at the caret: what follows it is unchanged
	let suffix = 0;
	const maxSuffix = Math.min(before.length, text.length - edit.end);
	while (
		suffix < maxSuffix &&
		before[before.length - 1 - suffix] === text[text.length - 1 - suffix]
	)
		suffix++;
	let prefix = 0;
	const maxPrefix = Math.min(before.length, text.length) - suffix;
	while (prefix < maxPrefix && before[prefix] === text[prefix]) prefix++;
	const editEnd = text.length - suffix;
	const replacedEnd = before.length - suffix;
	if (position < prefix) return position;
	if (position > editEnd) return position - editEnd + replacedEnd;
	const deletedOnly = editEnd === prefix;
	return deletedOnly && !edit.forward ? prefix : replacedEnd;
};

/**
 * Keeps the caret next to the characters the user typed in a controlled input that formats its
 * value: after an edit, the caret has as many value characters before it in the formatted text
 * as in the text the user left ("1,23|4" plus a 5 is "12,35|4"). A key the formatting takes
 * back (a letter in a number) leaves the caret where it was, and Backspace or Delete on a
 * formatting character (a group separator) steps over it, so the next one deletes the value
 * character beyond it. Acts only on the user's edits and while the input has focus.
 * @param newValue The text the input shows (its `value`)
 * @param isValueChar Whether a character is part of the value rather than formatting (group
 * separators, spaces). Default: letters and digits.
 */
const useInputCursorFix = (
	newValue: string,
	isValueChar: (char: string) => boolean = isLetterOrDigit,
): InputCursorFixHook => {
	const [edit, setEdit] = useState<InputEdit | null>(null);
	const inputRef = useRef<HTMLInputElement>(null);
	// the latest ones, also when a caller passes a new function on every render
	const shownRef = useRef(newValue);
	shownRef.current = newValue;
	const isValueCharRef = useRef(isValueChar);
	isValueCharRef.current = isValueChar;

	// a layout effect, so the caret is in place before the browser paints and before React
	// restores the value of an input that did not render again
	useLayoutEffect(() => {
		const input = inputRef.current;
		if (!input || !edit || newValue === edit.text) return;
		const root = input.getRootNode() as Document | ShadowRoot;
		if (root.activeElement !== input) return;
		const position = (index: number) =>
			newValue === edit.before
				? positionBeforeEdit(edit, index)
				: formattedPosition(edit, index, newValue, isValueCharRef.current);
		// React restores the value after this effect when the input did not render again,
		// which would move the caret to the end
		if (input.value !== newValue) input.value = newValue;
		input.setSelectionRange(
			position(edit.start),
			position(edit.end),
			edit.direction ?? undefined,
		);
	}, [edit, newValue]);

	const handleChange = useCallback(
		(event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
			const { value, selectionStart, selectionEnd, selectionDirection } =
				event.target;
			if (selectionStart === null || selectionEnd === null) return;
			const { inputType } = event.nativeEvent as Partial<InputEvent>;
			setEdit({
				before: shownRef.current,
				text: value,
				start: selectionStart,
				end: selectionEnd,
				direction: selectionDirection,
				forward: inputType?.endsWith("Forward") ?? false,
			});
		},
		[],
	);

	return {
		handleCursorChange: handleChange,
		cursorInputRef: inputRef,
	};
};

export default useInputCursorFix;
