import React from "react";
/**
 * The result of useInputCursorFix: what the input needs to keep its cursor
 */
export interface InputCursorFixHook {
    /**
     * Call it in the input's `onChange` handler, with the change event, before the new value is
     * set
     * @param event The change event
     */
    handleCursorChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
    /**
     * Pass it to the input's `ref` (MUI's TextField: `inputRef`)
     */
    cursorInputRef: React.RefObject<HTMLInputElement | null>;
}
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
declare const useInputCursorFix: (newValue: string, isValueChar?: (char: string) => boolean) => InputCursorFixHook;
export default useInputCursorFix;
