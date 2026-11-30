import React, { Dispatch, SetStateAction } from "react";
import { SvgIconComponent } from "@mui/icons-material";
import { SvgIconProps } from "@mui/material";
/**
 * Properties of the Wrapper
 */
export interface IMenuWrapperProps {
    /**
     * The actual menu entries
     */
    children: React.ReactNode;
}
/**
 * Properties of a menu item component
 */
export interface MenuItemProps {
    /**
     * An optional icon
     */
    icon?: SvgIconComponent | React.ComponentType<SvgIconProps>;
    /**
     * The text of the menu entry
     */
    title: string;
    /**
     * The onClick handler
     */
    onClick: React.MouseEventHandler;
    /**
     * Middle-click handler
     *
     * Put it on the entry's element as `onAuxClick`. MenuBase passes the
     * `auxclick` event on to the definition's `onAuxClick` for the middle button
     * (`button === 1`) only; the right, back and forward buttons, for which
     * browsers fire `auxclick` too, are dropped.
     */
    onAuxClick: React.MouseEventHandler;
    /**
     * Is this menu entry expandable? (does it have children?)
     */
    expandable: boolean;
    /**
     * Is this menu item currently selected/active
     *
     * For the visual highlight. Assistive technology learns it from
     * `ariaAttributes` (`aria-current="page"`).
     */
    active?: boolean;
    /**
     * Is this menu item currently expanded
     *
     * For the visual state (e.g. the chevron). Assistive technology learns it
     * from `ariaAttributes` (`aria-expanded`).
     */
    expanded?: boolean;
    /**
     * The depth in the menu tree
     */
    depth: number;
    /**
     * Ref callback for the element of the entry that takes keyboard focus (the
     * one with `onClick`); put it on that element as `ref`
     *
     * When the focused entry is removed (the definition changed after a
     * navigation, or `shouldRender` turned false), MenuBase moves focus to the
     * highlighted entry through it. Optional for a renderer: without it, focus
     * goes to the first focusable element of the menu instead. Always passed by
     * MenuBase.
     */
    focusRef?: React.RefCallback<HTMLElement>;
    /**
     * The state of the entry for assistive technology; spread it on the element
     * of the entry that takes keyboard focus (the one with `onClick` and
     * `focusRef`)
     *
     * `{ "aria-expanded": true }` or `{ "aria-expanded": false }` for a group,
     * `{ "aria-current": "page" }` for the active entry, and `{}` for any other
     * entry. It carries `expanded` and `active` as ARIA attributes, so screen
     * readers say whether a group is open and which entry is the current page.
     * Optional for a renderer: without it, that state is visual only. Always
     * passed by MenuBase.
     */
    ariaAttributes?: Pick<React.AriaAttributes, "aria-expanded" | "aria-current">;
}
/**
 * The menu item definition
 */
export interface IMenuItemDefinition {
    /**
     * The icon of the menu item
     */
    icon?: SvgIconComponent | React.ComponentType<Omit<SvgIconProps, "ref">>;
    /**
     * The text of the menu item
     */
    title: string;
    /**
     * The click handler of the menu item
     */
    onClick: React.MouseEventHandler;
    /**
     * Middle-click handler
     *
     * Called with the `auxclick` event when the entry is clicked with the middle
     * button (`button === 1`), not for the right, back or forward button. Does not
     * change the active entry. In RoutedMenu it runs before the entry's `route`
     * opens in a new tab.
     */
    onAuxClick?: React.MouseEventHandler;
    /**
     * Should this menu item be rendered? Useful for permission checks
     */
    shouldRender: boolean;
    /**
     * Expands the group
     *
     * Default `false`. A group with it set is expanded on its first render,
     * when it turns on, and, while it is on, whenever another entry inside the
     * group (at any depth) becomes the active one. It does not keep the group
     * expanded: a click collapses it as any other group, and it stays collapsed
     * until one of these happens again. RoutedMenu sets it on the groups above
     * the entry of the current URL. No effect on an entry without children.
     */
    forceExpand?: boolean;
    /**
     * The children of this menu entry
     */
    children?: IMenuItemDefinition[];
}
export type MenuItemComponent = React.ComponentType<MenuItemProps>;
/**
 * The menu properties
 */
export interface MenuProps {
    /**
     * The definition of the menu items
     */
    definition: IMenuItemDefinition[];
    /**
     * The wrapper element wrapping the menu items
     */
    wrapper: React.ElementType<IMenuWrapperProps>;
    /**
     * The menu item renderer component
     */
    menuItem: MenuItemComponent;
    /**
     * The class name to assign to the div wrapping the Wrapper
     */
    className?: string;
    /**
     * The class name to assign to the collapse wrapping the children of menu items
     */
    childWrapperClassName?: string;
    /**
     * Custom state which can be used to control the active menu entry
     * Contains a string concatenated from menu item depth (zero based) and the menu item title
     */
    customState?: [string, Dispatch<SetStateAction<string>>];
    /**
     * Custom styles
     */
    classes?: Partial<Record<PortalMenuClassKey, string>>;
}
export type PortalMenuClassKey = "root";
export type PortalMenuProps = MenuProps;
declare const _default: React.MemoExoticComponent<(inProps: MenuProps) => React.JSX.Element>;
export default _default;
