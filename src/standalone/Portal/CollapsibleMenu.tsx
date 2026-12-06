import React, {
	CSSProperties,
	useCallback,
	useLayoutEffect,
	useRef,
} from "react";
import { Grid, IconButton, styled } from "@mui/material";
import useCCThemeProps from "../../utils/internal/useCCThemeProps";
import { DoubleArrow } from "@mui/icons-material";
import { usePortalLayoutContext } from "./Layout";
import combineClassNames from "../../utils/combineClassNames";
import useCCTranslations from "../../utils/useCCTranslations";
import focusRing from "./focusRing";
import { useControlled } from "@mui/material/utils";

export interface CollapsibleMenuProps {
	/**
	 * The actual menu (Menu/RoutedMenu)
	 *
	 * Hidden (`display: none`) while collapsed on desktop. The mobile layout has no
	 * collapse button, so there it is always shown; a menu collapsed on desktop is
	 * collapsed again when the layout returns to desktop.
	 *
	 * If it has keyboard focus when it is hidden (the app sets `collapsed`, or the
	 * layout returns to desktop with the menu collapsed), the focus moves to the
	 * "Expand menu" button.
	 */
	children: React.ReactNode;
	/**
	 * Whether the menu is collapsed, for a menu whose state the app holds
	 * (controlled), e.g. to keep the user's choice across visits, or to toggle
	 * the menu from a button of the app's own, such as one in the header.
	 *
	 * `true` hides the menu (`children`), leaving the 48px bar with the "Expand
	 * menu" button; `false` shows it. A click on the bar's button does not change
	 * it: it calls `onCollapsedChange` with the requested state, which the app
	 * passes back through this prop. A change after mount takes effect. In the
	 * mobile layout the menu is shown whatever this says (see `children`).
	 *
	 * Leave it unset (`undefined`) for a menu the user toggles on its own,
	 * starting at `defaultCollapsed`. Decide at mount, as with MUI's controlled
	 * components: switching between set and unset later logs a MUI error in
	 * development; a value set later is ignored, and removing the value shows the
	 * menu.
	 */
	collapsed?: boolean;
	/**
	 * The collapsed state a menu without `collapsed` (uncontrolled) starts with,
	 * like MUI Accordion's `defaultExpanded`: `true` starts with the menu hidden
	 * until the user expands it, `false` with the menu shown. Read once at mount:
	 * a later change is ignored and logs a MUI error in development. Ignored
	 * while `collapsed` is set.
	 *
	 * With `onCollapsedChange`, it keeps the user's choice across visits:
	 * @example
	 * <CollapsibleMenu
	 * 	defaultCollapsed={localStorage.getItem("menu-collapsed") === "true"}
	 * 	onCollapsedChange={(_event, collapsed) =>
	 * 		localStorage.setItem("menu-collapsed", String(collapsed))
	 * 	}
	 * >
	 * 	{menu}
	 * </CollapsibleMenu>
	 * @default false
	 */
	defaultCollapsed?: boolean;
	/**
	 * Called when the user clicks the bar's button ("Collapse menu" or "Expand
	 * menu"), with the requested state. Not called when `collapsed` changes, nor
	 * when the layout switches between desktop and mobile.
	 *
	 * Without `collapsed`, the menu has collapsed or expanded already and this
	 * only reports it; with `collapsed`, the app passes the state back through
	 * it, or the click changes nothing.
	 * @param event The click on the button
	 * @param collapsed The requested state: `true` to collapse the menu, `false`
	 * to expand it
	 */
	onCollapsedChange?: (
		event: React.MouseEvent<HTMLButtonElement>,
		collapsed: boolean,
	) => void;
	/**
	 * Width of the menu (excluding collapse area)
	 */
	width?: CSSProperties["width"];
	/**
	 * CSS class name
	 */
	className?: string;
	/**
	 * Custom styles (for collapse)
	 */
	classes?: Partial<Record<CollapsibleMenuClassKey, string>>;
}

const Root = styled(Grid, { name: "CcCollapsibleMenu", slot: "root" })({
	width: "100%",
	height: "100%",
	overflow: "auto",
});

const Content = styled(Grid, { name: "CcCollapsibleMenu", slot: "content" })({
	"& > div": {
		overflow: "unset",
	},
});

const Bar = styled(Grid, { name: "CcCollapsibleMenu", slot: "bar" })({
	position: "sticky",
	top: 0,
});

