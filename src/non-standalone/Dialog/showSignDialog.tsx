import React, { useMemo } from "react";
import type { DialogContextType } from "../../framework/DialogContextProvider";
import {
	PushedDialogClose,
	PushedDialogCloseContext,
	useCloseThisDialog,
} from "../../framework/PushedDialogCloseContext";
import type { IDialogConfigSignAsync } from "./Types";
import type { DialogPromise } from "./Utils";
import { SignDialog } from "./SignPadDialog";
import { pushDialogPromise } from "./pushDialogPromise";

// a module of its own, not in Utils with the other show…Dialog helpers: the
// sign dialog imports Utils for its Clear confirmation

interface SignDialogOutcomeProps extends IDialogConfigSignAsync {
	/**
	 * Resolves showSignDialog's promise: with what Save stored, or with null
	 * when the user closes the dialog without saving
	 */
	resolve: (signature: string | null) => void;
}

/**
 * The dialog showSignDialog pushes. SignDialog closes itself through the
 * PushedDialogCloseContext around it, so the one set here, inside the pushed
 * dialog's own, learns of every close by the user, as SignaturePad's does:
 * it closes the pushed dialog and resolves with null. Save resolves first,
 * through setSignature, so its value wins.
 */
const SignDialogOutcomeInner = (props: SignDialogOutcomeProps) => {
	const { resolve, ...dialogProps } = props;
	const closeDialog = useCloseThisDialog();
	const close = useMemo<PushedDialogClose>(
		() => ({
			close: () => {
				closeDialog();
				resolve(null);
			},
			pushed: true,
		}),
		[closeDialog, resolve],
	);
	return (
		<PushedDialogCloseContext.Provider value={close}>
			<SignDialog {...dialogProps} setSignature={resolve} />
		</PushedDialogCloseContext.Provider>
	);
};

const SignDialogOutcome = React.memo(SignDialogOutcomeInner);

/**
 * Shows an awaitable sign dialog (SignDialog), as the other `show…Dialog`
 * helpers show theirs.
 * @param pushDialog The dialog context's (useDialogContext()) pushDialog function
 * @param props The dialog properties. Like every pushed dialog, the dialog
 *              shows them as they are when it is pushed: pass the signer's name
 *              then. To sign a SignaturePad field, open the field's own dialog
 *              with its `open` prop instead; that one follows the field's props
 *              and its disabled state.
 * @returns A DialogPromise: resolves with what Save stored (a PNG data URL
 *          cropped to the ink, `""` when the canvas holds no ink, or the
 *          unchanged `signature` when it was shown and not cleared), and with
 *          `null` when the user closes the dialog without saving (the close
 *          button, Escape, a backdrop click). Its `close()` closes the dialog
 *          and resolves it with `null` at once.
 * @example
 * const signature = await showSignDialog(pushDialog, {
 * 	signature: null,
 * 	signerName: "Alice Müller",
 * });
 * if (signature !== null) setFieldValue("signature", signature);
 */
export const showSignDialog = (
	pushDialog: DialogContextType[0],
	props: IDialogConfigSignAsync,
): DialogPromise<string | null> =>
	pushDialogPromise<string | null>(
		pushDialog,
		(resolve) => <SignDialogOutcome {...props} resolve={resolve} />,
		(resolve) => resolve(null),
	);
