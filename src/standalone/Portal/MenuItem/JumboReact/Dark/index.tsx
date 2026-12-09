import React from "react";
import { MenuItemProps } from "../../../Menu";
import {
	ListItemButton,
	ListItemIcon,
	ListItemText,
	styled,
	TypographyProps,
	useThemeProps,
} from "@mui/material";
import { ExpandLess, ExpandMore } from "@mui/icons-material";
import combineClassNames from "../../../../../utils/combineClassNames";
import focusRing from "../../../focusRing";

const MyListItem = styled(ListItemButton, {
	name: "CcMenuItemJumboReactDark",
	slot: "root",
})(({ theme }) => ({
	borderBottomRightRadius: "30px",
	borderTopRightRadius: "30px",
	width: "calc(100% - 20px)",
	...focusRing((theme.vars || theme).palette.primary.main),
	color: "#a1a1a1",
	"&.Mui-active": {
		backgroundColor: (theme.vars || theme).palette.primary.main,
		color: (theme.vars || theme).palette.primary.contrastText,
		...focusRing((theme.vars || theme).palette.primary.contrastText),
	},
	// only for a pointer that can hover, as MUI's own hover: after a tap on a
	// touch screen the entry would keep the hover look
	"@media (hover: hover)": {
		"&:hover": {
			color: "#fff",
			backgroundColor: "#1d1d1d",
			"&.Cc-expandable": {
				backgroundColor: "transparent",
			},
			// the active entry keeps its look, its text stays readable on the pill
			"&.Mui-active": {
				color: (theme.vars || theme).palette.primary.contrastText,
				backgroundColor: (theme.vars || theme).palette.primary.main,
			},
		},
	},
}));

const StyledListItemIcon = styled(ListItemIcon, {
	name: "CcMenuItemJumboReactDark",
	slot: "icon",
})({
	color: "inherit",
});

const Dot = styled("div", { name: "CcMenuItemJumboReactDark", slot: "dot" })(
	({ theme }) => ({
		width: 6,
		height: 6,
		backgroundColor: (theme.vars || theme).palette.primary.contrastText,
		borderRadius: "50%",
		// forced colors paint the background in the canvas color, which hides the
		// dot, the active entry's only mark there: draw it in the text color
		"@media (forced-colors: active)": {
			backgroundColor: "CanvasText",
		},
	}),
);

export type MenuItemJumboReactDarkClassKey = "root" | "icon" | "dot";

const typographyProps: Pick<TypographyProps, "variant"> = { variant: "body2" };

export interface MenuItemJumboReactDarkProps {
	typographyProps?: TypographyProps;
}

const MenuItemJumboReactDark = (
	inProps: MenuItemProps & MenuItemJumboReactDarkProps,
) => {
	const props = useThemeProps({
		props: inProps,
		name: "CcMenuItemJumboReactDark",
	});

	const Icon = props.icon;
	return (
		<MyListItem
			ref={props.focusRef}
			onClick={props.onClick}
			onAuxClick={props.onAuxClick}
			{...props.ariaAttributes}
			className={combineClassNames([
				props.active && "Mui-active",
				props.expandable && "Cc-expandable",
			])}
		>
			<StyledListItemIcon>{Icon && <Icon />}</StyledListItemIcon>
			<ListItemText
				primary={props.title}
				slotProps={{ primary: props.typographyProps ?? typographyProps }}
			/>
			{props.expandable && (props.expanded ? <ExpandLess /> : <ExpandMore />)}
			{props.active && <Dot />}
		</MyListItem>
	);
};

export default React.memo(MenuItemJumboReactDark);
