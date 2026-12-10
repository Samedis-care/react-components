import React, { useCallback, useMemo, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
	BarChart as BarChartIcon,
	Dashboard as DashboardIcon,
	People as PeopleIcon,
	Settings as SettingsIcon,
} from "@mui/icons-material";
import {
	Box,
	Button,
	createTheme,
	List,
	Paper,
	Theme,
	ThemeProvider,
	Typography,
} from "@mui/material";
// eslint-disable-next-line import/no-unresolved
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import PortalLayout, { PortalLayoutContext, PortalLayoutProps } from "./Layout";
import MenuBase from "./Menu";
import CollapsibleMenu, { CollapsibleMenuProps } from "./CollapsibleMenu";
import {
	JumboReactDarkMenuItem,
	JumboReactLightMenuItem,
	MaterialMenuItem,
} from "./MenuItem";
import type { IMenuItemDefinition, MenuItemComponent } from "./Menu";
import type { MenuItemMaterialProps } from "./MenuItem/Material";
import { createMemoryHistory } from "history";
import HistoryRouter from "../Routes/HistoryRouter";
import Routes from "../Routes/Routes";
import Route from "../Routes/Route";
import Link from "../Routes/Link";

// Provide a PortalLayoutContext so CollapsibleMenu doesn't throw
const MockPortalLayoutProvider = ({
	mobile = false,
	children,
}: {
	mobile?: boolean;
	children: React.ReactNode;
}) => {
	const [menuOpen, setMenuOpen] = React.useState(false);
	return (
		<PortalLayoutContext.Provider value={{ mobile, menuOpen, setMenuOpen }}>
			{children}
		</PortalLayoutContext.Provider>
	);
};

const menuDefinition: IMenuItemDefinition[] = [
	{
		title: "Dashboard",
		icon: DashboardIcon,
		onClick: () => {},
		shouldRender: true,
	},
	{
		title: "Reports",
		icon: BarChartIcon,
		onClick: () => {},
		shouldRender: true,
		children: [
			{
				title: "Monthly",
				onClick: () => {},
				shouldRender: true,
			},
			{
				title: "Annual",
				onClick: () => {},
				shouldRender: true,
			},
		],
	},
	{
		title: "Users",
		icon: PeopleIcon,
		onClick: () => {},
		shouldRender: true,
	},
	{
		title: "Settings",
		icon: SettingsIcon,
		onClick: () => {},
		shouldRender: true,
	},
	{
		title: "Hidden Item",
		onClick: () => {},
		shouldRender: false,
	},
];

const menuDefinitionForceExpand: IMenuItemDefinition[] = [
	{
		title: "Reports",
		icon: BarChartIcon,
		onClick: () => {},
		shouldRender: true,
		forceExpand: true,
		children: [
			{
				title: "Monthly",
				onClick: () => {},
				shouldRender: true,
			},
			{
				title: "Annual",
				onClick: () => {},
				shouldRender: true,
			},
		],
	},
	{
		title: "Settings",
		icon: SettingsIcon,
		onClick: () => {},
		shouldRender: true,
	},
];

const noop = () => {};

const longTitleDefinition: IMenuItemDefinition[] = [
	{ title: "Dashboard", onClick: noop, shouldRender: true },
	{
		title: "A very long menu title ".repeat(12).trim(),
		onClick: noop,
		shouldRender: true,
	},
];

const SimpleWrapper = ({ children }: { children: React.ReactNode }) => (
	<List>{children}</List>
);

const NavWrapper = ({ children }: { children: React.ReactNode }) => (
	<List component={"nav"} aria-label={"Main menu"}>
		{children}
	</List>
);

const menu = (
	definition: IMenuItemDefinition[] = menuDefinition,
	menuItem: MenuItemComponent = MaterialMenuItem,
) => (
	<MenuBase
		definition={definition}
		wrapper={SimpleWrapper}
		menuItem={menuItem}
	/>
);

const pageTitle = (text = "Page Title") => (
	<Typography variant="h6" style={{ flexGrow: 1 }}>
		{text}
	</Typography>
);

const MOBILE = { viewport: { value: "mobile1", isRotated: false } };

// Axe in error mode, minus two rules the open drawer breaks until their items are
// fixed (drop each rule with its fix): the drawer is an unnamed modal dialog
// ("aria-dialog-name", ISSUE-3479-ITEM-13), and with MUI List as the wrapper the
// entries are `ul > div[role=button]` ("list", ISSUE-3479-ITEM-19).
const A11Y_OPEN_DRAWER_EXCEPTION = {
	test: "error",
	config: {
		rules: [
			{ id: "aria-dialog-name", enabled: false },
			{ id: "list", enabled: false },
		],
	},
} as const;

// ISSUE-3479-ITEM-19: with MUI List as the wrapper the entries are `ul > div[role=button]`
// (axe "list"). Issue3479Item19MenuListMarkup checks this rule and fails until it is fixed;
// drop this exception with the fix.
const A11Y_LIST_EXCEPTION = {
	test: "error",
	config: { rules: [{ id: "list", enabled: false }] },
} as const;

const meta: Meta<typeof PortalLayout> = {
	title: "Standalone/Portal/PortalLayout",
	component: PortalLayout,
	parameters: { layout: "fullscreen" },
};
export default meta;

type LayoutArgs = Partial<
	Pick<
		PortalLayoutProps,
		| "drawerWidth"
		| "collapseMenu"
		| "collapseBreakpoint"
		| "mobileViewCondition"
	>
>;

type LayoutStory = StoryObj<LayoutArgs>;

type Story = StoryObj<typeof PortalLayout>;

// WCAG contrast of two computed colors; fg may be translucent over an opaque bg
type Rgba = { r: number; g: number; b: number; a: number };

const parseColor = (color: string): Rgba => {
	const m = /rgba?\(([^)]+)\)/.exec(color);
	if (!m) throw new Error(`cannot parse color ${color}`);
	const [r, g, b, a = 1] = m[1]
		.split(/[\s,/]+/)
		.filter(Boolean)
		.map(Number);
	return { r, g, b, a };
};

const luminance = ({ r, g, b }: Rgba) => {
	const channel = (v: number) => {
		const c = v / 255;
		return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
	};
	return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
};

const contrast = (fgColor: string, bgColor: string) => {
	const fg = parseColor(fgColor);
	const bg = parseColor(bgColor);
	const blended = {
		r: fg.r * fg.a + bg.r * (1 - fg.a),
		g: fg.g * fg.a + bg.g * (1 - fg.a),
		b: fg.b * fg.a + bg.b * (1 - fg.a),
		a: 1,
	};
	const [hi, lo] = [luminance(blended), luminance(bg)].sort((x, y) => y - x);
	return (hi + 0.05) / (lo + 0.05);
};

/** style declarations of all :hover rules that would apply to el while hovered */
const hoverStylesFor = (el: Element) => {
	const found: CSSStyleDeclaration[] = [];
	const visit = (rules: CSSRuleList) => {
		for (const rule of Array.from(rules)) {
			if (rule instanceof CSSStyleRule) {
				if (!rule.selectorText.includes(":hover")) continue;
				const selector = rule.selectorText.replace(/:hover/g, "");
				try {
					if (el.matches(selector)) found.push(rule.style);
				} catch {
					// selector the engine cannot match against an element
				}
			} else if ("cssRules" in rule) {
				visit((rule as CSSGroupingRule).cssRules);
			}
		}
	};
	for (const sheet of Array.from(document.styleSheets)) {
		try {
			visit(sheet.cssRules);
		} catch {
			// cross-origin sheet
		}
	}
	return found;
};

const fullHeight = { height: "100vh" };

const drawerRoot = () => {
	const el = document.querySelector<HTMLElement>(".MuiDrawer-root");
	if (!el) throw new Error("no drawer rendered");
	return el;
};

const drawerPaper = () => {
	const el = drawerRoot().querySelector<HTMLElement>(".MuiDrawer-paper");
	if (!el) throw new Error("no drawer paper rendered");
	return el;
};

// hidden: true, because an open drawer hides the rest of the page from AT
const burgerIn = (canvasElement: HTMLElement) =>
	within(canvasElement).getByRole("button", {
		name: "Toggle menu",
		hidden: true,
	});

const openDrawer = async (canvasElement: HTMLElement) => {
	await userEvent.click(burgerIn(canvasElement));
	await waitFor(() => expect(drawerRoot()).not.toHaveAttribute("aria-hidden"));
	// the slide-in is over
	await waitFor(() => expect(drawerPaper().getBoundingClientRect().x).toBe(0));
};

export const BasicLayout: Story = {
	render: () => (
		<div style={{ height: "100vh" }}>
			<PortalLayout
				variant="basic"
				topLeft={
					<div style={{ padding: 8, fontWeight: "bold", fontSize: 20 }}>
						MyApp
					</div>
				}
				headerContent={
					<Typography variant="h6" style={{ flexGrow: 1 }}>
						Page Title
					</Typography>
				}
				menuContent={
					<MenuBase
						definition={menuDefinition}
						wrapper={SimpleWrapper}
						menuItem={MaterialMenuItem}
					/>
				}
				content={
					<div style={{ padding: 24 }}>
						<Typography variant="h4">Main Content</Typography>
						<Typography>This is the main content area.</Typography>
					</div>
				}
			/>
		</div>
	),
};

export const NoTopLeftLayout: Story = {
	render: () => (
		<div style={{ height: "100vh" }}>
			<PortalLayout
				variant="no-top-left"
				headerContent={
					<Typography variant="h6" style={{ flexGrow: 1 }}>
						Page Title
					</Typography>
				}
				menuContent={
					<MenuBase
						definition={menuDefinition}
						wrapper={SimpleWrapper}
						menuItem={MaterialMenuItem}
					/>
				}
				content={
					<div style={{ padding: 24 }}>
						<Typography variant="h4">Main Content</Typography>
					</div>
				}
			/>
		</div>
	),
};

