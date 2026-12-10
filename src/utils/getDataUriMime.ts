/**
 * Reads the mime type a data URI names
 * @param data The data URI: `data:[<mime type>][;<parameter>]…[;base64],<data>`
 * @returns The mime type without its parameters (`text/plain` for
 *          `data:text/plain;charset=utf-8,…`), as written. Null if the URI names none
 *          (`data:,…`, `data:;base64,…`) or has no comma.
 */
const getDataUriMime = (data: string): string | null => {
	const comma = data.indexOf(",");
	if (comma < 0) return null;
	const header = data.slice(0, comma);
	const colon = header.indexOf(":");
	if (colon < 0) return null;
	const [mime] = header.slice(colon + 1).split(";");
	return mime.trim() || null;
};

export default getDataUriMime;
