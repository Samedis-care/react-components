import { Radio, styled } from "@mui/material";
import focusRing from "./focusRing";

/**
 * MUI's Radio with CC's keyboard focus ring around its circle (the icon's outer
 * circle), where MUI draws the ring of the theme's `focusVisible`: a round 2px solid
 * outline in `palette.primary.main`, 2px outside the icon. Forced colors keep it.
 * MUI's focus ripple stays, and a mouse click shows no ring.
 *
 * When the theme sets MUI's `focusVisible` option, MUI's own ring is the one shown.
 *
 * Takes MUI's Radio props. FocusRingCheckbox is the checkbox with this ring.
 */
const FocusRingRadio = styled(Radio)(({ theme }) => ({
	"&.Mui-focusVisible svg:first-of-type": {
		borderRadius: "50%",
		...focusRing(theme, 2),
	},
}));

export default FocusRingRadio;