export const CollapsedMobileLayout: Story = {
	render: () => (
		<div style={{ height: "100vh" }}>
			<PortalLayout
				variant="basic"
				topLeft={<div style={{ padding: 8, fontWeight: "bold" }}>MyApp</div>}
				headerContent={
					<Typography variant="h6" style={{ flexGrow: 1 }}>
						Mobile View
					</Typography>
				}
				menuContent={
					<MenuBase
						definition={menuDefinition}
						wrapper={SimpleWrapper}
						menuItem={MaterialMenuItem}
					/>
				}
				content={
					<div style={{ padding: 24 }}>
						<Typography>Content area (menu collapsed)</Typography>
					</div>
				}
				collapseMenu
			/>
		</div>
	),
};

export const MenuBaseStory: Story = {
	render: () => (
		<div style={{ width: 280 }}>
			<MenuBase
				definition={menuDefinition}
				wrapper={SimpleWrapper}
				menuItem={MaterialMenuItem}
			/>
		</div>
	),
};

export const MenuBaseForceExpanded: Story = {
	render: () => (
		<div style={{ width: 280 }}>
			<MenuBase
				definition={menuDefinitionForceExpand}
				wrapper={SimpleWrapper}
				menuItem={MaterialMenuItem}
			/>
		</div>
	),
};

export const CollapsibleMenuExpanded: Story = {
	render: () => (
		<div style={{ height: 400, display: "flex" }}>
			<MockPortalLayoutProvider mobile={false}>
				<CollapsibleMenu width={240}>
					<MenuBase
						definition={menuDefinition}
						wrapper={SimpleWrapper}
						menuItem={MaterialMenuItem}
					/>
				</CollapsibleMenu>
			</MockPortalLayoutProvider>
		</div>
	),
};

export const CollapsibleMenuMobile: Story = {
	render: () => (
		<div style={{ height: 400, display: "flex" }}>
			<MockPortalLayoutProvider mobile={true}>
				<CollapsibleMenu width={240}>
					<MenuBase
						definition={menuDefinition}
						wrapper={SimpleWrapper}
						menuItem={MaterialMenuItem}
					/>
				</CollapsibleMenu>
			</MockPortalLayoutProvider>
		</div>
	),
};

export const MaterialMenuItemActive: Story = {
	render: () => (
		<List>
			<MaterialMenuItem
				title="Dashboard"
				icon={DashboardIcon}
				expandable={false}
				active={true}
				onClick={() => {}}
				onAuxClick={() => {}}
				depth={0}
			/>
			<MaterialMenuItem
				title="Settings"
				icon={SettingsIcon}
				expandable={false}
				active={false}
				onClick={() => {}}
				onAuxClick={() => {}}
				depth={0}
			/>
			<MaterialMenuItem
				title="Reports"
				icon={BarChartIcon}
				expandable={true}
				expanded={false}
				onClick={() => {}}
				onAuxClick={() => {}}
				depth={0}
			/>
			<MaterialMenuItem
				title="Monthly"
				expandable={false}
				active={false}
				onClick={() => {}}
				onAuxClick={() => {}}
				depth={1}
			/>
		</List>
	),
};

const darkSurface = { width: 280, backgroundColor: "#121212", py: 1 };

const lightSurface = { width: 280, py: 1 };

export const Issue3479Item15FocusedEntryHasOutline: Story = {
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3479-ITEM-15: a keyboard-focused entry shows only a faint background tint (Material) or nothing at all (active Jumbo entry); there is no outline, also not in forced-colors mode.",
			},
		},
	},
	render: () => (
		<Paper sx={lightSurface}>
			<Button>Start</Button>
			<NavWrapper>
				<MaterialMenuItem
					title="Material entry"
					expandable={false}
					active={false}
					onClick={noop}
					onAuxClick={noop}
					depth={0}
				/>
				<JumboReactLightMenuItem
					title="Active Jumbo entry"
					expandable={false}
					active={true}
					onClick={noop}
					onAuxClick={noop}
					depth={0}
				/>
			</NavWrapper>
		</Paper>
	),
	play: async ({ canvas }) => {
		canvas.getByRole("button", { name: "Start" }).focus();
		for (const name of ["Material entry", "Active Jumbo entry"]) {
			await userEvent.tab();
			const entry = canvas.getByRole("button", { name });
			await expect(document.activeElement).toBe(entry);
			await waitFor(() => expect(entry).toHaveClass("Mui-focusVisible"));
			const style = getComputedStyle(entry);
			await expect(style.outlineStyle).not.toBe("none");
			await expect(parseFloat(style.outlineWidth)).toBeGreaterThanOrEqual(2);
		}
	},
};

// the opaque color the (possibly translucent) backgrounds under an element add up to
const backgroundBehind = (el: Element) => {
	const layers: Rgba[] = [];
	for (let node: Element | null = el; node; node = node.parentElement) {
		const layer = parseColor(getComputedStyle(node).backgroundColor);
		if (layer.a === 0) continue;
		layers.unshift(layer);
		if (layer.a === 1) break;
	}
	const { r, g, b } = layers.reduce(
		(under, over) => ({
			r: over.r * over.a + under.r * (1 - over.a),
			g: over.g * over.a + under.g * (1 - over.a),
			b: over.b * over.a + under.b * (1 - over.a),
			a: 1,
		}),
		{ r: 255, g: 255, b: 255, a: 1 },
	);
	return `rgb(${r}, ${g}, ${b})`;
};

// a keyboard focus ring: a solid outline of at least 2px inside the element (a
// scrolling menu cannot clip it), at least 3:1 against what it is drawn on
const expectFocusRing = async (el: HTMLElement) => {
	await waitFor(() => expect(el).toHaveClass("Mui-focusVisible"));
	const style = getComputedStyle(el);
	await expect(style.outlineStyle).toBe("solid");
	const width = parseFloat(style.outlineWidth);
	await expect(width).toBeGreaterThanOrEqual(2);
	await expect(parseFloat(style.outlineOffset)).toBeLessThanOrEqual(-width);
	await expect(
		contrast(style.outlineColor, backgroundBehind(el)),
	).toBeGreaterThanOrEqual(3);
};

export const Issue3479Item15FocusRingContrast: Story = {
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3479-ITEM-15: every renderer shows a keyboard focus ring with at least 3:1 contrast, also on the active Jumbo entry (primary background) and on JumboReactDarkMenuItem's dark surface.",
			},
		},
	},
	render: () => (
		<Paper sx={lightSurface}>
			<Button>Start</Button>
			<NavWrapper>
				<MaterialMenuItem
					title="Material"
					expandable={false}
					active={false}
					onClick={noop}
					onAuxClick={noop}
					depth={0}
				/>
				<MaterialMenuItem
					title="Material active"
					expandable={false}
					active={true}
					onClick={noop}
					onAuxClick={noop}
					depth={0}
				/>
				<JumboReactLightMenuItem
					title="Jumbo light"
					expandable={false}
					active={false}
					onClick={noop}
					onAuxClick={noop}
					depth={0}
				/>
				<JumboReactLightMenuItem
					title="Jumbo light active"
					expandable={false}
					active={true}
					onClick={noop}
					onAuxClick={noop}
					depth={0}
				/>
				<DarkMenu>
					<JumboReactDarkMenuItem
						title="Jumbo dark"
						expandable={false}
						active={false}
						onClick={noop}
						onAuxClick={noop}
						depth={0}
					/>
					<JumboReactDarkMenuItem
						title="Jumbo dark active"
						expandable={false}
						active={true}
						onClick={noop}
						onAuxClick={noop}
						depth={0}
					/>
				</DarkMenu>
			</NavWrapper>
		</Paper>
	),
	play: async ({ canvas }) => {
		canvas.getByRole("button", { name: "Start" }).focus();
		for (const name of [
			"Material",
			"Material active",
			"Jumbo light",
			"Jumbo light active",
			"Jumbo dark",
			"Jumbo dark active",
		]) {
			await userEvent.tab();
			const entry = canvas.getByRole("button", { name });
			await expect(document.activeElement).toBe(entry);
			await expectFocusRing(entry);
		}
	},
};

export const Issue3479Item15FocusedButtonsHaveOutline: Story = {
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3479-ITEM-15: the burger on the AppBar and CollapsibleMenu's collapse button show a keyboard focus ring with at least 3:1 contrast.",
			},
		},
	},
	render: () => (
		<>
			<Button>Start</Button>
			<div style={{ height: 200 }}>
				<PortalLayout
					variant="no-top-left"
					collapseMenu
					headerContent={
						<Typography variant="h6" style={{ flexGrow: 1 }}>
							Page Title
						</Typography>
					}
					menuContent={
						<MenuBase
							definition={menuDefinition}
							wrapper={SimpleWrapper}
							menuItem={MaterialMenuItem}
						/>
					}
					content={<div style={{ padding: 24 }}>Content</div>}
				/>
			</div>
			<div style={{ height: 300, display: "flex" }}>
				<MockPortalLayoutProvider mobile={false}>
					<CollapsibleMenu width={240}>
						<MenuBase
							definition={menuDefinition}
							wrapper={NavWrapper}
							menuItem={MaterialMenuItem}
						/>
					</CollapsibleMenu>
				</MockPortalLayoutProvider>
			</div>
			<Button>End</Button>
		</>
	),
	play: async ({ canvas }) => {
		canvas.getByRole("button", { name: "Start" }).focus();
		await userEvent.tab();
		const burger = canvas.getByRole("button", { name: "Toggle menu" });
		await expect(document.activeElement).toBe(burger);
		await expectFocusRing(burger);
		canvas.getByRole("button", { name: "End" }).focus();
		await userEvent.tab({ shift: true });
		const collapse = canvas.getByRole("button", { name: "Collapse menu" });
		await expect(document.activeElement).toBe(collapse);
		await expectFocusRing(collapse);
	},
};

