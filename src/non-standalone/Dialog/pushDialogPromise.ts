import type React from "react";
import type { DialogContextType } from "../../framework/DialogContextProvider";
import type { DialogPromise } from "./Utils";

/**
 * Pushes the dialog `render` returns and returns its result as a DialogPromise: the
 * helper behind the `show…Dialog` functions (internal, not exported from the package).
 * The dialog is closed when the promise settles, whatever settles it (a button, also from
 * inside its handler, Escape, `close`), so the code awaiting the promise sees the dialog
 * stack without it: a popDialog there closes the dialog below, not this one.
 * @param pushDialog The dialog context's (useDialogContext()) pushDialog function
 * @param render Returns the dialog, given the promise's resolve and reject, which close the
 *               dialog before they settle the promise
 * @param dismiss Settles the promise when `close` closes the dialog, as dismissing it does
 */
export const pushDialogPromise = <T>(
	pushDialog: DialogContextType[0],
	render: (
		resolve: (value: T) => void,
		reject: (reason?: unknown) => void,
	) => React.ReactNode,
	dismiss: (
		resolve: (value: T) => void,
		reject: (reason?: unknown) => void,
	) => void,
): DialogPromise<T> => {
	let closeDialog: (() => void) | undefined;
	let settle: (() => void) | undefined;
	const promise = new Promise<T>((resolve, reject) => {
		// closes the dialog, then settles the promise: a confirm's button settles it from inside
		// its handler, before the button closes the dialog, and the promise's reactions would
		// run before that
		const closeFirst =
			<A extends unknown[]>(settlePromise: (...args: A) => void) =>
			(...args: A) => {
				closeDialog?.();
				settlePromise(...args);
			};
		const closeAndResolve = closeFirst(resolve);
		const closeAndReject = closeFirst(reject);
		settle = () => dismiss(closeAndResolve, closeAndReject);
		closeDialog = pushDialog(render(closeAndResolve, closeAndReject));
	});
	return Object.assign(promise, {
		close: () => {
			closeDialog?.();
			settle?.();
		},
	});
};
