/**
 * Styles of an IconButton that lies over a photo: a backing of the theme's
 * `palette.background.paper` at 70% opacity, in the button's own round shape, keeps its
 * icon at 3:1 or more against any photo beneath it (WCAG 1.4.11), in MUI's light and dark
 * palettes. On hover, MUI's own hover tint is drawn over the backing. A touch screen keeps
 * `:hover` after a tap, where MUI drops the button's background: there the backing stays
 * and only the tint goes.
 */
const overlayButtonStyles = ({ theme }) => {
    const palette = (theme.vars || theme).palette;
    const backing = theme.alpha(palette.background.paper, 0.7);
    const hoverTint = theme.alpha(palette.action.active, palette.action.hoverOpacity);
    return {
        backgroundColor: backing,
        "&:hover": {
            // comes after MUI's hover rules, so it also outranks their reset to transparent
            // on a touch screen
            backgroundColor: backing,
            backgroundImage: `linear-gradient(${hoverTint}, ${hoverTint})`,
            "@media (hover: none)": {
                backgroundImage: "none",
            },
        },
    };
};
export default overlayButtonStyles;
