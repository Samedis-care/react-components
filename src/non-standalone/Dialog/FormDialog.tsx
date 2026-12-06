import React, { useCallback, useContext, useId } from "react";
import { PushedDialogCloseContext } from "../../framework/PushedDialogCloseContext";
import {
	DialogActions,
	DialogContentText,
	DialogTitle,
	styled,
} from "@mui/material";
import useCCThemeProps from "../../utils/internal/useCCThemeProps";
import { IDialogButtonConfig, IDialogConfigForm } from "./Types";
import useRefState from "../../utils/useRefState";
import combineClassNames from "../../utils/combineClassNames";
import { dialogButtonClose } from "./dialogButtonClose";
import { isPromiseLike } from "./isPromiseLike";
import ReflowDialog from "../../utils/internal/ReflowDialog";
import ScrollRegionDialogContent from "../../utils/internal/ScrollRegionDialogContent";
import wrapperRootShouldForwardProp from "../../utils/internal/wrapperRootShouldForwardProp";
import { useReportButtonError } from "./useReportButtonError";
import DialogButton from "./DialogButton";
import useDialogSlotProps from "./useDialogSlotProps";

// CcFormDialog is FullFormDialog's
const Root = styled(ReflowDialog, {
	name: "CcSimpleFormDialog",
	slot: "root",
	shouldForwardProp: wrapperRootShouldForwardProp,
})({});
const Title = styled(DialogTitle, {
	name: "CcSimpleFormDialog",
	slot: "title",
})({});
const Content = styled(ScrollRegionDialogContent, {
	name: "CcSimpleFormDialog",
	slot: "content",
})({});
// keeps DialogContentText's `component` prop, which styled() drops from the type
const Message = styled(DialogContentText, {
	name: "CcSimpleFormDialog",
	slot: "message",
})({}) as typeof DialogContentText;
const Actions = styled(DialogActions, {
	name: "CcSimpleFormDialog",
	slot: "actions",
})({});
const Button = styled(DialogButton, {
	name: "CcSimpleFormDialog",
	slot: "button",
})({});

const FormDialogRaw = (inProps: IDialogConfigForm) => {
	const props = useCCThemeProps({ props: inProps, name: "CcSimpleFormDialog" });
	const { onClose, className, classes, slotProps } = props;
	// not useCloseThisDialog, which throws: rendered without pushDialog (or in a
	// FullFormDialog's content, pushed: false), the dialog closes through onClose
	const pushedClose = useContext(PushedDialogCloseContext);
	const closeThisDialog = pushedClose?.pushed ? pushedClose.close : null;
	// the index of the button whose async handler runs, null while none runs. the ref part
	// guards against a second click landing before the re-render which disables the buttons.
	const {
		get: getBusyButton,
		set: setBusyButton,
		state: busyButton,
	} = useRefState<number | null>(null);
	const busy = busyButton !== null;
	// the message is the dialog's description
	const messageId = useId();
	// the title names the dialog, and its message while that scrolls
	const titleId = useId();
	const reportButtonError = useReportButtonError("FormDialog.onClick");

	// Escape and the backdrop, ignored while a button's handler runs
	const removeDialog = React.useCallback(() => {
		if (getBusyButton() !== null) return;
		closeThisDialog?.();
		if (onClose) onClose();
	}, [getBusyButton, closeThisDialog, onClose]);

	// a click on a button: runs its handler, then closes the dialog. While a handler runs,
	// the buttons look and act disabled but stay focusable, and their clicks are ignored here
	const runButton = useCallback(
		async (btn: IDialogButtonConfig, index: number) => {
			if (getBusyButton() !== null) return;
			const { close, end } = dialogButtonClose(closeThisDialog, onClose);
			try {
				if (btn.onClick) {
					setBusyButton(index);
					try {
						const result = btn.onClick(close);
						// a handler that returns no promise has ended: the dialog closes now, before
						// the code that awaits a promise the handler resolved continues
						if (isPromiseLike(result)) await result;
					} finally {
						setBusyButton(null);
					}
				}
			} catch (error) {
				// the dialog stays open with its inputs, unless the handler closed it, so
				// the user can try again; the error shows in an error dialog over it
				reportButtonError(error);
				return;
			} finally {
				// the handler closed the dialog: report it closed, also when the handler
				// failed, as nothing can close the dialog anymore
				end();
			}
			if (!btn.dontClose) close();
		},
		[getBusyButton, setBusyButton, closeThisDialog, onClose, reportButtonError],
	);

	// described by the message, aria-busy while a button's handler runs
	const dialogProps = useDialogSlotProps(slotProps?.dialog, messageId, busy);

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
				<>{props.inputs}</>
			</Content>
			<Actions className={classes?.actions}>
				{props.buttons.map((btn, index) => (
					<Button
						key={index}
						config={btn}
						index={index}
						busy={busy}
						pressed={busyButton === index}
						onRun={runButton}
						className={classes?.button}
					/>
				))}
			</Actions>
		</Root>
	);
};

/**
 * Message dialog with `inputs` under the message and a row of buttons. Not the model form
 * dialog, which is `FullFormDialog`. Show it with `pushDialog(<FormDialog … />)`.
 *
 * A button runs its `onClick` while the dialog is open, then, unless `dontClose`, closes the
 * dialog and calls `onClose`, as ErrorDialog does: at once when `onClick` returns no promise,
 * so code that awaits a promise the handler resolved continues without the dialog. `onClick`
 * gets a `close` that closes the dialog at once; `onClose` is then called once the handler
 * has ended, also with `dontClose`. Escape and a backdrop click close it and call `onClose`.
 *
 * While a returned promise is awaited, the dialog ignores clicks on its buttons, Escape and
 * the backdrop, so a handler runs once per activation. If the dialog is still shown then
 * (the handler did not call `close`), it is `aria-busy`, its buttons are `aria-disabled` with
 * MUI's disabled look, and the pressed one shows a progress spinner before its label. The
 * buttons stay focusable, so keyboard focus stays on the pressed button.
 *
 * If `onClick` throws or its promise rejects, the dialog stays open with its inputs and its
 * buttons enabled again, and `onClose` is not called (unless the handler called `close`);
 * the error is reported (captureError, source `"FormDialog.onClick"`) and shown in an error
 * dialog over the dialog, as showErrorDialog shows it.
 *
 * A message and inputs longer than the dialog scroll in the dialog's content area. While they
 * scroll, the area is a tab stop before the inputs, so keyboard users can scroll it with the
 * arrow, page, Home and End keys, and a region named by the title. Content that fits adds no
 * tab stop.
 *
 * In a narrow dialog (a phone, or a window zoomed to 400%) a word longer than its line (a
 * URL, a long compound word) breaks in the title, the message and the button labels, and
 * buttons that do not fit in one row wrap onto further rows. The inputs keep their own
 * layout.
 *
 * `slotProps.dialog` takes props of the MUI Dialog, e.g. `role: "alertdialog"` or an
 * `aria-describedby` added after the message, and a button's `slotProps.button` props of
 * its MUI Button, e.g. an `aria-describedby`.
 *
 * It closes the dialog it was pushed in, and only that one, also when dialogs were pushed
 * after it. Rendered without pushDialog, it is always open: it closes through `onClose`,
 * which has to stop rendering it.
 *
 * Theme: `CcSimpleFormDialog` (`defaultProps`, and `styleOverrides` for the slots of
 * SimpleFormDialogClassKey); `CcFormDialog` is FullFormDialog's.
 */
export const FormDialog = React.memo(FormDialogRaw);
