import React, { useCallback, useRef } from "react";
import searchKey from "../../utils/internal/searchKey";

/**
 * The pause in milliseconds after which the next typed character starts a new
 * text, as in MUI's MenuList
 */
const PAUSE = 500;

/**
 * The characters typed on the list without a pause
 */
interface TypedText {
	/**
	 * The characters, as typed
	 */
	chars: string;
	/**
	 * The first of them
	 */
	first: string;
	/**
	 * Whether they are all the first one, typed again and again: the rows that
	 * start with it take turns
	 */
	repeating: boolean;
	/**
	 * The time stamp of the last one's key event
	 */
	time: number;
}

/**
 * The character a key types into the type-ahead, or `null`: a key that types no
 * single character (a named key such as `"Enter"`, or a dead key), one pressed
 * with Ctrl, Alt or Meta (a shortcut; AltGr, which Windows reports as Ctrl and
 * Alt, types characters), or one of an IME composition
 */
const typedCharacter = (evt: React.KeyboardEvent): string | null => {
	if (evt.nativeEvent.isComposing) return null;
	if (
		(evt.ctrlKey || evt.altKey || evt.metaKey) &&
		!evt.getModifierState("AltGraph")
	)
		return null;
	// one character, also one of two UTF-16 code units
	return Array.from(evt.key).length === 1 ? evt.key : null;
};

/**
 * Type-ahead for a listbox, as in MUI's MenuList and the WAI-ARIA Authoring
 * Practices: a character typed on the list moves focus to the next row, after
 * the active one and round the end of the list, with a name that starts with
 * the text typed so far. The active row keeps focus while one of its names
 * starts with the text. The characters typed without a pause of more than half a
 * second form one text, and the same character typed again moves on to the next
 * row with a name that starts with it. Names and text are compared as
 * `searchKey` gives them, so neither case nor accents matter.
 *
 * A space typed after other characters is part of their text, and presses no
 * row (the rows are buttons, which Space presses on its keyup). A space that
 * starts a text is left to the row, as in a native select.
 * @param rows The rows, in list order
 * @param namesOf Returns the names of a row that the text is compared with, as
 * `searchKey` gives them
 * @return `onKeyDown(evt, activeIndex)` for the list's keydown handler: it
 * returns the index of the row to move focus to, or `null` when the key types no
 * character of a text or no row matches (it prevents the default action of a
 * key that it handles); and `onKeyUpCapture`, for the list's element
 */
const useListTypeAhead = <T>(
	rows: readonly T[],
	namesOf: (row: T) => readonly string[],
) => {
	const textRef = useRef<TypedText | null>(null);
	// whether the last space typed on the list was part of a text: its keyup
	// presses no row
	const spaceTypedRef = useRef(false);

	const onKeyDown = useCallback(
		(evt: React.KeyboardEvent, activeIndex: number): number | null => {
			const char = typedCharacter(evt);
			if (char === null || rows.length === 0) return null;
			const previous = textRef.current;
			const time = evt.timeStamp;
			const inText = previous !== null && time - previous.time <= PAUSE;
			if (char === " ") {
				spaceTypedRef.current = inText;
				// Space presses the focused row
				if (!inText) return null;
				evt.preventDefault();
			}
			const text: TypedText = inText
				? {
						chars: previous.chars + char,
						first: previous.first,
						repeating:
							previous.repeating &&
							searchKey(char) === searchKey(previous.first),
						time,
					}
				: { chars: char, first: char, repeating: true, time };
			textRef.current = text;
			const prefix = searchKey(text.repeating ? text.first : text.chars);
			if (prefix === "") return null;
			const matches = (index: number) =>
				namesOf(rows[index]).some((name) => name.startsWith(prefix));
			// a character typed again is the next row's turn
			let target = !text.repeating && matches(activeIndex) ? activeIndex : null;
			for (let step = 1; target === null && step <= rows.length; step++) {
				const index = (activeIndex + step) % rows.length;
				if (matches(index)) target = index;
			}
			if (target !== null) evt.preventDefault();
			return target;
		},
		[rows, namesOf],
	);

	const onKeyUpCapture = useCallback((evt: React.KeyboardEvent) => {
		if (evt.key !== " " || !spaceTypedRef.current) return;
		spaceTypedRef.current = false;
		// a row's button presses on the keyup of Space unless it is prevented; the
		// capture phase reaches the list first
		evt.preventDefault();
	}, []);

	return { onKeyDown, onKeyUpCapture };
};

export default useListTypeAhead;