export const Issue3479Item17ActiveEntryNotColorOnly: Story = {
	parameters: {
		a11y: A11Y_LIST_EXCEPTION,
		docs: {
			description: {
				story:
					"ISSUE-3479-ITEM-17: the active `MaterialMenuItem` differs from the others only by an 8% primary tint (about 1.1:1), which forced-colors mode removes.",
			},
		},
	},
	render: () => (
		<Paper sx={lightSurface}>
			<SimpleWrapper>
				<MaterialMenuItem
					title="Active"
					expandable={false}
					active={true}
					onClick={noop}
					onAuxClick={noop}
					depth={0}
				/>
				<MaterialMenuItem
					title="Inactive"
					expandable={false}
					active={false}
					onClick={noop}
					onAuxClick={noop}
					depth={0}
				/>
			</SimpleWrapper>
		</Paper>
	),
	play: async ({ canvas }) => {
		// everything that marks an entry apart from colors
		const cue = (entry: HTMLElement) => {
			const box = getComputedStyle(entry);
			const text = getComputedStyle(
				entry.querySelector(".MuiListItemText-primary")!,
			);
			return [
				box.borderLeftStyle,
				box.borderLeftWidth,
				box.outlineStyle,
				box.boxShadow,
				text.fontWeight,
				text.textDecorationLine,
			].join(" | ");
		};
		await expect(cue(canvas.getByRole("button", { name: "Active" }))).not.toBe(
			cue(canvas.getByRole("button", { name: "Inactive" })),
		);
	},
};

// the styles of `el` in forced-colors mode: the rules of every
// `@media (forced-colors: active)` block are applied as if it matched
// (forced colors also replace the other colors, which this does not)
const forcedColorsStyle = (el: Element) => {
	const rules = Array.from(document.styleSheets)
		.flatMap((sheet) => Array.from(sheet.cssRules))
		.filter(
			(rule): rule is CSSMediaRule =>
				rule instanceof CSSMediaRule &&
				rule.media.mediaText.includes("forced-colors: active"),
		)
		.flatMap((rule) => Array.from(rule.cssRules, (inner) => inner.cssText));
	const sheet = document.createElement("style");
	sheet.textContent = rules.join("\n");
	document.head.append(sheet);
	try {
		const { backgroundColor } = getComputedStyle(el);
		return { backgroundColor };
	} finally {
		sheet.remove();
	}
};

// a CSS system color, as getComputedStyle resolves it
const systemColor = (name: string) => {
	const probe = document.createElement("div");
	probe.style.color = name;
	document.body.append(probe);
	try {
		return getComputedStyle(probe).color;
	} finally {
		probe.remove();
	}
};

export const Issue3479Item17MaterialActiveEntryBar: Story = {
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3479-ITEM-17: the active `MaterialMenuItem` has, besides MUI's selected tint, a bar in the primary color on its left edge, at least 3:1 against the menu, and a medium-weight title. The bar is a border, which forced-colors mode keeps (it replaces background tints), drawn over the entry, so the active entry's icon and title stay in line with the others'.",
			},
		},
	},
	render: () => (
		<Paper sx={lightSurface}>
			<NavWrapper>
				<MaterialMenuItem
					title="Active"
					icon={DashboardIcon}
					expandable={false}
					active={true}
					onClick={noop}
					onAuxClick={noop}
					depth={0}
				/>
				<MaterialMenuItem
					title="Inactive"
					icon={SettingsIcon}
					expandable={false}
					active={false}
					onClick={noop}
					onAuxClick={noop}
					depth={0}
				/>
			</NavWrapper>
		</Paper>
	),
	play: async ({ canvas }) => {
		const active = canvas.getByRole("button", { name: "Active" });
		const inactive = canvas.getByRole("button", { name: "Inactive" });
		const barOf = (entry: HTMLElement) => getComputedStyle(entry, "::before");
		const titleOf = (entry: HTMLElement) =>
			entry.querySelector<HTMLElement>(".MuiListItemText-primary")!;
		const iconOf = (entry: HTMLElement) =>
			entry.querySelector<HTMLElement>(".MuiListItemIcon-root svg")!;

		// a solid bar of at least 3px along the active entry's whole left edge
		const bar = barOf(active);
		await expect(bar.borderLeftStyle).toBe("solid");
		await expect(parseFloat(bar.borderLeftWidth)).toBeGreaterThanOrEqual(3);
		await expect(bar.position).toBe("absolute");
		await expect(bar.left).toBe("0px");
		await expect(parseFloat(bar.height)).toBeCloseTo(
			active.getBoundingClientRect().height,
			0,
		);
		await expect(
			contrast(bar.borderLeftColor, backgroundBehind(active)),
		).toBeGreaterThanOrEqual(3);
		// none on an inactive entry
		const other = barOf(inactive);
		await expect(`${other.borderLeftStyle} ${other.borderLeftWidth}`).toBe(
			"none 0px",
		);

		// a medium-weight title on the active entry only
		await expect(
			Number(getComputedStyle(titleOf(active)).fontWeight),
		).toBeGreaterThanOrEqual(500);
		await expect(
			Number(getComputedStyle(titleOf(inactive)).fontWeight),
		).toBeLessThan(500);

		// the active entry's icon and title start where the others' do
		for (const part of [iconOf, titleOf])
			await expect(part(active).getBoundingClientRect().left).toBeCloseTo(
				part(inactive).getBoundingClientRect().left,
				0,
			);
	},
};

type MaterialTypographyStory = StoryObj<
	Pick<MenuItemMaterialProps, "typographyProps">
>;

export const Issue3479Item9MaterialTypographyProps: MaterialTypographyStory = {
	args: { typographyProps: { variant: "body2" } },
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3479-ITEM-9: `typographyProps` style the titles of `MaterialMenuItem`, here `body2` (change it in the controls; the theme's `components.CcMenuItemMaterial.defaultProps` work the same way). The titles stay spans whatever the variant, and the active entry keeps its medium-weight title.",
			},
		},
	},
	render: (args) => (
		<Paper sx={lightSurface}>
			<NavWrapper>
				<MaterialMenuItem
					title="Active"
					icon={DashboardIcon}
					expandable={false}
					active={true}
					onClick={noop}
					onAuxClick={noop}
					depth={0}
					typographyProps={args.typographyProps}
				/>
				<MaterialMenuItem
					title="Inactive"
					icon={SettingsIcon}
					expandable={false}
					active={false}
					onClick={noop}
					onAuxClick={noop}
					depth={0}
					typographyProps={args.typographyProps}
				/>
			</NavWrapper>
		</Paper>
	),
	play: async ({ canvas }) => {
		const titleOf = (name: string) =>
			canvas
				.getByRole("button", { name })
				.querySelector<HTMLElement>(".MuiListItemText-primary")!;
		const active = titleOf("Active");
		const inactive = titleOf("Inactive");

		// body2 of the default theme: 14px instead of body1's 16px
		await expect(getComputedStyle(active).fontSize).toBe("14px");
		await expect(getComputedStyle(inactive).fontSize).toBe("14px");
		// the active entry's medium weight wins over body2's regular weight
		await expect(
			Number(getComputedStyle(active).fontWeight),
		).toBeGreaterThanOrEqual(500);
		await expect(Number(getComputedStyle(inactive).fontWeight)).toBeLessThan(
			500,
		);
		// a variant styles the title; it does not pick the element
		await expect(active.tagName).toBe("SPAN");
	},
};

export const Issue3479Item17JumboDotInForcedColors: Story = {
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3479-ITEM-17: forced-colors mode replaces the active Jumbo entry's primary background and paints its dot, the only other mark, in the canvas color (white on white). There the dot is drawn in the text color (`CanvasText`) in both Jumbo renderers.",
			},
		},
	},
	render: () => (
		<Paper sx={lightSurface}>
			<NavWrapper>
				<JumboReactLightMenuItem
					title="Jumbo light active"
					expandable={false}
					active={true}
					onClick={noop}
					onAuxClick={noop}
					depth={0}
				/>
				<JumboReactLightMenuItem
					title="Jumbo light"
					expandable={false}
					active={false}
					onClick={noop}
					onAuxClick={noop}
					depth={0}
				/>
				<DarkMenu>
					<JumboReactDarkMenuItem
						title="Jumbo dark active"
						expandable={false}
						active={true}
						onClick={noop}
						onAuxClick={noop}
						depth={0}
					/>
					<JumboReactDarkMenuItem
						title="Jumbo dark"
						expandable={false}
						active={false}
						onClick={noop}
						onAuxClick={noop}
						depth={0}
					/>
				</DarkMenu>
			</NavWrapper>
		</Paper>
	),
	play: async ({ canvas }) => {
		// the dot: the entry's only element besides its icon and its title
		const dotOf = (entry: HTMLElement) =>
			entry.querySelector<HTMLElement>(
				":scope > div:not(.MuiListItemIcon-root):not(.MuiListItemText-root)",
			);
		for (const name of ["Jumbo light active", "Jumbo dark active"]) {
			const dot = dotOf(canvas.getByRole("button", { name }));
			await expect(dot).not.toBeNull();
			await expect(forcedColorsStyle(dot!).backgroundColor).toBe(
				systemColor("CanvasText"),
			);
		}
		for (const name of ["Jumbo light", "Jumbo dark"])
			await expect(dotOf(canvas.getByRole("button", { name }))).toBeNull();
	},
};

export const Issue3479Item10JumboHoverStylesApply: Story = {
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3479-ITEM-10: hovering an entry shows the renderer's own hover look (Light: primary text; Dark: `text.primary`, white on the dark menu's dark palette), not MUI's default tint. The hover rules used to target `.MuiListItemButton-button`, a class MUI no longer renders.",
			},
		},
	},
	render: () => (
		<Paper sx={lightSurface}>
			<NavWrapper>
				<JumboReactLightMenuItem
					title="Light entry"
					expandable={false}
					active={false}
					onClick={noop}
					onAuxClick={noop}
					depth={0}
				/>
				<DarkMenu>
					<JumboReactDarkMenuItem
						title="Dark entry"
						expandable={false}
						active={false}
						onClick={noop}
						onAuxClick={noop}
						depth={0}
					/>
				</DarkMenu>
			</NavWrapper>
		</Paper>
	),
	play: async ({ canvas }) => {
		const light = canvas.getByRole("button", { name: "Light entry" });
		const dark = canvas.getByRole("button", { name: "Dark entry" });
		await expect(hoverStylesFor(light).map((s) => s.color)).toContain(
			"rgb(25, 118, 210)",
		);
		await expect(hoverStylesFor(dark).map((s) => s.color)).toContain(
			"rgb(255, 255, 255)",
		);
	},
};

