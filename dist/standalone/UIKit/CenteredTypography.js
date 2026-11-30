import { jsx as _jsx } from "react/jsx-runtime";
import React from "react";
import { styled, Typography, useThemeProps, } from "@mui/material";
import combineClassNames from "../../utils/combineClassNames";
// at least as tall as the parent, and as tall as the text where that is more;
// in a parent without a definite height the 100% resolves to 0, so the root
// takes the height of its text and stays in the flow
const Root = styled("div", { name: "CcCenteredTypography", slot: "root" })({
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: "100%",
    width: "100%",
});
const Inner = styled("div", { name: "CcCenteredTypography", slot: "inner" })({
    textAlign: "center",
    width: "100%",
});
const StyledTypography = styled(Typography, {
    name: "CcCenteredTypography",
    slot: "typography",
})({});
/**
 * A Typography centred in its parent, horizontally and vertically, whatever
 * the height of its text.
 *
 * In a parent with a definite height (its own `height`, or the height a flex
 * or grid layout gives it), the component fills it and centres the text in
 * it; text taller than the parent makes the component taller instead of
 * running out of it.
 * In a parent without a definite height, the component is as tall as its text
 * and takes that space in the flow.
 */
const CenteredTypography = (inProps) => {
    const props = useThemeProps({ props: inProps, name: "CcCenteredTypography" });
    const { className, classes, ...typographyProps } = props;
    return (_jsx(Root, { className: combineClassNames([className, classes?.root]), children: _jsx(Inner, { className: classes?.inner, children: _jsx(StyledTypography, { ...typographyProps, className: classes?.typography }) }) }));
};
export default React.memo(CenteredTypography);
