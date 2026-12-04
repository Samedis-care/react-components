import isPlainObject from "../isPlainObject";

/**
 * A copy of a record without its keys that are set to undefined, also in the plain objects it
 * holds, as JSON leaves them out: a key set to undefined is read as a key the record doesn't
 * have
 * @param record The record, left as it is
 * @returns A new record with the record's other keys. Plain objects are copied the same way,
 *          other values (arrays, Dates, Blobs, ...) are the same values.
 */
const withoutUndefined = (
	record: Record<string, unknown>,
): Record<string, unknown> => {
	const result: Record<string, unknown> = {};
	for (const key in record) {
		if (!Object.prototype.hasOwnProperty.call(record, key)) continue;
		const value = record[key];
		if (value === undefined) continue;
		result[key] = isPlainObject(value) ? withoutUndefined(value) : value;
	}
	return result;
};

export default withoutUndefined;
