import React from "react";
import { ImageBoxProps } from "./ImageBox";
import { GroupBoxHTMLProps } from "../../GroupBox";
import { IDownscaleProps } from "../../../utils/processImage";
import { ImageDialogEntryProps } from "./ImageDialogEntry";
import { ImageErrorHandler } from "../useImageError";
export interface MultiImageImage {
    /**
     * A unique identifier for the image: a removal or replacement finds its image by it
     */
    id: string;
    /**
     * The image: its URL (or data URI), or the image the user picked
     */
    image: string | Blob;
    /**
     * The file name of the image
     */
    name: string;
    /**
     * Is the image readonly? Disables delete and replace functionality
     */
    readOnly?: boolean;
}
/**
 * Derives the new images from the current ones. Used between MultiImage and its edit dialog
 * entries.
 * @param images The images as they are when the change is applied
 * @returns The new images, or `images` itself when nothing changes (nothing is reported then)
 */
export type MultiImageManipulationCallback = (images: MultiImageImage[]) => MultiImageImage[];
export type MultiImageProcessFile = (file: File) => Promise<File>;
export interface MultiImageProps {
    /**
     * The label of the control
     */
    label: React.ReactNode;
    /**
     * The name of this field
     */
    name?: string;
    /**
     * Fixed preview size
     * @default 256
     */
    previewSize?: number;
    /**
     * URL of the graphic on the edit dialog's add tile: a button named "Add image" that opens
     * the file picker, and adds the files dropped on it. Also shown on the page while there is
     * no image and no placeholderImage.
     */
    uploadImage: string;
    /**
     * URL of the graphic on the edit dialog's camera tile: a button named "Take photo" that
     * opens the camera, shown only when capture is set and the browser supports it
     */
    captureImage: string;
    /**
     * Placeholder image
     * Shown in normal on page control if no image present.
     * Defaults to uploadImage if not set
     */
    placeholderImage?: string;
    /**
     * The current images
     * @remarks The first of them is the primary image while primary names none of them.
     */
    images: MultiImageImage[];
    /**
     * The ID of the primary image, or null for none
     * @remarks While it is null or names no image in images, the first image is primary (none
     *          without images), and is reported as the primary through onPrimaryChange, on
     *          mount too. That repairs a stored reference whose image is gone, e.g. deleted
     *          elsewhere: a backend that deletes an image may leave the reference empty or
     *          pointing at it, and the owner stores the repaired one.
     *
     *          Except for the image the user just dropped on the page preview: it is primary
     *          under its temporary ID (see MultiImageNewIdPrefix) while images do not list it
     *          yet. An owner that lists an added image under another ID (e.g. the one it was
     *          created with) passes the primary under that ID too, or null when it refused the
     *          image; until then the first image is shown as primary.
     */
    primary: string | null;
    /**
     * Called with the whole new list after the user added, removed or replaced images
     * @param name The name of this field
     * @param newImages The images of the latest render with the change applied. A change
     *                  that finishes later (a pick being processed, a removal waiting for
     *                  onDelete) is applied to the images passed in by then, so changes that
     *                  overlap keep each other.
     */
    onChange?: (name: string | undefined, newImages: MultiImageImage[]) => void;
    /**
     * Called with the new primary image's ID
     * @param name The name of this field
     * @param primary The new primary image ID, or null when there is no image
     * @remarks Called when the user makes an image primary in the edit dialog, right after
     *          onChange when the user drops files on the page preview (with the first of them,
     *          under its temporary ID), and while primary is null or names no image in images
     *          (see primary), with the first image's ID, or null when there is none. The
     *          last is reported once for each primary and first image: not again on a render
     *          that only passes a new handler, and not when primary already is that ID (an
     *          empty field with primary null reports nothing).
     */
    onPrimaryChange?: (name: string | undefined, primary: string | null) => void;
    /**
     * Callback for delete confirmation
     * @param image The image that the user wants to delete
     * @returns Should the delete commence?
     */
    onDelete?: (image: MultiImageImage) => Promise<boolean> | boolean;
    /**
     * Called if one of the selected images couldn't be processed (e.g. an image format the browser
     * can't decode, like HEIC). If unset an error dialog is shown instead.
     */
    onError?: ImageErrorHandler;
    /**
     * Custom edit label
     */
    editLabel?: React.ReactNode;
    /**
     * The max amount of images
     */
    maxImages?: number;
    /**
     * Allow capture?
     * @see https://developer.mozilla.org/en-US/docs/Web/HTML/Attributes/capture
     */
    capture?: false | "user" | "environment";
    /**
     * Is the control read-only?
     */
    readOnly?: boolean;
    /**
     * Is the field busy, e.g. writing its changes?
     * @remarks Sets `aria-busy` on the field. While it is false, the `aria-busy` of
     *          `slotProps.groupBox` applies.
     * @default false
     */
    busy?: boolean;
    /**
     * Props for the parts of the control
     */
    slotProps?: {
        /**
         * HTML attributes for the field's frame (`GroupBox`), e.g. `aria-describedby` for an
         * error shown next to it
         */
        groupBox?: GroupBoxHTMLProps;
    };
    /**
     * MimeType to convert the image to (e.g. image/png or image/jpg)
     */
    convertImagesTo?: string;
    /**
     * Settings to downscale an image
     */
    downscale?: IDownscaleProps;
    /**
     * Hide the rotate buttons of the full-screen previews
     */
    disableRotation?: boolean;
    /**
     * Additional dialog content (e.g. how-to-box), each element a tile after the images and
     * the add tile, not an item of the images' list
     */
    additionalDialogContent?: React.ReactNode[];
    /**
     * Shown at the top of the edit dialog while that is open, e.g. the outcome of a change
     * made in it: the modal dialog hides the rest of the page from assistive technology
     * @remarks Memoize it, or every render of the owner renders MultiImage again.
     */
    dialogMessage?: React.ReactNode;
    /**
     * Called when the edit dialog opens, and when it closes: by the user, because the
     * control became read-only, or because the control unmounts
     * @param open Whether the dialog is open now
     */
    onDialogOpenChange?: (open: boolean) => void;
    /**
     * custom CSS class to apply to root
     */
    className?: string;
    /**
     * Custom CSS styles
     */
    classes?: Partial<Record<MultiImageClassKey, string>>;
    /**
     * Custom CSS styles (sub-components)
     */
    subClasses?: {
        imageBox?: ImageBoxProps["classes"];
        imageDialogEntry?: ImageDialogEntryProps["classes"];
        imageDialogEntrySubClasses?: ImageDialogEntryProps["subClasses"];
    };
}
/**
 * Slots of MultiImage (theme CcMultiImage): root (outer div), uploadInput (the hidden file
 * input), rootContainer (Grid container inside the frame), imageItem (Grid item of the page
 * preview), editLabel (the edit control), tileButton (the edit dialog's add and camera tiles)
 */
export type MultiImageClassKey = "root" | "uploadInput" | "rootContainer" | "imageItem" | "editLabel" | "tileButton";
/**
 * Prefix of the id of an image the user added. The rest of the id is the time it was added
 * and a number, which keep it unique on the page.
 */
export declare const MultiImageNewIdPrefix = "MultiImage-New-";
declare const _default: React.MemoExoticComponent<(inProps: MultiImageProps) => React.JSX.Element>;
export default _default;
