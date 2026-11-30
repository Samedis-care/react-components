import React from "react";
import type { FileData } from "../../../../../standalone/FileUpload/Generic";
/**
 * The slots of the theme name `CcFilesGrid`, the files of a files field in a
 * grid cell (ModelDataTypeFilesRenderer): `root`, the line, and `menuButton`,
 * the button with the count of the files that opens their menu
 */
export type FilesGridClassKey = "root" | "menuButton";
/**
 * Props of FilesGrid
 * @internal
 */
export interface FilesGridProps {
    /**
     * The files to show
     */
    files: FileData[];
}
declare const _default: React.MemoExoticComponent<(props: FilesGridProps) => React.JSX.Element>;
export default _default;
