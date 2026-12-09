import React from "react";
import type { ButtonProps, DialogProps, TextFieldProps } from "@mui/material";
import type { DistributiveOmit } from "../../utils/distributiveOmit";

/**
 * Props of MUI's `Dialog` for a dialog of this folder (`slotProps.dialog`): e.g.
 * `role: "alertdialog"` for a message that needs the user's answer at once, an
 * `aria-describedby` for a description beside the message, `maxWidth`, or `slotProps.paper`
 * for attributes of the element with the dialog role. Not `open`, `onClose`, `children` and
 * `aria-labelledby`, which the dialog sets itself (its title names it).
 *
 * `aria-describedby` is added after the message's id, so the dialog's description is the
 * message followed by the elements it names. While a button's handler runs, the dialog sets
 * `aria-busy` on the paper, next to the attributes of `slotProps.paper`.
 */
export type DialogSlotProps = Omit<
	DialogProps,
	"open" | "onClose" | "children" | "aria-labelledby"
>;

/**
 * Props of MUI's `Button` for a button of a dialog of this folder (`slotProps.button` of a
 * button config, `slotProps.yesButton` and `slotProps.noButton`): e.g. an `aria-describedby`
 * that names a warning next to the button, an `aria-label` for a button whose text is an
 * icon, an `id`, `startIcon` or `variant`. Not `onClick`, `children`, `color` and
 * `autoFocus`, which come from the button's config or the dialog.
 *
 * While a handler of the dialog runs, the dialog makes every button `aria-disabled` with
 * MUI's disabled class next to `className`, and shows a progress spinner in place of the
 * pressed button's `startIcon`.
 */
export type DialogButtonSlotProps = Omit<
	ButtonProps,
	"onClick" | "children" | "color" | "autoFocus"
>;

/**
 * Props of MUI's `TextField` for InputDialog's field (`slotProps.textField`): e.g. the
 * input's purpose for autofill, `type: "email"` with `autoComplete: "email"` for an e-mail
 * address, `required: true` (marks the field required, also for screen readers), `name`, or
 * `slotProps.htmlInput` for attributes of the input such as `maxLength` or `inputMode`. Not
 * `value`, `defaultValue`, `onChange`, `error`, `helperText`, `label`, `placeholder`,
 * `inputRef`, `select` and `children`, which the dialog sets itself or takes from its
 * `textField…` props.
 */
export type InputDialogTextFieldProps = DistributiveOmit<
	TextFieldProps,
	| "value"
	| "defaultValue"
	| "onChange"
	| "error"
	| "helperText"
	| "label"
	| "placeholder"
	| "inputRef"
	| "select"
	| "children"
>;

/**
 * Configuration for a dialog button
 */
