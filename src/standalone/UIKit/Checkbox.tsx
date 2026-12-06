import React from "react";
import {
	Checkbox as MuiCheckbox,
	CheckboxProps,
	styled,
	SvgIcon,
} from "@mui/material";
import useCCThemeProps from "../../utils/internal/useCCThemeProps";
import focusRing from "../../utils/internal/focusRing";
import wrapperRootShouldForwardProp from "../../utils/internal/wrapperRootShouldForwardProp";

const StyledCheckbox = styled(MuiCheckbox, {
	name: "CcCheckbox",
	slot: "root",
	// MUI's Checkbox applies `classes`, which a root slot would keep back
	shouldForwardProp: wrapperRootShouldForwardProp,
})(({ theme }) => ({
	"& > svg": {
		borderWidth: "1px",
		borderStyle: "solid",
		// the colour of MUI's input underline: the least contrast (3:1) a
		// control's boundary needs against a white paper
		borderColor:
			theme.palette.mode === "dark"
				? "rgba(255, 255, 255, 0.7)"
				: "rgba(0, 0, 0, 0.42)",
		borderRadius: theme.shape.borderRadius,
		backgroundColor: theme.palette.background.paper,
	},
	"&.Mui-disabled > svg": {
		borderColor: theme.palette.action.disabled,
	},
	// around the box, where MUI draws the theme's ring
	"&.Mui-focusVisible > svg": focusRing(theme, 2),
	// Forced colors keep the theme's background and border on an <svg> and
	// force only its text color, which the tick is drawn in
	// (forced-color-adjust: preserve-parent-color): a dark forced palette
	// drew a white tick on a white box. The box, its border and the tick
	// take system colors instead, GrayText when disabled.
	"@media (forced-colors: active)": {
		"& > svg": {
			backgroundColor: "Canvas",
			borderColor: "CanvasText",
			color: "CanvasText",
		},
		"&.Mui-disabled > svg": {
			borderColor: "GrayText",
			color: "GrayText",
		},
	},
}));

/**
 * Key of the theme's `components.CcCheckbox.styleOverrides`: `root`, MUI's
 * Checkbox root. It receives no `ownerState`: a function override is called
 * with the theme. Theme `variants` match Checkbox's props, and a `props`
 * function gets them directly.
 */
export type CheckboxClassKey = "root";

const _uncheckedIcon = (
	<SvgIcon viewBox="-3.5 -4.5 24 24">
		<polyline
			fill="transparent"
			stroke="transparent"
			strokeWidth="3.5"
			points="1 7 6 12 16.5 1.5"
		></polyline>
	</SvgIcon>
);
const _checkedIcon = (
	<SvgIcon viewBox="-3.5 -4.5 24 24">
		<polyline
			fill="transparent"
			stroke="currentColor"
			strokeWidth="3.5"
			points="1 7 6 12 16.5 1.5"
		></polyline>
	</SvgIcon>
);
// a dash in the tick's stroke, centred in the box; MUI's own icon would
// draw a filled box with a frame inside this one
const _indeterminateIcon = (
	<SvgIcon viewBox="-3.5 -4.5 24 24">
		<polyline
			fill="transparent"
			stroke="currentColor"
			strokeWidth="3.5"
			points="2.5 7.5 14.5 7.5"
		></polyline>
	</SvgIcon>
);

/**
 * MUI's Checkbox with its own icons: a bordered box, and a tick in it when
 * checked. Takes every MUI `CheckboxProps`. A `ref` gets the root, the
 * `<span>` around the native checkbox, as on MUI's Checkbox.
 */
const Checkbox = (
	inProps: CheckboxProps,
	ref: React.ForwardedRef<HTMLButtonElement>,
) => {
	const props = useCCThemeProps({ props: inProps, name: "CcCheckbox" });
	return (
		<StyledCheckbox
			ref={ref}
			color="primary"
			icon={_uncheckedIcon}
			checkedIcon={_checkedIcon}
			indeterminateIcon={_indeterminateIcon}
			{...props}
		/>
	);
};

export default React.memo(React.forwardRef(Checkbox));
