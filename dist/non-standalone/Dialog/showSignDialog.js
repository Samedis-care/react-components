import { jsx as _jsx } from "react/jsx-runtime";
import React, { useMemo } from "react";
import { PushedDialogCloseContext, useCloseThisDialog, } from "../../framework/PushedDialogCloseContext";
import { SignDialog } from "./SignPadDialog";
import { pushDialogPromise } from "./pushDialogPromise";
/**
 * The dialog showSignDialog pushes. SignDialog closes itself through the
 * PushedDialogCloseContext around it, so the one set here, inside the pushed
 * dialog's own, learns of every close by the user, as SignaturePad's does:
 * it closes the pushed dialog and resolves with null. Save resolves first,
 * through setSignature, so its value wins.
 */
const SignDialogOutcomeInner = (props) => {
    const { resolve, ...dialogProps } = props;
    const closeDialog = useCloseThisDialog();
    const close = useMemo(() => ({
        close: () => {
            closeDialog();
            resolve(null);
        },
        pushed: true,
    }), [closeDialog, resolve]);
    return (_jsx(PushedDialogCloseContext.Provider, { value: close, children: _jsx(SignDialog, { ...dialogProps, setSignature: resolve }) }));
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
export const showSignDialog = (pushDialog, props) => pushDialogPromise(pushDialog, (resolve) => _jsx(SignDialogOutcome, { ...props, resolve: resolve }), (resolve) => resolve(null));
