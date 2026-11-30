import type { Theme } from "@mui/material";
/**
 * Styles of an IconButton that lies over a photo: a backing of the theme's
 * `palette.background.paper` at 70% opacity, in the button's own round shape, keeps its
 * icon at 3:1 or more against any photo beneath it (WCAG 1.4.11), in MUI's light and dark
 * palettes. On hover, MUI's own hover tint is drawn over the backing. A touch screen keeps
 * `:hover` after a tap, where MUI drops the button's background: there the backing stays
 * and only the tint goes.
 */
declare const overlayButtonStyles: ({ theme }: {
    theme: Theme;
}) => {
    backgroundColor: string;
    "&:hover": {
        backgroundColor: string;
        backgroundImage: string;
        "@media (hover: none)": {
            backgroundImage: string;
        };
    };
};
export default overlayButtonStyles;
