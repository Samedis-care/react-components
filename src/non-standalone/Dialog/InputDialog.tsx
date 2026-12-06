import React, {
	ChangeEvent,
	FormEvent,
	useCallback,
	useContext,
	useId,
	useRef,
	useState,
} from "react";
import { IDialogConfigInput } from "./Types";
import { PushedDialogCloseContext } from "../../framework/PushedDialogCloseContext";
import useCCTranslations from "../../utils/useCCTranslations";
import {
	DialogActions,
	DialogContentText,
	DialogTitle,
	styled,
	TextField,
} from "@mui/material";
import useCCThemeProps from "../../utils/internal/useCCThemeProps";
import combineClassNames from "../../utils/combineClassNames";
import FocusRingButton from "../../utils/internal/FocusRingButton";
import ReflowDialog from "../../utils/internal/ReflowDialog";
import ScrollRegionDialogContent from "../../utils/internal/ScrollRegionDialogContent";
import wrapperRootShouldForwardProp from "../../utils/internal/wrapperRootShouldForwardProp";
import visuallyHidden from "../../utils/internal/visuallyHidden";
import useDialogSlotProps from "./useDialogSlotProps";

const Root = styled(ReflowDialog, {
	name: "CcInputDialog",
	slot: "root",
	shouldForwardProp: wrapperRootShouldForwardProp,
})({});
const Title = styled(DialogTitle, { name: "CcInputDialog", slot: "title" })({});
const Content = styled(ScrollRegionDialogContent, {
	name: "CcInputDialog",
	slot: "content",
})({});
// keeps DialogContentText's `component` prop, which styled() drops from the type
const Message = styled(DialogContentText, {
	name: "CcInputDialog",
	slot: "message",
})({}) as typeof DialogContentText;
const Field = styled(TextField, {
	name: "CcInputDialog",
	slot: "textField",
})({});
const Status = styled("div", {
	name: "CcInputDialog",
	slot: "status",
})(visuallyHidden);
const Actions = styled(DialogActions, {
	name: "CcInputDialog",
	slot: "actions",
})({});
const Button = styled(FocusRingButton, {
	name: "CcInputDialog",
	slot: "button",
})({});

