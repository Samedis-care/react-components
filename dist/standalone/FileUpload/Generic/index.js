import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import React, { useCallback, useEffect, useImperativeHandle, useRef, } from "react";
import { Box, Button, FormHelperText, styled, Tooltip, Typography, Grid, useThemeProps, } from "@mui/material";
import { AttachFile } from "@mui/icons-material";
import FilePreview, { getFileIconOrDefault } from "./File";
import processImage from "../../../utils/processImage";
import GroupBox from "../../GroupBox";
import useCCTranslations from "../../../utils/useCCTranslations";
import isTouchDevice from "../../../utils/isTouchDevice";
import combineClassNames from "../../../utils/combineClassNames";
import getFileExt from "../../../utils/getFileExt";
import formatFileSize from "../../../utils/formatFileSize";
import useCurrentLocale from "../../../utils/useCurrentLocale";
import matchMime from "../../../utils/matchMime";
import useDropZone from "../../../utils/useDropZone";
import useRefState from "../../../utils/useRefState";
import { isImageLoadError } from "../../../utils/ImageLoadError";
import { captureError } from "../../../framework/ErrorReporting";
import useFileActionButtonFocus from "./useFileActionButtonFocus";
/**
 * The file's pending change relative to the server side state
 * @param file The file
 * @remarks An explicit changeState wins: only whoever queued the operation can know it.
 *          Otherwise it follows from the flags the control maintains itself — a file the
 *          user picked is not on the server yet, a marked one is still on it.
 */
const getChangeState = (file) => file.changeState ??
    (file.delete ? "removed" : file.canBeUploaded ? "added" : undefined);
/**
 * Removes files from the list as the user's remove does
 * @param files The list
 * @param isRemoved Selects the files to remove
 * @remarks A file that exists on the server is only marked, so that the removal can be
 *          undone and so that the submit knows to delete it. A file the user just picked
 *          has nothing to delete server side, so it goes.
 */
const removeFiles = (files, isRemoved) => files.flatMap((file) => !isRemoved(file)
    ? [file]
    : "downloadLink" in file.file
        ? [{ ...file, delete: true }]
        : []);
/**
 * React keys for the listed files that stay with their files while other files leave
 * @param files The list
 * @returns A key per file: its name, and how many files of that name come before it
 * @remarks A key by position changes for every file after one that leaves, which builds
 *          their FilePreview anew and takes the keyboard focus off a remove button there.
 *          CrudFileUpload with a LazyConnector drops a removed queued upload a render
 *          after its button went, when the focus is on the next file's button already
 *          (see useFileActionButtonFocus).
 */
const getFileKeys = (files) => {
    const seen = new Map();
    return files.map((data) => {
        const name = data?.file.name ?? "";
        const before = seen.get(name) ?? 0;
        seen.set(name, before + 1);
        return `${before}:${name}`;
    });
};
/**
 * The size of what a file uploads, in bytes
 * @param file The file
 * @remarks A picked file uploads its processed image if the control made one. Any other
 *          file has the size it was listed with, if it was listed with one.
 */
const getUploadSize = (file) => file.file instanceof Blob
    ? (file.preview instanceof Blob ? file.preview : file.file).size
    : (file.file.size ?? 0);
/**
 * The number of files that count towards maxFiles: those not removed and not excluded
 * @param files The list
 */
const countLimitedFiles = (files) => files.filter((file) => !file.delete && !file.excludeFromLimits).length;
/**
 * The size of all files that are not removed, in bytes
 * @param files The list
 */
const getTotalSize = (files) => files.reduce((total, file) => file.delete || file.excludeFromLimits
    ? total
    : total + getUploadSize(file), 0);
const StyledGroupBox = styled(GroupBox, { name: "CcFileUpload", slot: "root" })({});
const Dropzone = styled(Grid, { name: "CcFileUpload", slot: "dropzone" })(({ theme }) => ({
    "&.Mui-active": {
        border: `2px solid ${theme.palette.primary.main}`,
    },
}));
const FormatTextModern = styled(Typography, {
    name: "CcFileUpload",
    slot: "formatTextModern",
})(({ theme }) => ({
    color: theme.palette.action.disabled,
}));
const FormatIconsModern = styled(Grid, {
    name: "CcFileUpload",
    slot: "formatIconsModern",
})(({ theme }) => ({
    color: theme.palette.action.disabled,
}));
export const FileInput = styled("input", {
    name: "CcFileUpload",
    slot: "fileInput",
})({
    display: "none",
});
const FormatText = styled(FormHelperText, {
    name: "CcFileUpload",
    slot: "formatText",
})({
    textAlign: "right",
});
/**
 * The modern variant's upload control: a button around its call to action that looks
 * like the text, with an outline on keyboard focus
 */