// the colors of `el` while the pointer is over it: synthetic events don't set
// :hover, so every rule of the page is repeated after the others with :hover
// replaced by an attribute (same specificity, same order) that `el` and its
// ancestors get meanwhile, as :hover does. With `touch`, the repeated rules
// answer the hover media queries as a touch screen does (`hover: none`), where
// the element last tapped stays hovered
const hoveredStyle = (el: Element, touch = false) => {
	const rules = Array.from(document.styleSheets).flatMap((sheet) => {
		try {
			return Array.from(sheet.cssRules, (rule) => {
				const css = rule.cssText.replace(/:hover\b/g, "[data-sim-hover]");
				return touch
					? css
							.replace(/@media \(hover: hover\)/g, "@media not all")
							.replace(/@media \(hover: none\)/g, "@media all")
					: css;
			});
		} catch {
			return []; // cross-origin sheet
		}
	});
	// no transition, so the hovered colors are there at once
	rules.push("* { transition: none !important; }");
	const sheet = document.createElement("style");
	sheet.textContent = rules.join("\n");
	const hovered: Element[] = [];
	for (let node: Element | null = el; node; node = node.parentElement)
		hovered.push(node);
	document.head.append(sheet);
	hovered.forEach((node) => node.setAttribute("data-sim-hover", ""));
	try {
		const { color, backgroundColor } = getComputedStyle(el);
		return { color, backgroundColor };
	} finally {
		hovered.forEach((node) => node.removeAttribute("data-sim-hover"));
		sheet.remove();
	}
};

// a light primary, whose contrast text is dark: then white hover text on the
// active entry would differ from its contrast text
const lightPrimaryTheme = createTheme({
	palette: { primary: { main: "#ffc107" } },
});
// the same primary in a dark palette, for the dark menu
const lightPrimaryDarkTheme = createTheme({
	palette: { mode: "dark", primary: { main: "#ffc107" } },
});

export const Issue3479Item10JumboHoverKeepsActiveAndGroupLooks: Story = {
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3479-ITEM-10: what a hovered Jumbo entry looks like, with a light primary color. An inactive entry turns primary (Light) or `text.primary` on `action.hover` (Dark, on the dark menu's dark palette: white on an 8% white tint); the active entry keeps its contrast text on the primary pill; a Light group keeps its look, a Dark group only turns white. As with MUI's own hover, a tap on a touch screen leaves no hover look behind.",
			},
		},
	},
	render: () => (
		<ThemeProvider theme={lightPrimaryTheme}>
			<Paper sx={lightSurface}>
				<NavWrapper>
					<JumboReactLightMenuItem
						title="Light active"
						expandable={false}
						active={true}
						onClick={noop}
						onAuxClick={noop}
						depth={0}
					/>
					<JumboReactLightMenuItem
						title="Light entry"
						expandable={false}
						active={false}
						onClick={noop}
						onAuxClick={noop}
						depth={0}
					/>
					<JumboReactLightMenuItem
						title="Light group"
						expandable={true}
						expanded={false}
						onClick={noop}
						onAuxClick={noop}
						depth={0}
					/>
					<DarkMenu theme={lightPrimaryDarkTheme}>
						<JumboReactDarkMenuItem
							title="Dark active"
							expandable={false}
							active={true}
							onClick={noop}
							onAuxClick={noop}
							depth={0}
						/>
						<JumboReactDarkMenuItem
							title="Dark entry"
							expandable={false}
							active={false}
							onClick={noop}
							onAuxClick={noop}
							depth={0}
						/>
						<JumboReactDarkMenuItem
							title="Dark group"
							expandable={true}
							expanded={false}
							onClick={noop}
							onAuxClick={noop}
							depth={0}
						/>
					</DarkMenu>
				</NavWrapper>
			</Paper>
		</ThemeProvider>
	),
	play: async ({ canvas }) => {
		const hovered = (name: string) =>
			hoveredStyle(canvas.getByRole("button", { name }));
		const primary = "rgb(255, 193, 7)";
		const contrastText = "rgba(0, 0, 0, 0.87)";
		const transparent = "rgba(0, 0, 0, 0)";
		await expect(hovered("Light entry")).toEqual({
			color: primary,
			backgroundColor: transparent,
		});
		await expect(hovered("Dark entry")).toEqual({
			color: "rgb(255, 255, 255)",
			backgroundColor: "rgba(255, 255, 255, 0.08)",
		});
		for (const name of ["Light active", "Dark active"])
			await expect(hovered(name)).toEqual({
				color: contrastText,
				backgroundColor: primary,
			});
		// the Light group keeps the menu's text color
		await expect(hovered("Light group")).toEqual({
			color: "rgba(0, 0, 0, 0.87)",
			backgroundColor: transparent,
		});
		await expect(hovered("Dark group")).toEqual({
			color: "rgb(255, 255, 255)",
			backgroundColor: transparent,
		});
		// a tap on a touch screen leaves no hover look: as MUI's own hover
		for (const name of ["Light entry", "Dark entry", "Dark group"]) {
			const el = canvas.getByRole("button", { name });
			const { color, backgroundColor } = getComputedStyle(el);
			await expect(hoveredStyle(el, true)).toEqual({ color, backgroundColor });
		}
	},
};

export const Issue3479Item2PhoneDrawerLeavesRoomToClose: LayoutStory = {
	globals: MOBILE,
	args: { drawerWidth: 320 },
	parameters: {
		a11y: A11Y_OPEN_DRAWER_EXCEPTION,
		docs: {
			description: {
				story:
					"ISSUE-3479-ITEM-2: with `drawerWidth={320}` (the identity-management admin UI) the open drawer covers a 320px phone completely: there is no backdrop left to tap.",
			},
		},
	},
	render: (args) => (
		<div style={fullHeight}>
			<PortalLayout
				{...args}
				variant="no-top-left"
				headerContent={pageTitle()}
				menuContent={menu()}
				content={<div style={{ padding: 16 }}>Content</div>}
			/>
		</div>
	),
	play: async ({ canvasElement }) => {
		await openDrawer(canvasElement);
		await expect(
			drawerPaper().getBoundingClientRect().width,
		).toBeLessThanOrEqual(window.innerWidth - 56);
		const atRightEdge = document.elementFromPoint(window.innerWidth - 8, 300);
		await expect(atRightEdge?.closest(".MuiBackdrop-root")).not.toBeNull();
	},
};

export const Issue3479Item2LongTitleDrawerLeavesRoomToClose: LayoutStory = {
	globals: MOBILE,
	parameters: {
		a11y: A11Y_OPEN_DRAWER_EXCEPTION,
		docs: {
			description: {
				story:
					"ISSUE-3479-ITEM-2: without `drawerWidth` the drawer is as wide as its longest title, but never wider than the screen minus 56px: the long title wraps and a backdrop strip stays to tap.",
			},
		},
	},
	render: (args) => (
		<div style={fullHeight}>
			<PortalLayout
				{...args}
				variant="no-top-left"
				headerContent={pageTitle()}
				menuContent={menu(longTitleDefinition)}
				content={<div style={{ padding: 16 }}>Content</div>}
			/>
		</div>
	),
	play: async ({ canvasElement }) => {
		await openDrawer(canvasElement);
		await expect(drawerPaper().getBoundingClientRect().width).toBe(
			window.innerWidth - 56,
		);
		const atRightEdge = document.elementFromPoint(window.innerWidth - 8, 300);
		await expect(atRightEdge?.closest(".MuiBackdrop-root")).not.toBeNull();
		// the title wraps inside the drawer instead of overflowing it
		const title = within(drawerPaper()).getByText(/^A very long menu title/);
		await expect(title.getBoundingClientRect().right).toBeLessThanOrEqual(
			drawerPaper().getBoundingClientRect().right,
		);
	},
};

// the menu's own element: MenuBase's root, around the List
const menuRootIn = (container: HTMLElement) => {
	const root = within(container).getByRole("list", {
		hidden: true,
	}).parentElement;
	if (!root) throw new Error("no menu rendered");
	return root;
};

const LayoutWithModeSwitch = (args: LayoutArgs) => {
	const [mobile, setMobile] = React.useState(false);
	const toggle = React.useCallback(() => setMobile((prev) => !prev), []);
	return (
		<div style={fullHeight}>
			<PortalLayout
				{...args}
				variant="no-top-left"
				collapseMenu={mobile}
				headerContent={pageTitle()}
				menuContent={menu()}
				content={
					<div style={{ padding: 16 }}>
						<Button variant="contained" onClick={toggle}>
							{mobile ? "Switch to desktop view" : "Switch to mobile view"}
						</Button>
					</div>
				}
				menuId={"mnu"}
			/>
		</div>
	);
};

