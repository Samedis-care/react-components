import { Grid, styled, typographyClasses } from "@mui/material";

/**
 * The row of the built-in renderers, a Grid container. The row of a
 * `selected` entry has MUI's `Mui-selected` class, the tint of a selected MUI
 * list item, and a bold label, so that its mark is not a color alone (and
 * stays in forced-colors mode, which drops the tint).
 *
 * The row is never narrower than its cells, with the label at its minimum
 * width (TreeViewRendererLabel): a row that does not fit grows wider than the
 * tree, which then scrolls sideways, and its tint spans all of it.
 */
const TreeViewRendererRow = styled(Grid)(({ theme }) => ({
	minWidth: "max-content",
	"&.Mui-selected": {
		// as on a selected ListItemButton
		backgroundColor: theme.alpha(
			(theme.vars || theme).palette.primary.main,
			(theme.vars || theme).palette.action.selectedOpacity,
		),
		// the label, the only text of the row
		[`& .${typographyClasses.root}`]: {
			fontWeight: theme.typography.fontWeightBold,
		},
	},
}));

export default TreeViewRendererRow;
