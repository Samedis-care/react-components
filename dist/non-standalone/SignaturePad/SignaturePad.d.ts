import React from "react";
import { SignPadProps } from "../../standalone/SignPad/index";
import { SignPadDialogProps } from "../Dialog/SignPadDialog";
/**
 * Props of SignaturePad. The tile (SignPad) gets `signature`, `signerName`,
 * `disabled`, `openInfo`, `className`, `classes`, `id`, the ARIA props and
 * `required`; the dialog (SignDialog) gets `signature`, `signerName`, `name`,
 * `penColor`, `setSignature`, `onBlur` and `canvasProps`. SignPad's
 * `openSignPad` is not one of them: the field opens its own dialog, and
 * `open`, `onOpen` and `onClose` control it.
 */
export interface SignaturePadProps extends Omit<SignPadProps, "openSignPad"> {
    /**
     * The name of the input
     */
    name?: string;
    /**
     * Props for the dialog's drawing canvas, as SignDialog's `canvasProps`:
     * e.g. an `aria-label` of your own, which replaces the canvas's name
     * "Signature area". Default: none.
     */
    canvasProps?: SignPadDialogProps["canvasProps"];
    /**
     * Use to change signature pen color
     */
    penColor?: string;
    /**
     * Callback method which returns signature base64 string. Save in the open
     * dialog calls the function of the current render, not the one of the
     * click that opened it.
     */
    setSignature?: (imageURL: string) => void;
    /**
     * A CSS class for the tile's root, as SignPad's `className`. It does not
     * reach the dialog: style that with `components.CcSignPadDialog` of a theme
     * around the field.
     */
    className?: string;
    /**
     * CSS classes for the tile's slots, as SignPad's `classes`. They do not
     * reach the dialog, whose slots have their own names (CcSignPadDialog):
     * style them with `components.CcSignPadDialog` of a theme around the field.
     */
    classes?: SignPadProps["classes"];
    /**
     * Whether the field's dialog is open, to open it from code (e.g. as soon as
     * a participant is added) as MUI Select's `open` does. The dialog shows
     * only while the field is not `disabled`. Use it with `onClose`, which
     * tells when to set it back to false, and `onOpen`, which tells when the
     * user asks to open it. Default: undefined, the field keeps the open state
     * itself: opened by the tile, closed by the dialog.
     */
    open?: boolean;
    /**
     * Called, without arguments, when the user asks to open the dialog: a
     * click on the tile, or Enter or Space on it, while the field is enabled.
     * With `open` set, the dialog opens only once `open` turns true. Default:
     * none.
     */
    onOpen?: () => void;
    /**
     * Called, without arguments, when the dialog closes while the field stays:
     * when the user closes it (Save, after `setSignature` and `onBlur`; the
     * close button, Escape, a backdrop click that closes it), and when the
     * field getting `disabled` closes it (nothing is saved then). With `open`
     * set, set it to false here, or the dialog stays open (or opens again when
     * the field is enabled again). Not called when the field unmounts.
     * Default: none.
     */
    onClose?: () => void;
}
declare const _default: React.MemoExoticComponent<(props: SignaturePadProps) => React.JSX.Element>;
export default _default;