export const Issue3479Item25MenuKeepsStateAcrossViews: LayoutStory = {
	args: { drawerWidth: 240 },
	parameters: {
		a11y: A11Y_OPEN_DRAWER_EXCEPTION,
		docs: {
			description: {
				story:
					"ISSUE-3479-ITEM-25: the menu stays mounted when the layout switches between desktop and mobile view (the button sets `collapseMenu`, as crossing the breakpoint does): an expanded group and the highlighted entry are still there in the drawer. The menu fills the paper in both views.",
			},
		},
	},
	render: (args) => <LayoutWithModeSwitch {...args} />,
	play: async ({ canvas, canvasElement }) => {
		await userEvent.click(canvas.getByRole("button", { name: "Reports" }));
		const monthly = await canvas.findByRole("button", { name: "Monthly" });
		await userEvent.click(monthly);
		// menuId is on the nav inside the menu column's paper
		const columnPaper = document
			.getElementById("mnu")!
			.closest<HTMLElement>(".MuiPaper-root")!;
		await expect(menuRootIn(columnPaper).getBoundingClientRect().height).toBe(
			columnPaper.getBoundingClientRect().height,
		);

		await userEvent.click(
			canvas.getByRole("button", { name: "Switch to mobile view" }),
		);
		await openDrawer(canvasElement);
		const dialog = within(drawerPaper());
		await expect(
			dialog
				.getByRole("button", { name: "Reports" })
				.querySelector("[data-testid=ExpandLessIcon]"),
		).not.toBeNull();
		const monthlyInDrawer = dialog.getByRole("button", { name: "Monthly" });
		await expect(monthlyInDrawer).toHaveClass("Mui-selected");
		await expect(menuRootIn(drawerPaper()).getBoundingClientRect().height).toBe(
			drawerPaper().getBoundingClientRect().height,
		);

		// Escape on an entry closes the drawer, as on the drawer itself
		monthlyInDrawer.focus();
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(drawerRoot()).toHaveAttribute("aria-hidden"));
		await waitFor(() =>
			expect(document.activeElement).toBe(burgerIn(canvasElement)),
		);
	},
};

// by role and name, as a screen reader finds it
const closeMenuButton = () =>
	within(drawerPaper()).getByRole("button", { name: "Close menu" });

// in the accessibility tree, but no more than a clipped 1px box on screen
const expectVisuallyHidden = async (el: HTMLElement) => {
	await waitFor(() =>
		expect(el.getBoundingClientRect().width).toBeLessThanOrEqual(1),
	);
	await expect(el.getBoundingClientRect().height).toBeLessThanOrEqual(1);
};

// shown at the top of the drawer, over its content: a full-size target with a
// focus ring that a pointer at its center would hit
const expectShownAtTop = async (el: HTMLElement) => {
	await expectFocusRing(el);
	const box = el.getBoundingClientRect();
	const paper = drawerPaper().getBoundingClientRect();
	await expect(box.width).toBeGreaterThanOrEqual(44);
	await expect(box.height).toBeGreaterThanOrEqual(44);
	await expect(box.left).toBeGreaterThanOrEqual(paper.left);
	await expect(box.right).toBeLessThanOrEqual(paper.right);
	await expect(box.top).toBeGreaterThanOrEqual(paper.top);
	await expect(box.bottom).toBeLessThanOrEqual(paper.top + 56);
	await expect(
		el.contains(
			document.elementFromPoint(
				box.left + box.width / 2,
				box.top + box.height / 2,
			),
		),
	).toBe(true);
};

/**
 * Opens the drawer with a pointer click and checks the close button: there for
 * screen readers, not on screen; Tab shows it without moving the entries, the
 * next Tab hides it again; on it again, Enter closes the drawer.
 * @param canvasElement The story's canvas
 * @param firstStop The element that has to start at the top of the drawer and
 * stay there (the menu)
 * @param secondStop The drawer's Tab stop after the close button
 */
const checkCloseMenuButton = async (
	canvasElement: HTMLElement,
	firstStop: () => HTMLElement,
	secondStop: () => HTMLElement,
) => {
	await openDrawer(canvasElement);
	const close = closeMenuButton();
	await expect(document.activeElement).not.toBe(close);
	await expectVisuallyHidden(close);
	const paperTop = drawerPaper().getBoundingClientRect().top;
	await expect(firstStop().getBoundingClientRect().top).toBe(paperTop);

	await userEvent.tab();
	await expect(document.activeElement).toBe(close);
	await expectShownAtTop(close);
	await expect(firstStop().getBoundingClientRect().top).toBe(paperTop);

	await userEvent.tab();
	await expect(document.activeElement).toBe(secondStop());
	await expectVisuallyHidden(close);

	await userEvent.tab({ shift: true });
	await expect(document.activeElement).toBe(close);
	await expectShownAtTop(close);
	await userEvent.keyboard("{Enter}");
	await waitFor(() => expect(drawerRoot()).toHaveAttribute("aria-hidden"));
	await waitFor(() =>
		expect(document.activeElement).toBe(burgerIn(canvasElement)),
	);
};

export const Issue3479Item11CloseButtonShownOnKeyboardFocus: LayoutStory = {
	globals: MOBILE,
	args: { drawerWidth: 320 },
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3479-ITEM-11: the drawer has a close button for screen readers and keyboard users. Opened with a pointer, the drawer looks as before: the button is visually hidden and the entries start at the top. It is the first stop of Tab in the drawer and shown, at the top of the drawer over the entries, only while it has keyboard focus. It closes the drawer and focus returns to the burger, also for touch screen-reader users, whose dismiss gestures do not send Escape.",
			},
		},
	},
	render: (args) => (
		<div style={fullHeight}>
			<PortalLayout
				{...args}
				variant="no-top-left"
				headerContent={pageTitle()}
				menuContent={menu()}
				content={<div style={{ padding: 16 }}>Content</div>}
			/>
		</div>
	),
	play: async ({ canvasElement }) => {
		await checkCloseMenuButton(
			canvasElement,
			() => menuRootIn(drawerPaper()),
			() => within(drawerPaper()).getByRole("button", { name: "Dashboard" }),
		);
	},
};

export const Issue3479Item5TopLeftInMobileHeader: LayoutStory = {
	globals: MOBILE,
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3479-ITEM-5: in mobile view, variant `basic` shows `topLeft` in the header, between the burger and `headerContent`, so the app's name or logo stays visible while the drawer is closed, and also without a menu. It takes the AppBar's text color, as `headerContent` does. The drawer starts with the menu, as in variant `no-top-left`; its close button, shown while it has keyboard focus, sits over the first entry.",
			},
		},
	},
	render: (args) => (
		<div style={fullHeight}>
			<PortalLayout
				{...args}
				variant="basic"
				topLeft={
					<div style={{ padding: 8, fontWeight: "bold", fontSize: 20 }}>
						MyApp
					</div>
				}
				headerContent={pageTitle()}
				menuContent={menu()}
				content={<div style={{ padding: 16 }}>Content</div>}
			/>
		</div>
	),
	play: async ({ canvasElement }) => {
		const banner = within(canvasElement).getByRole("banner");
		const appName = within(banner).getByText("MyApp");
		const name = appName.getBoundingClientRect();
		const burger = burgerIn(canvasElement).getBoundingClientRect();
		const title = within(banner)
			.getByText("Page Title")
			.getBoundingClientRect();
		const bar = banner.getBoundingClientRect();
		// on the AppBar while the drawer is closed, after the burger and 16px
		// before the page title, centered against the toolbar as the burger is
		await expect(appName).toBeVisible();
		await expect(name.left).toBeGreaterThanOrEqual(burger.right);
		await expect(title.left - name.right).toBeGreaterThanOrEqual(16);
		await expect(name.top).toBeGreaterThanOrEqual(bar.top);
		await expect(name.bottom).toBeLessThanOrEqual(bar.bottom);
		await expect(
			Math.abs(name.top + name.bottom - (burger.top + burger.bottom)) / 2,
		).toBeLessThanOrEqual(1);
		// in the AppBar's text color
		await expect(
			contrast(
				getComputedStyle(appName).color,
				getComputedStyle(banner).backgroundColor,
			),
		).toBeGreaterThanOrEqual(4.5);
		// burger, name and title fit a 320px phone without scrolling sideways
		await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
			window.innerWidth,
		);
		// the drawer starts with the menu; the close button works as without
		// topLeft
		await checkCloseMenuButton(
			canvasElement,
			() => menuRootIn(drawerPaper()),
			() => within(drawerPaper()).getByRole("button", { name: "Dashboard" }),
		);
		await expect(
			within(drawerPaper()).queryByText("MyApp"),
		).not.toBeInTheDocument();
	},
};

export const Issue3479Item16BurgerContrast: LayoutStory = {
	args: { collapseMenu: true },
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3479-ITEM-16: the burger icon takes the AppBar's text color, as in MUI's AppBar examples (4.6:1 here), not IconButton's default action color (54% black, 2.65:1 on `primary.main`), so it reaches the 3:1 non-text contrast minimum.",
			},
		},
	},
	render: (args) => (
		<div style={fullHeight}>
			<PortalLayout
				{...args}
				variant="no-top-left"
				headerContent={pageTitle()}
				menuContent={menu()}
				content={<div style={{ padding: 24 }}>Content</div>}
			/>
		</div>
	),
	play: async ({ canvas }) => {
		const burger = canvas.getByRole("button", { name: "Toggle menu" });
		const icon = burger.querySelector("svg")!;
		const appBar = burger.closest("header")!;
		const ratio = contrast(
			getComputedStyle(icon).color,
			getComputedStyle(appBar).backgroundColor,
		);
		await expect(ratio).toBeGreaterThanOrEqual(3);
	},
};

/** PortalLayout in mobile view, in its own theme */
const LayoutInTheme = ({ theme }: { theme: Theme }) => (
	<ThemeProvider theme={theme}>
		<div style={fullHeight}>
			<PortalLayout
				variant="no-top-left"
				collapseMenu
				headerContent={pageTitle()}
				menuContent={menu()}
				content={<div style={{ padding: 24 }}>Content</div>}
			/>
		</div>
	</ThemeProvider>
);

const expectBurgerInAppBarTextColor = async (canvasElement: HTMLElement) => {
	const burger = within(canvasElement).getByRole("button", {
		name: "Toggle menu",
	});
	const iconColor = getComputedStyle(burger.querySelector("svg")!).color;
	const appBar = getComputedStyle(burger.closest("header")!);
	await expect(iconColor).toBe(appBar.color);
	await expect(
		contrast(iconColor, appBar.backgroundColor),
	).toBeGreaterThanOrEqual(3);
};

const iconButtonPrimaryTheme = createTheme({
	palette: { primary: { main: "#425159" } },
	components: { MuiIconButton: { defaultProps: { color: "primary" } } },
});

