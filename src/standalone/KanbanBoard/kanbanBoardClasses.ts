import type { CSSObject, Theme } from "@mui/material";
import { capitalize } from "@mui/material/utils";
import type { KanbanBoardColor } from "./types";

/**
 * The custom property a column sets for its cards' edge: the column's color.
 * Its name must not end in "label" (emotion would drop it).
 */
export const CARD_COLOR_VAR = "--cc-kanban-board-card-color";

/**
 * The data attribute (`data-kanban-card-id`) of a card's button or link,
 * holding the card's id: the board finds a card by it after a render
 * re-created the card's element (see useFocusFollowsCard)
 */
export const CARD_ID_ATTRIBUTE = "data-kanban-card-id";

/**
 * The class of a column for its color, `CcKanbanBoard-color<Color>`
 * @param color The column's color
 * @returns The class, or undefined for the default color, which needs none
 */
export const columnColorClass = (
	color: KanbanBoardColor | undefined,
): string | undefined =>
	color && color !== "default"
		? `CcKanbanBoard-color${capitalize(color)}`
		: undefined;

/**
 * The palette colors of the theme: its entries with a `main` color (primary,
 * secondary, error, warning, info, success and the custom ones)
 * @param theme The theme
 * @returns The keys of those entries
 */
const paletteColors = (theme: Theme): string[] =>
	Object.entries(theme.palette)
		.filter(
			([, value]) =>
				value != null &&
				typeof value === "object" &&
				typeof (value as { main?: unknown }).main === "string",
		)
		.map(([key]) => key);

/**
 * The rules of the column slot that set its cards' edge color: the neutral
 * default, and for each palette color the class `CcKanbanBoard-color<Color>`.
 * Read through `theme.vars` where the theme has CSS variables, so the colors
 * follow its color schemes.
 * @param theme The theme
 * @returns The rules
 */
export const columnColorRules = (theme: Theme): CSSObject => {
	const palette = (theme.vars ?? theme).palette as unknown as Record<
		string,
		{ main?: string }
	> & { grey: Record<number, string> };
	const rules: CSSObject = { [CARD_COLOR_VAR]: palette.grey[400] };
	for (const color of paletteColors(theme)) {
		const main = palette[color]?.main;
		if (!main) continue;
		rules[`&.${columnColorClass(color as KanbanBoardColor)}`] = {
			[CARD_COLOR_VAR]: main,
		};
	}
	return rules;
};
