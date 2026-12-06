import React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, renderHook, screen } from "@testing-library/react";
import { Button, createTheme, Switch, ThemeProvider } from "@mui/material";
import type {} from "../../src/theme-def";
import CenteredTypography from "../../src/standalone/UIKit/CenteredTypography";
import InlineSwitch from "../../src/standalone/InlineSwitch";
import PageTitle from "../../src/non-standalone/PageTitle/PageTitle";
import CrudLoadStatus from "../../src/backend-components/FileUpload/CrudLoadStatus";
import GroupBox from "../../src/standalone/GroupBox";
import HowToBox from "../../src/standalone/HowToBox";
import useCCThemeProps from "../../src/utils/internal/useCCThemeProps";

// The Cc* components resolve their theme default props as MUI's own components
// do: with theme.components.mergeClassNameAndStyle set, the className and
// style of the theme's defaultProps (also those of each slotProps entry) are
// joined with the ones passed as props; without it, a prop replaces them.

afterEach(cleanup);

const THEME_STYLE = { color: "rgb(1, 2, 3)", marginTop: "4px" };
const OWN_STYLE = { color: "rgb(4, 5, 6)" };
const ignore = () => {};

/** `mergeClassNameAndStyle` as given, or no such key */
const flag = (mergeClassNameAndStyle?: boolean) =>
	mergeClassNameAndStyle === undefined ? {} : { mergeClassNameAndStyle };

/**
 * A theme whose default props give a MUI Button and Switch the class
 * `theme-class` and THEME_STYLE (on the root, or on the Switch's input slot).
 * The CC components get their own theme, as some of them render a MUI Switch
 * or Button themselves.
 */
const muiTheme = (mergeClassNameAndStyle?: boolean) =>
	createTheme({
		components: {
			...flag(mergeClassNameAndStyle),
			MuiButton: {
				defaultProps: { className: "theme-class", style: THEME_STYLE },
			},
			MuiSwitch: {
				defaultProps: {
					slotProps: {
						input: { className: "theme-class", style: THEME_STYLE },
					},
				},
			},
		},
	});

/**
 * A theme whose default props give the CC components under test the class
 * `theme-class` and THEME_STYLE (on the root, or on InlineSwitch's input slot)
 */
const ccTheme = (mergeClassNameAndStyle?: boolean) =>
	createTheme({
		components: {
			...flag(mergeClassNameAndStyle),
			CcCenteredTypography: {
				defaultProps: { className: "theme-class", style: THEME_STYLE },
			},
			CcPageTitle: {
				defaultProps: { className: "theme-class", style: THEME_STYLE },
			},
			CcCrudLoadStatus: { defaultProps: { className: "theme-class" } },
			CcInlineSwitch: {
				defaultProps: {
					slotProps: {
						input: { className: "theme-class", style: THEME_STYLE },
					},
				},
			},
		},
	});

/** which of the two classes an element got, and its inline color and margin */
const received = (element: HTMLElement) => ({
	themeClass: element.classList.contains("theme-class"),
	ownClass: element.classList.contains("own-class"),
	color: element.style.color,
	marginTop: element.style.marginTop,
});

/**
 * Renders a MUI Button and a CC component of each tier, each given the class
 * `own-class` and OWN_STYLE, and returns what each element got
 */
const renderRoots = (mergeClassNameAndStyle?: boolean) => {
	render(
		<>
			<ThemeProvider theme={muiTheme(mergeClassNameAndStyle)}>
				<Button className={"own-class"} style={OWN_STYLE}>
					MUI button
				</Button>
			</ThemeProvider>
			<ThemeProvider theme={ccTheme(mergeClassNameAndStyle)}>
				<CenteredTypography className={"own-class"} style={OWN_STYLE}>
					Centered
				</CenteredTypography>
				<PageTitle disableAutoTitle className={"own-class"} style={OWN_STYLE}>
					Devices
				</PageTitle>
				<CrudLoadStatus
					label={"Files"}
					kind={"files"}
					className={"own-class"}
				/>
			</ThemeProvider>
		</>,
	);
	const text = screen.getByText("Centered");
	// CenteredTypography puts className on its root, two levels above the
	// Typography, which gets the other props, style among them
	const centeredRoot = text.parentElement?.parentElement;
	if (!centeredRoot) throw new Error("no CenteredTypography root");
	return {
		button: received(screen.getByRole("button", { name: "MUI button" })),
		centeredRoot: received(centeredRoot),
		centeredText: received(text),
		pageTitle: received(screen.getByRole("heading", { name: "Devices" })),
		loadStatus: received(screen.getByRole("group", { name: "Files" })),
	};
};

/**
 * Renders a MUI Switch and an InlineSwitch, each given the class `own-class`
 * and OWN_STYLE on its input slot, and returns what each input got
 */
const renderSwitches = (mergeClassNameAndStyle?: boolean) => {
	render(
		<>
			<ThemeProvider theme={muiTheme(mergeClassNameAndStyle)}>
				<Switch
					slotProps={{
						input: {
							"aria-label": "MUI switch",
							className: "own-class",
							style: OWN_STYLE,
						},
					}}
				/>
			</ThemeProvider>
			<ThemeProvider theme={ccTheme(mergeClassNameAndStyle)}>
				<InlineSwitch
					visible
					label={"Show inactive"}
					value={false}
					onChange={ignore}
					slotProps={{ input: { className: "own-class", style: OWN_STYLE } }}
				/>
			</ThemeProvider>
		</>,
	);
	return {
		muiSwitch: received(screen.getByRole("switch", { name: "MUI switch" })),
		inlineSwitch: received(
			screen.getByRole("switch", { name: "Show inactive" }),
		),
	};
};