export const Issue3479Item16BurgerIgnoresThemeIconButtonColor: Story = {
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3479-ITEM-16: the theme's IconButtons default to `color: \"primary\"`. The burger keeps the AppBar's text color; in the primary color it would vanish in the AppBar (1:1).",
			},
		},
	},
	render: () => <LayoutInTheme theme={iconButtonPrimaryTheme} />,
	play: async ({ canvasElement }) => {
		await expectBurgerInAppBarTextColor(canvasElement);
	},
};

const coloredDarkAppBarTheme = createTheme({
	palette: { mode: "dark" },
	components: { MuiAppBar: { defaultProps: { enableColorOnDark: true } } },
});

export const Issue3479Item16BurgerOnColoredDarkAppBar: Story = {
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3479-ITEM-16: MUI's dark palette with an AppBar in `primary.main` (`enableColorOnDark`). The burger has the AppBar's dark text color; the palette's white action color would have 1.75:1 on the light blue.",
			},
		},
	},
	render: () => <LayoutInTheme theme={coloredDarkAppBarTheme} />,
	play: async ({ canvasElement }) => {
		await expectBurgerInAppBarTextColor(canvasElement);
	},
};

export const Issue3479Item14BurgerControlsDrawer: LayoutStory = {
	globals: MOBILE,
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3479-ITEM-14: the burger names the drawer it opens (`aria-controls`) and says whether it is open (`aria-expanded`). The drawer stays mounted while closed, so the reference always resolves, to the drawer that holds the close button and the menu.",
			},
		},
	},
	render: (args) => (
		<div style={fullHeight}>
			<PortalLayout
				{...args}
				variant="no-top-left"
				headerContent={pageTitle()}
				menuContent={menu()}
				content={<div style={{ padding: 16 }}>Content</div>}
			/>
		</div>
	),
	play: async ({ canvasElement }) => {
		const burger = burgerIn(canvasElement);
		const id = burger.getAttribute("aria-controls");
		await expect(id).toMatch(/\S/);
		await expect(document.getElementById(id!)).toBe(drawerPaper());

		await openDrawer(canvasElement);
		await expect(burger).toHaveAttribute("aria-expanded", "true");
		await expect(burger).toHaveAttribute("aria-controls", id);
		const drawer = document.getElementById(id!)!;
		await expect(drawer).toBe(drawerPaper());
		await expect(drawer).toHaveAttribute("role", "dialog");
		await expect(
			within(drawer).getByRole("button", { name: "Close menu" }),
		).toBeInTheDocument();
		await expect(
			within(drawer).getByRole("button", { name: "Dashboard" }),
		).toBeVisible();

		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(drawerRoot()).toHaveAttribute("aria-hidden"));
		await expect(burger).toHaveAttribute("aria-expanded", "false");
		await expect(document.getElementById(id!)).toBe(drawerPaper());
	},
};

// Axe in error mode, minus the "list" rule the desktop menu breaks until its item
// is fixed (drop it with the fix): with MUI List as the wrapper the entries are
// `ul > div[role=button]` (ISSUE-3479-ITEM-19).
const A11Y_MENU_LIST_EXCEPTION = {
	test: "error",
	config: { rules: [{ id: "list", enabled: false }] },
} as const;

// a link in the AppBar's text color
const skipLinkStyle = { color: "inherit", marginInlineEnd: 16 };

/** PortalLayout with a skip link in its header, to its main landmark */
const PortalWithSkipLink = () => {
	const [history] = useState(() =>
		createMemoryHistory({ initialEntries: ["/"] }),
	);
	return (
		<HistoryRouter history={history}>
			<div style={fullHeight}>
				<PortalLayout
					variant="no-top-left"
					headerContent={
						<>
							<Link to="#main-pane" style={skipLinkStyle}>
								Skip to content
							</Link>
							{pageTitle("App")}
						</>
					}
					menuContent={menu()}
					menuId="menu-nav"
					mainId="main-pane"
					content={
						<Box sx={{ p: 3 }}>
							<Typography variant="h4" component="h1">
								Page
							</Typography>
							<Button>First action</Button>
						</Box>
					}
				/>
			</div>
		</HistoryRouter>
	);
};

export const Issue3479Item12LandmarksAndFocusableMain: Story = {
	parameters: {
		a11y: A11Y_MENU_LIST_EXCEPTION,
		docs: {
			description: {
				story:
					'ISSUE-3479-ITEM-12: the content is in the page\'s main landmark (`<main>`, with `mainId`), the menu in its navigation landmark (`<nav>` "Main menu", with `menuId`). The main landmark takes focus without being a stop of Tab: a skip link (here `<Link to="#main-pane">` in the header) moves the focus to it, it shows a focus ring inside its edge, and Tab goes on into the content.',
			},
		},
	},
	render: () => <PortalWithSkipLink />,
	play: async ({ canvas }) => {
		const main = canvas.getByRole("main");
		await expect(main).toHaveAttribute("id", "main-pane");
		await expect(main).toContainElement(
			canvas.getByRole("heading", { name: "Page" }),
		);
		const nav = canvas.getByRole("navigation", { name: "Main menu" });
		await expect(nav).toHaveAttribute("id", "menu-nav");
		await expect(
			within(nav).getByRole("button", { name: "Dashboard" }),
		).toBeVisible();

		canvas.getByRole("link", { name: "Skip to content" }).focus();
		await userEvent.keyboard("{Enter}");
		await waitFor(() => expect(document.activeElement).toBe(main));
		const style = getComputedStyle(main);
		await expect(style.outlineStyle).toBe("solid");
		const width = parseFloat(style.outlineWidth);
		await expect(width).toBeGreaterThanOrEqual(2);
		await expect(parseFloat(style.outlineOffset)).toBeLessThanOrEqual(-width);
		await expect(
			contrast(style.outlineColor, backgroundBehind(main)),
		).toBeGreaterThanOrEqual(3);

		await userEvent.tab();
		await expect(document.activeElement).toBe(
			canvas.getByRole("button", { name: "First action" }),
		);
		// the main landmark is no stop of Tab: back to the menu
		await userEvent.tab({ shift: true });
		await expect(nav).toContainElement(document.activeElement as HTMLElement);
	},
};

/** A page longer than the pane, with a link to another page at its end */
const LongPage = (props: { name: string; to: string; link: string }) => (
	<Box sx={{ p: 3 }}>
		<Typography variant="h4" component="h1">
			{props.name}
		</Typography>
		{Array.from({ length: 30 }, (_, index) => (
			<Typography key={index} sx={{ py: 2 }}>
				{props.name}, paragraph {index + 1}
			</Typography>
		))}
		<Link to={props.to}>{props.link}</Link>
	</Box>
);

/** PortalLayout with two long pages routed in its main pane */
const RoutedPortal = () => {
	const [history] = useState(() =>
		createMemoryHistory({ initialEntries: ["/a"] }),
	);
	return (
		<HistoryRouter history={history}>
			<div style={fullHeight}>
				<PortalLayout
					variant="no-top-left"
					headerContent={pageTitle("App")}
					menuContent={<Typography sx={{ p: 2 }}>Menu</Typography>}
					mainId="main-pane"
					content={
						<Routes>
							{[
								<Route
									key="a"
									path="/a"
									element={<LongPage name="Page A" to="/b" link="Next page" />}
								/>,
								<Route
									key="b"
									path="/b"
									element={<LongPage name="Page B" to="/a" link="Back to A" />}
								/>,
							]}
						</Routes>
					}
				/>
			</div>
		</HistoryRouter>
	);
};

export const Issue3475Item20NavigationScrollsMainPaneToTop: Story = {
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3475-ITEM-20: the pages scroll in the layout's main pane, not in the window. Scroll to the end of page A and follow its link: page B opens at its top, not at the offset page A was scrolled to.",
			},
		},
	},
	render: () => <RoutedPortal />,
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const pane = document.getElementById("main-pane")!;
		const link = canvas.getByRole("link", { name: "Next page" });
		link.scrollIntoView({ block: "center" });
		await waitFor(() => expect(pane.scrollTop).toBeGreaterThan(0));
		await userEvent.click(link);
		const heading = await canvas.findByRole("heading", { name: "Page B" });
		await expect(pane.scrollTop).toBe(0);
		const box = heading.getBoundingClientRect();
		const paneBox = pane.getBoundingClientRect();
		await expect(
			box.top >= paneBox.top && box.bottom <= paneBox.bottom,
			`heading at ${Math.round(box.top)}..${Math.round(box.bottom)} in a pane at ${Math.round(paneBox.top)}..${Math.round(paneBox.bottom)}`,
		).toBe(true);
	},
};

export const Issue3479Item4PhoneWithoutHeaderContent: LayoutStory = {
	globals: MOBILE,
	parameters: {
		a11y: A11Y_OPEN_DRAWER_EXCEPTION,
		docs: {
			description: {
				story:
					"ISSUE-3479-ITEM-4: an app without a title bar (`headerContent={null}`) on a phone. The header holds only the burger, which opens the menu.",
			},
		},
	},
	render: (args) => (
		<div style={fullHeight}>
			<PortalLayout
				{...args}
				variant="no-top-left"
				headerContent={null}
				menuContent={menu()}
				content={<div style={{ padding: 16 }}>Content</div>}
			/>
		</div>
	),
	play: async ({ canvasElement }) => {
		const banner = within(canvasElement).getByRole("banner");
		await expect(within(banner).getAllByRole("button")).toEqual([
			burgerIn(canvasElement),
		]);
		const box = burgerIn(canvasElement).getBoundingClientRect();
		await expect(box.top).toBeGreaterThanOrEqual(0);
		await expect(box.bottom).toBeLessThanOrEqual(
			banner.getBoundingClientRect().bottom,
		);
		await openDrawer(canvasElement);
		await expect(
			within(drawerPaper()).getByRole("button", { name: "Dashboard" }),
		).toBeVisible();
	},
};

