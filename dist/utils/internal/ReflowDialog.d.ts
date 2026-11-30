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
declare const ReflowDialog: import("@emotion/styled").StyledComponent<import("@mui/material").DialogProps & import("@mui/system").MUIStyledCommonProps<import("@mui/material").Theme>, {}, {}>;
export default ReflowDialog;
