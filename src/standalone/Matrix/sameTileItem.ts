import { MatrixTileCorner, MatrixTileItem } from "./types";

const CORNERS: MatrixTileCorner[] = [
	"topLeft",
	"topRight",
	"bottomLeft",
	"bottomRight",
];

/**
 * Whether two entries' corners draw the same: corner by corner the same
 * value (Object.is), so a corners object built anew with the same adornments
 * is the same, and so are no corners and an empty object.
 * @param a The corners of one entry
 * @param b The corners of the other
 * @returns true if they draw the same
 */
export const sameTileCorners = (
	a: MatrixTileItem["corners"],
	b: MatrixTileItem["corners"],
): boolean =>
	a === b || CORNERS.every((corner) => Object.is(a?.[corner], b?.[corner]));

/**
 * How sameTileItem compares each field. It names every field of
 * MatrixTileItem, so a field added there does not compile until it is
 * compared here too.
 */
const SAME_FIELD: {
	[Field in keyof MatrixTileItem]-?: (
		a: MatrixTileItem[Field],
		b: MatrixTileItem[Field],
	) => boolean;
} = {
	key: Object.is,
	label: Object.is,
	secondaryLabel: Object.is,
	flow: Object.is,
	backgroundColor: Object.is,
	textColor: Object.is,
	dimmed: Object.is,
	highlighted: Object.is,
	corners: sameTileCorners,
	tooltip: Object.is,
};

const FIELDS = Object.keys(SAME_FIELD) as (keyof MatrixTileItem)[];

/**
 * Whether two entries draw the same: each field of MatrixTileItem is the same
 * value (Object.is), the corners corner by corner. An app's own fields are
 * not compared, the tile draws none of them.
 *
 * Lets an entry skip a render when an app maps its items anew on every render:
 * a string or a number compares by value, a React element by identity (a new
 * element, even an equal one, draws the entry again).
 * @param a One entry
 * @param b The other
 * @returns true if they draw the same
 */
const sameTileItem = (a: MatrixTileItem, b: MatrixTileItem): boolean =>
	a === b ||
	FIELDS.every((field) =>
		(SAME_FIELD[field] as (x: unknown, y: unknown) => boolean)(
			a[field],
			b[field],
		),
	);

export default sameTileItem;
