import React, { useMemo } from "react";
import {
	IDialogButtonConfig,
	IDialogConfigConfirm,
	IDialogConfigSimple,
} from "./Types";
import { InfoDialog } from "./InfoDialog";

const ConfirmDialogRaw = (props: IDialogConfigConfirm) => {
	const {
		title,
		message,
		onClose,
		textButtonYes,
		textButtonNo,
		handlerButtonYes,
		handlerButtonNo,
		className,
		classes,
		slotProps,
	} = props;
	const yesButton = slotProps?.yesButton;
	const noButton = slotProps?.noButton;
	const dialog = slotProps?.dialog;
	// the handlers are called without the button's close, so that a promise's resolve or
	// reject passed as a handler settles with undefined. A returned promise is still awaited.
	const buttons = useMemo(
		(): IDialogButtonConfig[] => [
			{
				text: textButtonYes,
				onClick: () => handlerButtonYes(),
				autoFocus: true,
				slotProps: { button: yesButton },
			},
			{
				text: textButtonNo,
				onClick: () => handlerButtonNo(),
				autoFocus: false,
				color: "secondary",
				slotProps: { button: noButton },
			},
		],
		[
			textButtonYes,
			textButtonNo,
			handlerButtonYes,
			handlerButtonNo,
			yesButton,
			noButton,
		],
	);
	const dialogSlotProps = useMemo(
		(): IDialogConfigSimple["slotProps"] => ({ dialog }),
		[dialog],
	);
	return (
		<InfoDialog
			title={title}
			message={message}
			onClose={onClose}
			buttons={buttons}
			className={className}
			classes={classes}
			slotProps={dialogSlotProps}
		/>
	);
};

/**
 * Yes/no question with a title and a message: an InfoDialog (an ErrorDialog) with the
 * buttons `textButtonYes` and `textButtonNo`. Show it with `pushDialog(<ConfirmDialog … />)`,
 * or use `showConfirmDialog` / `showConfirmDialogBool`.
 * Theme: `CcErrorDialog`, which styles the ErrorDialog it renders.
 */
export const ConfirmDialog = React.memo(ConfirmDialogRaw);