const JOINED = {
	themeClass: true,
	ownClass: true,
	color: OWN_STYLE.color,
	marginTop: THEME_STYLE.marginTop,
};
const REPLACED = {
	themeClass: false,
	ownClass: true,
	color: OWN_STYLE.color,
	marginTop: "",
};

describe("theme default props of the CC components", () => {
	it("[TOOLING-MERGE-CLASSNAME-AND-STYLE] with mergeClassNameAndStyle set, a CC component of each tier joins the className and style of its theme default props with its own, as MUI's Button does", () => {
		const got = renderRoots(true);
		expect(got.button).toEqual(JOINED);
		expect(got.centeredRoot).toEqual({ ...JOINED, color: "", marginTop: "" });
		expect(got.centeredText).toEqual({
			...JOINED,
			themeClass: false,
			ownClass: false,
		});
		expect(got.pageTitle).toEqual(JOINED);
		expect(got.loadStatus).toEqual({ ...JOINED, color: "", marginTop: "" });
	});

	it("[TOOLING-MERGE-CLASSNAME-AND-STYLE] with mergeClassNameAndStyle set, a CC component joins the className and style of a slotProps entry with the theme's, as MUI's Switch does", () => {
		const got = renderSwitches(true);
		expect(got.muiSwitch).toEqual(JOINED);
		expect(got.inlineSwitch).toEqual(JOINED);
	});

	it("[TOOLING-MERGE-CLASSNAME-AND-STYLE] without mergeClassNameAndStyle, a className, style or slotProps entry passed to a CC component replaces the theme's, as for MUI's components", () => {
		const roots = renderRoots();
		expect(roots.button).toEqual(REPLACED);
		expect(roots.centeredRoot).toEqual({ ...REPLACED, color: "" });
		expect(roots.centeredText).toEqual({ ...REPLACED, ownClass: false });
		expect(roots.pageTitle).toEqual(REPLACED);
		expect(roots.loadStatus).toEqual({ ...REPLACED, color: "" });
		cleanup();

		const switches = renderSwitches();
		expect(switches.muiSwitch).toEqual(REPLACED);
		expect(switches.inlineSwitch).toEqual(REPLACED);
	});

	it("[TOOLING-MERGE-CLASSNAME-AND-STYLE] a CC component given no className or style takes the theme's, with or without mergeClassNameAndStyle", () => {
		for (const merge of [true, false]) {
			render(
				<ThemeProvider theme={ccTheme(merge)}>
					<PageTitle disableAutoTitle>Devices</PageTitle>
				</ThemeProvider>,
			);
			expect(
				received(screen.getByRole("heading", { name: "Devices" })),
			).toEqual({
				themeClass: true,
				ownClass: false,
				color: THEME_STYLE.color,
				marginTop: THEME_STYLE.marginTop,
			});
			cleanup();
		}
	});

	it("[TOOLING-MERGE-CLASSNAME-AND-STYLE] with mergeClassNameAndStyle set, the GroupBox frame of a HowToBox gets the className of CcGroupBox's defaultProps once, joined with its own, as a GroupBox does", () => {
		const theme = createTheme({
			components: {
				mergeClassNameAndStyle: true,
				CcGroupBox: { defaultProps: { className: "theme-frame" } },
			},
		});
		const { container } = render(
			<ThemeProvider theme={theme}>
				<HowToBox labels={["a"]} />
				<HowToBox labels={["b"]} className={"own-frame"} />
				<GroupBox label={"c"} />
				<GroupBox label={"d"} className={"own-frame"} />
			</ThemeProvider>,
		);
		/** how often a fieldset lists the theme's and the own class */
		const counts = (fieldset: Element) => {
			const classes = fieldset.className.split(/\s+/);
			return {
				theme: classes.filter((name) => name === "theme-frame").length,
				own: classes.filter((name) => name === "own-frame").length,
			};
		};
		expect(Array.from(container.querySelectorAll("fieldset"), counts)).toEqual([
			{ theme: 1, own: 0 },
			{ theme: 1, own: 1 },
			{ theme: 1, own: 0 },
			{ theme: 1, own: 1 },
		]);
	});

	it("[TOOLING-MERGE-CLASSNAME-AND-STYLE] useCCThemeProps takes the name of a CC component registered in the theme types only (checked by tsc -p tsconfig-test.json), and hands on the props as they are when the theme has no entry for it", () => {
		const props = { className: "own-class" };
		const { result } = renderHook(
			() => ({
				registered: useCCThemeProps({ props, name: "CcCenteredTypography" }),
				// @ts-expect-error no component of this name is registered in theme-def
				unregistered: useCCThemeProps({ props, name: "CcNoSuchComponent" }),
				// @ts-expect-error the names of MUI's components are not CC components
				mui: useCCThemeProps({ props, name: "MuiButton" }),
			}),
			{
				wrapper: ({ children }) => (
					<ThemeProvider theme={ccTheme(true)}>{children}</ThemeProvider>
				),
			},
		);
		expect(result.current.registered).toEqual({
			className: "theme-class own-class",
			style: THEME_STYLE,
		});
		expect(result.current.unregistered).toBe(props);
		expect(result.current.mui).toBe(props);
	});
});