export interface IDialogButtonConfig {
	/**
	 * The button label
	 */
	text: React.ReactNode;
	/**
	 * Called when the button is clicked. A returned promise is awaited. Unless `dontClose` is
	 * set, the dialog closes and calls its `onClose` afterwards. While the promise is pending,
	 * the dialog ignores clicks on its buttons, Escape and the backdrop, so the handler runs
	 * once per activation, and an open dialog shows the button as busy.
	 *
	 * A handler that returns no promise has ended when it returns: the dialog closes at once,
	 * before code continues that awaits a promise the handler resolved, so a `popDialog` there
	 * closes the dialog below this one. A handler that returns a promise ends when that
	 * settles, which is after such code has continued: call `close` before you resolve the
	 * awaited promise (see the examples), or show the dialog with a `show…Dialog` helper, whose
	 * promise settles after its dialog has closed.
	 *
	 * If it throws or its promise rejects, the dialog stays open with its buttons enabled
	 * again, so the user can try again or cancel, and `onClose` is not called (unless the
	 * handler closed the dialog with `close`). The error is reported through captureError
	 * (see configureErrorReporting) and shown in an error dialog over the dialog, as
	 * showErrorDialog shows it. To show something else, catch the error in the handler.
	 * @param close Closes the dialog this button belongs to, at once, and only that one, also
	 *              while dialogs pushed after it are open, e.g. before work the dialog should
	 *              not wait for. It does not call the dialog's `onClose`: the dialog calls it
	 *              once the handler has ended (returned, or its promise settled, also
	 *              rejected), so a `show…Dialog` helper's promise settles only then. Called
	 *              after the handler has ended, it calls `onClose` right away.
	 *              Calling it is optional (without `dontClose` the dialog closes after the
	 *              handler anyway), and calling it again does nothing. In a dialog rendered
	 *              without pushDialog it closes nothing itself: the dialog closes when its
	 *              `onClose`, called after the handler, stops rendering it.
	 * @remarks In a button of a dialog shown with a `show…Dialog` helper, close the dialog
	 *          with this `close`, not with the `close` of the helper's promise: that one
	 *          settles the promise at once, while the handler is still running.
	 * @example
	 * // closes the dialog, prints, and the code awaiting showInfoDialog continues after printing
	 * { text: "Print", onClick: async (close) => { close(); await print(); } }
	 * @example
	 * // in a dialog pushed with pushDialog, whose answer the code that pushed it awaits:
	 * // saves, closes the dialog, then answers, so the code continues without the dialog
	 * { text: "Save", onClick: async (close) => { await save(); close(); resolve(true); } }
	 * @see dontClose
	 */
	onClick?: (close: () => void) => void | Promise<void>;
	/**
	 * Should the button be initially focused?
	 */
	autoFocus?: boolean;
	/**
	 * The color of the button, as MUI Button's `color`. Default `"primary"`.
	 */
	color?: "primary" | "secondary";
	/**
	 * Keeps the dialog open after `onClick`, e.g. for a button that copies or downloads
	 * something. The handler can still close it with the `close` it gets; the dialog then
	 * calls `onClose` once the handler has ended. If the handler does not call `close`, the
	 * dialog stays open and `onClose` is not called. Default false.
	 * @see onClick
	 */
	dontClose?: boolean;
	/**
	 * Props for the parts of the button. Default none.
	 */
	slotProps?: {
		/**
		 * Props of the MUI `Button`, e.g. `aria-describedby` or `id`; see DialogButtonSlotProps
		 */
		button?: DialogButtonSlotProps;
	};
}

/**
 * Simple dialog with text and buttons
 */
export interface IDialogConfigSimple {
	/**
	 * The title of the dialog
	 */
	title: string;
	/**
	 * The message contents of the dialog: text, or any React content, also block
	 * elements such as a `Typography`, a list or a `Grid`. They are the dialog's
	 * accessible description (`aria-describedby`).
	 */
	message: React.ReactNode;
	/**
	 * The close callback (dialog closes automatically)
	 */
	onClose?: () => void;
	/**
	 * The buttons of the dialog
	 */
	buttons: IDialogButtonConfig[];
	/**
	 * CSS class added to the root: the MUI Dialog root (`.MuiDialog-root`, the
	 * full-screen modal container), the element of `classes.root`, not the visible box.
	 * Default none.
	 */
	className?: string;
	/**
	 * CSS classes per slot, see ErrorDialogClassKey. Default none.
	 */
	classes?: Partial<Record<ErrorDialogClassKey, string>>;
	/**
	 * Props for the parts of the dialog. Default none.
	 */
	slotProps?: {
		/**
		 * Props of the MUI `Dialog`, e.g. `role: "alertdialog"`; see DialogSlotProps
		 */
		dialog?: DialogSlotProps;
	};
}

/**
 * Simple confirmation dialog with yes/no
 */
export interface IDialogConfigConfirm {
	/**
	 * The title of the dialog
	 */
	title: string;
	/**
	 * The message contents: text, or any React content, also block elements such
	 * as a `Typography`, a list or a `Grid`. They are the dialog's accessible
	 * description (`aria-describedby`).
	 */
	message: React.ReactNode;
	/**
	 * The close callback (the dialog closes automatically)
	 */
	onClose?: () => void;
	/**
	 * The label on the yes button
	 */
	textButtonYes: React.ReactNode;
	/**
	 * The callback for the yes button (the dialog closes automatically). If it throws or
	 * returns a promise that rejects, the dialog stays open and shows the error, as a
	 * button's `onClick` (IDialogButtonConfig) does.
	 *
	 * If it returns no promise, the dialog closes as soon as it returns, before code continues
	 * that awaits a promise it resolved, e.g. `handlerButtonYes={() => resolve(true)}`. If it
	 * returns a promise, the dialog closes when that settles, which is after such code has
	 * continued: to await the user's answer, use showConfirmDialogBool or showConfirmDialog,
	 * whose promise settles after the dialog has closed.
	 */
	handlerButtonYes: () => void;
	/**
	 * The label on the no button
	 */
	textButtonNo: React.ReactNode;
	/**
	 * The callback for the no button (the dialog closes automatically). If it throws or
	 * returns a promise that rejects, the dialog stays open and shows the error, as a
	 * button's `onClick` (IDialogButtonConfig) does. The dialog closes at once if it returns
	 * no promise, else when the promise settles, as for `handlerButtonYes`.
	 */
	handlerButtonNo: () => void;
	/**
	 * CSS class added to the root: the MUI Dialog root (`.MuiDialog-root`, the
	 * full-screen modal container), the element of `classes.root`, not the visible box.
	 * Default none.
	 */
	className?: string;
	/**
	 * CSS classes per slot, see ErrorDialogClassKey (ConfirmDialog renders an ErrorDialog).
	 * Default none.
	 */
	classes?: Partial<Record<ErrorDialogClassKey, string>>;
	/**
	 * Props for the parts of the dialog. Default none.
	 */
	slotProps?: {
		/**
		 * Props of the MUI `Dialog`, e.g. `role: "alertdialog"`; see DialogSlotProps
		 */
		dialog?: DialogSlotProps;
		/**
		 * Props of the yes button, e.g. `aria-describedby`; see DialogButtonSlotProps
		 */
		yesButton?: DialogButtonSlotProps;
		/**
		 * Props of the no button; see DialogButtonSlotProps
		 */
		noButton?: DialogButtonSlotProps;
	};
}

