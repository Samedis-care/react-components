import React, { useMemo } from "react";
import { IDialogButtonConfig, IDialogConfigConfirm } from "./Types";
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
	} = props;
	// the handlers are called without the button's close, so that a promise's resolve or
	// reject passed as a handler settles with undefined. A returned promise is still awaited.
	const buttons = useMemo(
		(): IDialogButtonConfig[] => [
			{
				text: textButtonYes,
				onClick: () => handlerButtonYes(),
				autoFocus: true,
			},
			{
				text: textButtonNo,
				onClick: () => handlerButtonNo(),
				autoFocus: false,
				color: "secondary",
			},
		],
		[textButtonYes, textButtonNo, handlerButtonYes, handlerButtonNo],
	);
	return (
		<InfoDialog
			title={title}
			message={message}
			onClose={onClose}
			buttons={buttons}
			className={className}
			classes={classes}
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
