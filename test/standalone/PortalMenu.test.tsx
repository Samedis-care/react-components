import "@testing-library/jest-dom/vitest";
import React from "react";
import { describe, it, expect, afterEach, onTestFinished, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { ThemeProvider, createTheme, List, Theme } from "@mui/material";
import { Dashboard as DashboardIcon } from "@mui/icons-material";
import MenuBase, {
	IMenuItemDefinition,
	MenuItemProps,
} from "../../src/standalone/Portal/Menu";
import MaterialMenuItem from "../../src/standalone/Portal/MenuItem/Material";
import JumboReactLightMenuItem from "../../src/standalone/Portal/MenuItem/JumboReact/Light";
import JumboReactDarkMenuItem from "../../src/standalone/Portal/MenuItem/JumboReact/Dark";

afterEach(cleanup);

const theme = createTheme();
const renderUi = (ui: React.ReactElement, t: Theme = theme) =>
	render(<ThemeProvider theme={t}>{ui}</ThemeProvider>);

const Wrap = ({ children }: { children: React.ReactNode }) => (
	<List>{children}</List>
);

/**
 * Dashboard (leaf, icon), Reports (group: Monthly, Annual (group: Q1), Secret
 * hidden), Users (leaf with onAuxClick), Hidden (hidden group with a visible child)
 */
const defs = (
	over: Partial<Record<string, Partial<IMenuItemDefinition>>> = {},
): IMenuItemDefinition[] => [
	{
		title: "Dashboard",
		icon: DashboardIcon,
		onClick: vi.fn(),
		shouldRender: true,
		...over.Dashboard,
	},
	{
		title: "Reports",
		onClick: vi.fn(),
		shouldRender: true,
		...over.Reports,
		children: [
			{ title: "Monthly", onClick: vi.fn(), shouldRender: true },
			{
				title: "Annual",
				onClick: vi.fn(),
				shouldRender: true,
				...over.Annual,
				children: [{ title: "Q1", onClick: vi.fn(), shouldRender: true }],
			},
			{ title: "Secret", onClick: vi.fn(), shouldRender: false },
		],
	},
	{
		title: "Users",
		onClick: vi.fn(),
		onAuxClick: vi.fn(),
		shouldRender: true,
		...over.Users,
	},
	{
		title: "Hidden",
		onClick: vi.fn(),
		shouldRender: false,
		children: [{ title: "HiddenChild", onClick: vi.fn(), shouldRender: true }],
	},
];

// by text: entries inside a collapsed group are visibility: hidden, so they
// have no accessible name
const entry = (title: string) => {
	const found = screen
		.getAllByRole("button", { hidden: true })
		.filter((b) => b.textContent === title);
	if (found.length !== 1) throw new Error(`${found.length} entries "${title}"`);
	return found[0];
};

describe("MenuBase: onAuxClick", () => {
	it("[ISSUE-3479-ITEM-1] a right click does not call the middle-click handler", () => {
		const d = defs();
		renderUi(
			<MenuBase definition={d} wrapper={Wrap} menuItem={MaterialMenuItem} />,
		);
		// browsers fire auxclick with button 2 for the right button too
		fireEvent(
			entry("Users"),
			new MouseEvent("auxclick", { bubbles: true, button: 2 }),
		);
		expect(d[2].onAuxClick).not.toHaveBeenCalled();
	});

	it("[ISSUE-3479-ITEM-1] a custom renderer's onAuxClick passes the middle button only", () => {
		// a renderer that puts onAuxClick on its element unfiltered, as an app's would
		const Custom = (p: MenuItemProps) => (
			<button type={"button"} onClick={p.onClick} onAuxClick={p.onAuxClick}>
				{p.title}
			</button>
		);
		const d = defs();
		renderUi(<MenuBase definition={d} wrapper={Wrap} menuItem={Custom} />);
		// right, back and forward
		for (const button of [2, 3, 4])
			fireEvent(
				entry("Users"),
				new MouseEvent("auxclick", { bubbles: true, button }),
			);
		expect(d[2].onAuxClick).not.toHaveBeenCalled();
		fireEvent(
			entry("Users"),
			new MouseEvent("auxclick", { bubbles: true, button: 1 }),
		);
		expect(d[2].onAuxClick).toHaveBeenCalledTimes(1);
		expect(vi.mocked(d[2].onAuxClick!).mock.calls[0][0]).toMatchObject({
			type: "auxclick",
			button: 1,
		});
		expect(d[2].onClick).not.toHaveBeenCalled();
	});
});

describe("MenuBase: accessibility", () => {
	it("[ISSUE-3479-ITEM-14] a group tells assistive technology whether it is expanded", () => {
		renderUi(
			<MenuBase
				definition={defs()}
				wrapper={Wrap}
				menuItem={MaterialMenuItem}
			/>,
		);
		expect(entry("Reports")).toHaveAttribute("aria-expanded", "false");
		fireEvent.click(entry("Reports"));
		expect(entry("Reports")).toHaveAttribute("aria-expanded", "true");
	});

	it("[ISSUE-3479-ITEM-14] the active entry is marked as the current page", () => {
		renderUi(
			<MenuBase
				definition={defs()}
				wrapper={Wrap}
				menuItem={MaterialMenuItem}
			/>,
		);
		fireEvent.click(entry("Users"));
		expect(entry("Users")).toHaveAttribute("aria-current", "page");
		expect(entry("Dashboard")).not.toHaveAttribute("aria-current");
	});

	it.each([
		["JumboReactLightMenuItem", JumboReactLightMenuItem],
		["JumboReactDarkMenuItem", JumboReactDarkMenuItem],
	] as const)(
		"[ISSUE-3479-ITEM-14] %s exposes the expanded group and the current page too",
		(_name, Renderer) => {
			renderUi(
				<MenuBase definition={defs()} wrapper={Wrap} menuItem={Renderer} />,
			);
			expect(entry("Reports")).toHaveAttribute("aria-expanded", "false");
			fireEvent.click(entry("Reports"));
			expect(entry("Reports")).toHaveAttribute("aria-expanded", "true");
			fireEvent.click(entry("Monthly"));
			expect(entry("Monthly")).toHaveAttribute("aria-current", "page");
			expect(entry("Dashboard")).not.toHaveAttribute("aria-current");
		},
	);

	it("[ISSUE-3479-ITEM-14] a custom renderer gets the state as ariaAttributes for its focusable element", () => {
		// spreads ariaAttributes and nothing else ARIA-related, as an app's renderer would
		const Custom = (p: MenuItemProps) => (
			<button type={"button"} onClick={p.onClick} {...p.ariaAttributes}>
				{p.title}
			</button>
		);
		renderUi(
			<MenuBase
				definition={defs({ Reports: { forceExpand: true } })}
				wrapper={Wrap}
				menuItem={Custom}
			/>,
		);
		// a force-expanded group is expanded from the first render
		expect(entry("Reports")).toHaveAttribute("aria-expanded", "true");
		expect(entry("Annual")).toHaveAttribute("aria-expanded", "false");
		fireEvent.click(entry("Annual"));
		expect(entry("Annual")).toHaveAttribute("aria-expanded", "true");
		fireEvent.click(entry("Annual"));
		expect(entry("Annual")).toHaveAttribute("aria-expanded", "false");
		// leaves have no expanded state; no entry is current before a click
		expect(entry("Dashboard")).not.toHaveAttribute("aria-expanded");
		expect(document.querySelectorAll("[aria-current]")).toHaveLength(0);
		fireEvent.click(entry("Monthly"));
		expect(entry("Monthly")).toHaveAttribute("aria-current", "page");
		fireEvent.click(entry("Users"));
		// one current page at a time, and never a group
		expect(entry("Users")).toHaveAttribute("aria-current", "page");
		expect(document.querySelectorAll("[aria-current]")).toHaveLength(1);
		expect(entry("Reports")).not.toHaveAttribute("aria-current");
	});
});

describe("MenuBase: bugs", () => {
	it("[ISSUE-3479-ITEM-8] of two sibling entries with the same title only the clicked one becomes active", () => {
		const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
		try {
			renderUi(
				<MenuBase
					definition={[
						{ title: "Same", onClick: vi.fn(), shouldRender: true },
						{ title: "Same", onClick: vi.fn(), shouldRender: true },
					]}
					wrapper={Wrap}
					menuItem={MaterialMenuItem}
				/>,
			);
			const [first, second] = screen.getAllByRole("button", { name: "Same" });
			fireEvent.click(first);
			expect(first).toHaveClass("Mui-selected");
			expect(second).not.toHaveClass("Mui-selected");
		} finally {
			err.mockRestore();
		}
	});
});

describe("renderers", () => {
	const base = {
		title: "T",
		onClick: () => undefined,
		onAuxClick: () => undefined,
		depth: 0,
	};

	it("[ISSUE-3479-ITEM-9] MaterialMenuItem applies typographyProps to the title", () => {
		renderUi(
			<List>
				<MaterialMenuItem
					{...base}
					expandable={false}
					typographyProps={{ variant: "h4" }}
				/>
			</List>,
		);
		expect(screen.getByText("T")).toHaveClass("MuiTypography-h4");
	});

	it("[ISSUE-3479-ITEM-9] MaterialMenuItem takes typographyProps from the theme's CcMenuItemMaterial defaultProps; the prop wins", () => {
		const themed = createTheme({
			components: {
				CcMenuItemMaterial: {
					defaultProps: { typographyProps: { variant: "h6" } },
				},
			},
		});
		renderUi(
			<List>
				<MaterialMenuItem {...base} title="A" expandable={false} />
				<MaterialMenuItem
					{...base}
					title="B"
					expandable={false}
					typographyProps={{ variant: "caption" }}
				/>
			</List>,
			themed,
		);
		expect(screen.getByText("A")).toHaveClass("MuiTypography-h6");
		expect(screen.getByText("B")).toHaveClass("MuiTypography-caption");
		expect(screen.getByText("B")).not.toHaveClass("MuiTypography-h6");
	});

	it("[ISSUE-3479-ITEM-9] MaterialMenuItem keeps the title a span with a heading variant, unless typographyProps set the component", () => {
		renderUi(
			<List>
				<MaterialMenuItem
					{...base}
					title="A"
					expandable={false}
					typographyProps={{ variant: "h6" }}
				/>
				<MaterialMenuItem
					{...base}
					title="B"
					expandable={false}
					typographyProps={{ variant: "h6", component: "div" }}
				/>
			</List>,
		);
		// a heading variant styles the title; the entries add no headings
		expect(screen.queryByRole("heading")).toBeNull();
		expect(screen.getByText("A").tagName).toBe("SPAN");
		expect(screen.getByText("B").tagName).toBe("DIV");
	});

	it("[ISSUE-3479-ITEM-9] MaterialMenuItem keeps the active entry's title class with a className in typographyProps", () => {
		renderUi(
			<List>
				<MaterialMenuItem
					{...base}
					expandable={false}
					active
					typographyProps={{ variant: "h4", className: "app-title" }}
				/>
			</List>,
		);
		// the active entry's medium-weight title is styled through this class
		expect(screen.getByText("T")).toHaveClass(
			"MuiListItemText-primary",
			"app-title",
		);
	});

	it("[ISSUE-3479-ITEM-9] MaterialMenuItem without typographyProps keeps ListItemText's title: body1, body2 in a dense list", () => {
		renderUi(
			<>
				<List>
					<MaterialMenuItem {...base} title="A" expandable={false} />
				</List>
				<List dense>
					<MaterialMenuItem {...base} title="B" expandable={false} />
				</List>
			</>,
		);
		expect(screen.getByText("A")).toHaveClass("MuiTypography-body1");
		expect(screen.getByText("A").tagName).toBe("SPAN");
		expect(screen.getByText("B")).toHaveClass("MuiTypography-body2");
	});
});

describe("MenuBase: focus when the focused entry is removed", () => {
	const without = (title: string) => defs({ [title]: { shouldRender: false } });

	const ui = (
		d: IMenuItemDefinition[],
		menuItem: React.ComponentType<MenuItemProps> = MaterialMenuItem,
	) => (
		<ThemeProvider theme={theme}>
			<MenuBase
				definition={d}
				wrapper={Wrap}
				menuItem={menuItem}
				className={"test-menu"}
			/>
			<button type={"button"}>Outside</button>
		</ThemeProvider>
	);

	it("[ISSUE-3498-ITEM-8] a permission change that hides the focused entry moves focus to the highlighted entry", () => {
		const { rerender } = render(ui(defs()));
		fireEvent.click(entry("Monthly"));
		entry("Users").focus();
		rerender(ui(without("Users")));
		expect(document.activeElement).toBe(entry("Monthly"));
	});

	it("[ISSUE-3498-ITEM-8] without a highlighted entry, focus moves to the first entry", () => {
		const { rerender } = render(ui(defs()));
		entry("Users").focus();
		rerender(ui(without("Users")));
		expect(document.activeElement).toBe(entry("Dashboard"));
	});

	it("[ISSUE-3498-ITEM-8] a renderer without focusRef: focus moves to the first focusable element of the menu", () => {
		const Custom = (p: MenuItemProps) => (
			<button type={"button"} onClick={p.onClick}>
				{p.title}
			</button>
		);
		const { rerender } = render(ui(defs(), Custom));
		fireEvent.click(entry("Users"));
		entry("Dashboard").focus();
		rerender(ui(without("Dashboard"), Custom));
		expect(document.activeElement).toBe(entry("Reports"));
	});

	it("[ISSUE-3498-ITEM-8] when no entry is left, focus moves to the menu itself", () => {
		const { container, rerender } = render(ui(defs()));
		entry("Users").focus();
		rerender(ui([]));
		const root = container.querySelector(".test-menu");
		expect(root).not.toBeNull();
		expect(document.activeElement).toBe(root);
	});

	it("[ISSUE-3498-ITEM-8] focus outside the menu stays where it is", async () => {
		const { rerender } = render(ui(defs()));
		entry("Users").focus();
		screen.getByRole("button", { name: "Outside" }).focus();
		rerender(ui(without("Users")));
		expect(document.activeElement).toBe(
			screen.getByRole("button", { name: "Outside" }),
		);
		// focus that left the menu for the page is not pulled back either
		fireEvent.click(entry("Monthly"));
		entry("Dashboard").focus();
		entry("Dashboard").blur();
		await Promise.resolve();
		rerender(ui(without("Dashboard")));
		expect(document.activeElement).toBe(document.body);
	});
});

describe("MenuBase: a group with forceExpand", () => {
	const noActiveChange = () => undefined;
	const ui = (active: string, d: IMenuItemDefinition[]) => (
		<ThemeProvider theme={theme}>
			<MenuBase
				definition={d}
				wrapper={Wrap}
				menuItem={MaterialMenuItem}
				customState={[active, noActiveChange]}
			/>
		</ThemeProvider>
	);
	const forced = () => defs({ Reports: { forceExpand: true } });
	/** "less" for an expanded group, "more" for a collapsed one */
	const chevron = (el: HTMLElement) =>
		el.querySelector("[data-testid=ExpandLessIcon]")
			? "less"
			: el.querySelector("[data-testid=ExpandMoreIcon]")
				? "more"
				: "none";

	it("[ISSUE-3498-ITEM-14] a click collapses a group with forceExpand, as any other group", () => {
		const d = forced();
		render(ui("Reports@Monthly", d));
		const reports = entry("Reports");
		expect(reports).toHaveAttribute("aria-expanded", "true");
		expect(chevron(reports)).toBe("less");
		fireEvent.click(reports);
		expect(reports).toHaveAttribute("aria-expanded", "false");
		expect(chevron(reports)).toBe("more");
		expect(d[1].onClick).toHaveBeenCalledTimes(1);
		fireEvent.click(reports);
		expect(reports).toHaveAttribute("aria-expanded", "true");
		expect(chevron(reports)).toBe("less");
	});

	it("[ISSUE-3498-ITEM-14] a collapsed group with forceExpand expands again when another entry inside it becomes the active one", () => {
		const { rerender } = render(ui("Reports@Monthly", forced()));
		fireEvent.click(entry("Reports"));
		expect(entry("Reports")).toHaveAttribute("aria-expanded", "false");
		// a new definition with the same flags and the same active entry
		rerender(ui("Reports@Monthly", forced()));
		expect(entry("Reports")).toHaveAttribute("aria-expanded", "false");
		// an active entry outside the group leaves it collapsed
		rerender(ui("Users", forced()));
		expect(entry("Reports")).toHaveAttribute("aria-expanded", "false");
		rerender(ui("Reports@Monthly", forced()));
		expect(entry("Reports")).toHaveAttribute("aria-expanded", "true");
		// at any depth
		fireEvent.click(entry("Reports"));
		rerender(ui("Reports@Annual@Q1", forced()));
		expect(entry("Reports")).toHaveAttribute("aria-expanded", "true");
		expect(entry("Annual")).toHaveAttribute("aria-expanded", "false");
	});

	it("[ISSUE-3498-ITEM-14] a group expands when forceExpand turns on, and stays collapsible while it is on", () => {
		const { rerender } = render(ui("Users", defs()));
		expect(entry("Reports")).toHaveAttribute("aria-expanded", "false");
		rerender(ui("Users", forced()));
		expect(entry("Reports")).toHaveAttribute("aria-expanded", "true");
		fireEvent.click(entry("Reports"));
		expect(entry("Reports")).toHaveAttribute("aria-expanded", "false");
		rerender(ui("Dashboard", forced()));
		expect(entry("Reports")).toHaveAttribute("aria-expanded", "false");
		// off and on again
		rerender(ui("Dashboard", defs()));
		rerender(ui("Dashboard", forced()));
		expect(entry("Reports")).toHaveAttribute("aria-expanded", "true");
	});
});

describe("MenuBase: entries without onClick, and the default renderer", () => {
	it("[ISSUE-3498-ITEM-15] an entry without onClick becomes the active entry on a click, and a group without onClick expands", () => {
		// an exception in a handler reaches the window as an error event
		const errors: unknown[] = [];
		const onError = (evt: ErrorEvent) => {
			errors.push(evt.error);
			evt.preventDefault();
		};
		window.addEventListener("error", onError);
		onTestFinished(() => window.removeEventListener("error", onError));
		renderUi(
			<MenuBase
				definition={[
					{ title: "Plain", shouldRender: true },
					{
						title: "Group",
						shouldRender: true,
						children: [{ title: "Child", shouldRender: true }],
					},
				]}
				wrapper={Wrap}
				menuItem={MaterialMenuItem}
			/>,
		);
		fireEvent.click(entry("Plain"));
		expect(entry("Plain")).toHaveAttribute("aria-current", "page");
		fireEvent.click(entry("Group"));
		expect(entry("Group")).toHaveAttribute("aria-expanded", "true");
		// no onAuxClick either: a middle click does nothing
		fireEvent(
			entry("Child"),
			new MouseEvent("auxclick", { bubbles: true, button: 1 }),
		);
		expect(entry("Plain")).toHaveAttribute("aria-current", "page");
		expect(errors).toEqual([]);
	});

	it("[ISSUE-3498-ITEM-15] without wrapper and menuItem, the entries are MaterialMenuItems right in the menu's root", () => {
		const { container } = renderUi(<MenuBase definition={defs()} />);
		const dashboard = entry("Dashboard");
		expect(dashboard).toHaveClass("MuiListItemButton-root");
		expect(dashboard.parentElement).toBe(container.firstChild);
	});

	it("[ISSUE-3498-ITEM-15] the theme's CcPortalMenu defaultProps set wrapper and menuItem, and the props win", () => {
		const ThemeItem = (props: MenuItemProps) => (
			<button type={"button"} data-renderer={"theme"} onClick={props.onClick}>
				{props.title}
			</button>
		);
		const ThemeWrapper = (props: { children: React.ReactNode }) => (
			<div data-testid={"theme-wrapper"}>{props.children}</div>
		);
		const themed = createTheme({
			components: {
				CcPortalMenu: {
					defaultProps: { wrapper: ThemeWrapper, menuItem: ThemeItem },
				},
			},
		});
		const { rerender } = renderUi(<MenuBase definition={defs()} />, themed);
		expect(entry("Dashboard")).toHaveAttribute("data-renderer", "theme");
		expect(screen.getByTestId("theme-wrapper")).toContainElement(
			entry("Dashboard"),
		);
		rerender(
			<ThemeProvider theme={themed}>
				<MenuBase
					definition={defs()}
					wrapper={Wrap}
					menuItem={MaterialMenuItem}
				/>
			</ThemeProvider>,
		);
		expect(entry("Dashboard")).toHaveClass("MuiListItemButton-root");
		expect(screen.queryByTestId("theme-wrapper")).not.toBeInTheDocument();
	});
});

describe("MenuBase: entry ids", () => {
	/** Every entry whose text is `title`, in DOM order (also in a collapsed group) */
	const entries = (title: string) =>
		screen
			.getAllByRole("button", { hidden: true })
			.filter((b) => b.textContent === title);
	/** The ids MenuBase sets as the active one on a click on each entry */
	const idsOnClick = (
		buttons: HTMLElement[],
		setActive: ReturnType<typeof vi.fn>,
	) =>
		buttons.map((button) => {
			setActive.mockClear();
			fireEvent.click(button);
			return setActive.mock.calls[0]?.[0] as unknown;
		});

	it("[ISSUE-3479-ITEM-8] siblings with the same title each have an id of their own, and React sees no duplicate key", () => {
		const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
		onTestFinished(() => err.mockRestore());
		const setActive = vi.fn();
		renderUi(
			<MenuBase
				definition={[
					{ title: "Same", shouldRender: true },
					{ title: "Same", shouldRender: true },
					{
						title: "Group",
						shouldRender: true,
						children: [
							{ title: "Same", shouldRender: true },
							{ title: "Same", shouldRender: true },
						],
					},
				]}
				wrapper={Wrap}
				menuItem={MaterialMenuItem}
				customState={["", setActive]}
			/>,
		);
		expect(idsOnClick(entries("Same"), setActive)).toEqual([
			"Same",
			"Same#2",
			"Group@Same",
			"Group@Same#2",
		]);
		expect(err).not.toHaveBeenCalled();
	});

	it("[ISSUE-3479-ITEM-8] a numbered id is never the id of another sibling, and a hidden sibling keeps its number", () => {
		const setActive = vi.fn();
		renderUi(
			<MenuBase
				definition={[
					{ title: "Same", shouldRender: false },
					{ title: "Same", shouldRender: true },
					{ title: "Same", shouldRender: true },
					{ title: "Same#3", shouldRender: true },
					{ title: "Other", id: "Same", shouldRender: true },
				]}
				wrapper={Wrap}
				menuItem={MaterialMenuItem}
				customState={["", setActive]}
			/>,
		);
		expect(
			idsOnClick(
				[...entries("Same"), ...entries("Same#3"), ...entries("Other")],
				setActive,
			),
		).toEqual(["Same#2", "Same#4", "Same#3", "Same#5"]);
	});

	it("[ISSUE-3479-ITEM-8] an entry's id stands for its title in the active id", () => {
		const setActive = vi.fn();
		renderUi(
			<MenuBase
				definition={[
					{
						id: "reports",
						title: "Reports",
						shouldRender: true,
						forceExpand: true,
						children: [
							{ id: "monthly", title: "Monthly", shouldRender: true },
							{ title: "Annual", shouldRender: true },
						],
					},
				]}
				wrapper={Wrap}
				menuItem={MaterialMenuItem}
				customState={["reports@monthly", setActive]}
			/>,
		);
		expect(entry("Monthly")).toHaveAttribute("aria-current", "page");
		expect(idsOnClick([entry("Annual")], setActive)).toEqual([
			"reports@Annual",
		]);
	});

	it("[ISSUE-3479-ITEM-8] with ids, a translated title keeps the active entry, the expanded groups and the focus", () => {
		const translated = (de: boolean): IMenuItemDefinition[] => [
			{
				id: "reports",
				title: de ? "Berichte" : "Reports",
				shouldRender: true,
				children: [
					{
						id: "monthly",
						title: de ? "Monatlich" : "Monthly",
						shouldRender: true,
					},
					{
						id: "annual",
						title: de ? "Jährlich" : "Annual",
						shouldRender: true,
						children: [
							{ id: "q1", title: de ? "Q1 (DE)" : "Q1", shouldRender: true },
						],
					},
				],
			},
			{ id: "users", title: de ? "Benutzer" : "Users", shouldRender: true },
		];
		const ui = (de: boolean) => (
			<ThemeProvider theme={theme}>
				<MenuBase
					definition={translated(de)}
					wrapper={Wrap}
					menuItem={MaterialMenuItem}
				/>
			</ThemeProvider>
		);
		const { rerender } = render(ui(false));
		fireEvent.click(entry("Reports"));
		fireEvent.click(entry("Annual"));
		fireEvent.click(entry("Q1"));
		entry("Users").focus();
		rerender(ui(true));
		expect(entry("Berichte")).toHaveAttribute("aria-expanded", "true");
		expect(entry("Jährlich")).toHaveAttribute("aria-expanded", "true");
		expect(entry("Q1 (DE)")).toHaveAttribute("aria-current", "page");
		expect(document.activeElement).toBe(entry("Benutzer"));
	});
});
