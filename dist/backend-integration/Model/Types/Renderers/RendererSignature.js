import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import React from "react";
import { FormControl, FormHelperText, FormLabel, styled } from "@mui/material";
import ccI18n from "../../../../i18n";
import TypeSignature from "../TypeSignature";
import { FormControlCC, labelWithDirtyText, } from "../../../../standalone/UIKit/MuiFieldState";
import SignaturePad from "../../../../non-standalone/SignaturePad/SignaturePad";
/**
 * The name of the person who signs, for the signature fields
 * (ModelDataTypeSignatureRenderer) rendered inside its provider: wrap the
 * field's FormField in `SignatureNameContext.Provider`. It becomes
 * SignaturePad's signerName: the field's button adds it to its accessible
 * name, and the signing dialog shows it in its title. `null` (the default,
 * without a provider) or a blank name means unknown.
 */
export const SignatureNameContext = React.createContext(null);
// fills a parent of definite height. MUI's FormControl is a flex column: the
// tile, 100% tall, shrinks to what the label and the message leave of it, down
// to its min-height
const SignatureFormControl = styled(FormControlCC)({
    height: "100%",
});
/**
 * Renders a signature field (for electronic signing): a label, a SignaturePad
 * tile and the field's message. Wrap FormField with
 * SignatureNameContext.Provider for name context.
 *
 * The editable field fills a parent of definite height, e.g. a cell of a
 * fixed height: the tile takes what the label and the message leave, at least
 * 100px. In a parent without a height the tile is 100px tall. Either way the
 * stored signature is scaled into the tile and never changes its size.
 */
class RendererSignature extends TypeSignature {
    render(params) {
        const { visibility, field, value, label, handleChange, handleBlur, errorMsg, warningMsg, dirty, id, messageId, describedBy, } = params;
        if (visibility.disabled)
            return _jsx(_Fragment, {});
        if (visibility.hidden) {
            return (_jsx("input", { type: "hidden", name: field, value: value ?? "", readOnly: true, "aria-hidden": "true" }));
        }
        if (visibility.editable) {
            if (visibility.grid)
                throw new Error("Not supported");
            // the tile's button is named by the label, so it points at it by id. The
            // field is one control, not a group: a plain label, as in MUI's radio
            // group, rather than a legend, which names only the fieldset it opens
            const labelId = id && `${id}-label`;
            return (_jsxs(SignatureFormControl, { required: visibility.required, fullWidth: true, error: !!errorMsg, warning: !!warningMsg, dirty: dirty, onBlur: handleBlur, "data-name": field, children: [_jsx(FormLabel, { id: labelId, children: labelWithDirtyText(label, dirty) }), _jsx(SignatureNameContext.Consumer, { children: (signerName) => (_jsx(SignaturePad, { id: id, name: field, signature: value, setSignature: (newValue) => handleChange(field, newValue), disabled: visibility.readOnly, signerName: signerName, "aria-labelledby": labelId, "aria-describedby": describedBy, "aria-invalid": !!errorMsg, required: visibility.required })) }), _jsx(FormHelperText, { id: messageId, children: errorMsg || warningMsg })] }));
        }
        const content = value ? (_jsx("img", { src: value, alt: label })) : (_jsx(_Fragment, { children: ccI18n.t("backend-integration.model.types.renderers.signature.not-set") }));
        return visibility.grid ? (content) : (_jsxs(FormControl, { children: [_jsx(FormLabel, { children: label }), content] }));
    }
}
export default RendererSignature;
