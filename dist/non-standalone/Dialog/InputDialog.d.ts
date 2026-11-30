import React from "react";
import { IDialogConfigInput } from "./Types";
/**
 * Text prompt with a title, a message, a text field and the buttons `textButtonNo` and
 * `textButtonYes`. Show it with `pushDialog(<InputDialog … />)`, or use `showInputDialog`.
 *
 * Yes, once `textFieldValidator` accepts the value, closes the dialog and calls
 * `handlerButtonYes`. While the validator rejects the value, the field is marked invalid
 * and described by `textFieldErrorText`, and Yes moves focus to the field instead.
 * No closes it and calls `handlerButtonNo`; Escape and a backdrop click
 * close it and call `onClose`.
 *
 * A message longer than the dialog scrolls in the dialog's content area. While it scrolls,
 * the area is a tab stop before the text field, so keyboard users can scroll it with the
 * arrow, page, Home and End keys, and a region named by the title. A message that fits adds
 * no tab stop.
 *
 * In a narrow dialog (a phone, or a window zoomed to 400%) a word longer than its line (a
 * URL, a long compound word) breaks in the title, the message and the button labels, and
 * buttons that do not fit in one row wrap onto a second row.
 *
 * It closes the dialog it was pushed in, and only that one, also when dialogs were pushed
 * after it. Rendered without pushDialog, it is always open: it closes through `onClose` and
 * the button handlers, which have to stop rendering it.
 */
export declare const InputDialog: React.MemoExoticComponent<(props: IDialogConfigInput) => React.JSX.Element>;