const IconOpen = styled(DoubleArrow, {
	name: "CcCollapsibleMenu",
	slot: "iconOpen",
})({});
const IconClose = styled(DoubleArrow, {
	name: "CcCollapsibleMenu",
	slot: "iconClose",
})({
	transform: "rotate(180deg)",
});

const StyledButton = styled(IconButton, {
	name: "CcCollapsibleMenu",
	slot: "button",
})(({ theme }) => focusRing((theme.vars || theme).palette.primary.main));

export type CollapsibleMenuClassKey =
	"root" | "content" | "bar" | "iconOpen" | "iconClose" | "button";

const CollapsibleMenu = (inProps: CollapsibleMenuProps) => {
	const props = useCCThemeProps({ props: inProps, name: "CcCollapsibleMenu" });
	const { classes, className } = props;
	const {
		collapsed: collapsedProp,
		defaultCollapsed = false,
		onCollapsedChange,
	} = props;

	// `collapsed` when set, otherwise the state the user toggles, starting at
	// `defaultCollapsed`
	const [collapsedState, setCollapsed] = useControlled({
		controlled: collapsedProp,
		default: defaultCollapsed,
		name: "CollapsibleMenu",
		state: "collapsed",
	});
	// undefined once a controlled menu's `collapsed` is removed: shown
	const collapsed = !!collapsedState;
	const { t } = useCCTranslations();
	const { mobile } = usePortalLayoutContext();
	// the mobile layout renders no button to expand the menu, so it is never hidden
	// there; `collapsed` stays as it is for the return to desktop
	const hidden = collapsed && !mobile;

	// the button's click: requests the other state, which an uncontrolled menu
	// takes at once and a controlled one when the app passes it back
	const toggleCollapsed = useCallback(
		(event: React.MouseEvent<HTMLButtonElement>) => {
			setCollapsed(!collapsed);
			onCollapsedChange?.(event, !collapsed);
		},
		[collapsed, setCollapsed, onCollapsedChange],
	);

	// Hiding the menu while it has keyboard focus would drop the focus to the
	// page: pass it to the button that expands the menu again. A layout effect,
	// so it moves before the browser takes it from the hidden element.
	const contentRef = useRef<HTMLDivElement>(null);
	const buttonRef = useRef<HTMLButtonElement>(null);
	useLayoutEffect(() => {
		if (!hidden) return;
		if (!contentRef.current?.contains(document.activeElement)) return;
		buttonRef.current?.focus();
	}, [hidden]);

	const ArrowComp = collapsed ? IconOpen : IconClose;

	return (
		<Root
			container
			sx={{ justifyContent: "flex-start", alignItems: "stretch" }}
			wrap={"nowrap"}
			style={hidden ? { overflow: "visible" } : undefined} // this is needed to force update the scrollbar, otherwise we're wasting space with a scrollbar placeholder
			className={combineClassNames([className, classes?.root])}
		>
			<Content
				size={"grow"}
				style={{ width: props.width, display: hidden ? "none" : undefined }}
				className={classes?.content}
				key={"content"}
				ref={contentRef}
			>
				{props.children}
			</Content>
			{!mobile && (
				<Bar key={"bar"} className={classes?.bar}>
					<StyledButton
						ref={buttonRef}
						onClick={toggleCollapsed}
						className={classes?.button}
						size="large"
						aria-label={
							collapsed
								? t("standalone.portal.expand-menu")
								: t("standalone.portal.collapse-menu")
						}
					>
						<ArrowComp
							className={collapsed ? classes?.iconOpen : classes?.iconClose}
						/>
					</StyledButton>
				</Bar>
			)}
		</Root>
	);
};

/**
 * Desktop collapse for a menu, e.g. around the menu in PortalLayout's
 * `menuContent`: a button right of the menu ("Collapse menu" / "Expand menu")
 * hides the menu, leaving only the 48px button bar. In the mobile layout the
 * button is not rendered and the menu is always shown.
 *
 * The user toggles the menu on their own, starting expanded or at
 * `defaultCollapsed`; `onCollapsedChange` reports each click. An app that holds
 * the state passes it as `collapsed`, to keep the user's choice across visits
 * or to toggle the menu from elsewhere, e.g. a button in the header.
 *
 * Must be rendered inside a PortalLayout (it reads `usePortalLayoutContext`);
 * outside one it throws "PortalLayoutContext not set".
 */
export default React.memo(CollapsibleMenu);
