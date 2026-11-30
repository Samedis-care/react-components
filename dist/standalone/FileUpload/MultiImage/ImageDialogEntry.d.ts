import React from "react";
import { ImageBoxProps } from "./ImageBox";
import { MultiImageImage, MultiImageManipulationCallback, MultiImageProcessFile, MultiImageProps } from "./MultiImage";
import { ImageErrorReporter } from "../useImageError";
export interface ImageDialogEntryProps extends Pick<MultiImageProps, "previewSize" | "disableRotation"> {
    /**
     * The image
     */
    img: MultiImageImage;
    /**
     * Is the image set to primary? The primary image's toggle button is pressed and shows a
     * filled star and "Primary image", the others show an outline star and "Set as primary
     * image"
     */
    isPrimary: boolean;
    /**
     * Applies a change to the field's images: the callback gets them as they are when this is
     * called, after a removal (once onDelete agreed) or a replacement (once the file is
     * processed), and returns the new list, or the list it got when nothing changes
     */
    changeImages: (cb: MultiImageManipulationCallback) => void;
    /**
     * Function to update primary image ID, called when the make-primary button of an image
     * that is not the primary one is activated
     * @param newId The new primary image ID
     */
    changePrimary: (newId: string) => void;
    /**
     * Process image file: decodes and converts the file that replaces the image, picked with
     * the Replace button or dropped onto the image (only the first file of a drop is used)
     */
    processFile: MultiImageProcessFile;
    /**
     * Called if processFile failed, shows the error to the user
     */
    onImageError: ImageErrorReporter;
    /**
     * Delete confirmation handler
     */
    onDelete?: MultiImageProps["onDelete"];
    /**
     * Ref for the Remove button (not rendered for a readOnly image), with which MultiImage
     * moves the keyboard focus on when the button goes away with its image
     */
    removeButtonRef?: React.Ref<HTMLButtonElement>;
    /**
     * Custom CSS class to apply to root
     */
    className?: string;
    /**
     * Custom CSS styles
     */
    classes?: Partial<Record<ImageDialogEntryClassKey, string>>;
    /**
     * Nested custom CSS styles
     */
    subClasses?: {
        imageBox?: ImageBoxProps["classes"];
    };
}
/**
 * Slots of ImageDialogEntry (theme CcImageDialogEntry): root (the Grid item), actions (the
 * row of buttons under the image), primaryButton (the make-primary toggle button), the star
 * and text inside that button: makePrimary for an image that is not the primary one
 * (outline star, "Set as primary image"), isPrimary for the primary image (filled star in
 * the primary colour, "Primary image"), and changeButtons (Replace and Remove, which wrap
 * together; not rendered for a readOnly image)
 */
export type ImageDialogEntryClassKey = "root" | "actions" | "primaryButton" | "makePrimary" | "isPrimary" | "changeButtons";
declare const _default: React.MemoExoticComponent<(inProps: ImageDialogEntryProps) => React.JSX.Element>;
export default _default;
