import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import React, { useCallback, useId } from "react";
import { IconButton, InputAdornment, styled, useThemeProps, } from "@mui/material";
import { SignIcon } from "../Icons";
import { Info as InfoIcon } from "@mui/icons-material";
import useCCTranslations from "../../utils/useCCTranslations";
import combineClassNames from "../../utils/combineClassNames";
// state class of the root, see SignPadProps.disabled
const DISABLED_CLASS = "CcSignPad-disabled";
const SignPadDiv = styled("div", { name: "CcSignPad", slot: "root" })(({ theme }) => ({
    cursor: "pointer",
    borderBottom: "1px dotted",
    height: "100%",
    width: "100%",
    minHeight: "100px",
    color: theme.palette.grey[700],
    // block-level, so the tile does not sit on a line of text whose strut
    // adds space next to it in a block parent; a row of the button and the
    // info button beside it, both stretched to the tile's height, its
    // min-height included
    display: "flex",
    backgroundColor: theme.palette.action.hover,
    // the button inherits it; the info button keeps its pointer
    [`&.${DISABLED_CLASS}`]: {
        cursor: "default",
    },
}));
// the tile's activator: fills the tile beside the info button and resets the
// native button look, the tile itself draws the field
const SignPadButton = styled("button", { name: "CcSignPad", slot: "button" })(({ theme }) => ({
    // a row of the pen icon, at the bottom, and the preview beside it
    display: "flex",
    alignItems: "flex-end",
    flex: "1 1 0%",
    minWidth: 0,
    margin: 0,
    padding: 0,
    border: 0,
    appearance: "none",
    background: "none",
    color: "inherit",
    // a button does not inherit text styles by default
    font: "inherit",
    letterSpacing: "inherit",
    wordSpacing: "inherit",
    textTransform: "inherit",
    textAlign: "inherit",
    cursor: "inherit",
    "&:focus-visible": {
        outline: `2px solid ${theme.palette.primary.main}`,
        outlineOffset: -2,
    },
}));
// the pen icon in the bottom left corner, followed by the text of an unsigned
// tile, which wraps in a narrow tile
const SignTextDiv = styled("div", { name: "CcSignPad", slot: "signTextDiv" })(({ theme }) => ({
    display: "flex",
    alignItems: "center",
    flex: "0 1 auto",
    minWidth: 0,
    margin: "0 0 5px 5px",
    color: theme.palette.text.secondary,
}));
// the rest of the button beside the pen icon, over its whole height. The
// preview inside is positioned, so it never makes the tile taller
const ImageDiv = styled("div", { name: "CcSignPad", slot: "imageDiv" })({
    position: "relative",
    flex: "1 1 0%",
    minWidth: 0,
    alignSelf: "stretch",
});
// the stored PNG's pixel size depends on the signing device (CSS size times
// devicePixelRatio, cropped to the ink): scaled down to fit and centered, but
// never enlarged, so a stray tap saved as a few pixels stays a dot
const SignPreview = styled("img", { name: "CcSignPad", slot: "signPreview" })(({ theme }) => ({
    position: "absolute",
    top: 0,
    left: 0,
    boxSizing: "border-box",
    width: "100%",
    height: "100%",
    padding: theme.spacing(1),
    objectFit: "scale-down",
}));
// beside the button, vertically centered, as an end adornment beside the text
// of a MUI input
const InfoDiv = styled("div", { name: "CcSignPad", slot: "infoDiv" })({
    flex: "none",
    alignSelf: "center",
    marginRight: 5,
});
const SignPad = (inProps) => {
    const props = useThemeProps({ props: inProps, name: "CcSignPad" });
    const { signature, signerName: signerNameUntrim, disabled, openInfo, openSignPad, className, classes, id, "aria-labelledby": labelledByProp, "aria-describedby": describedByProp, "aria-invalid": invalid, required, } = props;
    const { t } = useCCTranslations();
    const generatedId = useId();
    const buttonId = id || generatedId;
    const infoId = `${buttonId}-info`;
    const requiredId = `${buttonId}-required`;
    const labelledBy = labelledByProp?.trim();
    // the field's label first, then the button's own name, which tells whether
    // it is signed (a self reference reads the button's aria-label)
    const buttonLabelledBy = labelledBy ? `${labelledBy} ${buttonId}` : undefined;
    const infoLabelledBy = labelledBy ? `${infoId} ${labelledBy}` : undefined;
    const describedBy = [required ? requiredId : "", describedByProp?.trim()]
        .filter(Boolean)
        .join(" ") || undefined;
    const signerName = signerNameUntrim?.trim();
    // the visible text of an unsigned tile: the prompt, or, as nothing can be
    // signed while disabled, that it is not signed
    const unsigned = disabled
        ? t("standalone.signature-pad.not-signed")
        : t("standalone.signature-pad.sign-here");
    // what the tile holds (it starts with the visible text while unsigned),
    // then whose signature it is
    const state = signature
        ? t("standalone.signature-pad.dialog.signature")
        : unsigned;
    const label = signerName
        ? t("standalone.signature-pad.with-signer", {
            LABEL: state,
            NAME: signerName,
        })
        : state;
    const handelOpenInfo = useCallback((event) => {
        event.stopPropagation();
        if (openInfo)
            openInfo();
    }, [openInfo]);
    return (_jsxs(SignPadDiv, { className: combineClassNames([
            className,
            classes?.root,
            disabled && DISABLED_CLASS,
        ]), 
        // also gets the button's clicks, Enter and Space included
        onClick: disabled ? undefined : openSignPad, children: [_jsxs(SignPadButton, { type: "button", id: buttonId, "aria-label": label, "aria-labelledby": buttonLabelledBy, "aria-describedby": describedBy, "aria-invalid": invalid, "aria-disabled": disabled || undefined, className: classes?.button, children: [_jsxs(SignTextDiv, { className: classes?.signTextDiv, children: [_jsx(SignIcon, { color: disabled ? "disabled" : "primary" }), !signature && _jsx("span", { children: unsigned })] }), _jsx(ImageDiv, { className: classes?.imageDiv, children: signature && (_jsx(SignPreview, { className: classes?.signPreview, src: signature, alt: "" })) })] }), openInfo && (_jsx(InfoDiv, { className: classes?.infoDiv, children: _jsx(InputAdornment, { position: "end", children: _jsx(IconButton, { id: infoId, onClick: handelOpenInfo, size: "large", "aria-label": t("standalone.uikit.info"), "aria-labelledby": infoLabelledBy, children: _jsx(InfoIcon, { color: "disabled" }) }) }) })), required && (_jsx("span", { id: requiredId, hidden: true, children: t("standalone.signature-pad.required") }))] }));
};
/**
 * The display tile of a signature field: the stored signature scaled to
 * fit, or, while unsigned, a pen icon and a prompt to sign. It does not
 * draw: a click on the tile, or Enter or Space on its button, calls
 * `openSignPad`, unless `disabled`. For a complete field with the drawing
 * dialog use SignaturePad.
 *
 * The tile fills its parent: as wide as it, and as tall as it when the
 * parent has a definite height, at least 100px; in a parent without a height
 * it is 100px tall. What it shows never changes its size. The pen icon sits
 * in the bottom left corner and the info button (`openInfo`) at the right,
 * both beside the preview, never on it. Theme name `CcSignPad`.
 */
export default React.memo(SignPad);