// ISSUE-3479-ITEM-30: the collapsed state of CollapsibleMenu, set and kept by the app
type CollapsedStateArgs = Pick<
	CollapsibleMenuProps,
	"defaultCollapsed" | "onCollapsedChange"
>;

export const Issue3479Item30StartsCollapsed: StoryObj<CollapsedStateArgs> = {
	args: { defaultCollapsed: true, onCollapsedChange: fn() },
	parameters: {
		a11y: A11Y_LIST_EXCEPTION,
		docs: {
			description: {
				story:
					'ISSUE-3479-ITEM-30: a CollapsibleMenu that starts collapsed (`defaultCollapsed`), e.g. with the choice the user made on an earlier visit. "Expand menu" shows the menu and reports the new state through `onCollapsedChange`, where the app can store it.',
			},
		},
	},
	render: (args) => (
		<div style={fullHeight}>
			<PortalLayout
				variant="no-top-left"
				headerContent={pageTitle()}
				menuContent={
					<CollapsibleMenu width={240} {...args}>
						{menu()}
					</CollapsibleMenu>
				}
				content={<div style={{ padding: 24 }}>Content</div>}
			/>
		</div>
	),
	play: async ({ args, canvasElement }) => {
		const canvas = within(canvasElement);
		await expect(
			canvas.queryByRole("button", { name: "Dashboard" }),
		).toBeNull();
		await userEvent.click(canvas.getByRole("button", { name: "Expand menu" }));
		await expect(
			canvas.getByRole("button", { name: "Dashboard" }),
		).toBeVisible();
		await expect(args.onCollapsedChange).toHaveBeenCalledTimes(1);
		await expect(args.onCollapsedChange).toHaveBeenLastCalledWith(
			expect.anything(),
			false,
		);
	},
};

/**
 * An app that holds the menu's collapsed state: a toggle button in the header
 * hides the menu, and picking a page collapses it
 */
const MenuCollapsedByTheApp = ({ onCollapsedChange }: CollapsedStateArgs) => {
	const [collapsed, setCollapsed] = useState(false);
	const handleCollapsedChange = useCallback(
		(event: React.MouseEvent<HTMLButtonElement>, next: boolean) => {
			setCollapsed(next);
			onCollapsedChange?.(event, next);
		},
		[onCollapsedChange],
	);
	const toggle = useCallback(() => setCollapsed((prev) => !prev), []);
	const definition = useMemo(
		() =>
			menuDefinition.map((entry) =>
				entry.children
					? entry
					: { ...entry, onClick: () => setCollapsed(true) },
			),
		[],
	);
	return (
		<div style={fullHeight}>
			<PortalLayout
				variant="no-top-left"
				headerContent={
					<>
						{pageTitle()}
						<Button color="inherit" aria-pressed={collapsed} onClick={toggle}>
							Hide menu
						</Button>
					</>
				}
				menuContent={
					<CollapsibleMenu
						width={240}
						collapsed={collapsed}
						onCollapsedChange={handleCollapsedChange}
					>
						{menu(definition)}
					</CollapsibleMenu>
				}
				content={<div style={{ padding: 24 }}>Content</div>}
			/>
		</div>
	);
};

export const Issue3479Item30CollapsedSetByTheApp: StoryObj<CollapsedStateArgs> =
	{
		args: { onCollapsedChange: fn() },
		parameters: {
			a11y: A11Y_LIST_EXCEPTION,
			docs: {
				description: {
					story:
						'ISSUE-3479-ITEM-30: an app holds the collapsed state (`collapsed`): "Hide menu" in the header toggles the menu, the menu\'s own button asks through `onCollapsedChange`, and picking a page collapses the menu. The focus then moves from the hidden entry to "Expand menu".',
				},
			},
		},
		render: (args) => <MenuCollapsedByTheApp {...args} />,
		play: async ({ args, canvasElement }) => {
			const canvas = within(canvasElement);
			const hideMenu = canvas.getByRole("button", { name: "Hide menu" });
			await userEvent.click(hideMenu);
			await expect(hideMenu).toHaveAttribute("aria-pressed", "true");
			await expect(
				canvas.queryByRole("button", { name: "Dashboard" }),
			).toBeNull();
			await expect(args.onCollapsedChange).not.toHaveBeenCalled();

			await userEvent.click(
				canvas.getByRole("button", { name: "Expand menu" }),
			);
			await expect(args.onCollapsedChange).toHaveBeenLastCalledWith(
				expect.anything(),
				false,
			);
			await expect(hideMenu).toHaveAttribute("aria-pressed", "false");

			await userEvent.click(canvas.getByRole("button", { name: "Users" }));
			await expect(canvas.queryByRole("button", { name: "Users" })).toBeNull();
			await expect(document.activeElement).toBe(
				canvas.getByRole("button", { name: "Expand menu" }),
			);
		},
	};

// ISSUE-3479-ITEM-38: a theme of CSS variables with both color schemes; an element
// with the class `scheme-dark` gives its subtree the dark scheme's variables
const cssVarsTheme = createTheme({
	cssVariables: { colorSchemeSelector: ".scheme-%s" },
	colorSchemes: { light: true, dark: true },
});

// keep the provider's color scheme off the page and out of the storage; MUI types
// colorSchemeNode only for apps that declare their CSS variables in its types
const SCHEME_IN_STORY_ONLY = { colorSchemeNode: null, storageManager: null };

const darkPaletteTheme = createTheme({ palette: { mode: "dark" } });

const COLOR_SCHEME_ENTRIES = [
	"Material",
	"Material active",
	"Jumbo light",
	"Jumbo light active",
	"Jumbo dark",
	"Jumbo dark active",
];

/** an inactive and an active entry of each renderer, named `${prefix} ${entry}` */
const ColorSchemeEntries = ({
	prefix,
	className,
}: {
	prefix: string;
	className?: string;
}) => (
	<Paper sx={lightSurface} className={className}>
		<List component="nav" aria-label={prefix}>
			<MaterialMenuItem
				title={`${prefix} Material`}
				icon={DashboardIcon}
				expandable={false}
				active={false}
				onClick={noop}
				onAuxClick={noop}
				depth={0}
			/>
			<MaterialMenuItem
				title={`${prefix} Material active`}
				icon={SettingsIcon}
				expandable={false}
				active={true}
				onClick={noop}
				onAuxClick={noop}
				depth={0}
			/>
			<JumboReactLightMenuItem
				title={`${prefix} Jumbo light`}
				expandable={false}
				active={false}
				onClick={noop}
				onAuxClick={noop}
				depth={0}
			/>
			<JumboReactLightMenuItem
				title={`${prefix} Jumbo light active`}
				expandable={false}
				active={true}
				onClick={noop}
				onAuxClick={noop}
				depth={0}
			/>
			<Paper sx={darkSurface}>
				<JumboReactDarkMenuItem
					title={`${prefix} Jumbo dark`}
					expandable={false}
					active={false}
					onClick={noop}
					onAuxClick={noop}
					depth={0}
				/>
				<JumboReactDarkMenuItem
					title={`${prefix} Jumbo dark active`}
					expandable={false}
					active={true}
					onClick={noop}
					onAuxClick={noop}
					depth={0}
				/>
			</Paper>
		</List>
	</Paper>
);

export const Issue3479Item38ColorsFollowTheColorScheme: Story = {
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3479-ITEM-38: with a theme of CSS variables, the menu entries take their colors from the variables, so in the dark color scheme (right) they look as with MUI's dark palette (left), not as in the light scheme: the active entry's bar, pill and dot, the hover look and the keyboard focus ring.",
			},
		},
	},
	render: () => (
		<>
			<Button>Start</Button>
			<div style={{ display: "flex" }}>
				<ThemeProvider theme={darkPaletteTheme}>
					<ColorSchemeEntries prefix="Dark palette" />
				</ThemeProvider>
				<ThemeProvider theme={cssVarsTheme} {...SCHEME_IN_STORY_ONLY}>
					<ColorSchemeEntries prefix="Dark scheme" className="scheme-dark" />
				</ThemeProvider>
			</div>
		</>
	),
	play: async ({ canvas }) => {
		// the dot: the entry's only element besides its icon and its title
		const dotOf = (entry: HTMLElement) =>
			entry.querySelector<HTMLElement>(
				":scope > div:not(.MuiListItemIcon-root):not(.MuiListItemText-root)",
			);
		// the colors of each entry, the keyboard focus ring's added while tabbing
		const looks = {
			"Dark palette": {} as Record<string, string>,
			"Dark scheme": {} as Record<string, string>,
		};
		for (const [prefix, look] of Object.entries(looks))
			for (const name of COLOR_SCHEME_ENTRIES) {
				const entry = canvas.getByRole("button", { name: `${prefix} ${name}` });
				const { color, backgroundColor } = getComputedStyle(entry);
				const dot = dotOf(entry);
				Object.assign(look, {
					[`${name}: color`]: color,
					[`${name}: background`]: backgroundColor,
					[`${name}: bar`]: getComputedStyle(entry, "::before").borderLeftColor,
					[`${name}: dot`]: dot
						? getComputedStyle(dot).backgroundColor
						: "none",
				});
				// last: the entry's colors transition back from the hover look
				const hovered = hoveredStyle(entry);
				look[`${name}: hovered color`] = hovered.color;
				look[`${name}: hovered background`] = hovered.backgroundColor;
			}
		canvas.getByRole("button", { name: "Start" }).focus();
		for (const [prefix, look] of Object.entries(looks))
			for (const name of COLOR_SCHEME_ENTRIES) {
				await userEvent.tab();
				const entry = canvas.getByRole("button", { name: `${prefix} ${name}` });
				await expect(document.activeElement).toBe(entry);
				await waitFor(() => expect(entry).toHaveClass("Mui-focusVisible"));
				look[`${name}: focus ring`] = getComputedStyle(entry).outlineColor;
			}

		// the reference is the dark palette: its primary, not the light one
		const darkPrimary = "rgb(144, 202, 249)";
		const palette = looks["Dark palette"];
		await expect(palette["Material active: bar"]).toBe(darkPrimary);
		await expect(palette["Jumbo light active: background"]).toBe(darkPrimary);
		await expect(palette["Jumbo light: focus ring"]).toBe(darkPrimary);
		await expect(looks["Dark scheme"]).toEqual(palette);
	},
};

