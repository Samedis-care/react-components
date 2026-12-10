import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import React, { useCallback, useLayoutEffect, useRef, useState } from "react";
import { alpha, Box, Button, Grid, IconButton, styled, Tooltip, Typography, useThemeProps, } from "@mui/material";
import { AttachFile, FileUpload as UploadIcon, Person, CameraAlt as CameraIcon, } from "@mui/icons-material";
import ImagePreviewDialog from "./ImagePreviewDialog";
import combineClassNames from "../../../utils/combineClassNames";
import processImage from "../../../utils/processImage";
import { assertImageDecodes } from "../../../utils/imageCanvas";
import GroupBox from "../../GroupBox";
import useCCTranslations from "../../../utils/useCCTranslations";
import { ImageFileIcon } from "../FileIcons";
import replaceFileExt from "../../../utils/replaceFileExt";
import useObjectUrl from "../../../utils/useObjectUrl";
import getCanImageCapture from "../../../utils/getCanImageCapture";
import useImageError from "../useImageError";
/**
 * The frame of the normal and modern variants. As its parent's only element child it fills
 * the parent wherever the parent's height is definite (a sized box, a Grid item stretched to
 * its row), and the picture is shrunk to the space in it. It takes over its parent's
 * `max-height`, so that in a parent with a max-height the frame stops there and the picture
 * shrinks to fit it.
 */
const Frame = styled(GroupBox)({
    maxHeight: "inherit",
    // Only as the only child: a full-height frame would push helper text next
    // to it out of the parent. :where() keeps the rule at zero specificity, so
    // a height from the theme or a styled() wrapper wins. The leading * stops
    // emotion from reading the selector as a pseudo-class of the frame (which
    // would add the frame's class again).
    "*:where(&:only-child)": {
        height: "100%",
    },
});
const RootClassic = styled(Grid, {
    name: "CcImageSelector",
    slot: "rootClassic",
})(({ theme }) => ({
    width: `calc(100% - ${theme.spacing(2)})`,
    height: `calc(100% - ${theme.spacing(2)})`,
    marginTop: theme.spacing(2),
}));
/**
 * The modern variant's root. `CcImageSelector-readOnly` while it is read-only: nothing in it
 * uploads, so it shows no pointer.
 */
const RootModern = styled(Grid, {
    name: "CcImageSelector",
    slot: "rootModern",
})({
    cursor: "pointer",
    height: "100%",
    "&.CcImageSelector-readOnly": {
        cursor: "auto",
    },
});
const ImageWrapper = styled(Grid, {
    name: "CcImageSelector",
    slot: "imgWrapper",
})({
    maxHeight: "100%",
});
const PreviewClassic = styled("img", {
    name: "CcImageSelector",
    slot: "previewClassic",
})(({ theme }) => ({
    objectFit: "contain",
    display: "block",
    width: `calc(100% - ${theme.spacing(2)})`,
    height: `calc(100% - ${theme.spacing(2)})`,
}));
/**
 * The modern variant's picture, whose click opens the preview, or its placeholder
 * (`CcImageSelector-placeholder`), whose click is the field's: it opens the file dialog, and
 * in read-only does nothing, so it takes the field's cursor.
 */
const PreviewModern = styled("img", {
    name: "CcImageSelector",
    slot: "previewModern",
})({
    objectFit: "contain",
    display: "block",
    width: "100%",
    height: "100%",
    cursor: "pointer",
    "&.CcImageSelector-placeholder": {
        cursor: "inherit",
    },
});
const ChangeEventHelper = styled("input", {
    name: "CcImageSelector",
    slot: "changeEventHelper",
})({
    display: "none",
});
const ModernUploadLabel = styled(Typography, {
    name: "CcImageSelector",
    slot: "modernUploadLabel",
})(({ theme }) => ({
    display: "block",
    color: theme.palette.action.disabled,
}));
/**
 * The empty modern field's upload control: a button around its call to action that looks
 * like the text, with an outline on keyboard focus
 */
const ModernUploadButton = styled("button", {
    name: "CcImageSelector",
    slot: "modernUploadButton",
})(({ theme }) => ({
    display: "block",
    width: "100%",
    margin: 0,
    padding: 0,
    border: 0,
    borderRadius: theme.shape.borderRadius,
    background: "none",
    color: "inherit",
    font: "inherit",
    letterSpacing: "inherit",
    textAlign: "inherit",
    cursor: "pointer",
    "&:focus-visible": {
        outline: `2px solid ${theme.palette.primary.main}`,
        outlineOffset: 2,
    },
}));
/**
 * What the empty read-only modern field says instead of its call to action
 */
