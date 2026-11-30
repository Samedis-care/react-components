import { dialogActionsClasses, dialogClasses, dialogContentClasses, dialogContentTextClasses, dialogTitleClasses, styled, } from "@mui/material";
import ForcedColorsEdgeDialog from "./ForcedColorsEdgeDialog";
/**
 * ForcedColorsEdgeDialog whose title, message and buttons reflow in a narrow
 * dialog (a phone, or a window zoomed to 400%), so that nothing in it scrolls
 * sideways:
 * - a word longer than its line (a URL in an error, a long compound word)
 *   breaks (`overflow-wrap: anywhere`) in the title (the paper's
 *   `DialogTitle`), in the message (a `DialogContentText` directly in the
 *   `DialogContent`) and in the buttons' labels;
 * - the buttons of the paper's `DialogActions` wrap onto further rows,
 *   `theme.spacing(1)` apart, at the end of the row as MUI aligns them,
 *   instead of squeezing their labels.
 *
 * Other content of the `DialogContent` keeps its own layout. Takes MUI's
 * Dialog props.
 */
const ReflowDialog = styled(ForcedColorsEdgeDialog)(({ theme }) => ({
    [`& .${dialogClasses.paper} > .${dialogTitleClasses.root}, & .${dialogContentClasses.root} > .${dialogContentTextClasses.root}`]: {
        overflowWrap: "anywhere",
    },
    [`& .${dialogClasses.paper} > .${dialogActionsClasses.root}`]: {
        flexWrap: "wrap",
        rowGap: theme.spacing(1),
        overflowWrap: "anywhere",
    },
}));
export default ReflowDialog;
