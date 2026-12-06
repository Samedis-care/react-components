import React from "react";
import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup, within } from "@testing-library/react";
import {
	ThemeProvider,
	createTheme,
	hexToRgb,
	TextField,
	Theme,
} from "@mui/material";
import GroupBox from "../../src/standalone/GroupBox";
import { labelWithDirtyMarker } from "../../src/standalone/UIKit/MuiFieldState";
import readableTextColor from "../../src/utils/internal/readableTextColor";
import ccI18n, { langs } from "../../src/i18n";

afterEach(cleanup);

const theme = createTheme();

const renderGroupBox = (ui: React.ReactElement, t: Theme = theme) =>
	render(<ThemeProvider theme={t}>{ui}</ThemeProvider>);

const fieldsetOf = (container: HTMLElement) => {
	const fieldset = container.querySelector("fieldset");
	if (!fieldset) throw new Error("no fieldset rendered");
	return fieldset;
};

describe("GroupBox", () => {
	it("renders the label as a legend", () => {
		renderGroupBox(<GroupBox label="Personal Information" />);
		expect(screen.getByText("Personal Information")).toBeInTheDocument();
	});

	it("renders children inside the fieldset", () => {
		renderGroupBox(
			<GroupBox label="Section">
				<span>Child content</span>
			</GroupBox>,
		);
		expect(screen.getByText("Child content")).toBeInTheDocument();
	});

	it("does not render a legend when label is falsy", () => {
		const { container } = renderGroupBox(
			<GroupBox label="">
				<span>Content</span>
			</GroupBox>,
		);
		const legend = container.querySelector("legend");
		expect(legend).not.toBeInTheDocument();
	});

	it("applies the provided id to the fieldset", () => {
		const { container } = renderGroupBox(
			<GroupBox id="my-group" label="Labeled" />,
		);
		const fieldset = container.querySelector("fieldset#my-group");
		expect(fieldset).toBeInTheDocument();
	});

	it("applies additional className to the root", () => {
		const { container } = renderGroupBox(
			<GroupBox label="X" className="extra-class" />,
		);
		expect(container.querySelector(".extra-class")).toBeInTheDocument();
	});

	it("renders a ReactNode label", () => {
		renderGroupBox(
			<GroupBox label={<strong data-testid="rich-label">Bold</strong>} />,
		);
		expect(screen.getByTestId("rich-label")).toBeInTheDocument();
	});

	it("[ISSUE-3511-ITEM-20] sets every other HTML attribute on the fieldset", () => {
		renderGroupBox(
			<GroupBox
				label="Files"
				aria-busy
				aria-describedby="hint"
				title="Your files"
				data-testid="box"
			/>,
		);
		const box = screen.getByRole("group", { name: "Files" });
		expect(box).toHaveAttribute("aria-busy", "true");
		expect(box).toHaveAttribute("aria-describedby", "hint");
		expect(box).toHaveAttribute("title", "Your files");
		expect(box).toHaveAttribute("data-testid", "box");
	});

	describe("bugs", () => {
		it("[ISSUE-3462-ITEM-2] renders with function styleOverrides for both slots, and a legend override styles the small legend by its CcGroupBox-smallLabel class", () => {
			const themed = createTheme({
				components: {
					CcGroupBox: {
						styleOverrides: {
							root: ({ theme: t }) => ({ padding: t.spacing(2) }),
							legend: ({ theme: t }) => ({
								paddingInlineStart: t.spacing(1),
								color: "rgb(0, 0, 255)",
								"&.CcGroupBox-smallLabel": { color: "rgb(255, 0, 0)" },
							}),
						},
					},
				},
			});
			const { container } = renderGroupBox(
				<>
					<GroupBox label="Normal" smallLabel={false} />
					<GroupBox label="Small" smallLabel />
				</>,
				themed,
			);
			const [normalBox, smallBox] = Array.from(
				container.querySelectorAll("fieldset"),
			);
			const [normal, small] = Array.from(container.querySelectorAll("legend"));
			expect(getComputedStyle(normalBox).paddingTop).toBe("16px");
			expect(getComputedStyle(smallBox).paddingTop).toBe("16px");
			expect(getComputedStyle(normal).paddingInlineStart).toBe("8px");
			expect(getComputedStyle(normal).color).toBe("rgb(0, 0, 255)");
			expect(getComputedStyle(small).color).toBe("rgb(255, 0, 0)");
		});

		it("[ISSUE-3462-ITEM-2] applies styleOverrides.smallLabel to the small legend only, over styleOverrides.legend and the default small size", () => {
			const themed = createTheme({
				components: {
					CcGroupBox: {
						styleOverrides: {
							legend: { color: "rgb(0, 0, 255)", fontSize: "9px" },
							smallLabel: ({ theme: t }) => ({
								color: "rgb(255, 0, 0)",
								fontSize: t.spacing(1.25),
							}),
						},
					},
				},
			});
			const { container } = renderGroupBox(
				<>
					<GroupBox label="Normal" smallLabel={false} />
					<GroupBox label="Small" smallLabel />
				</>,
				themed,
			);
			const [normal, small] = Array.from(container.querySelectorAll("legend"));
			expect(getComputedStyle(normal).color).toBe("rgb(0, 0, 255)");
			expect(getComputedStyle(normal).fontSize).toBe("9px");
			expect(getComputedStyle(small).color).toBe("rgb(255, 0, 0)");
			expect(getComputedStyle(small).fontSize).toBe("10px");
			const fieldset = container.querySelector("fieldset") as Element;
			expect(getComputedStyle(fieldset).color).not.toBe("rgb(255, 0, 0)");
		});

		it("[ISSUE-3462-ITEM-2] marks the legend with CcGroupBox-smallLabel and classes.smallLabel only while smallLabel is set, and keeps the 0.75em default", () => {
			const classes = { root: "r", smallLabel: "s" };
			const { container, rerender } = renderGroupBox(
				<GroupBox label="L" smallLabel classes={classes} />,
			);
			const fieldset = container.querySelector("fieldset");
			const legend = container.querySelector("legend") as Element;
			expect(legend).toHaveClass("CcGroupBox-smallLabel", "s");
			expect(fieldset).toHaveClass("r");
			expect(fieldset).not.toHaveClass("CcGroupBox-smallLabel");
			expect(fieldset).not.toHaveClass("s");
			expect(getComputedStyle(legend).fontSize).toBe("12px");

			rerender(
				<ThemeProvider theme={theme}>
					<GroupBox label="L" smallLabel={false} classes={classes} />
				</ThemeProvider>,
			);
			expect(container.querySelector("legend")).toBe(legend);
			expect(legend).not.toHaveClass("CcGroupBox-smallLabel");
			expect(legend).not.toHaveClass("s");
			expect(getComputedStyle(legend).fontSize).toBe("16px");
		});

		it("[ISSUE-3462-ITEM-2] types function styleOverrides without an ownerState, which no slot receives", () => {
			const themed = createTheme({
				components: {
					CcGroupBox: {
						styleOverrides: {
							// @ts-expect-error GroupBox's slots get no ownerState; the small legend has the class CcGroupBox-smallLabel
							legend: ({ ownerState }) => ({
								color: ownerState ? "red" : "blue",
							}),
						},
					},
				},
			});
			expect(themed.components?.CcGroupBox?.styleOverrides?.legend).toEqual(
				expect.any(Function),
			);
		});

		it("[ISSUE-3462-ITEM-3] applies theme variants keyed on smallLabel", () => {
			const themed = createTheme({
				components: {
					CcGroupBox: {
						variants: [
							{
								props: { smallLabel: true },
								style: { outlineStyle: "dotted" },
							},
						],
					},
				},
			});
			const { container } = renderGroupBox(
				<>
					<GroupBox label="Normal" smallLabel={false} />
					<GroupBox label="Small" smallLabel />
				</>,
				themed,
			);
			const [normal, small] = Array.from(
				container.querySelectorAll("fieldset"),
			);
			expect(getComputedStyle(normal).outlineStyle).not.toBe("dotted");
			expect(getComputedStyle(small).outlineStyle).toBe("dotted");
		});

		it("[ISSUE-3462-ITEM-3] matches function variants on smallLabel and label, with smallLabel true when it is not set", () => {
			const themed = createTheme({
				components: {
					CcGroupBox: {
						variants: [
							{
								props: (p) => !!p.smallLabel,
								style: { outlineStyle: "dotted" },
							},
							{
								props: { smallLabel: false },
								style: { borderTopStyle: "dashed" },
							},
							{
								props: ({ label }) => !label,
								style: { paddingTop: "2px" },
							},
						],
					},
				},
			});
			const { container } = renderGroupBox(
				<>
					<GroupBox label="Normal" smallLabel={false} />
					<GroupBox label="Small" />
					<GroupBox label={null} />
				</>,
				themed,
			);
			const [normal, small, untitled] = Array.from(
				container.querySelectorAll("fieldset"),
			).map((el) => getComputedStyle(el));
			expect(normal.outlineStyle).not.toBe("dotted");
			expect(normal.borderTopStyle).toBe("dashed");
			expect(normal.paddingTop).toBe("8px");
			expect(small.outlineStyle).toBe("dotted");
			expect(small.borderTopStyle).toBe("solid");
			expect(small.paddingTop).toBe("8px");
			expect(untitled.outlineStyle).toBe("dotted");
			expect(untitled.borderTopStyle).toBe("solid");
			expect(untitled.paddingTop).toBe("2px");
		});

		it("[ISSUE-3462-ITEM-3] matches variants on a smallLabel from the theme's defaultProps, and follows smallLabel changing after mount", () => {
			const themed = createTheme({
				components: {
					CcGroupBox: {
						defaultProps: { smallLabel: false },
						variants: [
							{
								props: { smallLabel: false },
								style: { outlineStyle: "dotted" },
							},
						],
					},
				},
			});
			const { container, rerender } = renderGroupBox(
				<GroupBox label="L" />,
				themed,
			);
			const fieldset = fieldsetOf(container);
			expect(getComputedStyle(fieldset).outlineStyle).toBe("dotted");

			rerender(
				<ThemeProvider theme={themed}>
					<GroupBox label="L" smallLabel />
				</ThemeProvider>,
			);
			expect(fieldsetOf(container)).toBe(fieldset);
			expect(getComputedStyle(fieldset).outlineStyle).not.toBe("dotted");
		});

		it("[ISSUE-3462-ITEM-3] sizes the small legend through a smallLabel variant under a theme legend font size, and keeps label off the fieldset", () => {
			const themed = createTheme({
				components: {
					CcGroupBox: {
						styleOverrides: { legend: { fontSize: "12px" } },
						variants: [
							{
								props: { smallLabel: true },
								style: { "& > legend": { fontSize: "9px" } },
							},
						],
					},
				},
			});
			const { container } = renderGroupBox(
				<>
					<GroupBox label="Normal" smallLabel={false} />
					<GroupBox label="Small" smallLabel />
				</>,
				themed,
			);
			const [normal, small] = Array.from(container.querySelectorAll("legend"));
			expect(getComputedStyle(normal).fontSize).toBe("12px");
			expect(getComputedStyle(small).fontSize).toBe("9px");
			for (const fieldset of Array.from(
				container.querySelectorAll("fieldset"),
			)) {
				expect(fieldset).not.toHaveAttribute("label");
			}
		});

		it("[ISSUE-3462-ITEM-4] puts classes.legend on the legend, also from theme defaultProps", () => {
			const themed = createTheme({
				components: {
					CcGroupBox: { defaultProps: { classes: { legend: "theme-legend" } } },
				},
			});
			const { container } = renderGroupBox(
				<GroupBox label="L" classes={{ root: "r", legend: "l" }} />,
			);
			expect(container.querySelector("fieldset")).toHaveClass("r");
			expect(container.querySelector("fieldset")).not.toHaveClass("l");
			expect(container.querySelector("legend")).toHaveClass("l");
			cleanup();
			const themedRender = renderGroupBox(<GroupBox label="L" />, themed);
			expect(themedRender.container.querySelector("legend")).toHaveClass(
				"theme-legend",
			);
		});

		it("[ISSUE-3462-ITEM-4] keeps classes.legend on the small legend next to classes.smallLabel, and follows classes changing after mount", () => {
			const { container, rerender } = renderGroupBox(
				<GroupBox
					label="L"
					smallLabel
					classes={{ legend: "l", smallLabel: "s" }}
				/>,
			);
			const legend = container.querySelector("legend") as Element;
			expect(legend).toHaveClass("l", "s", "CcGroupBox-smallLabel");

			rerender(
				<ThemeProvider theme={theme}>
					<GroupBox label="L" classes={{ legend: "l2" }} />
				</ThemeProvider>,
			);
			expect(container.querySelector("legend")).toBe(legend);
			expect(legend).toHaveClass("l2");
			expect(legend).not.toHaveClass("l");
			expect(legend).not.toHaveClass("s");
		});

		it("[ISSUE-3462-ITEM-5] shows label={0} as the legend, not as stray text in the box", () => {
			const { container } = renderGroupBox(
				<GroupBox label={0}>
					<span>c</span>
				</GroupBox>,
			);
			const fieldset = fieldsetOf(container);
			const strayText = Array.from(fieldset.childNodes).filter(
				(node) => node.nodeType === Node.TEXT_NODE,
			);
			expect(strayText).toHaveLength(0);
			expect(screen.getByRole("group", { name: "0" })).toBe(fieldset);
		});

		it("[ISSUE-3462-ITEM-5] shows label={NaN} as the legend, and follows a label changing between 0, nothing and text after mount", () => {
			const { container, rerender } = renderGroupBox(
				<GroupBox label={NaN}>
					<span>c</span>
				</GroupBox>,
			);
			const fieldset = fieldsetOf(container);
			expect(fieldset.firstElementChild?.tagName).toBe("LEGEND");
			expect(fieldset.firstChild).toBe(fieldset.firstElementChild);
			expect(screen.getByRole("group", { name: "NaN" })).toBe(fieldset);

			const relabel = (label: React.ReactNode) =>
				rerender(
					<ThemeProvider theme={theme}>
						<GroupBox label={label}>
							<span>c</span>
						</GroupBox>
					</ThemeProvider>,
				);
			relabel(null);
			expect(fieldset.querySelector("legend")).toBeNull();
			expect(fieldset.childNodes).toHaveLength(1);
			relabel(0);
			expect(fieldset.firstChild).toBe(fieldset.querySelector("legend"));
			expect(fieldset).toHaveAccessibleName("0");
			relabel("Files");
			expect(fieldset).toHaveAccessibleName("Files");
		});

		it.each([
			["true", true],
			["false", false],
			["null", null],
			["undefined", undefined],
			["an empty string", ""],
		])(
			"[ISSUE-3462-ITEM-5] renders no legend and no text before the children for label %s",
			(_name, label) => {
				const { container } = renderGroupBox(
					<GroupBox label={label}>
						<span>c</span>
					</GroupBox>,
				);
				const fieldset = fieldsetOf(container);
				expect(fieldset.querySelector("legend")).toBeNull();
				expect(fieldset.childNodes).toHaveLength(1);
				expect(fieldset.firstChild).toHaveTextContent("c");
			},
		);

		it("[ISSUE-3462-ITEM-5] renders a legend for a label that is only the dirty marker", async () => {
			renderGroupBox(
				<GroupBox label={labelWithDirtyMarker("", true)}>
					<span>c</span>
				</GroupBox>,
			);
			// the marker's text suspends until the library's translations load
			const legend = (await screen.findByRole("group")).firstElementChild;
			expect(legend?.tagName).toBe("LEGEND");
			expect(legend?.querySelector("[aria-hidden='true']")).toBeTruthy();
		});

		it("[ISSUE-3462-ITEM-8] passes aria-describedby, aria-labelledby, data-* and ref to the fieldset", () => {
			const ref = React.createRef<HTMLFieldSetElement>();
			renderGroupBox(
				<>
					<GroupBox
						label="Files"
						aria-describedby="files-error"
						data-testid="files-box"
						ref={ref}
					>
						<button>Upload</button>
					</GroupBox>
					<p id="files-error">At least one file is required</p>
					<GroupBox label={null} aria-labelledby="device-title">
						<h2 id="device-title">Device X</h2>
					</GroupBox>
				</>,
			);
			const files = screen.getByRole("group", { name: "Files" });
			expect(files).toHaveAccessibleDescription(
				"At least one file is required",
			);
			expect(files).toHaveAttribute("data-testid", "files-box");
			expect(ref.current).toBe(files);
			expect(screen.getByRole("group", { name: "Device X" })).toBeTruthy();
		});

		it("[ISSUE-3462-ITEM-8] applies sx to the fieldset, over the theme's root override", () => {
			const themed = createTheme({
				components: {
					CcGroupBox: {
						styleOverrides: {
							root: { padding: "4px", color: "rgb(0, 0, 255)" },
						},
					},
				},
			});
			renderGroupBox(
				<GroupBox label="Files" sx={{ padding: 3, marginTop: 1 }} />,
				themed,
			);
			const box = screen.getByRole("group", { name: "Files" });
			expect(getComputedStyle(box).padding).toBe("24px");
			expect(getComputedStyle(box).marginTop).toBe("8px");
			expect(getComputedStyle(box).color).toBe("rgb(0, 0, 255)");
		});

		describe("[ISSUE-3462-ITEM-10] headingComponent", () => {
			it("[ISSUE-3462-ITEM-10] a frame with headingComponent exposes its title as a heading of that element's level in its legend, and its group keeps the title as its name", () => {
				renderGroupBox(
					<>
						<GroupBox label="Service information" headingComponent="h3">
							<p>Interval: 12 months</p>
						</GroupBox>
						<GroupBox label="Contract">
							<p>None</p>
						</GroupBox>
					</>,
				);
				const section = screen.getByRole("group", {
					name: "Service information",
				});
				const heading = within(section).getByRole("heading", {
					level: 3,
					name: "Service information",
				});
				expect(heading.tagName).toBe("H3");
				expect(heading).toHaveClass("CcGroupBox-heading");
				const legend = heading.parentElement;
				expect(legend?.tagName).toBe("LEGEND");
				expect(legend?.parentElement).toBe(section);
				// without headingComponent the title is no heading, as before
				const field = screen.getByRole("group", { name: "Contract" });
				expect(within(field).queryByRole("heading")).toBeNull();
				expect(screen.getAllByRole("heading")).toEqual([heading]);
			});

			it("[ISSUE-3462-ITEM-10] the asterisk and the dirty marker follow the heading in the legend, outside the heading's name", () => {
				renderGroupBox(
					<GroupBox label="Attachments" headingComponent="h2" required dirty>
						<button>Upload</button>
					</GroupBox>,
				);
				const group = screen.getByRole("group", {
					name: "Attachments (modified)",
				});
				const heading = within(group).getByRole("heading", { level: 2 });
				expect(heading).toHaveAccessibleName("Attachments");
				expect(heading).toHaveTextContent(/^Attachments$/);
				expect(group.querySelector("legend")?.firstElementChild).toBe(heading);
				expect(heading.nextElementSibling).toHaveClass("CcGroupBox-asterisk");
			});

			it("[ISSUE-3462-ITEM-10] follows headingComponent changing after mount, shows label={0} as a heading, and renders no heading for a frame without a title", () => {
				const { container, rerender } = renderGroupBox(
					<GroupBox label="Videos" headingComponent="h3" />,
				);
				const rerenderWith = (ui: React.ReactElement) =>
					rerender(<ThemeProvider theme={theme}>{ui}</ThemeProvider>);
				expect(
					screen.getByRole("heading", { level: 3, name: "Videos" }),
				).toBeTruthy();

				rerenderWith(<GroupBox label="Videos" headingComponent="h4" />);
				expect(
					screen.getByRole("heading", { level: 4, name: "Videos" }),
				).toBeTruthy();
				expect(screen.queryByRole("heading", { level: 3 })).toBeNull();

				rerenderWith(<GroupBox label="Videos" />);
				expect(screen.queryByRole("heading")).toBeNull();
				expect(screen.getByRole("group", { name: "Videos" })).toBeTruthy();

				rerenderWith(<GroupBox label={0} headingComponent="h3" />);
				expect(
					screen.getByRole("heading", { level: 3, name: "0" }),
				).toBeTruthy();

				rerenderWith(
					<GroupBox label={null} headingComponent="h3" aria-label="Videos" />,
				);
				expect(screen.queryByRole("heading")).toBeNull();
				expect(container.querySelector("legend")).toBeNull();

				// the legend of a modified frame without a title holds only the dot
				rerenderWith(
					<GroupBox
						label={null}
						headingComponent="h3"
						dirty
						aria-label="Videos"
					/>,
				);
				expect(container.querySelector("legend")).not.toBeNull();
				expect(screen.queryByRole("heading")).toBeNull();
			});

			it("[ISSUE-3462-ITEM-10] the heading takes classes.heading and the theme's heading overrides, and theme variants match headingComponent, which does not reach the fieldset", () => {
				const themed = createTheme({
					components: {
						CcGroupBox: {
							styleOverrides: { heading: { color: "rgb(255, 0, 0)" } },
							variants: [
								{
									props: { headingComponent: "h3" },
									style: { outlineStyle: "dotted" },
								},
								{
									props: ({ headingComponent }) =>
										headingComponent === undefined,
									style: { borderTopStyle: "dashed" },
								},
							],
						},
					},
				});
				const { container } = renderGroupBox(
					<>
						<GroupBox
							label="Section"
							headingComponent="h3"
							classes={{ heading: "my-heading" }}
						/>
						<GroupBox label="Field" />
					</>,
					themed,
				);
				const [section, field] = Array.from(
					container.querySelectorAll("fieldset"),
				);
				const heading = within(section).getByRole("heading", {
					name: "Section",
				});
				expect(heading).toHaveClass("my-heading");
				expect(getComputedStyle(heading).color).toBe("rgb(255, 0, 0)");
				expect(getComputedStyle(section).outlineStyle).toBe("dotted");
				expect(getComputedStyle(section).borderTopStyle).toBe("solid");
				expect(getComputedStyle(field).outlineStyle).not.toBe("dotted");
				expect(getComputedStyle(field).borderTopStyle).toBe("dashed");
				expect(section).not.toHaveAttribute("headingcomponent");
			});

			it("[ISSUE-3462-ITEM-10] takes the heading elements h1 to h6 (checked by tsc -p tsconfig-test.json)", () => {
				const boxes = [
					<GroupBox key="h1" label="Page" headingComponent="h1" />,
					<GroupBox key="h6" label="Deep" headingComponent="h6" />,
					// @ts-expect-error the title is a heading or none: no other element
					<GroupBox key="div" label="Plain" headingComponent="div" />,
					// @ts-expect-error the heading is named by its element, as InfoBox's, not by a level
					<GroupBox key="3" label="Section" headingComponent={3} />,
				];
				for (const box of boxes) expect(box.type).toBe(GroupBox);
			});
		});

		describe("[ISSUE-3462-ITEM-11] required", () => {
			const asteriskOf = (group: HTMLElement) =>
				group.querySelector("legend > .CcGroupBox-asterisk");

			it("[ISSUE-3462-ITEM-11] a required frame shows an asterisk after its title, hidden from assistive technology, and is described as required before its other description", () => {
				renderGroupBox(
					<>
						<GroupBox
							label="Attachments"
							required
							aria-describedby="files-error"
						>
							<button>Upload</button>
						</GroupBox>
						<p id="files-error">At least one file is required</p>
					</>,
				);
				const group = screen.getByRole("group", { name: "Attachments" });
				// MUI's asterisk: a thin space and a star after the title
				expect(group.querySelector("legend")?.textContent).toBe(
					"Attachments\u2009*",
				);
				expect(asteriskOf(group)).toHaveAttribute("aria-hidden", "true");
				expect(asteriskOf(group)).toHaveTextContent("*");
				expect(group).toHaveAccessibleDescription(
					"Required At least one file is required",
				);
				// ARIA allows aria-required on neither a group nor a button
				expect(group).not.toHaveAttribute("aria-required");
				expect(screen.getByRole("button")).not.toHaveAttribute("aria-required");
				expect(screen.getByText("Required")).not.toBeVisible();
			});

			it("[ISSUE-3462-ITEM-11] follows required changing after mount, and adds its description only while required", () => {
				const box = (required?: boolean, describedBy?: string) => (
					<ThemeProvider theme={theme}>
						<GroupBox
							label="Attachments"
							required={required}
							aria-describedby={describedBy}
						>
							<button>Upload</button>
						</GroupBox>
						<p id="files-error">At least one file is required</p>
					</ThemeProvider>
				);
				const { rerender } = render(box(false, "files-error"));
				const group = screen.getByRole("group", { name: "Attachments" });
				expect(asteriskOf(group)).toBeNull();
				expect(group.querySelector("legend")?.textContent).toBe("Attachments");
				expect(group).toHaveAccessibleDescription(
					"At least one file is required",
				);

				rerender(box(true, "files-error"));
				expect(screen.getByRole("group", { name: "Attachments" })).toBe(group);
				expect(asteriskOf(group)).not.toBeNull();
				expect(group).toHaveAccessibleDescription(
					"Required At least one file is required",
				);

				rerender(box(true));
				expect(group).toHaveAccessibleDescription("Required");

				rerender(box(undefined));
				expect(asteriskOf(group)).toBeNull();
				expect(group).not.toHaveAttribute("aria-describedby");
				expect(screen.queryByText("Required")).toBeNull();
			});

			it("[ISSUE-3462-ITEM-11] a required frame without a title shows no asterisk and is still described as required", () => {
				renderGroupBox(
					<GroupBox label={null} required aria-labelledby="device-title">
						<h2 id="device-title">Device X</h2>
					</GroupBox>,
				);
				const group = screen.getByRole("group", { name: "Device X" });
				expect(group.querySelector("legend")).toBeNull();
				expect(group).not.toHaveTextContent("*");
				expect(group).toHaveAccessibleDescription("Required");
			});

			it("[ISSUE-3462-ITEM-11] a modified required frame draws the dot after the asterisk, as a MUI field does, and its name says modified", () => {
				renderGroupBox(
					<GroupBox label="Attachments" required dirty>
						<button>Upload</button>
					</GroupBox>,
				);
				const group = screen.getByRole("group", {
					name: "Attachments (modified)",
				});
				const legend = group.querySelector("legend")!;
				// the title's text, then the asterisk, then the dot
				expect(legend.firstChild?.textContent).toBe("Attachments");
				const marks = legend.querySelectorAll("[aria-hidden='true']");
				expect(marks).toHaveLength(2);
				expect(marks[0]).toHaveClass("CcGroupBox-asterisk");
				expect(marks[1]).not.toHaveClass("CcGroupBox-asterisk");
				expect(marks[1]).toBeEmptyDOMElement();
				expect(group).toHaveAccessibleDescription("Required");
			});

			it("[ISSUE-3462-ITEM-11] a modified frame without a title keeps a legend with only the dot, and shows no asterisk there", () => {
				const { container } = renderGroupBox(
					<GroupBox label={null} dirty required>
						<span>c</span>
					</GroupBox>,
				);
				const legend = fieldsetOf(container).querySelector("legend");
				expect(legend).not.toBeNull();
				expect(legend?.querySelector(".CcGroupBox-asterisk")).toBeNull();
				expect(legend?.querySelectorAll("[aria-hidden='true']")).toHaveLength(
					1,
				);
				expect(fieldsetOf(container)).toHaveAccessibleName("(modified)");
			});

			it("[ISSUE-3462-ITEM-11] the asterisk takes classes.asterisk and the theme's asterisk overrides, and sits in the small legend too", () => {
				const themed = createTheme({
					components: {
						CcGroupBox: {
							styleOverrides: { asterisk: { color: "rgb(255, 0, 0)" } },
						},
					},
				});
				renderGroupBox(
					<>
						<GroupBox
							label="Normal"
							required
							classes={{ asterisk: "my-star" }}
						/>
						<GroupBox label="Small" required smallLabel />
					</>,
					themed,
				);
				const normal = asteriskOf(
					screen.getByRole("group", { name: "Normal" }),
				);
				expect(normal).toHaveClass("my-star");
				expect(getComputedStyle(normal!).color).toBe("rgb(255, 0, 0)");
				const small = asteriskOf(screen.getByRole("group", { name: "Small" }));
				expect(small?.parentElement).toHaveClass("CcGroupBox-smallLabel");
				expect(small).not.toHaveClass("my-star");
			});

			it("[ISSUE-3462-ITEM-11] theme variants match required and dirty, false when not set, and neither reaches the fieldset", () => {
				const themed = createTheme({
					components: {
						CcGroupBox: {
							variants: [
								{
									props: { required: true },
									style: { outlineStyle: "dotted" },
								},
								{
									props: { required: false },
									style: { borderTopStyle: "dashed" },
								},
								{
									props: { dirty: true },
									style: { borderBottomStyle: "double" },
								},
								{
									props: { dirty: false },
									style: { borderLeftStyle: "groove" },
								},
							],
						},
					},
				});
				const { container } = renderGroupBox(
					<>
						<GroupBox label="Optional" />
						<GroupBox label="Required" required />
						<GroupBox label="Modified" dirty />
					</>,
					themed,
				);
				const [optional, required, modified] = Array.from(
					container.querySelectorAll("fieldset"),
				);
				expect(getComputedStyle(optional).outlineStyle).not.toBe("dotted");
				expect(getComputedStyle(optional).borderTopStyle).toBe("dashed");
				expect(getComputedStyle(optional).borderBottomStyle).toBe("solid");
				expect(getComputedStyle(optional).borderLeftStyle).toBe("groove");
				expect(getComputedStyle(required).outlineStyle).toBe("dotted");
				expect(getComputedStyle(required).borderTopStyle).toBe("solid");
				expect(getComputedStyle(modified).borderBottomStyle).toBe("double");
				expect(getComputedStyle(modified).borderLeftStyle).toBe("solid");
				for (const fieldset of [optional, required, modified]) {
					expect(fieldset).not.toHaveAttribute("required");
					expect(fieldset).not.toHaveAttribute("dirty");
				}
			});

			it("[ISSUE-3462-ITEM-11] every locale says that a frame is required", async () => {
				await ccI18n.loadLanguages(langs);
				const missing = langs.filter(
					(lng) =>
						!ccI18n.getResource(
							lng.split("-")[0],
							"translation",
							"standalone.group-box.required",
						),
				);
				expect(missing, "locales without the text").toEqual([]);
			});
		});

		describe("[ISSUE-3462-ITEM-13] error and warning", () => {
			/** a palette colour as getComputedStyle reports it */
			const rgb = (color: string) =>
				color.startsWith("#") ? hexToRgb(color) : color;
			const ERROR = rgb(theme.palette.error.main);
			const WARNING = rgb(theme.palette.warning.main);
			const WARNING_TEXT = rgb(
				readableTextColor(theme, theme.palette.warning.main),
			);

			/** the border colour of each side, which must all be the same */
			const borderOf = (fieldset: HTMLElement) => {
				const style = getComputedStyle(fieldset);
				const sides = [
					style.borderTopColor,
					style.borderRightColor,
					style.borderBottomColor,
					style.borderLeftColor,
				];
				expect(new Set(sides).size).toBe(1);
				return sides[0];
			};
			const legendColorOf = (fieldset: HTMLElement) =>
				getComputedStyle(fieldset.querySelector("legend")!).color;

			it("[ISSUE-3462-ITEM-13] a frame in error draws its border and title in the error colour, as an outlined MUI field in error does, and gets the Mui-error class", () => {
				const { container } = renderGroupBox(
					<>
						<GroupBox label="Plain" />
						<GroupBox label="Files" error />
					</>,
				);
				const [plain, files] = Array.from(
					container.querySelectorAll("fieldset"),
				);
				expect(borderOf(plain)).toBe("rgba(0, 0, 0, 0.23)");
				expect(legendColorOf(plain)).not.toBe(ERROR);
				expect(plain).not.toHaveClass("Mui-error");
				expect(borderOf(files)).toBe(ERROR);
				expect(legendColorOf(files)).toBe(ERROR);
				expect(files).toHaveClass("Mui-error");
				expect(files).not.toHaveClass("CcGroupBox-warning");
				// a colour, not a state of the group: nothing reaches the DOM as an attribute
				expect(files).not.toHaveAttribute("error");
				expect(files).not.toHaveAttribute("aria-invalid");
			});

			it("[ISSUE-3462-ITEM-13] a frame with a warning draws its border in the warning colour and its title in the warning's text colour, and error wins over warning", () => {
				// MUI's default orange is too light for text on white
				expect(WARNING_TEXT).not.toBe(WARNING);
				const { container } = renderGroupBox(
					<>
						<GroupBox label="Files" warning />
						<GroupBox label="Both" warning error />
					</>,
				);
				const [warned, both] = Array.from(
					container.querySelectorAll("fieldset"),
				);
				expect(borderOf(warned)).toBe(WARNING);
				expect(legendColorOf(warned)).toBe(WARNING_TEXT);
				expect(warned).toHaveClass("CcGroupBox-warning");
				expect(warned).not.toHaveClass("Mui-error");
				expect(borderOf(both)).toBe(ERROR);
				expect(legendColorOf(both)).toBe(ERROR);
			});

			it("[ISSUE-3462-ITEM-13] the asterisk of a required frame in error takes the error colour, and the dirty dot keeps its own", () => {
				const { container } = renderGroupBox(
					<GroupBox label="Files" required dirty error />,
				);
				const legend = container.querySelector("legend")!;
				expect(
					getComputedStyle(legend.querySelector(".CcGroupBox-asterisk")!).color,
				).toBe(ERROR);
				const dot = legend.querySelector(
					"[aria-hidden='true']:not(.CcGroupBox-asterisk)",
				)!;
				expect(getComputedStyle(dot).backgroundColor).toBe(
					rgb(theme.palette.info.main),
				);
			});

			it("[ISSUE-3462-ITEM-13] follows error and warning changing after mount", () => {
				const { container, rerender } = renderGroupBox(
					<GroupBox label="Files" />,
				);
				const frame = fieldsetOf(container);
				const update = (props: { error?: boolean; warning?: boolean }) =>
					rerender(
						<ThemeProvider theme={theme}>
							<GroupBox label="Files" {...props} />
						</ThemeProvider>,
					);
				update({ error: true });
				expect(borderOf(frame)).toBe(ERROR);
				update({ warning: true });
				expect(borderOf(frame)).toBe(WARNING);
				expect(frame).not.toHaveClass("Mui-error");
				update({});
				expect(borderOf(frame)).toBe("rgba(0, 0, 0, 0.23)");
				expect(frame).not.toHaveClass("CcGroupBox-warning");
			});

			it("[ISSUE-3462-ITEM-13] the state colours outweigh a theme's frame and title colours, and a root override restyles them through the state class", () => {
				const themed = createTheme({
					components: {
						CcGroupBox: {
							styleOverrides: {
								root: {
									borderColor: "rgb(0, 0, 255)",
									"&.CcGroupBox-warning": { borderStyle: "dashed" },
								},
								legend: { color: "rgb(0, 128, 0)" },
							},
						},
					},
				});
				const { container } = renderGroupBox(
					<>
						<GroupBox label="Plain" />
						<GroupBox label="Error" error />
						<GroupBox label="Warning" warning />
					</>,
					themed,
				);
				const [plain, error, warned] = Array.from(
					container.querySelectorAll("fieldset"),
				);
				expect(borderOf(plain)).toBe("rgb(0, 0, 255)");
				expect(legendColorOf(plain)).toBe("rgb(0, 128, 0)");
				expect(borderOf(error)).toBe(ERROR);
				expect(legendColorOf(error)).toBe(ERROR);
				expect(borderOf(warned)).toBe(WARNING);
				expect(legendColorOf(warned)).toBe(WARNING_TEXT);
				expect(getComputedStyle(warned).borderTopStyle).toBe("dashed");
				expect(getComputedStyle(plain).borderTopStyle).toBe("solid");
			});

			it("[ISSUE-3462-ITEM-13] theme variants match error and warning, false when not set", () => {
				const themed = createTheme({
					components: {
						CcGroupBox: {
							variants: [
								{
									props: { error: true },
									style: { outlineStyle: "dotted" },
								},
								{
									props: { error: false },
									style: { borderTopStyle: "dashed" },
								},
								{
									props: { warning: true },
									style: { borderBottomStyle: "double" },
								},
								{
									props: { warning: false },
									style: { borderLeftStyle: "groove" },
								},
							],
						},
					},
				});
				const { container } = renderGroupBox(
					<>
						<GroupBox label="Plain" />
						<GroupBox label="Error" error />
						<GroupBox label="Warning" warning />
					</>,
					themed,
				);
				const [plain, error, warned] = Array.from(
					container.querySelectorAll("fieldset"),
				);
				expect(getComputedStyle(plain).outlineStyle).not.toBe("dotted");
				expect(getComputedStyle(plain).borderTopStyle).toBe("dashed");
				expect(getComputedStyle(plain).borderLeftStyle).toBe("groove");
				expect(getComputedStyle(error).outlineStyle).toBe("dotted");
				expect(getComputedStyle(error).borderTopStyle).toBe("solid");
				expect(getComputedStyle(warned).borderBottomStyle).toBe("double");
				expect(getComputedStyle(warned).borderLeftStyle).toBe("solid");
				for (const fieldset of [plain, error, warned]) {
					expect(fieldset).not.toHaveAttribute("error");
					expect(fieldset).not.toHaveAttribute("warning");
				}
			});
		});

		describe("[ISSUE-3462-ITEM-14] the look of an outlined field", () => {
			const dark = createTheme({ palette: { mode: "dark" } });

			/** an outlined MUI field with a value, so that its label is shrunk into its outline */
			const outlinedFieldOf = (t: Theme) => {
				const { container, unmount } = renderGroupBox(
					<TextField label="Title" defaultValue="Annual report" />,
					t,
				);
				const label = getComputedStyle(container.querySelector("label")!);
				const outline = getComputedStyle(
					container.querySelector(".MuiOutlinedInput-notchedOutline")!,
				);
				const look = {
					outlineColor: outline.borderTopColor,
					labelColor: label.color,
					labelFontSize: label.fontSize,
				};
				unmount();
				return look;
			};

			it("[ISSUE-3462-ITEM-14] draws the border in the colour of an outlined MUI field's outline, from the palette's mode", () => {
				for (const [t, expected] of [
					[theme, "rgba(0, 0, 0, 0.23)"],
					[dark, "rgba(255, 255, 255, 0.23)"],
				] as const) {
					const field = outlinedFieldOf(t);
					expect(field.outlineColor).toBe(expected);
					const { container, unmount } = renderGroupBox(
						<GroupBox label="Attachments" />,
						t,
					);
					const style = getComputedStyle(fieldsetOf(container));
					expect(style.borderTopColor).toBe(field.outlineColor);
					expect(style.borderRightColor).toBe(field.outlineColor);
					expect(style.borderBottomColor).toBe(field.outlineColor);
					expect(style.borderLeftColor).toBe(field.outlineColor);
					unmount();
				}
			});

			it("[ISSUE-3462-ITEM-14] draws the title in the palette's text.secondary, the colour of an outlined MUI field's label, also in a dark palette and a theme's own palette", () => {
				const own = createTheme({
					palette: { text: { secondary: "rgb(1, 2, 3)" } },
				});
				for (const [t, expected] of [
					[theme, "rgba(0, 0, 0, 0.6)"],
					[dark, "rgba(255, 255, 255, 0.7)"],
					[own, "rgb(1, 2, 3)"],
				] as const) {
					const field = outlinedFieldOf(t);
					expect(field.labelColor).toBe(expected);
					const { container, unmount } = renderGroupBox(
						<GroupBox label="Attachments" required headingComponent="h3" />,
						t,
					);
					const legend = container.querySelector("legend")!;
					expect(getComputedStyle(legend).color).toBe(field.labelColor);
					// the heading and the asterisk take the title's colour
					expect(getComputedStyle(legend.querySelector("h3")!).color).toBe(
						field.labelColor,
					);
					expect(
						getComputedStyle(legend.querySelector(".CcGroupBox-asterisk")!)
							.color,
					).toBe(field.labelColor);
					unmount();
				}
			});

			it("[ISSUE-3462-ITEM-14] draws the title at three quarters of the text's size by default, the size of an outlined MUI field's shrunk label, and at the text's size with smallLabel={false}", () => {
				const field = outlinedFieldOf(theme);
				// MUI shrinks the label with transform: scale(0.75), not its font size
				expect(field.labelFontSize).toBe("16px");
				const { container, rerender } = renderGroupBox(
					<GroupBox label="Attachments" />,
				);
				const legend = container.querySelector("legend")!;
				expect(legend).toHaveClass("CcGroupBox-smallLabel");
				expect(getComputedStyle(legend).fontSize).toBe("12px");

				rerender(
					<ThemeProvider theme={theme}>
						<GroupBox label="Attachments" smallLabel={false} />
					</ThemeProvider>,
				);
				expect(container.querySelector("legend")).toBe(legend);
				expect(legend).not.toHaveClass("CcGroupBox-smallLabel");
				expect(getComputedStyle(legend).fontSize).toBe("16px");
			});

			it("[ISSUE-3462-ITEM-14] a theme's root and legend overrides replace the border colour, the title's colour and its size", () => {
				const themed = createTheme({
					components: {
						CcGroupBox: {
							styleOverrides: {
								root: ({ theme }) => ({
									borderColor: theme.palette.divider,
								}),
								legend: { color: "rgb(1, 2, 3)", fontSize: "11px" },
							},
						},
					},
				});
				const { container } = renderGroupBox(
					<>
						<GroupBox label="Default" />
						<GroupBox label="Large" smallLabel={false} />
					</>,
					themed,
				);
				for (const fieldset of Array.from(
					container.querySelectorAll("fieldset"),
				)) {
					expect(getComputedStyle(fieldset).borderTopColor).toBe(
						"rgba(0, 0, 0, 0.12)",
					);
					const legend = getComputedStyle(fieldset.querySelector("legend")!);
					expect(legend.color).toBe("rgb(1, 2, 3)");
					expect(legend.fontSize).toBe("11px");
				}
			});
		});
	});
});
