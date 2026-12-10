/**
 * An `aria-describedby` that names one element first, then the ids given, each once: a
 * field's helper text, as it is shown, followed by an `aria-describedby` given in
 * `slotProps.htmlInput`, which MUI's `TextField` would let replace the helper text's id
 * @param firstId The id to name first, e.g. the helper text's
 * @param given The `aria-describedby` given, ids separated by spaces; anything else, such
 *              as `undefined` or `""`, names none
 * @returns `firstId` followed by the given ids, or the given ids alone where they already
 *          name `firstId`
 */
const mergeDescribedBy = (firstId: string, given: unknown): string => {
	const ids =
		typeof given === "string" ? given.split(/\s+/).filter(Boolean) : [];
	return (ids.includes(firstId) ? ids : [firstId, ...ids]).join(" ");
};

export default mergeDescribedBy;
