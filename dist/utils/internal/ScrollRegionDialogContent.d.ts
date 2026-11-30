import React from "react";
/**
 * Props of ScrollRegionDialogContent
 */
export interface ScrollRegionDialogContentProps {
    /**
     * The id of the dialog's title, which names the region while the content
     * scrolls
     */
    titleId: string;
    /**
     * The dialog's content
     */
    children: React.ReactNode;
}
declare const _default: React.MemoExoticComponent<(props: ScrollRegionDialogContentProps) => React.JSX.Element>;
export default _default;
