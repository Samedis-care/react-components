import type { TFunction } from "i18next";
import isRecordNotFoundError from "../../backend-integration/Connector/isRecordNotFoundError";

/**
 * The owner's handler of a selected record that failed to load (a backend selector's
 * `onLoadError`)
 * @param error The error loading or converting the record raised
 * @param id The id of the record
 * @returns A label for the entry; null to drop the id; undefined or "" for the default label
 */
export type SelectedLoadErrorHandler = (
	error: Error,
	id: string,
) => string | null | undefined;

/**
 * The label of a selected entry whose record failed to load
 * @param id The entry's id
 * @param err The error loading the record raised
 * @param onLoadError The owner's handler, which labels or drops the entry
 * @param t The library's translate function
 * @returns The label, or null to drop the entry: only a handler's null drops it. Without a
 *          handler, or for a handler's undefined or "", the entry is labelled
 *          "Unknown entry" if the backend did not return its record
 *          (isRecordNotFoundError), else "Error while fetching data".
 * @remarks The error itself goes to the console: its message is technical.
 */
const getSelectedLoadErrorLabel = (
	id: string,
	err: Error,
	onLoadError: SelectedLoadErrorHandler | undefined,
	t: TFunction,
): string | null => {
	// eslint-disable-next-line no-console
	console.warn(
		"[Components-Care] [Selector] Could not load selected record " + id + ":",
		err,
	);
	const label = onLoadError?.(err, id);
	if (label === null) return null;
	if (label) return label;
	return t(
		isRecordNotFoundError(err)
			? "backend-components.selector.unknown-entry"
			: "backend-components.selector.loading-error",
	);
};

export default getSelectedLoadErrorLabel;