// a theme with its own text color on primary: a light teal instead of the
// white MUI computes for the dark teal
const ownContrastTextTheme = createTheme({
	palette: { primary: { main: "#00695c", contrastText: "#e0f2f1" } },
});

export const Issue3479Item38JumboPillUsesThemeContrastText: Story = {
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3479-ITEM-38: the active Jumbo entry's text, dot and focus ring are the theme's `palette.primary.contrastText`, as on MUI's contained buttons, here a light teal the theme sets instead of the white MUI computes for the dark teal `primary.main`.",
			},
		},
	},
	render: () => (
		<ThemeProvider theme={ownContrastTextTheme}>
			<Paper sx={lightSurface}>
				<Button>Start</Button>
				<NavWrapper>
					<JumboReactLightMenuItem
						title="Jumbo light active"
						expandable={false}
						active={true}
						onClick={noop}
						onAuxClick={noop}
						depth={0}
					/>
					<Paper sx={darkSurface}>
						<JumboReactDarkMenuItem
							title="Jumbo dark active"
							expandable={false}
							active={true}
							onClick={noop}
							onAuxClick={noop}
							depth={0}
						/>
					</Paper>
				</NavWrapper>
			</Paper>
		</ThemeProvider>
	),
	play: async ({ canvas }) => {
		const contrastText = "rgb(224, 242, 241)";
		canvas.getByRole("button", { name: "Start" }).focus();
		for (const name of ["Jumbo light active", "Jumbo dark active"]) {
			const entry = canvas.getByRole("button", { name });
			const dot = entry.querySelector<HTMLElement>(
				":scope > div:not(.MuiListItemIcon-root):not(.MuiListItemText-root)",
			);
			await expect(getComputedStyle(entry).backgroundColor).toBe(
				"rgb(0, 105, 92)",
			);
			await expect(getComputedStyle(entry).color).toBe(contrastText);
			await expect(getComputedStyle(dot!).backgroundColor).toBe(contrastText);
			await userEvent.tab();
			await expect(document.activeElement).toBe(entry);
			await waitFor(() => expect(entry).toHaveClass("Mui-focusVisible"));
			await expect(getComputedStyle(entry).outlineColor).toBe(contrastText);
		}
	},
};

const schemeMenuSurface = { display: "flex", height: 240 };

// the entries of a menu whose <nav> is around the CollapsibleMenu
const DivWrapper = ({ children }: { children: React.ReactNode }) => (
	<List component="div">{children}</List>
);

/** a desktop CollapsibleMenu in a <nav> named `name`, on a paper */
const SchemeMenu = ({
	name,
	className,
}: {
	name: string;
	className?: string;
}) => (
	<Paper
		component="nav"
		aria-label={name}
		className={className}
		sx={schemeMenuSurface}
	>
		<MockPortalLayoutProvider mobile={false}>
			<CollapsibleMenu width={240}>
				<MenuBase
					definition={menuDefinition}
					wrapper={DivWrapper}
					menuItem={MaterialMenuItem}
				/>
			</CollapsibleMenu>
		</MockPortalLayoutProvider>
	</Paper>
);

export const Issue3479Item43CollapseButtonRingFollowsTheColorScheme: Story = {
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3479-ITEM-43: with a theme of CSS variables, the keyboard focus ring of CollapsibleMenu's collapse button follows the active color scheme, as the menu entries' rings do: in the dark scheme (right) it has the dark primary, as with MUI's dark palette (left), not the light scheme's blue.",
			},
		},
	},
	render: () => (
		<div style={{ display: "flex", gap: 16, padding: 16 }}>
			<ThemeProvider theme={darkPaletteTheme}>
				<SchemeMenu name="Dark palette" />
			</ThemeProvider>
			<ThemeProvider theme={cssVarsTheme} {...SCHEME_IN_STORY_ONLY}>
				<SchemeMenu name="Dark scheme" className="scheme-dark" />
			</ThemeProvider>
		</div>
	),
	play: async ({ canvas }) => {
		const rings: Record<string, string> = {};
		for (const name of ["Dark palette", "Dark scheme"]) {
			const area = within(canvas.getByRole("navigation", { name }));
			// the button follows the menu: tab to it from the last entry
			area.getByRole("button", { name: "Settings" }).focus();
			await userEvent.tab();
			const collapse = area.getByRole("button", { name: "Collapse menu" });
			await expect(document.activeElement).toBe(collapse);
			await waitFor(() => expect(collapse).toHaveClass("Mui-focusVisible"));
			rings[name] = getComputedStyle(collapse).outlineColor;
		}
		// the dark palette's primary, not the light one's rgb(25, 118, 210)
		const darkPrimary = "rgb(144, 202, 249)";
		await expect(rings).toEqual({
			"Dark palette": darkPrimary,
			"Dark scheme": darkPrimary,
		});
	},
};

type RendererArgs = {
	onClick: React.MouseEventHandler;
	onAuxClick: React.MouseEventHandler;
};

const rendererEntries = (Renderer: MenuItemComponent, args: RendererArgs) => (
	<>
		<Renderer
			title="Dashboard"
			icon={DashboardIcon}
			expandable={false}
			active={true}
			onClick={args.onClick}
			onAuxClick={args.onAuxClick}
			depth={0}
		/>
		<Renderer
			title="Settings"
			icon={SettingsIcon}
			expandable={false}
			active={false}
			onClick={args.onClick}
			onAuxClick={args.onAuxClick}
			depth={0}
		/>
		<Renderer
			title="Reports"
			icon={BarChartIcon}
			expandable={true}
			expanded={false}
			onClick={args.onClick}
			onAuxClick={args.onAuxClick}
			depth={0}
		/>
	</>
);

export const Issue3479Item20JumboDarkOnDefaultPaper: StoryObj<RendererArgs> = {
	args: { onClick: fn(), onAuxClick: fn() },
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3479-ITEM-20: `JumboReactDarkMenuItem` takes its colors from the theme's palette, so on the default (white) Paper of a light palette its inactive entries are `text.secondary` (5.7:1; a fixed `#a1a1a1` before, 2.58:1), and its icons, hovered entries and hovered groups stay readable too.",
			},
		},
	},
	render: (args) => (
		<Paper sx={lightSurface}>
			<NavWrapper>{rendererEntries(JumboReactDarkMenuItem, args)}</NavWrapper>
		</Paper>
	),
	play: async ({ canvas, canvasElement }) => {
		await expect(
			canvas.getByRole("button", { name: "Settings" }),
		).toBeVisible();
		await expectJumboIconsAndHoverReadable(canvasElement);
	},
};

// a dark menu: JumboReactDarkMenuItem takes its colors from the palette, so the
// entries on the dark paper get a dark one
const DarkMenu = ({
	theme = darkPaletteTheme,
	children,
}: {
	theme?: Theme;
	children: React.ReactNode;
}) => (
	<ThemeProvider theme={theme}>
		<Paper sx={darkSurface}>{children}</Paper>
	</ThemeProvider>
);

const iconOf = (entry: HTMLElement) => {
	const icon = entry.querySelector<HTMLElement>(".MuiListItemIcon-root");
	if (!icon) throw new Error("entry without icon column");
	return icon;
};

// a translucent color laid over an opaque one, as one opaque color
const layered = (top: string, under: string) => {
	const t = parseColor(top);
	const u = parseColor(under);
	const mix = (a: number, b: number) => a * t.a + b * (1 - t.a);
	return `rgb(${mix(t.r, u.r)}, ${mix(t.g, u.g)}, ${mix(t.b, u.b)})`;
};

// the icons of rendererEntries stand out from what they are drawn on (3:1), and
// the inactive entries stay readable under the pointer (4.5:1)
const expectJumboIconsAndHoverReadable = async (canvasElement: HTMLElement) => {
	const canvas = within(canvasElement);
	for (const name of ["Dashboard", "Settings", "Reports"]) {
		const entry = canvas.getByRole("button", { name });
		await expect(
			contrast(getComputedStyle(iconOf(entry)).color, backgroundBehind(entry)),
		).toBeGreaterThanOrEqual(3);
	}
	for (const name of ["Settings", "Reports"]) {
		const entry = canvas.getByRole("button", { name });
		const hovered = hoveredStyle(entry);
		const under = backgroundBehind(entry.parentElement!);
		await expect(
			contrast(hovered.color, layered(hovered.backgroundColor, under)),
		).toBeGreaterThanOrEqual(4.5);
	}
};

export const Issue3479Item20JumboLightIconFollowsText: StoryObj<RendererArgs> =
	{
		args: { onClick: fn(), onAuxClick: fn() },
		parameters: {
			a11y: { test: "error" },
			docs: {
				description: {
					story:
						"ISSUE-3479-ITEM-20: the icon of a `JumboReactLightMenuItem` entry has the color of its title, as in `JumboReactDarkMenuItem`: the contrast text on the active entry's primary pill, primary under the pointer.",
				},
			},
		},
		render: (args) => (
			<Paper sx={lightSurface}>
				<NavWrapper>
					{rendererEntries(JumboReactLightMenuItem, args)}
				</NavWrapper>
			</Paper>
		),
		play: async ({ canvas, canvasElement }) => {
			const names = ["Dashboard", "Settings", "Reports"];
			for (const name of names) {
				const entry = canvas.getByRole("button", { name });
				await expect(getComputedStyle(iconOf(entry)).color).toBe(
					getComputedStyle(entry).color,
				);
			}
			await expectJumboIconsAndHoverReadable(canvasElement);
			for (const name of names) {
				const entry = canvas.getByRole("button", { name });
				await expect(hoveredStyle(iconOf(entry)).color).toBe(
					hoveredStyle(entry).color,
				);
			}
		},
	};