const ModernNoImageLabel = styled(Typography, {
    name: "CcImageSelector",
    slot: "modernNoImageLabel",
})({});
const ModernFullHeightBox = styled(Box, {
    name: "CcImageSelector",
    slot: "modernFullHeightBox",
})({
    height: "100%",
});
const ModernFullHeightGrid = styled(Grid, {
    name: "CcImageSelector",
    slot: "modernFullHeightGrid",
})({
    height: "100%",
});
const ModernFormatsLabel = styled(Typography, {
    name: "CcImageSelector",
    slot: "modernFormatsLabel",
})(({ theme }) => ({
    color: theme.palette.action.disabled,
}));
const ModernFormatIcon = styled(ImageFileIcon, {
    name: "CcImageSelector",
    slot: "modernFormatIcon",
})(({ theme }) => ({
    color: theme.palette.action.disabled,
}));
const PfpRoot = styled("div", {
    name: "CcImageSelector",
    slot: "pfpRoot",
})({
    height: "100%",
});
const PfpIconButton = styled(IconButton, {
    name: "CcImageSelector",
    slot: "pfpIconBtn",
})({
    width: "100%",
    height: "100%",
    margin: 2, // borderSize in pfpImg * 2
    padding: 0,
});
const pfpImageStyles = ({ theme }) => ({
    width: "100%",
    height: "100%",
    border: `1px lightgray solid`,
    borderRadius: "50%",
    boxShadow: theme.shadows[4],
    textOverflow: "ellipsis",
    overflow: "hidden",
    display: "flex",
    alignItems: "center",
    aspectRatio: "1/1",
});
const PfpImage = styled("img", { name: "CcImageSelector", slot: "pfpImg" })(pfpImageStyles);
const PfpImagePlaceholder = styled(Person, {
    name: "CcImageSelector",
    slot: "pfpImgPlaceholder",
})(pfpImageStyles);
const ModernUploadControlsWrapper = styled(Grid, {
    name: "CcImageSelector",
    slot: "modernUploadControlsWrapper",
})(({ theme }) => ({
    position: "absolute",
    bottom: theme.spacing(2),
    right: theme.spacing(2),
    backgroundColor: alpha(theme.palette.background.paper, 0.7),
}));
const ModernUploadControlUpload = styled(IconButton, {
    name: "CcImageSelector",
    slot: "modernUploadControlUpload",
})(({ theme }) => ({
    borderRadius: theme.shape.borderRadius,
    border: `1px solid ${theme.palette.divider}`,
}));
const ImageSelector = (inProps) => {
    const props = useThemeProps({ props: inProps, name: "CcImageSelector" });
    const { convertImagesTo, downscale, name, value, readOnly, capture, onChange, postEditCallback, onError, disableRotation, placeholder, classes, className, } = props;
    const variant = props.variant ?? "normal";
    const fileRef = useRef(null);
    const src = useObjectUrl(value);
    const { t } = useCCTranslations();
    const handleImageError = useImageError("ImageSelector.processFile", onError);
    const processFile = useCallback(async (file) => {
        if (!onChange)
            return;
        let processedImage;
        try {
            let image = file;
            if (postEditCallback) {
                // the callback (often a dialog that shows the image) gets only an image the
                // browser can decode: anything else is reported below, as a failed processing
                await assertImageDecodes(file);
                let edited;
                try {
                    edited = await postEditCallback(file);
                }
                catch (e) {
                    // probably user cancel
                    // eslint-disable-next-line no-console
                    console.error("[Components-Care] [ImageSelector] Post edit callback with error (or cancellation)", e);
                    return;
                }
                image =
                    edited instanceof File
                        ? edited
                        : new File([edited], edited.type === file.type
                            ? file.name
                            : replaceFileExt(file.name, edited.type), { type: edited.type });
            }
            processedImage = await processImage(image, convertImagesTo, downscale);
        }
        catch (e) {
            // the image couldn't be read or the browser couldn't decode it
            handleImageError(e);
            return;
        }
        onChange(name, processedImage);
    }, [
        onChange,
        name,
        postEditCallback,
        convertImagesTo,
        downscale,
        handleImageError,
    ]);
    const handleFileChange = useCallback(async (evt) => {
        const elem = evt.currentTarget;
        const file = elem.files?.[0];
        // cleared on every pick, before anything is awaited: browsers fire no change event
        // for a selection equal to the input's current one, so picking the same image again
        // (after a cancelled edit, an error or a change the owner did not apply) would do
        // nothing
        elem.value = "";
        if (!file)
            return;
        await processFile(file);
    }, [processFile]);
    // upload click handler
    const handleUpload = useCallback(() => {
        const elem = fileRef.current;
        if (!elem)
            return;
        elem.removeAttribute("capture");
        elem.click();
    }, []);
    const captureEnabled = capture && capture !== "false" && getCanImageCapture();
    const handleUploadCapture = useCallback(() => {
        const elem = fileRef.current;
        if (!elem)
            return;
        if (capture && capture !== "false") {
            elem.setAttribute("capture", capture);
        }
        elem.click();
    }, [capture]);
    const handleDrop = useCallback(async (evt) => {
        if (readOnly)
            return;
        evt.preventDefault();
        const file = evt.dataTransfer?.files[0];
        if (!file)
            return;
        await processFile(file);
    }, [readOnly, processFile]);
    const handleDragOver = useCallback((evt) => {
        if (readOnly)
            return;
        evt.preventDefault();
    }, [readOnly]);
    // The empty modern field's button is replaced by the image once a pick is applied (or by
    // the placeholder once one is set). If it had focus then, focus moves on to the image's
    // upload button instead of to the page.
    const modernUploadButtonRef = useRef(null);
    const modernImageUploadRef = useRef(null);
    const refocusUploadRef = useRef(false);
    const setModernUploadButton = useCallback((elem) => {
        const prev = modernUploadButtonRef.current;
        modernUploadButtonRef.current = elem;
        // React detaches a ref before it removes the element, so the focus is still on it here
        if (!elem && prev && prev.ownerDocument.activeElement === prev) {
            refocusUploadRef.current = true;
        }
    }, []);
    const showsModernUploadButton = variant === "modern" && !value && !placeholder && !readOnly;
    useLayoutEffect(() => {
        if (showsModernUploadButton || !refocusUploadRef.current)
            return;
        refocusUploadRef.current = false;
        const target = modernImageUploadRef.current;
        if (!target)
            return;
        // only take over focus that was lost with the button, never move it away from elsewhere
        const active = target.ownerDocument.activeElement;
        if (active && active !== target.ownerDocument.body && active.isConnected)
            return;
        target.focus();
    }, [showsModernUploadButton]);
    const [showPreviewDialog, setShowPreviewDialog] = useState(false);
    const handlePreviewDialog = useCallback(() => {
        setShowPreviewDialog(true);
    }, []);
    const handlePreviewDialogClose = useCallback(() => {
        setShowPreviewDialog(false);
    }, []);
    const previewDialog = variant === "modern" && (_jsx(ImagePreviewDialog, { src: src ?? "", alt: props.alt, open: showPreviewDialog, onClose: handlePreviewDialogClose, disableRotation: disableRotation }));
    // render component
    if (variant === "normal") {
        return (_jsx(Frame, { label: props.label, smallLabel: props.smallLabel, required: props.required, dirty: props.dirty, error: props.error, warning: props.warning, className: className, children: _jsxs(RootClassic, { container: true, spacing: 2, sx: {
                    flexDirection: "column",
                    alignContent: "flex-start",
                    alignItems: "stretch",
                    justifyContent: "center",
                }, wrap: "nowrap", className: classes?.rootClassic, onDrop: handleDrop, onDragOver: handleDragOver, children: [!props.readOnly && (_jsxs(Grid, { container: true, spacing: 1, children: [_jsx(Grid, { children: _jsx(Button, { startIcon: _jsx(AttachFile, {}), variant: "contained", color: "primary", name: props.name, onClick: handleUpload, onBlur: props.onBlur, children: props.uploadLabel || t("standalone.file-upload.upload") }) }), captureEnabled && (_jsx(Grid, { children: _jsx(Button, { startIcon: _jsx(AttachFile, {}), variant: "contained", color: "primary", name: props.name, onClick: handleUploadCapture, onBlur: props.onBlur, children: props.uploadLabelCapture ||
                                        t("standalone.file-upload.upload-capture.image") }) })), _jsx(ChangeEventHelper, { type: "file", accept: "image/*", ref: fileRef, onChange: handleFileChange, className: classes?.changeEventHelper })] }, "upload")), _jsx(ImageWrapper, { size: "grow", className: classes?.imgWrapper, children: value ? (_jsx(PreviewClassic, { src: src, alt: props.alt, className: classes?.previewClassic })) : (placeholder && (_jsx(PreviewClassic, { src: placeholder, alt: "", className: classes?.previewClassic }))) }, "image")] }) }));
    }
    else if (variant === "modern") {
        const modernUploadLabel = (_jsx(ModernUploadLabel, { component: "span", variant: "h5", className: classes?.modernUploadLabel, align: "center", children: props.uploadLabel ?? t("standalone.file-upload.upload-modern") ?? "" }));
        const modernPicture = value ? (_jsx(PreviewModern, { src: src, alt: props.alt, onClick: handlePreviewDialog, className: classes?.previewModern })) : (_jsx(PreviewModern, { src: placeholder, alt: "", "aria-label": undefined, onClick: readOnly ? undefined : handleUpload, className: combineClassNames([
                classes?.previewModern,
                "CcImageSelector-placeholder",
            ]) }));
        return (_jsxs(_Fragment, { children: [previewDialog, _jsx(Frame, { label: props.label, smallLabel: props.smallLabel, required: props.required, dirty: props.dirty, error: props.error, warning: props.warning, className: className, children: _jsxs(RootModern, { container: true, spacing: 0, sx: {
                            flexDirection: "column",
                            alignContent: "flex-start",
                            alignItems: "stretch",
                            justifyContent: "center",
                        }, wrap: "nowrap", className: combineClassNames([
                            classes?.rootModern,
                            readOnly && "CcImageSelector-readOnly",
                        ]), onDrop: handleDrop, onDragOver: handleDragOver, children: [!props.readOnly && (_jsx(ChangeEventHelper, { type: "file", accept: "image/*", ref: fileRef, onChange: handleFileChange, className: classes?.changeEventHelper })), _jsx(ImageWrapper, { size: "grow", className: classes?.imgWrapper, onBlur: props.onBlur, "data-name": props.name, children: value || placeholder ? (readOnly ? (
                                // nothing uploads: no drag and drop hint and no upload buttons
                                modernPicture) : (_jsxs(_Fragment, { children: [_jsx(Tooltip, { title: props.uploadLabel ??
                                                t("standalone.file-upload.upload-modern-dnd") ??
                                                "", children: modernPicture }), _jsxs(ModernUploadControlsWrapper, { container: true, spacing: 1, children: [_jsx(Grid, { children: _jsx(Tooltip, { title: t("standalone.file-upload.upload-modern-btn"), children: _jsx(ModernUploadControlUpload, { ref: modernImageUploadRef, onClick: handleUpload, children: _jsx(UploadIcon, {}) }) }) }), captureEnabled && (_jsx(Grid, { children: _jsx(Tooltip, { title: t("standalone.file-upload.upload-modern-btn-capture.image"), children: _jsx(ModernUploadControlUpload, { onClick: handleUploadCapture, children: _jsx(CameraIcon, {}) }) }) }))] })] }))) : readOnly ? (_jsx(ModernNoImageLabel, { className: classes?.modernNoImageLabel, children: t("standalone.file-upload.no-image") })) : (_jsx(ModernFullHeightBox, { sx: { px: 2 }, className: classes?.modernFullHeightBox, children: _jsxs(ModernFullHeightGrid, { container: true, onClick: handleUpload, sx: { flexDirection: "column" }, spacing: 0, className: classes?.modernFullHeightGrid, children: [_jsx(Grid, { container: true, sx: {
                                                    flexDirection: "column",
                                                    justifyContent: "space-around",
                                                }, wrap: "nowrap", size: "grow", children: _jsx(Grid, { children: _jsx(ModernUploadButton, { ref: setModernUploadButton, type: "button", name: props.name, className: classes?.modernUploadButton, children: modernUploadLabel }) }) }), _jsx(Grid, { children: _jsxs(Grid, { container: true, wrap: "nowrap", spacing: 0, sx: { justifyContent: "space-between" }, children: [_jsx(Grid, { children: _jsx(ModernFormatsLabel, { className: classes?.modernFormatsLabel, children: props.formatsLabel ??
                                                                    t("standalone.file-upload.formats-modern") ??
                                                                    "" }) }), _jsx(Grid, { children: _jsx(ModernFormatIcon, { className: classes?.modernFormatIcon }) })] }) })] }) })) }, "image")] }) })] }));
    }
    else if (variant === "profile_picture") {
        const image = value ? (_jsx(PfpImage, { src: src, className: classes?.pfpImg, alt: props.label })) : placeholder ? (_jsx(PfpImage, { src: placeholder, className: classes?.pfpImg, alt: "" })) : (_jsx(PfpImagePlaceholder, { className: classes?.pfpImgPlaceholder }));
        return (_jsxs(PfpRoot, { onDrop: handleDrop, onDragOver: handleDragOver, className: combineClassNames([className, classes?.pfpRoot]), children: [_jsx(ChangeEventHelper, { type: "file", accept: "image/*", ref: fileRef, onChange: handleFileChange, className: classes?.changeEventHelper }), _jsx(PfpIconButton, { disabled: props.readOnly, onClick: captureEnabled ? handleUploadCapture : handleUpload, className: classes?.pfpIconBtn, size: "large", "aria-label": captureEnabled
                        ? t("standalone.file-upload.upload-capture.image")
                        : t("standalone.file-upload.upload"), children: image })] }));
    }
    else {
        throw new Error("Unknown variant");
    }
};
export default React.memo(ImageSelector);