/**
 * Props which will be provided by the promise in the async handlers
 */
type DialogConfirmCallbackProps =
	"onClose" | "handlerButtonYes" | "handlerButtonNo";

/**
 * awaitable confirm dialog properties
 */
export type IDialogConfigConfirmAsync = Omit<
	IDialogConfigConfirm,
	DialogConfirmCallbackProps
>;

/**
 * Input dialog properties, extends confirm dialog.
 * Yes and No of confirm dialog could be labelled as Submit and Cancel.
 */
export interface IDialogConfigInput extends Omit<
	IDialogConfigConfirm,
	"handlerButtonYes" | "classes" | "slotProps"
> {
	/**
	 * Called on Yes, or Enter in the field, once `textFieldValidator` accepts the value
	 * (the dialog closes automatically)
	 * @param value The value provided in the input
	 */
	handlerButtonYes: (value: string) => void;
	/**
	 * The input field label
	 */
	textFieldLabel: string;
	/**
	 * The input field placeholder: an example of a value, not instructions, which belong in
	 * `textFieldHelperText`. It disappears as soon as the user types.
	 */
	textFieldPlaceholder?: string;
	/**
	 * Instructions for the field, shown below it as its description (MUI's `helperText`,
	 * which the input's `aria-describedby` names), e.g. "We send a confirmation link to this
	 * address". While `textFieldValidator` rejects the value, `textFieldErrorText` is shown
	 * in its place, as MUI's TextField shows one helper text: let the error text say what the
	 * value has to be. Text or inline content (it is rendered in a `<p>`). Default none.
	 */
	textFieldHelperText?: React.ReactNode;
	/**
	 * The validator for the input field. It judges the value once the user has changed it or
	 * pressed Yes or Enter (an untouched empty field is not marked), on every render from
	 * then on, so a validator passed in place of another, e.g. one that closes over data
	 * that loaded, judges the value at once: keep it fast and free of side effects. While it
	 * returns false, the field is marked invalid and shows `textFieldErrorText`, and Yes and
	 * Enter keep the dialog open: Yes moves focus to the field, Enter has the error text
	 * read out.
	 * @param value The current input
	 * @returns Value valid?
	 */
	textFieldValidator: (value: string) => boolean;
	/**
	 * The error text shown below the field, as its description, while
	 * `textFieldValidator` rejects the value. Say what the value has to be, e.g.
	 * "Enter the e-mail address of your account". Default (also for an empty string): the
	 * translation of `non-standalone.dialog.input-dialog.invalid`, "Enter a valid value".
	 * It replaces `textFieldHelperText` while shown.
	 */
	textFieldErrorText?: string;
	/**
	 * CSS classes per slot, see InputDialogClassKey. Default none.
	 */
	classes?: Partial<Record<InputDialogClassKey, string>>;
	/**
	 * Props for the parts of the dialog. Default none.
	 */
	slotProps?: IDialogConfigConfirm["slotProps"] & {
		/**
		 * Props of the MUI `TextField`, e.g. `type: "email"`, `autoComplete: "email"` and
		 * `required: true`; see InputDialogTextFieldProps. Set `required` when
		 * `textFieldValidator` rejects an empty value. The browser does not check `required`
		 * or `type` on Yes or Enter: `textFieldValidator` decides.
		 */
		textField?: InputDialogTextFieldProps;
	};
}

