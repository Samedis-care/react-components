import React, {
	Dispatch,
	SetStateAction,
	useCallback,
	useContext,
	useRef,
	useState,
} from "react";
import type { IMenuItemDefinition, MenuItemProps, MenuProps } from "./index";
import { Collapse } from "@mui/material";
import MaterialMenuItem from "../MenuItem/Material";
import getMenuItemIds from "./getMenuItemIds";

interface MenuItemControllerProps extends Omit<
	MenuItemProps,
	"expanded" | "active" | "ariaAttributes" | "onClick" | "onAuxClick"
> {
	/**
	 * The definition's click handler, if any (IMenuItemDefinition's `onClick`)
	 */
	onClick: React.MouseEventHandler | undefined;
	/**
	 * The definition's middle-click handler, if any (IMenuItemDefinition's
	 * `onAuxClick`)
	 */
	onAuxClick: React.MouseEventHandler | undefined;
	/**
	 * The menu item renderer properties
	 */
	menuProps: MenuProps;
	/**
	 * The menu item id of the entry (getMenuItemIds), its React key: the active
	 * entry is the one whose id the menu state holds
	 */
	menuItemId: string;
	/**
	 * The menu item children definitions
	 */
	childDefs?: IMenuItemDefinition[];
	/**
	 * The class name assigned to the collapse wrapping the menu item children
	 */
	childWrapperClassName?: string;
	/**
	 * Expand the group when this turns on and, while it is on, whenever another
	 * entry inside it becomes the active one (IMenuItemDefinition's
	 * `forceExpand`)
	 */
	forceExpand: boolean;
}

/**
 * Context for the menu state
 */
export const MenuContext = React.createContext<
	[string, Dispatch<SetStateAction<string>>] | undefined
>(undefined);

/**
 * The elements of the rendered entries by entry id, filled through the
 * renderers' `focusRef`; MenuBase moves focus to them
 */
export const MenuEntryElementsContext = React.createContext<Map<
	string,
	HTMLElement
> | null>(null);

// the renderers' ariaAttributes, static so their memo holds
type EntryAriaAttributes = NonNullable<MenuItemProps["ariaAttributes"]>;
const GROUP_EXPANDED: EntryAriaAttributes = { "aria-expanded": true };
const GROUP_COLLAPSED: EntryAriaAttributes = { "aria-expanded": false };
const CURRENT_PAGE: EntryAriaAttributes = { "aria-current": "page" };
const NO_STATE: EntryAriaAttributes = {};

const MenuItem = (props: MenuItemControllerProps) => {
	const {
		depth,
		title,
		expandable,
		forceExpand,
		onClick,
		onAuxClick,
		menuItemId,
	} = props;
	const menuContext = useContext(MenuContext);
	if (!menuContext) throw new Error("MenuContext is undefined");
	const [menuState, setMenuState] = menuContext;

	// forceExpand expands the group, it does not keep it expanded: null while
	// it is off, else the active entry if it is inside the group, or ""
	const forceKey =
		expandable && forceExpand
			? menuState.startsWith(`${menuItemId}@`)
				? menuState
				: ""
			: null;
	const [expanded, setExpanded] = useState(forceKey !== null);
	const [lastForceKey, setLastForceKey] = useState(forceKey);
	if (forceKey !== lastForceKey) {
		setLastForceKey(forceKey);
		// it turned on, or another entry inside the group became the active one
		if (forceKey !== null && (lastForceKey === null || forceKey !== ""))
			setExpanded(true);
	}

	const entries = useContext(MenuEntryElementsContext);
	const elementRef = useRef<HTMLElement | null>(null);
	const focusRef = useCallback(
		(element: HTMLElement | null) => {
			const previous = elementRef.current;
			elementRef.current = element;
			if (!entries) return;
			if (element) entries.set(menuItemId, element);
			// an entry at another depth can have the same id (a title with "@" in
			// it): only remove this entry's own
			else if (previous && entries.get(menuItemId) === previous)
				entries.delete(menuItemId);
		},
		[entries, menuItemId],
	);

	const clickProxy = useCallback(
		(evt: React.MouseEvent) => {
			if (expandable) setExpanded((prevFlag) => !prevFlag);
			else setMenuState(menuItemId);
			onClick?.(evt);
		},
		[expandable, setMenuState, menuItemId, onClick],
	);

	// browsers fire auxclick for every non-primary button, the right one included
	const auxClickProxy = useCallback(
		(evt: React.MouseEvent) => {
			if (evt.button !== 1) return;
			onAuxClick?.(evt);
		},
		[onAuxClick],
	);

	const active = !expandable && menuState === menuItemId;
	const Renderer = props.menuProps.menuItem ?? MaterialMenuItem;
	return (
		<>
			<Renderer
				icon={props.icon}
				title={title}
				expandable={expandable}
				expanded={expandable ? expanded : undefined}
				active={expandable ? undefined : active}
				onClick={clickProxy}
				onAuxClick={auxClickProxy}
				depth={depth}
				focusRef={focusRef}
				ariaAttributes={
					expandable
						? expanded
							? GROUP_EXPANDED
							: GROUP_COLLAPSED
						: active
							? CURRENT_PAGE
							: NO_STATE
				}
			/>
			{expandable && (
				<Collapse in={expanded} className={props.childWrapperClassName}>
					{props.childDefs &&
						toMenuItemComponents(
							props.menuProps,
							props.childDefs,
							depth + 1,
							menuItemId,
						)}
				</Collapse>
			)}
		</>
	);
};

export default React.memo(MenuItem);

/**
 * The entries of sibling definitions, hidden ones left out
 * @param menuProps The menu's properties
 * @param definitions The definitions of the sibling entries
 * @param depth Their depth in the menu tree
 * @param parentId The menu item id of the group above them, null on the top
 * level
 */
export const toMenuItemComponents = (
	menuProps: MenuProps,
	definitions: IMenuItemDefinition[],
	depth: number,
	parentId: string | null,
): React.ReactNode[] => {
	const ids = getMenuItemIds(definitions, parentId);
	return definitions.map(
		(def, index) =>
			def.shouldRender && (
				<MenuItem
					key={ids[index]}
					menuItemId={ids[index]}
					icon={def.icon}
					title={def.title}
					expandable={!!(def.children && def.children.length > 0)}
					onClick={def.onClick}
					onAuxClick={def.onAuxClick}
					menuProps={menuProps}
					childDefs={def.children}
					forceExpand={!!def.forceExpand}
					depth={depth}
					childWrapperClassName={menuProps.childWrapperClassName}
				/>
			),
	);
};
