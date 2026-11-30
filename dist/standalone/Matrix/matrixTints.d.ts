import { Theme } from "@mui/material";
/**
 * The tint of a cell inside the range the pointer is sweeping. It replaces
 * the column's tint. Light enough that the highlight ring keeps 3:1 on it in
 * MUI's default palette; the frame around the range (selectionColorVars) is
 * what sets the range apart from the cells around it.
 */
export declare const selectionTint: (theme: Theme) => string;
/**
 * The label colors of the "current" and "accent" column headers, as the
 * custom properties the header labels read.
 * @remarks Set once on the grid root: the search for a readable color would
 * otherwise run in the style of every one of up to 400 header labels.
 */
export declare const columnLabelColorVars: (theme: Theme) => {
    "--cc-matrix-current-label-color": string;
    "--cc-matrix-accent-label-color": string;
};
/**
 * The color of the frame around the range the pointer is sweeping, as the
 * custom property the body cells read: info.main (the hue of the range's
 * tint), darkened (on a dark theme: lightened) until it has 3:1 (WCAG 1.4.11)
 * on every color around the range — the paper, each column's tint, the lines
 * between the cells — and on the range's own tint. In forced colors it is the
 * Highlight system color, which the browser keeps.
 * @remarks Set once on the grid root, as columnLabelColorVars.
 */
export declare const selectionColorVars: (theme: Theme) => {
    "--cc-matrix-selection-color": string;
    "@media (forced-colors: active)": {
        "--cc-matrix-selection-color": string;
    };
};
/** Translucent tints for the cells that scroll (body cells). */
export declare const columnTintStyles: (theme: Theme) => {
    [x: string]: {
        backgroundColor: string;
    };
};
/**
 * Opaque tints for the sticky cells: a gradient of one flat color, layered over
 * the opaque paper background, tints the cell without making it see-through.
 */
export declare const stickyColumnTintStyles: (theme: Theme, accentExtra?: Record<string, string>) => {
    [x: string]: string | {
        backgroundImage: string;
    };
    backgroundColor: string;
};
/** One divider line on the right and the bottom of a cell. */
export declare const cellBorders: (theme: Theme) => {
    borderRight: string;
    borderBottom: string;
};
/**
 * The attention ring around a highlighted entry, and around the "+N" marker
 * when an entry it stands for is highlighted, as the styles of the element it
 * is drawn around.
 *
 * The ring is warning.main, darkened (on a dark theme: lightened) until it has
 * 3:1 (WCAG 1.4.11) on today's column, whose tint is its own color, and on a
 * cell of the range the pointer is sweeping. A line of the grid's background
 * between the element and the ring keeps the ring apart from the element's
 * fill, whatever its color (an orange entry in an orange ring).
 * Forced colors drop box shadows: there the ring is an outline in the
 * Highlight system color.
 * @remarks A STATIC ring on purpose: an infinite CSS animation keeps the
 * compositor awake and drains battery on tablets as long as the grid is open.
 * A solid ring highlights just as clearly at zero cost.
 */
export declare const highlightRing: (theme: Theme) => {
    boxShadow: string;
    "@media (forced-colors: active)": {
        outline: string;
    };
};
/**
 * The focus ring of an entry (a split entry or a diagonal pair). It lies just
 * outside the entry, in the tile's padding, so it stands out from the grid's
 * background whatever the entry's fill is. A line of that background inside it
 * keeps it apart from the fill where something else surrounds the entry: the
 * highlight ring, the other entry of a split pair.
 */
export declare const entryFocusRing: (theme: Theme) => {
    outline: string;
    outlineOffset: number;
    boxShadow: string;
};
