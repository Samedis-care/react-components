import { buttonBaseClasses, IconButton, styled } from "@mui/material";
import focusRing from "../../utils/internal/focusRing";

/**
 * The Clear and info buttons at the end of TextFieldWithHelp and
 * PickersTextFieldWithHelp: MUI's `IconButton` with the library's keyboard
 * focus ring, a 2px outline in `palette.primary.main`, which forced colors
 * keep. MUI shows keyboard focus on an `IconButton` only by a pulsing grey
 * ripple, about 1.5:1 against the field.
 *
 * The ring runs along the outside of the button's edge, as on ColorInput's
 * open button beside them, so the ripple, which fills the button, never
 * covers it. When the theme sets `focusVisible`, MUI's ring is the one shown.
 */
const FieldAdornmentButton = styled(IconButton)(({ theme }) => ({
	[`&.${buttonBaseClasses.focusVisible}`]: focusRing(theme, 0),
}));

export default FieldAdornmentButton;
