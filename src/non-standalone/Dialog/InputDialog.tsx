import React, {
	ChangeEvent,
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
	useThemeProps,
} from "@mui/material";
import combineClassNames from "../../utils/combineClassNames";
import FocusRingButton from "../../utils/internal/FocusRingButton";
import ReflowDialog from "../../utils/internal/ReflowDialog";
import ScrollRegionDialogContent from "../../utils/internal/ScrollRegionDialogContent";
import wrapperRootShouldForwardProp from "../../utils/internal/wrapperRootShouldForwardProp";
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
const Actions = styled(DialogActions, {
	name: "CcInputDialog",
	slot: "actions",
})({});
const Button = styled(FocusRingButton, {
	name: "CcInputDialog",
	slot: "button",
})({});

const InputDialogRaw = (inProps: IDialogConfigInput) => {
	const props = useThemeProps({ props: inProps, name: "CcInputDialog" });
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
	const [valid, setValid] = useState(true);
	const [value, setValue] = useState("");
	const inputRef = useRef<HTMLInputElement>(null);
	// the message is the dialog's description
	const messageId = useId();
	// the title names the dialog, and its message while that scrolls
	const titleId = useId();
	// described by the message
	const dialogProps = useDialogSlotProps(slotProps?.dialog, messageId, false);

	const updateValue = useCallback(
		(evt: ChangeEvent<HTMLInputElement>) => {
			setValue(evt.target.value);
			setValid(textFieldValidator(evt.target.value));
		},
		[textFieldValidator],
	);

	const removeDialog = React.useCallback(() => {
		closeThisDialog?.();
		if (onClose) onClose();
	}, [closeThisDialog, onClose]);

	const handleNo = React.useCallback(() => {
		closeThisDialog?.();
		handlerButtonNo();
	}, [closeThisDialog, handlerButtonNo]);

	const handleYes = React.useCallback(() => {
		if (textFieldValidator(value)) {
			closeThisDialog?.();
			handlerButtonYes(value);
		} else {
			setValid(false);
			// the field's description says what is wrong: focusing the field reads it out
			inputRef.current?.focus();
		}
	}, [value, handlerButtonYes, textFieldValidator, closeThisDialog, setValid]);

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
					helperText={
						valid
							? textFieldHelperText
							: textFieldErrorText ||
								t("non-standalone.dialog.input-dialog.invalid")
					}
					className={
						combineClassNames([
							classes?.textField,
							slotProps?.textField?.className,
						]) || undefined
					}
				/>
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
					onClick={handleYes}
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
 * `handlerButtonYes`. While the validator rejects the value, the field is marked invalid
 * and described by `textFieldErrorText`, and Yes moves focus to the field instead.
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
