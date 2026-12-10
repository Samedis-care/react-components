import React, { CSSProperties } from "react";
import { UseDropZoneParams } from "../../../utils/useDropZone";
import { ImageDotsProps } from "./ImageDots";
export interface ImageBoxProps {
    /**
     * The Image to display: its URL (or data URI), or an image the user picked
     */
    image: string | Blob;
    /**
     * The image file name
     */
    fileName?: string | null;
    /**
     * The width of the preview
     */
    width?: CSSProperties["width"];
    /**
     * The height of the preview
     */
    height?: CSSProperties["height"];
    /**
     * The custom onClick handler.
     * If not set, the image is a button named after fileName ("Open photo.jpg in full
     * screen") that opens a fullscreen preview by click, Enter or Space; focus returns to it
     * when the preview closes. The preview zooms by wheel, pinch, double-click, its zoom
     * buttons and the keys +, - and 0, and pans while zoomed in by dragging and by the arrow
     * keys
     * If set the onClick handler will be called when the box is clicked, and there is no
     * button and no fullscreen preview
     * If set to null explicitly no action will be performed and the cursor won't show clickable
     */
    onClick?: React.MouseEventHandler | null;
    /**
     * File drop handler
     */
    onFilesDropped?: UseDropZoneParams;
    /**
     * Goto next image. Optional, will show next arrow if set. On the box the arrow shows
     * while the box is hovered or holds the focus, and always on devices that cannot
     * hover; in the fullscreen preview always. Swiping the image to the left (by touch,
     * or a sideways scroll) calls it too, once per swipe.
     */
    onNextImage?: () => void;
    /**
     * Goto prev image. Optional, will show go back arrow if set. On the box the arrow shows
     * while the box is hovered or holds the focus, and always on devices that cannot
     * hover; in the fullscreen preview always. Swiping the image to the right (by touch,
     * or a sideways scroll) calls it too, once per swipe.
     */
    onPrevImage?: () => void;
    /**
     * Disable background color?
     */
    disableBackground?: boolean;
    /**
     * Hide the rotate buttons of the full-screen preview
     */
    disableRotation?: boolean;
    /**
     * Custom CSS styles to apply to root
     */
    className?: string;
    /**
     * Custom CSS styles. openButton is the button around the image that opens the
     * fullscreen preview (only rendered while onClick is not set).
     * fullScreenToolbar holds the rotate buttons (fullScreenRotateButtons) and the zoom
     * buttons (fullScreenZoomButtons) in the top left corner of the fullscreen preview.
     * While the image is zoomed in, fullScreenZoomContainer also carries the class
     * CcImageBox-zoomed (and shows the grab cursor).
     */
    classes?: Partial<Record<ImageBoxClassKey, string>>;
    /**
     * The dots (ImageDots) centred under the image in the fullscreen preview, one per image.
     * With two or more images (total > 1) the preview leaves 48px below the image for them;
     * unset, or with fewer than two images, it shows no dots and the image takes the full
     * height.
     */
    imageDots?: ImageDotsProps;
}
export interface ImageBoxRootOwnerState {
    background: boolean;
    dragging: boolean;
    clickable: boolean;
}
export interface ImageBoxStyledImageOwnerState {
    swipeLeft: boolean;
    swipeRight: boolean;
    /**
     * The image leaves 48px below it for the dots: set in the fullscreen preview while it
     * shows them (imageDots with two or more images)
     */
    imageDots: boolean;
}
export type ImageBoxClassKey = "root" | "removeBtn" | "prevBtn" | "nextBtn" | "openButton" | "fullScreenToolbar" | "fullScreenRotateButtons" | "rotateLeftBtn" | "rotateRightBtn" | "fullScreenZoomButtons" | "zoomInBtn" | "zoomOutBtn" | "resetZoomBtn" | "swipeListener" | "image" | "fullScreenDialog" | "fullScreenImageWrapper" | "fullScreenZoomContainer" | "imageDotsWrapper" | "imageDots";
declare const _default: React.MemoExoticComponent<(inProps: ImageBoxProps) => React.JSX.Element>;
export default _default;
