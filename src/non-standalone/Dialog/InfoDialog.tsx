import React from "react";
import { ErrorDialog } from "./ErrorDialog";
import { IDialogConfigSimple } from "./Types";

const InfoDialogRaw = (props: IDialogConfigSimple) => (
	<ErrorDialog {...props} />
);

/**
 * Message dialog with a title, a message and a row of buttons: an ErrorDialog, which
 * describes the props. Show it with `pushDialog(<InfoDialog … />)`, or use `showInfoDialog`.
 * Theme: `CcErrorDialog`, which styles the ErrorDialog it renders.
 */
export const InfoDialog = React.memo(InfoDialogRaw);
