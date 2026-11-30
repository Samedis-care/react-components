import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState, } from "react";
import SignPad from "../../standalone/SignPad/index";
import DialogContextProvider from "../../framework/DialogContextProvider";
import { PushedDialogCloseContext, } from "../../framework/PushedDialogCloseContext";
import { SignDialog } from "../Dialog/SignPadDialog";
/**
 * A signature field: a SignPad tile that opens the drawing dialog
 * (SignDialog) on click, Enter or Space; code opens it with `open`, as MUI's
 * Select opens its menu. The dialog is part of the field: it shows the
 * field's current props while open (a signer name or a value that arrives
 * later, the current `setSignature`), it gets the contexts around the field
 * (e.g. a ThemeProvider with `CcSignPadDialog` defaults), and it closes,
 * unsaved, when the field unmounts or becomes `disabled`. Escape, the close
 * button and Save close it too, and focus returns to where it was when the
 * dialog opened: the tile, when the tile opened it. The dialog and its Clear
 * confirmation render from the field itself, so no DialogContextProvider is
 * needed above it. `className` and `classes` style the tile; a theme's
 * `components.CcSignPadDialog` styles the dialog.
 */
const SignaturePad = (props) => {
    const { signature, signerName, disabled, openInfo, className, classes, 
    // the field's id, label, description and states go to the tile's button
    id, "aria-labelledby": ariaLabelledBy, "aria-describedby": ariaDescribedBy, "aria-invalid": ariaInvalid, required, 
    // the dialog's
    name, penColor, setSignature, onBlur, canvasProps, open: openProp, onOpen, onClose, } = props;
    // the open state the field keeps itself, while `open` is undefined
    const [ownOpen, setOwnOpen] = useState(false);
    // a field disabled while its dialog is open (the form turned read-only)
    // closes the dialog, as MUI's Autocomplete closes its popup while
    // read-only: nothing drawn there may be saved any more
    const open = (openProp ?? ownOpen) && !disabled;
    const onOpenRef = useRef(onOpen);
    onOpenRef.current = onOpen;
    const onCloseRef = useRef(onClose);
    onCloseRef.current = onClose;
    // the tile calls it only while enabled, so a disabled default in the theme's
    // CcSignPad props keeps the dialog closed too
    const showSignDialog = useCallback(() => {
        setOwnOpen(true);
        onOpenRef.current?.();
    }, []);
    // what SignDialog closes itself with (Save, Escape, the close button)
    const dialogClose = useMemo(() => ({
        close: () => {
            setOwnOpen(false);
            onCloseRef.current?.();
        },
        pushed: true,
    }), []);
    // whether the dialog showed as of the last commit, to tell a dialog that
    // getting disabled closed from one that was closed already. It stays
    // closed when the field is enabled again, unless `open` says otherwise
    const shownRef = useRef(open);
    useEffect(() => {
        const wasShown = shownRef.current;
        shownRef.current = open;
        if (!disabled || !wasShown)
            return;
        setOwnOpen(false);
        onCloseRef.current?.();
    }, [open, disabled]);
    return (_jsxs(_Fragment, { children: [_jsx(SignPad, { openSignPad: showSignDialog, signature: signature, signerName: signerName, disabled: disabled, openInfo: openInfo, className: className, classes: classes, id: id, "aria-labelledby": ariaLabelledBy, "aria-describedby": ariaDescribedBy, "aria-invalid": ariaInvalid, required: required }), open && (_jsx(DialogContextProvider, { children: _jsx(PushedDialogCloseContext.Provider, { value: dialogClose, children: _jsx(Suspense, { children: _jsx(SignDialog, { signature: signature, signerName: signerName, name: name, penColor: penColor, setSignature: setSignature, onBlur: onBlur, canvasProps: canvasProps }) }) }) }))] }));
};
export default React.memo(SignaturePad);