/**
 * Awaitable input dialog properties
 */
export type IDialogConfigInputAsync = Omit<
	IDialogConfigInput,
	DialogConfirmCallbackProps
>;

/**
 * Form dialog. State of inputs needs to be handled manually.
 * You most likely want to use this inside your own component, which handles state.
 */
export interface IDialogConfigForm extends Omit<
	IDialogConfigSimple,
	"classes"
> {
	/**
	 * The inputs to be rendered
	 */
	inputs: React.ReactNode;
	/**
	 * CSS classes per slot, see SimpleFormDialogClassKey. Default none.
	 */
	classes?: Partial<Record<SimpleFormDialogClassKey, string>>;
}

/**
 * Props which will be provided in sign pad dialog
 */
export interface IDialogConfigSign {
	/**
	 * The field's name, for a Form's blur handling: the name of the off-screen
	 * input whose blur `onBlur` receives. Default: none
	 */
	name?: string;
	/**
	 * Use to change signature pen color
	 */
	penColor?: string;
	/**
	 * The base64 string of signature, null while unsigned
	 */
	signature: string | null;
	/**
	 * Called when the user presses Save: with the drawn signature as a PNG data
	 * URL cropped to the ink, with `""` when the canvas holds no ink (also when
	 * the stored signature was cleared), or with the unchanged `signature` when
	 * it was shown and not cleared
	 */
	setSignature?: (url: string) => void;
	/**
	 * Name of the signer
	 */
	signerName?: string | null;
	/**
	 * Called once each time the user closes the dialog: by Save, the close
	 * button, Escape or a backdrop click that closes it. The event is the blur
	 * of an off-screen input in the dialog (its `target` and `currentTarget`),
	 * which carries `name` and, as its value, the field's value after the
	 * close: what Save passed to `setSignature`, else the unchanged `signature`
	 * (`""` for `null`). Not called while the user signs, nor when the dialog
	 * is closed from outside (e.g. SignaturePad's field unmounts).
	 */
	onBlur?: React.FocusEventHandler<HTMLInputElement>;
}

/**
 * Awaitable sign dialog properties (showSignDialog): those of the sign dialog
 * without `setSignature`, whose value the promise resolves with
 */
export type IDialogConfigSignAsync = Omit<IDialogConfigSign, "setSignature">;

/**
 * Slots of ErrorDialog, for its `classes` and the theme's
 * `components.CcErrorDialog.styleOverrides`. InfoDialog and ConfirmDialog render an
 * ErrorDialog: they have these slots, and the theme's `CcErrorDialog` (its `defaultProps`
 * and `styleOverrides`) applies to them too, as to the dialog of showErrorDialog.
 * - `root`: the MUI Dialog root (`.MuiDialog-root`, the full-screen modal container), which
 *   also gets `className`. The visible box is MUI's paper in it, e.g.
 *   `root: { "& .MuiDialog-paper": { maxWidth: 800 } }`
 * - `title`: MUI's DialogTitle, the heading that names the dialog
 * - `content`: MUI's DialogContent around the message, which scrolls when the message is
 *   longer than the dialog
 * - `message`: MUI's DialogContentText that holds the message, the dialog's description
 * - `actions`: MUI's DialogActions, the row of buttons
 * - `button`: each of the buttons, an MUI Button
 */
export type ErrorDialogClassKey =
	"root" | "title" | "content" | "message" | "actions" | "button";

/**
 * Slots of InputDialog, for its `classes` and the theme's
 * `components.CcInputDialog.styleOverrides`: those of ErrorDialogClassKey (`content` holds
 * the message and the text field, `button` is each of the two buttons) and
 * - `textField`: MUI's TextField the value is entered in (its root, `.MuiTextField-root`)
 * - `status`: the visually hidden status region (`role="status"`) that has the error
 *   text read out when Enter in the field is rejected
 */
export type InputDialogClassKey = ErrorDialogClassKey | "textField" | "status";

/**
 * Slots of FormDialog (the message dialog with inputs, not FullFormDialog, whose theme name
 * is `CcFormDialog`), for its `classes` and the theme's
 * `components.CcSimpleFormDialog.styleOverrides`: those of ErrorDialogClassKey, where
 * `content` holds the message and the `inputs`. The inputs have no slot: style them where
 * you render them.
 */
export type SimpleFormDialogClassKey = ErrorDialogClassKey;
