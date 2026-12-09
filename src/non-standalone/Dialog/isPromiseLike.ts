/**
 * Whether a dialog button's handler returned a promise, or another object with a `then`
 * method, which `await` waits for (internal; ErrorDialog, FormDialog)
 * @param value What the handler returned
 */
export const isPromiseLike = (value: unknown): value is PromiseLike<unknown> =>
	typeof value === "object" &&
	value !== null &&
	typeof (value as { then?: unknown }).then === "function";
