import { CcErrorNames } from "../../framework/ErrorReporting";
import type BackendError from "./BackendError";

/**
 * Whether an error that loading a record failed with says that the backend has no record
 * with the requested id (or none the user may see)
 * @param error The error, e.g. the one a backend selector's `onLoadError` gets
 * @returns true for the RequestBatchingError of a batched load (the batch did not return
 *          the record) and for a BackendError with the HTTP status 404 (a load without
 *          batching), false for any other error
 * @remarks A BackendError has a status only if it was made with the response: a connector's
 *          response processor passes the response to BackendError for it.
 */
const isRecordNotFoundError = (error: Error): boolean =>
	error.name === CcErrorNames.RequestBatchingError ||
	(error.name === CcErrorNames.BackendError &&
		(error as BackendError).status === 404);

export default isRecordNotFoundError;
