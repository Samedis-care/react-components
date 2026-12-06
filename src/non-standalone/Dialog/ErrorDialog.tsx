import React, { useCallback, useContext, useId } from "react";
import { PushedDialogCloseContext } from "../../framework/PushedDialogCloseContext";
import {
	DialogActions,
	DialogContentText,
	DialogTitle,
	styled,
} from "@mui/material";
import useCCThemeProps from "../../utils/internal/useCCThemeProps";
import { IDialogButtonConfig, IDialogConfigSimple } from "./Types";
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

const Root = styled(ReflowDialog, {
	name: "CcErrorDialog",
	slot: "root",
	shouldForwardProp: wrapperRootShouldForwardProp,
})({});
const Title = styled(DialogTitle, { name: "CcErrorDialog", slot: "title" })({});
const Content = styled(ScrollRegionDialogContent, {
	name: "CcErrorDialog",
	slot: "content",
})({});
// keeps DialogContentText's `component` prop, which styled() drops from the type
const Message = styled(DialogContentText, {
	name: "CcErrorDialog",
	slot: "message",
})({}) as typeof DialogContentText;
const Actions = styled(DialogActions, {
	name: "CcErrorDialog",
	slot: "actions",
})({});
const Button = styled(DialogButton, {
	name: "CcErrorDialog",
	slot: "button",
})({});

const ErrorDialogRaw = (inProps: IDialogConfigSimple) => {
	const props = useCCThemeProps({ props: inProps, name: "CcErrorDialog" });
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
	const reportButtonError = useReportButtonError("ErrorDialog.onClick");

	const removeDialog = React.useCallback(() => {
		closeThisDialog?.();
		if (onClose) onClose();
	}, [closeThisDialog, onClose]);

	const handleClose = React.useCallback(() => {
		if (getBusyButton() !== null) return;
		removeDialog();
	}, [getBusyButton, removeDialog]);

	// a click on a button: runs its handler, then closes the dialog. While a handler runs,
	// the buttons look and act disabled but stay focusable, and their clicks are ignored here
	const runButton = useCallback(
		async (data: IDialogButtonConfig, index: number) => {
			if (getBusyButton() !== null) return;
			const { close, end } = dialogButtonClose(closeThisDialog, onClose);
			try {
				if (data.onClick) {
					setBusyButton(index);
					try {
						const result = data.onClick(close);
						// a handler that returns no promise has ended: the dialog closes now, before
						// the code that awaits a promise the handler resolved continues
						if (isPromiseLike(result)) await result;
					} finally {
						setBusyButton(null);
					}
				}
			} catch (error) {
				// the dialog stays open, unless the handler closed it, so the user can try
				// again; the error shows in an error dialog over it
				reportButtonError(error);
				return;
			} finally {
				// the handler closed the dialog: report it closed, also when the handler
				// failed, as nothing can close the dialog anymore
				end();
			}
			if (!data.dontClose) close();
		},
		[getBusyButton, setBusyButton, closeThisDialog, onClose, reportButtonError],
	);

	// described by the message, aria-busy while a button's handler runs
	const dialogProps = useDialogSlotProps(slotProps?.dialog, messageId, busy);

	return (
		<Root
			{...dialogProps}
			open={true}
			onClose={handleClose}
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
				{/* a <div>, not MUI's <p> or a <span>: the message may be block content */}
				<Message component={"div"} id={messageId} className={classes?.message}>
					{props.message}
				</Message>
			</Content>
			<Actions className={classes?.actions}>
				{props.buttons.map((data, index) => (
					<Button
						key={index}
						config={data}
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
 * Message dialog with a title, a message and a row of buttons; InfoDialog and ConfirmDialog
 * render it. Show it with `pushDialog(<ErrorDialog … />)`, or use `showErrorDialog` /
 * `showInfoDialog`.
 *
 * A button runs its `onClick` while the dialog is open, then, unless `dontClose`, closes the
 * dialog and calls `onClose`: at once when `onClick` returns no promise, so code that awaits a
 * promise the handler resolved continues without the dialog (a `popDialog` there closes the
 * dialog below). While a returned promise is awaited, the dialog is `aria-busy`,
 * its buttons are `aria-disabled` and ignore clicks, the pressed one shows a progress spinner
 * before its label, and Escape and the backdrop are ignored. The buttons stay focusable, so
 * keyboard focus stays on the pressed button. `onClick` gets a `close` that closes the dialog
 * at once; `onClose` is then called once the handler has ended, also with `dontClose`. Escape
 * and a backdrop click close it and call `onClose`.
 * If `onClick` throws or its promise rejects, the dialog stays open with its buttons enabled
 * again and `onClose` is not called (unless the handler called `close`); the error is
 * reported (captureError, source `"ErrorDialog.onClick"`) and shown in an error dialog over
 * the dialog, as showErrorDialog shows it.
 * A message longer than the dialog scrolls in the dialog's content area. While it scrolls,
 * the area is a tab stop before the buttons, so keyboard users can scroll it with the arrow,
 * page, Home and End keys, and a region named by the title. A message that fits adds no tab
 * stop.
 * In a narrow dialog (a phone, or a window zoomed to 400%) a word longer than its line (a
 * URL, a long compound word) breaks in the title, the message and the button labels, and
 * buttons that do not fit in one row wrap onto further rows, so nothing scrolls sideways.
 * `slotProps.dialog` takes props of the MUI Dialog, e.g. `role: "alertdialog"` or an
 * `aria-describedby` added after the message, and a button's `slotProps.button` props of
 * its MUI Button, e.g. an `aria-describedby`.
 * It closes the dialog it was pushed in, and only that one, also when dialogs were pushed
 * after it. Rendered without pushDialog, it is always open: it closes through `onClose`,
 * which has to stop rendering it.
 * Theme: `CcErrorDialog` (`defaultProps`, and `styleOverrides` for the slots of
 * ErrorDialogClassKey), also for InfoDialog, ConfirmDialog and showErrorDialog's dialog,
 * which render an ErrorDialog.
 */
export const ErrorDialog = React.memo(ErrorDialogRaw);
