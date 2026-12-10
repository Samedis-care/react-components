import getDataUriMime from "./getDataUriMime";

/**
 * Extracts the name parameter from a data URI if present
 * @param data The data URI
 * @return The decoded file name or null
 */
const getDataUriName = (data: string): string | null => {
	const header = data.split(",")[0];
	const nameMatch = header.match(/;name=([^;,]+)/);
	if (!nameMatch || nameMatch.length < 2) return null;
	return decodeURIComponent(nameMatch[1]);
};

/**
 * Reads the charset parameter of a data URI's header
 * @param header The data URI up to its first comma
 * @return The charset as written, or null
 */
const getDataUriCharset = (header: string): string | null => {
	const charsetMatch = header.match(/;\s*charset=([^;]+)/i);
	return charsetMatch ? charsetMatch[1].trim() : null;
};

/**
 * Reads a hexadecimal digit
 * @param byte The digit's character code
 * @return Its value, or -1 if it is none
 */
const hexDigit = (byte: number): number => {
	if (byte >= 0x30 && byte <= 0x39) return byte - 0x30;
	const lower = byte | 0x20;
	if (lower >= 0x61 && lower <= 0x66) return lower - 0x61 + 10;
	return -1;
};

/**
 * Decodes the data of a data URI that is not base64, as a browser does: `%XX` is that
 * byte, a `%` that starts no such escape stays, and every other character is its UTF-8
 * bytes
 * @param text The data (after the comma)
 * @return The bytes
 */
const percentDecode = (text: string): Uint8Array<ArrayBuffer> => {
	const bytes = new TextEncoder().encode(text);
	const decoded = new Uint8Array(bytes.length);
	let length = 0;
	for (let i = 0; i < bytes.length; i++) {
		const high =
			bytes[i] === 0x25 && i + 2 < bytes.length ? hexDigit(bytes[i + 1]) : -1;
		const low = high >= 0 ? hexDigit(bytes[i + 2]) : -1;
		if (low >= 0) {
			decoded[length++] = high * 16 + low;
			i += 2;
		} else {
			decoded[length++] = bytes[i];
		}
	}
	return decoded.subarray(0, length);
};

/**
 * Decodes the data of a base64 data URI
 * @param text The data (after the comma), which may be percent-encoded
 * @return The bytes
 * @throws DOMException (InvalidCharacterError) if it is no base64
 */
const base64Decode = (text: string): Uint8Array<ArrayBuffer> => {
	const binary = atob(text.includes("%") ? decodeURIComponent(text) : text);
	const bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i++) {
		bytes[i] = binary.charCodeAt(i);
	}
	return bytes;
};

/**
 * Converts data URI to a File (preserving name) or Blob
 * @param data The data URI: `data:[<mime type>][;charset=…][;name=…][;base64],<data>`
 *             (RFC 2397). The data is base64 if the header ends in `;base64`, otherwise
 *             percent-encoded (`data:text/plain,hello%20world`). The name parameter is the
 *             URI-encoded file name.
 * @return A File if the URI has a name parameter, otherwise a Blob. Its type is the mime
 *         type with the charset parameter if there is one (`text/plain;charset=utf-8`),
 *         `text/plain` if the URI names no mime type.
 * @throws Error if the URI has no comma, its base64 data is no base64 or its name is not
 *         URI-encoded
 */
const dataToFile = (data: string): Blob => {
	// handle empty data uri
	if (data === "data:") return new Blob([new Uint8Array(0)]);

	const comma = data.indexOf(",");
	if (comma < 0) throw new Error("Invalid data uri: " + data.slice(0, 64));
	const header = data.slice(0, comma);
	const body = data.slice(comma + 1);
	const content = /;\s*base64\s*$/i.test(header)
		? base64Decode(body)
		: percentDecode(body);
	const mime = getDataUriMime(data) ?? "text/plain";
	const charset = getDataUriCharset(header);
	const type = charset ? `${mime};charset=${charset}` : mime;
	const name = getDataUriName(data);
	if (name) {
		return new File([content], name, { type });
	}
	return new Blob([content], { type });
};

export default dataToFile;
