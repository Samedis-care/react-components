import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import ccI18n from "../../../../i18n";
import TypeFiles from "../TypeFiles";
import FileUpload from "../../../../standalone/FileUpload/Generic";
import GroupBox from "../../../../standalone/GroupBox";
import { FormHelperTextCC } from "../../../../standalone/UIKit/MuiFieldState";
import ObjectUrlImage from "../../../../standalone/FileUpload/Image/ObjectUrlImage";
import ObjectUrlLink from "../../../../standalone/FileUpload/Generic/ObjectUrlLink";
import FilesGrid from "./FilesGrid/FilesGrid";
/**
 * Renders a file selector
 * @remarks In a form, the field's frame gets the field's id and its message as
 *          description (`aria-describedby`). A required visibility marks the frame
 *          (FileUpload's `required`): an asterisk after the label, and "Required"
 *          before the message in its description. An error or a warning draws the
 *          frame and its label in the message's colour (FileUpload's `error` and
 *          `warning`), and the message is shown below the frame.
 *          In a grid cell (overview visibility with `grid`) the files take one
 *          line (FilesGrid): "No files present", the only file's name as a link
 *          to it, or for more files their count ("2 files") as a button that
 *          opens a menu of the files.
 */
class RendererFiles extends TypeFiles {
    render(params) {
        const { visibility, field, value, label, handleChange, handleBlur, errorMsg, warningMsg, setError, dirty, id, messageId, describedBy, } = params;
        if (visibility.disabled)
            return _jsx(_Fragment, {});
        if (visibility.hidden) {
            return (_jsx("input", { type: "hidden", name: field, value: value.map((entry) => entry.file.name).join(","), readOnly: true, "aria-hidden": "true" }));
        }
        if (visibility.editable) {
            if (visibility.grid)
                throw new Error("Not supported");
            return (_jsxs(_Fragment, { children: [_jsx("div", { children: _jsx(FileUpload, { name: field, label: label, dirty: dirty, required: visibility.required, error: !!errorMsg, warning: !!warningMsg, files: value, readOnly: visibility.readOnly, onChange: (files) => {
                                handleChange(field, files);
                            }, onBlur: handleBlur, handleError: (_, msg) => setError(new Error(msg)), maxFiles: this.params?.maxFiles, minFileSize: this.params?.minFileSize, maxFileSize: this.params?.maxFileSize, maxTotalFileSize: this.params?.maxTotalFileSize, accept: this.params?.accept, acceptLabel: this.params?.acceptLabel, imageDownscaleOptions: this.params?.imageDownscaleOptions, convertImagesTo: this.params?.convertImagesTo, previewSize: this.params?.previewSize || 96, previewImages: this.params?.previewImages, allowDuplicates: this.params?.allowDuplicates, smallLabel: this.params?.smallLabel, slotProps: { root: { id, "aria-describedby": describedBy } } }) }), _jsx(FormHelperTextCC, { id: messageId, error: !!errorMsg, warning: !!warningMsg, children: errorMsg || warningMsg })] }));
        }
        if (visibility.grid)
            return _jsx(FilesGrid, { files: value });
        const content = (_jsxs(_Fragment, { children: [_jsx("ul", { children: value.map((entry, index) => (_jsxs("li", { children: [entry.preview && (_jsx(ObjectUrlImage, { src: entry.preview, alt: entry.file.name })), !entry.preview && "downloadLink" in entry.file && (_jsx(ObjectUrlLink, { href: entry.file.downloadLink, children: entry.file.name }))] }, index))) }), value.length === 0 &&
                    ccI18n.t("backend-integration.model.types.renderers.files.no-file")] }));
        return _jsx(GroupBox, { label: label, children: content });
    }
}
export default RendererFiles;