const ModernUploadButton = styled("button", {
    name: "CcFileUpload",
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
const ModernUploadLabel = styled("span", {
    name: "CcFileUpload",
    slot: "modernUploadLabel",
})(({ theme }) => ({
    textAlign: "center",
    color: theme.palette.action.disabled,
    display: "block",
    width: "100%",
    "&.CcFileUpload-modernUploadLabel-empty": theme.typography.h5,
}));
const FileUpload = (inProps, ref) => {
    const props = useThemeProps({ props: inProps, name: "CcFileUpload" });
    const { name, convertImagesTo, imageDownscaleOptions, previewImages, previewSize, maxFiles, minFileSize, maxFileSize, maxTotalFileSize, handleError, accept, acceptLabel, onChange, onDelete, onRestoreFile, label, dirty, required, error, warning, busy, slotProps, smallLabel, readOnly, onBlur, uploadLabel, allowDuplicates, className, classes, } = props;
    const variant = props.variant ?? "classic";
    const loadInitialFiles = () => (props.files || props.defaultFiles || []).map((meta) => ({
        canBeUploaded: false,
        delete: false,
        ...meta,
    }));
    const { state: files, get: getFiles, set: setFiles, } = useRefState(loadInitialFiles);
    const inputRef = useRef(null);
    const { t } = useCCTranslations();
    const locale = useCurrentLocale();
    const getRemainingFileCount = useCallback(() => {
        if (!maxFiles)
            throw new Error("max files isn't set, this function shouldn't be called");
        return maxFiles - countLimitedFiles(files);
    }, [maxFiles, files]);
    const processFiles = useCallback(async (files) => {
        const processImages = !!(convertImagesTo ||
            imageDownscaleOptions ||
            previewImages);
        // counted on the list as it is now, not as the render that made this function
        // saw it: the caller may keep the ref's handle across calls, and other files may
        // be added while this selection's images are processed
        const refuseIfTooMany = () => {
            if (!maxFiles ||
                files.length <= maxFiles - countLimitedFiles(getFiles()))
                return false;
            handleError("files.selector.too-many", t("standalone.file-upload.error.too-many"));
            return true;
        };
        if (refuseIfTooMany())
            return;
        const newFiles = [];
        for (let i = 0; i < files.length; i++) {
            let file = files[i];
            // fix for mobile safari image capture. name is always image.jpg
            if (!allowDuplicates && isTouchDevice() && file.name === "image.jpg") {
                file = new File([file], `image-${new Date()
                    .toISOString()
                    .replace(/[:.T]/g, "-")
                    .replace(/Z/g, "")}.jpg`, {
                    type: file.type,
                    lastModified: file.lastModified,
                });
            }
            const isImage = file.type.startsWith("image/");
            if (isImage && processImages) {
                let preview;
                try {
                    preview = await processImage(file, convertImagesTo, imageDownscaleOptions);
                }
                catch (e) {
                    // the image couldn't be read or the browser couldn't decode it (HEIC, TIFF, corrupt
                    // file). abort the whole selection, a partial upload would be confusing.
                    const err = e instanceof Error ? e : new Error(String(e));
                    captureError(err, { source: "FileUpload.processFiles" });
                    const loadFailed = isImageLoadError(err);
                    handleError(loadFailed
                        ? "files.image.load-failed"
                        : "files.image.process-failed", t(loadFailed
                        ? "standalone.file-upload.error.image-load-failed"
                        : "standalone.file-upload.error.image-process-failed"));
                    return;
                }
                newFiles.push({
                    file,
                    preview,
                    canBeUploaded: true,
                    delete: false,
                });
            }
            else {
                newFiles.push({ file, canBeUploaded: true, delete: false });
            }
        }
        if (accept) {
            const allowedTypes = accept.split(",").map((type) => type.trim());
            const allowedFileExt = allowedTypes
                .filter((type) => type.startsWith("."))
                .map((type) => type.substring(1).toLowerCase());
            const allowedMimes = allowedTypes.filter((type) => type.includes("/"));
            if (newFiles.find((file) => !allowedMimes
                .map((allowed) => matchMime(allowed, file.file.type))
                .includes(true) &&
                !allowedFileExt.includes(getFileExt(file.file.name).toLowerCase()))) {
                handleError("files.type.invalid", t("standalone.file-upload.error.invalid-type"));
                return;
            }
        }
        if (minFileSize !== undefined) {
            const tooSmall = newFiles.find((file) => getUploadSize(file) < minFileSize);
            if (tooSmall) {
                handleError("files.size.too-small", t("standalone.file-upload.error.too-small", {
                    NAME: tooSmall.file.name,
                    SIZE: formatFileSize(minFileSize, locale),
                }));
                return;
            }
        }
        if (maxFileSize !== undefined) {
            const tooLarge = newFiles.find((file) => getUploadSize(file) > maxFileSize);
            if (tooLarge) {
                handleError("files.size.too-large", t("standalone.file-upload.error.too-large", {
                    NAME: tooLarge.file.name,
                    SIZE: formatFileSize(maxFileSize, locale),
                }));
                return;
            }
        }
        // again, as files added while the images above were processed took slots too
        if (refuseIfTooMany())
            return;
        const newNames = new Set(newFiles.map((newFile) => newFile.file.name));
        const addNewFiles = (prev) => [
            ...(allowDuplicates
                ? prev
                : // a file of the same name is replaced, which is a removal like any
                    // other: one on the server stays listed for the submit to delete. One
                    // that cannot be removed is not replaced.
                    removeFiles(prev, (file) => !file.preventDelete && newNames.has(file.file.name))),
            ...newFiles,
        ];
        // on the list as it would be, so a file that replaces another counts once
        if (maxTotalFileSize !== undefined &&
            getTotalSize(addNewFiles(getFiles())) > maxTotalFileSize) {
            handleError("files.selector.too-large", t("standalone.file-upload.error.total-too-large", {
                SIZE: formatFileSize(maxTotalFileSize, locale),
            }));
            return;
        }
        setFiles((prev) => {
            const newValue = addNewFiles(prev);
            if (onChange)
                onChange(newValue);
            return newValue;
        });
    }, [
        accept,
        allowDuplicates,
        convertImagesTo,
        getFiles,
        handleError,
        imageDownscaleOptions,
        locale,
        maxFileSize,
        maxFiles,
        maxTotalFileSize,
        minFileSize,
        onChange,
        previewImages,
        setFiles,
        t,
    ]);
    const handleUpload = useCallback((capture) => {
        const elem = inputRef.current;
        if (!elem)
            return;
        const prevAccept = elem.accept;
        const prevCapture = elem.capture;
        if (capture) {
            elem.accept = capture.type + "/*";
            elem.capture = capture.source;
        }
        if (maxFiles) {
            // the list as it is now, also for a handle kept from an earlier render
            if (maxFiles - countLimitedFiles(getFiles()) === 0) {
                handleError("files.selector.limit-reached", t("standalone.file-upload.error.limit-reached"));
                return;
            }
        }
        elem.click();
        if (capture) {
            if (prevCapture)
                elem.capture = prevCapture;
            else
                elem.removeAttribute("capture");
            if (prevAccept)
                elem.accept = prevAccept;
            else
                elem.removeAttribute("accept");
        }
    }, [maxFiles, getFiles, handleError, t]);
    const handleFileChange = useCallback(async (evt) => {
        const input = evt.currentTarget;
        if (!input.files)
            return;
        // a copy, because clearing the input can empty its FileList
        const files = Array.from(input.files);
        // cleared on every pick, also a refused one: browsers fire no change event for
        // a selection equal to the input's current one, so picking the same file again
        // would do nothing
        input.value = "";
        return processFiles(files);
    }, [processFiles]);
    // A removal that waits for onDelete applies to the field as it is by then: it may have
    // been unmounted, made read-only or been given a new handler meanwhile.
    const afterConfirmRef = useRef({ mounted: false, readOnly, onChange });
    afterConfirmRef.current.readOnly = readOnly;
    afterConfirmRef.current.onChange = onChange;
    useEffect(() => {
        const afterConfirm = afterConfirmRef.current;
        afterConfirm.mounted = true;
        return () => {
            afterConfirm.mounted = false;
        };
    }, []);
    const removeFile = useCallback((file) => {
        if (!onDelete) {
            setFiles((prev) => {
                const newValue = removeFiles(prev, (f) => f === file);
                if (onChange)
                    onChange(newValue);
                return newValue;
            });
            return;
        }
        void (async () => {
            let confirmed;
            try {
                confirmed = await onDelete(file);
            }
            catch (e) {
                captureError(e, { source: "FileUpload.onDelete" });
                confirmed = false;
            }
            const afterConfirm = afterConfirmRef.current;
            if (!confirmed || !afterConfirm.mounted || afterConfirm.readOnly)
                return;
            // by what it holds, not by identity: files passed in again meanwhile are
            // listed as new entries
            const isRemoved = (f) => f.file === file.file && !f.delete && !f.preventDelete;
            if (!getFiles().some(isRemoved))
                return;
            setFiles((prev) => {
                const newValue = removeFiles(prev, isRemoved);
                afterConfirm.onChange?.(newValue);
                return newValue;
            });
        })();
    }, [getFiles, onChange, onDelete, setFiles]);
    // A restore brings a file back as a pick adds one: it replaces the files of its name,
    // which undoes the pick that replaced it, and it is refused where the list it makes
    // would break maxFiles or maxTotalFileSize.
    const restoreFile = useCallback((file) => {
        const prev = getFiles();
        const isNamesake = (f) => !allowDuplicates &&
            f !== file &&
            !f.delete &&
            !f.preventDelete &&
            f.file.name === file.file.name;
        const withoutNamesakes = prev.some(isNamesake)
            ? removeFiles(prev, isNamesake)
            : prev;
        const restored = withoutNamesakes.map((f) => f === file ? { ...f, delete: false } : f);
        if (maxFiles && countLimitedFiles(restored) > maxFiles) {
            handleError("files.selector.limit-reached", t("standalone.file-upload.error.limit-reached"));
            return;
        }
        if (maxTotalFileSize !== undefined &&
            getTotalSize(restored) > maxTotalFileSize) {
            handleError("files.selector.too-large", t("standalone.file-upload.error.total-too-large", {
                SIZE: formatFileSize(maxTotalFileSize, locale),
            }));
            return;
        }
        // the owner restores the file itself, after the change that drops its namesakes
        const newValue = onRestoreFile ? withoutNamesakes : restored;
        if (newValue !== prev) {
            setFiles(newValue);
            onChange?.(newValue);
        }
        onRestoreFile?.(file);
    }, [
        allowDuplicates,
        getFiles,
        handleError,
        locale,
        maxFiles,
        maxTotalFileSize,
        onChange,
        onRestoreFile,
        setFiles,
        t,
    ]);
    // Keyboard focus on a file's remove or restore button that goes away, as it does when a
    // removed pick leaves the list, moves on to another file's button, or else to the
    // upload control, instead of falling to the page. Unused by a custom variant, which
    // calls the hook itself.
    const uploadControlRef = useRef(null);
    const getActionButtonRef = useFileActionButtonFocus(uploadControlRef);
    const { handleDrop, handleDragOver, dragging } = useDropZone(readOnly ? undefined : processFiles);
    // update files if necessary
    useEffect(() => {
        setFiles(loadInitialFiles);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [props.files]);
    useImperativeHandle(ref, () => ({
        addFile: (file) => {
            return processFiles([file]);
        },
        openUploadDialog: handleUpload,
    }));
    if (typeof variant !== "string") {
        return React.createElement(variant, {
            ...props,
            handleDragOver,
            handleDrop,
            dragging,
            handleUpload,
            getRemainingFileCount,
            // eslint-disable-next-line @typescript-eslint/no-misused-promises
            handleFileChange,
            inputRef,
            files,
            removeFile,
            restoreFile,
        });
    }
    const fileKeys = getFileKeys(files);
    if (variant === "classic") {
        return (_jsx(StyledGroupBox, { ...slotProps?.root, "aria-busy": busy || slotProps?.root?.["aria-busy"], label: label, smallLabel: smallLabel, required: required, dirty: dirty, error: error, warning: warning, className: combineClassNames([
                className,
                classes?.root,
                slotProps?.root?.className,
            ]), children: _jsxs(Dropzone, { container: true, spacing: 2, sx: { alignContent: "space-between" }, onDragOver: handleDragOver, onDrop: handleDrop, className: combineClassNames([
                    "components-care-dropzone",
                    classes?.dropzone,
                    dragging && "Mui-active",
                ]), children: [!readOnly && (_jsxs(Grid, { size: "grow", children: [_jsx(Button, { startIcon: _jsx(AttachFile, {}), variant: "contained", color: "primary", onClick: () => handleUpload(), name: name, onBlur: onBlur, ref: uploadControlRef, children: uploadLabel || t("standalone.file-upload.upload") }), _jsx(FileInput, { type: "file", accept: accept || undefined, multiple: maxFiles ? getRemainingFileCount() > 1 : true, onChange: handleFileChange, className: classes?.fileInput, ref: inputRef })] }, "upload")), _jsx(Grid, { size: 12, children: _jsxs(Grid, { container: true, spacing: 2, sx: { alignContent: "flex-start", alignItems: "flex-start" }, children: [files.map((data, index) => data && (_jsx(FilePreview, { name: data.file.name, mimeType: data.file.type, downloadLink: "downloadLink" in data.file
                                        ? data.file.downloadLink
                                        : undefined, size: previewSize, preview: previewImages ? data.preview : undefined, disabled: data.delete || false, changeState: getChangeState(data), onRemove: readOnly || data.preventDelete
                                        ? undefined
                                        : () => removeFile(data), onRestore: readOnly || data.preventDelete
                                        ? undefined
                                        : () => restoreFile(data), actionButtonRef: getActionButtonRef(index), variant: "box" }, fileKeys[index]))), readOnly && files.length === 0 && (_jsx(Grid, { children: _jsx(Typography, { children: t("standalone.file-upload.no-files") }) }))] }) }, "files"), !readOnly && (_jsx(Grid, { size: 12, children: _jsxs(FormatText, { className: classes?.formatText, children: ["(", t("standalone.file-upload.formats"), ":", " ", acceptLabel ||
                                    accept ||
                                    t("standalone.file-upload.format.any"), ")"] }) }, "info"))] }) }));
    }
    else if (variant === "modern") {
        const acceptFiles = accept ? accept.split(",") : [];
        return (_jsx(StyledGroupBox, { ...slotProps?.root, "aria-busy": busy || slotProps?.root?.["aria-busy"], label: label, smallLabel: smallLabel, required: required, dirty: dirty, error: error, warning: warning, className: combineClassNames([
                className,
                classes?.root,
                slotProps?.root?.className,
            ]), children: _jsxs(Grid, { container: true, spacing: 2, sx: { alignContent: "space-between" }, onDragOver: handleDragOver, onDrop: handleDrop, onClick: () => handleUpload(), className: combineClassNames([
                    classes?.dropzone,
                    "components-care-dropzone",
                    dragging && "Mui-active",
                ]), children: [!readOnly && (_jsxs(Grid, { size: "grow", children: [_jsx(ModernUploadButton, { ref: uploadControlRef, type: "button", name: name, onBlur: onBlur, className: classes?.modernUploadButton, children: _jsx(ModernUploadLabel, { className: combineClassNames([
                                        classes?.modernUploadLabel,
                                        files.length === 0 &&
                                            "CcFileUpload-modernUploadLabel-empty",
                                    ]), children: uploadLabel || t("standalone.file-upload.upload-modern") }) }), _jsx(FileInput, { type: "file", accept: accept || undefined, multiple: maxFiles ? getRemainingFileCount() > 1 : true, onChange: handleFileChange, className: classes?.fileInput, ref: inputRef })] }, "upload")), files.length > 0 && (_jsx(Grid, { size: 12, children: _jsx(Box, { sx: { mx: 1 }, children: _jsx(Grid, { container: true, spacing: 1, sx: { alignContent: "flex-start", alignItems: "flex-start" }, children: files.map((data, index) => data && (_jsx(FilePreview, { name: data.file.name, mimeType: data.file.type, downloadLink: "downloadLink" in data.file
                                        ? data.file.downloadLink
                                        : undefined, size: previewSize, preview: previewImages ? data.preview : undefined, disabled: data.delete || false, changeState: getChangeState(data), onRemove: readOnly || data.preventDelete
                                        ? undefined
                                        : () => removeFile(data), onRestore: readOnly || data.preventDelete
                                        ? undefined
                                        : () => restoreFile(data), actionButtonRef: getActionButtonRef(index), variant: "list" }, fileKeys[index]))) }) }) }, "files")), readOnly && files.length === 0 && (_jsx(Grid, { size: 12, children: _jsx(Typography, { children: t("standalone.file-upload.no-files") }) }, "no-files")), !readOnly && (_jsxs(Grid, { container: true, wrap: "nowrap", spacing: 1, size: 12, children: [_jsx(Grid, { size: "grow", children: _jsxs(FormatTextModern, { align: "right", className: classes?.formatTextModern, children: [t("standalone.file-upload.formats-modern"), " ", acceptFiles.length == 0 &&
                                            t("standalone.file-upload.format.any")] }) }), acceptFiles.map((entry, idx) => (_jsx(FormatIconsModern, { className: classes?.formatIconsModern, children: _jsx(Tooltip, { title: acceptLabel || accept || "", children: _jsx("span", { children: React.createElement(getFileIconOrDefault(entry, entry)) }) }) }, idx.toString(16))))] }, "info"))] }) }));
    }
    else {
        throw new Error("Invalid variant prop passed");
    }
};
export default React.forwardRef(FileUpload);
