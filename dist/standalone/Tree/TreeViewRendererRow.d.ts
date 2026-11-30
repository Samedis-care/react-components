/**
 * The row of the built-in renderers, a Grid container. The row of a
 * `selected` entry has MUI's `Mui-selected` class, the tint of a selected MUI
 * list item, and a bold label, so that its mark is not a color alone (and
 * stays in forced-colors mode, which drops the tint).
 */
declare const TreeViewRendererRow: import("@emotion/styled").StyledComponent<import("@mui/material").GridBaseProps & {
    sx?: import("@mui/system").SxProps<import("@mui/material").Theme> | undefined;
} & Omit<import("react").DetailedHTMLProps<import("react").HTMLAttributes<HTMLDivElement>, HTMLDivElement>, "sx" | keyof import("@mui/material").GridBaseProps> & import("@mui/system").MUIStyledCommonProps<import("@mui/material").Theme>, {}, {}>;
export default TreeViewRendererRow;