const InputDialogRaw = (inProps: IDialogConfigInput) => {
	const props = useCCThemeProps({ props: inProps, name: "CcInputDialog" });
	const {
		onClose,
		handlerButtonNo,
		handlerButtonYes,
		textFieldValidator,
		textFieldErrorText,
		textFieldHelperText,
		className,
		classes,
		slotProps,
	} = props;
	const { t } = useCCTranslations();
	// not useCloseThisDialog, which throws: rendered without pushDialog (or in a
	// FullFormDialog's content, pushed: false), the dialog closes through onClose and the
	// button handlers
	const pushedClose = useContext(PushedDialogCloseContext);
	const closeThisDialog = pushedClose?.pushed ? pushedClose.close : null;
	const [value, setValue] = useState("");
	// whether the field shows the validator's verdict: once the user changed the value or
	// pressed Yes, so an untouched empty field is not marked as wrong
	const [touched, setTouched] = useState(false);
	// the verdict of the current validator, also of one passed after the last change (e.g.
	// one that closes over data that loaded since)
	const valid = !touched || textFieldValidator(value);
	// how often the error text was read out since the last change, 0 for not read out:
	// each time is a new node in the status region, which screen readers read again
	const [errorAnnouncement, setErrorAnnouncement] = useState(0);
	const inputRef = useRef<HTMLInputElement>(null);
	// the field is in a form whose submit button is Yes, so Enter in it acts as Yes
	const formId = useId();
	// the message is the dialog's description
	const messageId = useId();
	// the title names the dialog, and its message while that scrolls
	const titleId = useId();
	// described by the message
	const dialogProps = useDialogSlotProps(slotProps?.dialog, messageId, false);

	const updateValue = useCallback((evt: ChangeEvent<HTMLInputElement>) => {
		setValue(evt.target.value);
		setTouched(true);
		setErrorAnnouncement(0);
	}, []);

	const removeDialog = React.useCallback(() => {
		closeThisDialog?.();
		if (onClose) onClose();
	}, [closeThisDialog, onClose]);

	const handleNo = React.useCallback(() => {
		closeThisDialog?.();
		handlerButtonNo();
	}, [closeThisDialog, handlerButtonNo]);

	// Yes, and Enter in the field
	const handleSubmit = React.useCallback(
		(evt: FormEvent<HTMLFormElement>) => {
			evt.preventDefault();
			// React passes the event on through the portal: a form the dialog is rendered in
			// (e.g. a Form page's) must not submit too
			evt.stopPropagation();
			if (textFieldValidator(value)) {
				closeThisDialog?.();
				handlerButtonYes(value);
				return;
			}
			setTouched(true);
			const input = inputRef.current;
			if (!input) return;
			if (input.ownerDocument.activeElement === input) {
				// Enter (or a click on Yes in a browser that doesn't focus a clicked button): focus
				// is in the field already, so moving it there reads nothing
				setErrorAnnouncement((prev) => prev + 1);
			} else {
				// the field's description says what is wrong: focusing the field reads it out
				input.focus();
			}
		},
		[value, handlerButtonYes, textFieldValidator, closeThisDialog],
	);

	const errorText =
		textFieldErrorText || t("non-standalone.dialog.input-dialog.invalid");

	return (
		<Root
			{...dialogProps}
			open={true}
			onClose={removeDialog}
			aria-labelledby={titleId}
			className={combineClassNames([
				className,
				classes?.root,
				dialogProps.className,
			])}
		>
			<Title id={titleId} className={classes?.title}>
				{props.title}
			</Title>
			<Content titleId={titleId} className={classes?.content}>
				{/* a <div>, not MUI's <p>: the message may be block content */}
				<Message component={"div"} id={messageId} className={classes?.message}>
					{props.message}
				</Message>
				{/* noValidate: textFieldValidator decides, and the dialog shows its error text,
				    not the browser's message for `required` or `type` */}
				<form id={formId} noValidate onSubmit={handleSubmit}>
					<Field
						autoFocus
						margin="dense"
						type="text"
						fullWidth
						{...slotProps?.textField}
						label={props.textFieldLabel}
						placeholder={props.textFieldPlaceholder}
						value={value}
						onChange={updateValue}
						inputRef={inputRef}
						error={!valid}
						// one helper text, as MUI's: the error text takes the place of the instructions
						helperText={valid ? textFieldHelperText : errorText}
						className={
							combineClassNames([
								classes?.textField,
								slotProps?.textField?.className,
							]) || undefined
						}
					/>
					<Status role="status" className={classes?.status}>
						{/* gone once the value is valid, also to a validator passed since */}
						{!valid && errorAnnouncement > 0 && (
							<span key={errorAnnouncement}>{errorText}</span>
						)}
					</Status>
				</form>
			</Content>
			<Actions className={classes?.actions}>
				<Button
					{...slotProps?.noButton}
					onClick={handleNo}
					color="primary"
					className={
						combineClassNames([
							classes?.button,
							slotProps?.noButton?.className,
						]) || undefined
					}
				>
					{props.textButtonNo}
				</Button>
				<Button
					{...slotProps?.yesButton}
					type="submit"
					form={formId}
					color="primary"
					className={
						combineClassNames([
							classes?.button,
							slotProps?.yesButton?.className,
						]) || undefined
					}
				>
					{props.textButtonYes}
				</Button>
			</Actions>
		</Root>
	);
};

/**
 * Text prompt with a title, a message, a text field and the buttons `textButtonNo` and
 * `textButtonYes`. Show it with `pushDialog(<InputDialog … />)`, or use `showInputDialog`.
 *
 * Yes, once `textFieldValidator` accepts the value, closes the dialog and calls
 * `handlerButtonYes`. Enter in the field does the same: the field is in a form whose submit
 * button is Yes (`type="submit"`, which `slotProps.yesButton` does not change), so Enter
 * does nothing while Yes is disabled, and in a `multiline` field it starts a new line.
 * While the validator rejects the value, the field is marked invalid and described by
 * `textFieldErrorText`, and the dialog stays open: Yes moves focus to the field, which
 * reads the error text out, and Enter, with focus in the field already, has it read out
 * by a visually hidden status region (`role="status"`). The browser's own checks of the
 * field (`required`, `type: "email"`) do not stop Yes or Enter and show no message of
 * their own: `textFieldValidator` decides. Rendered in a form of the page (without
 * pushDialog), the dialog does not submit that form.
 * No closes it and calls `handlerButtonNo`; Escape and a backdrop click
 * close it and call `onClose`.
 *
 * `textFieldHelperText` gives instructions below the field, as its description; while the
 * validator rejects the value, `textFieldErrorText` takes their place. `slotProps.textField`
 * says what the field asks for (`type`, `autoComplete`, `required`), and `slotProps.dialog`,
 * `slotProps.yesButton` and `slotProps.noButton` take props of the MUI Dialog and the
 * buttons, e.g. `role: "alertdialog"` or an `aria-describedby`.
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
 *
 * Theme: `CcInputDialog` (`defaultProps`, and `styleOverrides` for the slots of
 * InputDialogClassKey).
 */
export const InputDialog = React.memo(InputDialogRaw);
