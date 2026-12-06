import React from "react";
import { styled, Typography, TypographyProps } from "@mui/material";
import useCCThemeProps from "../../utils/internal/useCCThemeProps";
import combineClassNames from "../../utils/combineClassNames";

export interface CenteredTypographyProps extends Omit<
	TypographyProps,
	"className" | "classes"
> {
	/**
	 * CSS class to apply to root
	 */
	className?: string;
	/**
	 * Custom styles
	 */
	classes?: Partial<Record<CenteredTypographyClassKey, string>>;
	/**
	 * The element of the text, as on Typography: by default the `variant`
	 * picks it, so `"h1"` to `"h6"` render headings. For a message that is not
	 * a section title, pass `"p"` or `"div"` and keep the variant for its look.
	 * A status or error message also needs `role` (`"status"`, `"alert"`) to be
	 * announced by screen readers.
	 */
	component?: React.ElementType;
}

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
 * Keys of the theme's `components.CcCenteredTypography.styleOverrides`, also
 * the keys of the `classes` prop:
 * - `root`: the outer box, a flex container as wide as its parent and at
 *   least as tall (`min-height: 100%`), that centres `inner` in it
 * - `inner`: the box around the text, as wide as `root` and as tall as the
 *   text, with the text centred in it
 * - `typography`: the text
 *
 * No slot receives an `ownerState`: a function override is called with the
 * theme. CenteredTypography has no theme `variants`; to style the text of
 * one Typography variant, use a nested selector such as
 * `"& .MuiTypography-h6"` in `styleOverrides.root`.
 */
export type CenteredTypographyClassKey = "root" | "inner" | "typography";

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
const CenteredTypography = (inProps: CenteredTypographyProps) => {
	const props = useCCThemeProps({
		props: inProps,
		name: "CcCenteredTypography",
	});
	const { className, classes, ...typographyProps } = props;

	return (
		<Root className={combineClassNames([className, classes?.root])}>
			<Inner className={classes?.inner}>
				<StyledTypography
					{...typographyProps}
					className={classes?.typography}
				/>
			</Inner>
		</Root>
	);
};

export default React.memo(CenteredTypography);
