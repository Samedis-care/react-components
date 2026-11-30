import React from "react";
import { MatrixCellTileProps } from "./MatrixCellTileContext";
import { MatrixTileItem as MatrixTileItemData } from "./types";
export declare const MatrixCellTileRoot: import("@emotion/styled").StyledComponent<import("@mui/system").MUIStyledCommonProps<import("@mui/material").Theme>, Pick<React.DetailedHTMLProps<React.HTMLAttributes<HTMLDivElement>, HTMLDivElement>, keyof React.ClassAttributes<HTMLDivElement> | keyof React.HTMLAttributes<HTMLDivElement>>, {}>;
/**
 * The attention ring around a highlighted entry (see highlightRing).
 */
export declare const MatrixTileHighlight: import("@emotion/styled").StyledComponent<import("@mui/system").MUIStyledCommonProps<import("@mui/material").Theme>, Pick<React.DetailedHTMLProps<React.HTMLAttributes<HTMLDivElement>, HTMLDivElement>, keyof React.ClassAttributes<HTMLDivElement> | keyof React.HTMLAttributes<HTMLDivElement>>, {}>;
export declare const MatrixTilePlaceholder: import("@emotion/styled").StyledComponent<import("@mui/system").MUIStyledCommonProps<import("@mui/material").Theme>, Pick<React.DetailedHTMLProps<React.HTMLAttributes<HTMLDivElement>, HTMLDivElement>, keyof React.ClassAttributes<HTMLDivElement> | keyof React.HTMLAttributes<HTMLDivElement>>, {}>;
declare const MatrixCellTile: <TItem extends MatrixTileItemData = MatrixTileItemData>(inProps: MatrixCellTileProps<TItem>) => React.JSX.Element;
declare const _default: typeof MatrixCellTile;
export default _default;
