import { afterEach, describe, expect, it, vi } from "vitest";
import React from "react";
import {
	cleanup,
	fireEvent,
	render,
	screen,
	within,
} from "@testing-library/react";
import { ThemeProvider, createTheme, MenuItem } from "@mui/material";
import { computeAccessibleName } from "dom-accessibility-api";
import TextFieldWithHelp from "../../src/standalone/UIKit/TextFieldWithHelp";

// jsdom has "ontouchstart" on window, so isTouchDevice() is true unless mocked;
// the flag lets one file cover both kinds of device
const env = vi.hoisted(() => ({ touch: true }));
vi.mock("../../src/utils/isTouchDevice", () => ({
	default: () => env.touch,
}));

const theme = createTheme();
const wrap = (ui: React.ReactNode) =>
	render(<ThemeProvider theme={theme}>{ui}</ThemeProvider>);

afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
	env.touch = true;
});

const noop = () => {};

/** names of the buttons inside the field, in DOM order */
const buttonNames = (root: HTMLElement = document.body) =>
	within(root)
		.queryAllByRole("button")
		.map((button) => computeAccessibleName(button));

describe("TextFieldWithHelp", () => {
	describe("label and MUI states", () => {
		it("[ISSUE-3483-ITEM-18] names the input from aria-label instead of putting it on the root div", async () => {
			wrap(<TextFieldWithHelp aria-label="Search" value="" onChange={noop} />);
			await screen.findByRole("textbox");
			// slotProps.htmlInput["aria-label"] works today; aria-label on the
			// component is what an app reaches for first
			expect(
				document.querySelector(".MuiFormControl-root"),
			).not.toHaveAttribute("aria-label");
			expect(screen.getByRole("textbox", { name: "Search" })).toBeTruthy();
		});
	});

	describe("the input's name from aria-label and aria-labelledby", () => {
		const root = () => document.querySelector(".MuiFormControl-root");

		it("[ISSUE-3483-ITEM-18] names the input from aria-labelledby instead of putting it on the root div", async () => {
			wrap(
				<>
					<h2 id="serials">Serial numbers</h2>
					<TextFieldWithHelp
						aria-labelledby="serials"
						value=""
						onChange={noop}
					/>
				</>,
			);
			expect(
				await screen.findByRole("textbox", { name: "Serial numbers" }),
			).toHaveAttribute("aria-labelledby", "serials");
			expect(root()).not.toHaveAttribute("aria-labelledby");
		});

		it("[ISSUE-3483-ITEM-18] keeps what slotProps.htmlInput sets, as an object or a function, and follows a new aria-label", async () => {
			const { rerender } = wrap(
				<TextFieldWithHelp
					aria-label="Option 1"
					value=""
					onChange={noop}
					slotProps={{ htmlInput: { maxLength: 10 } }}
				/>,
			);
			expect(
				await screen.findByRole("textbox", { name: "Option 1" }),
			).toHaveAttribute("maxlength", "10");
			rerender(
				<ThemeProvider theme={theme}>
					<TextFieldWithHelp
						aria-label="Option 2"
						value=""
						onChange={noop}
						slotProps={{ htmlInput: () => ({ maxLength: 20 }) }}
					/>
				</ThemeProvider>,
			);
			expect(screen.getByRole("textbox", { name: "Option 2" })).toHaveAttribute(
				"maxlength",
				"20",
			);
		});

		it("[ISSUE-3483-ITEM-18] lets an aria-label in slotProps.htmlInput win over the component's", async () => {
			wrap(
				<TextFieldWithHelp
					aria-label="Search"
					value=""
					onChange={noop}
					slotProps={{ htmlInput: { "aria-label": "Find devices" } }}
				/>,
			);
			expect(
				await screen.findByRole("textbox", { name: "Find devices" }),
			).toBeTruthy();
			expect(root()).not.toHaveAttribute("aria-label");
		});

		it("[ISSUE-3483-ITEM-18] names a multiline field's textarea", async () => {
			wrap(
				<TextFieldWithHelp
					aria-label="Notes"
					multiline
					value=""
					onChange={noop}
				/>,
			);
			const textarea = await screen.findByRole("textbox", { name: "Notes" });
			expect(textarea.tagName).toBe("TEXTAREA");
		});

		it("[ISSUE-3483-ITEM-18] names a native select from aria-label and aria-labelledby", async () => {
			const { rerender } = wrap(
				<TextFieldWithHelp
					aria-label="Status"
					select
					value="a"
					onChange={noop}
					disableClearable
					slotProps={{ select: { native: true } }}
				>
					<option value="a">A</option>
				</TextFieldWithHelp>,
			);
			expect(
				(await screen.findByRole("combobox", { name: "Status" })).tagName,
			).toBe("SELECT");
			rerender(
				<ThemeProvider theme={theme}>
					<span id="status-heading">Device status</span>
					<TextFieldWithHelp
						aria-labelledby="status-heading"
						select
						value="a"
						onChange={noop}
						disableClearable
						slotProps={{ select: { native: true } }}
					>
						<option value="a">A</option>
					</TextFieldWithHelp>
				</ThemeProvider>,
			);
			expect(
				screen.getByRole("combobox", { name: "Device status" }).tagName,
			).toBe("SELECT");
			expect(root()).not.toHaveAttribute("aria-labelledby");
		});

		it("[ISSUE-3483-ITEM-18] names a select's combobox from aria-label", async () => {
			wrap(
				<TextFieldWithHelp
					aria-label="Status"
					select
					value="active"
					onChange={noop}
				>
					<MenuItem value="active">Active</MenuItem>
				</TextFieldWithHelp>,
			);
			expect(
				await screen.findByRole("combobox", { name: "Status" }),
			).toBeTruthy();
			expect(root()).not.toHaveAttribute("aria-label");
		});

		it("[ISSUE-3483-ITEM-18] names a select's combobox and its list from aria-labelledby, as MUI's labelId does", async () => {
			wrap(
				<>
					<span id="status-heading">Device status</span>
					<TextFieldWithHelp
						aria-labelledby="status-heading"
						select
						value="active"
						onChange={noop}
					>
						<MenuItem value="active">Active</MenuItem>
					</TextFieldWithHelp>
				</>,
			);
			const combobox = await screen.findByRole("combobox", {
				name: "Device status",
			});
			expect(root()).not.toHaveAttribute("aria-labelledby");
			fireEvent.mouseDown(combobox);
			expect(
				await screen.findByRole("listbox", { name: "Device status" }),
			).toBeTruthy();
		});

		it("[ISSUE-3483-ITEM-18] lets slotProps.select.labelId win over aria-labelledby, and keeps a select's label without either", async () => {
			const { rerender } = wrap(
				<>
					<span id="status-heading">Device status</span>
					<span id="status-hint">Current status</span>
					<TextFieldWithHelp
						aria-labelledby="status-heading"
						select
						value="active"
						onChange={noop}
						slotProps={{ select: { labelId: "status-hint" } }}
					>
						<MenuItem value="active">Active</MenuItem>
					</TextFieldWithHelp>
				</>,
			);
			expect(
				await screen.findByRole("combobox", { name: "Current status" }),
			).toBeTruthy();
			rerender(
				<ThemeProvider theme={theme}>
					<TextFieldWithHelp
						label="Status"
						select
						value="active"
						onChange={noop}
					>
						<MenuItem value="active">Active</MenuItem>
					</TextFieldWithHelp>
				</ThemeProvider>,
			);
			expect(screen.getByRole("combobox", { name: "Status" })).toBeTruthy();
		});
	});

	describe("which fields show the Clear button", () => {
		it("[ISSUE-3483-ITEM-1] shows none in a select without customHandleClear", async () => {
			wrap(
				<TextFieldWithHelp label="Status" select value="active" onChange={noop}>
					<MenuItem value="active">Active</MenuItem>
				</TextFieldWithHelp>,
			);
			await screen.findByRole("combobox", { name: "Status" });
			expect(screen.queryByRole("button", { name: "Clear" })).toBeNull();
		});

		it("[ISSUE-3483-ITEM-2] shows none while the field is read-only", async () => {
			const seen: string[] = [];
			wrap(
				<>
					<TextFieldWithHelp
						label="Invoice"
						value="R-1"
						onChange={(e) => seen.push(e.target.value)}
						slotProps={{ input: { readOnly: true } }}
					/>
					<TextFieldWithHelp
						label="Number"
						value="42"
						onChange={(e) => seen.push(e.target.value)}
						slotProps={{ htmlInput: { readOnly: true } }}
					/>
				</>,
			);
			await screen.findByRole("textbox", { name: "Invoice" });
			expect(buttonNames()).toEqual([]);
		});

		it("[ISSUE-3483-ITEM-2] shows none while the input is disabled through slotProps, and shows it once the input is editable", async () => {
			const Field = ({ locked }: { locked: boolean }) => (
				<ThemeProvider theme={theme}>
					<TextFieldWithHelp
						label="Total"
						value="120"
						onChange={noop}
						slotProps={{ input: { disabled: locked } }}
					/>
					<TextFieldWithHelp
						label="Net"
						value="100"
						onChange={noop}
						slotProps={{ htmlInput: () => ({ disabled: locked }) }}
					/>
				</ThemeProvider>
			);
			const { rerender } = render(<Field locked />);
			expect(
				await screen.findByRole("textbox", { name: "Total" }),
			).toBeDisabled();
			expect(screen.getByRole("textbox", { name: "Net" })).toBeDisabled();
			expect(buttonNames()).toEqual([]);
			rerender(<Field locked={false} />);
			expect(buttonNames()).toEqual(["Clear", "Clear"]);
		});

		it("[ISSUE-3483-ITEM-7] shows the Clear button for a defaultValue, before anything is typed", async () => {
			wrap(<TextFieldWithHelp label="About" defaultValue="abc" />);
			expect(await screen.findByRole("textbox", { name: "About" })).toHaveValue(
				"abc",
			);
			expect(screen.queryByRole("button", { name: "Clear" })).not.toBeNull();
		});

		it("[ISSUE-3483-ITEM-7] shows the Clear button for the number 0", async () => {
			wrap(
				<TextFieldWithHelp
					label="Count"
					type="number"
					value={0}
					onChange={noop}
				/>,
			);
			expect(
				await screen.findByRole("spinbutton", { name: "Count" }),
			).toHaveValue(0);
			expect(screen.queryByRole("button", { name: "Clear" })).not.toBeNull();
		});

		it("[ISSUE-3483-ITEM-7] keeps the Clear button while an owner rejects emptying the field", async () => {
			// the owner keeps its value, so the field goes on showing "abc"
			wrap(<TextFieldWithHelp label="Name" value="abc" onChange={noop} />);
			const input = await screen.findByRole("textbox", { name: "Name" });
			fireEvent.change(input, { target: { value: "" } });
			expect(input).toHaveValue("abc");
			expect(screen.queryByRole("button", { name: "Clear" })).not.toBeNull();
		});

		it("[ISSUE-3483-ITEM-7] shows no Clear button while an owner keeps the field empty", async () => {
			// e.g. a letter typed into IntegerInputField
			wrap(<TextFieldWithHelp label="Quantity" value="" onChange={noop} />);
			const input = await screen.findByRole("textbox", { name: "Quantity" });
			fireEvent.change(input, { target: { value: "a" } });
			expect(input).toHaveValue("");
			expect(screen.queryByRole("button", { name: "Clear" })).toBeNull();
		});

		it("[ISSUE-3483-ITEM-7] follows the value prop", async () => {
			const { rerender } = wrap(
				<TextFieldWithHelp label="Count" value="abc" onChange={noop} />,
			);
			await screen.findByRole("textbox", { name: "Count" });
			expect(screen.queryByRole("button", { name: "Clear" })).not.toBeNull();
			rerender(
				<ThemeProvider theme={theme}>
					<TextFieldWithHelp label="Count" value="" onChange={noop} />
				</ThemeProvider>,
			);
			expect(screen.queryByRole("button", { name: "Clear" })).toBeNull();
			rerender(
				<ThemeProvider theme={theme}>
					<TextFieldWithHelp label="Count" value={0} onChange={noop} />
				</ThemeProvider>,
			);
			expect(screen.queryByRole("button", { name: "Clear" })).not.toBeNull();
		});

		it("[ISSUE-3483-ITEM-7] shows the Clear button for a value set through slotProps.htmlInput", async () => {
			// as BaseSelector sets the text of its input
			wrap(
				<>
					<TextFieldWithHelp
						label="Country"
						onChange={noop}
						slotProps={{ htmlInput: { value: "Germany" } }}
					/>
					<TextFieldWithHelp
						label="City"
						onChange={noop}
						slotProps={{ htmlInput: () => ({ value: "Berlin" }) }}
					/>
				</>,
			);
			expect(
				await screen.findByRole("textbox", { name: "Country" }),
			).toHaveValue("Germany");
			expect(screen.getByRole("textbox", { name: "City" })).toHaveValue(
				"Berlin",
			);
			expect(screen.getAllByRole("button", { name: "Clear" })).toHaveLength(2);
		});

		it("[ISSUE-3483-ITEM-7] follows what an uncontrolled field holds", async () => {
			const onChange = vi.fn();
			wrap(
				<TextFieldWithHelp
					label="About"
					defaultValue="abc"
					onChange={onChange}
				/>,
			);
			const input = await screen.findByRole("textbox", { name: "About" });
			fireEvent.change(input, { target: { value: "" } });
			expect(screen.queryByRole("button", { name: "Clear" })).toBeNull();
			fireEvent.change(input, { target: { value: "x" } });
			fireEvent.click(screen.getByRole("button", { name: "Clear" }));
			expect(input).toHaveValue("");
			expect(onChange).toHaveBeenCalledTimes(3);
			expect(screen.queryByRole("button", { name: "Clear" })).toBeNull();
		});
	});

	describe("the default clear", () => {
		it("[ISSUE-3483-ITEM-1] raises no error when Clear is tapped in a select", async () => {
			const errors: string[] = [];
			const onError = (event: ErrorEvent) => {
				errors.push(String(event.error));
				event.preventDefault();
			};
			window.addEventListener("error", onError);
			const onChange = vi.fn();
			try {
				wrap(
					<TextFieldWithHelp
						label="Status"
						select
						value="active"
						onChange={onChange}
					>
						<MenuItem value="active">Active</MenuItem>
						<MenuItem value="retired">Retired</MenuItem>
					</TextFieldWithHelp>,
				);
				await screen.findByRole("combobox", { name: "Status" });
				// a select either has no Clear, or one that works
				const clear = screen.queryByRole("button", { name: "Clear" });
				if (clear) fireEvent.click(clear);
			} finally {
				window.removeEventListener("error", onError);
			}
			expect(errors).toEqual([]);
		});
	});

	describe("customHandleClear", () => {
		it("[ISSUE-3483-ITEM-1] clears a select through customHandleClear", async () => {
			const custom = vi.fn();
			const onChange = vi.fn();
			wrap(
				<TextFieldWithHelp
					label="Status"
					select
					value="active"
					onChange={onChange}
					customHandleClear={custom}
				>
					<MenuItem value="active">Active</MenuItem>
				</TextFieldWithHelp>,
			);
			fireEvent.click(await screen.findByRole("button", { name: "Clear" }));
			expect(custom).toHaveBeenCalledTimes(1);
			expect(onChange).not.toHaveBeenCalled();
		});

		it("[ISSUE-3483-ITEM-1] calls customHandleClear when the input ref is not set", async () => {
			// an htmlInput slot that does not pass its ref on to the <input>
			const NoRefInput = function NoRefInput(
				props: React.ComponentProps<"input">,
			) {
				return <input {...props} ref={undefined} />;
			};
			const custom = vi.fn();
			const errors: string[] = [];
			const onError = (event: ErrorEvent) => {
				errors.push(String(event.error));
				event.preventDefault();
			};
			window.addEventListener("error", onError);
			try {
				wrap(
					<TextFieldWithHelp
						label="Name"
						value="abc"
						onChange={noop}
						customHandleClear={custom}
						slots={{ htmlInput: NoRefInput }}
					/>,
				);
				await screen.findByRole("textbox", { name: "Name" });
				fireEvent.click(screen.getByRole("button", { name: "Clear" }));
			} finally {
				window.removeEventListener("error", onError);
			}
			expect(errors).toEqual([]);
			expect(custom).toHaveBeenCalledTimes(1);
		});
	});

	describe("refs and slotProps", () => {
		it("[ISSUE-3483-ITEM-10] passes slotProps.formHelperText on to the helper text", async () => {
			wrap(
				<TextFieldWithHelp
					label="Name"
					value=""
					onChange={noop}
					helperText="hint"
					slotProps={{ formHelperText: { role: "status" } }}
				/>,
			);
			await screen.findByRole("textbox", { name: "Name" });
			expect(screen.getByRole("status")).toHaveTextContent("hint");
		});

		it("[ISSUE-3483-ITEM-10] passes slotProps.select on to the select", async () => {
			wrap(
				<TextFieldWithHelp
					label="Status"
					select
					value="a"
					onChange={noop}
					disableClearable
					slotProps={{ select: { native: true } }}
				>
					<option value="a">A</option>
					<option value="b">B</option>
				</TextFieldWithHelp>,
			);
			await screen.findAllByText("Status");
			expect(document.querySelectorAll("select")).toHaveLength(1);
		});

		it("[ISSUE-3483-ITEM-10] passes slotProps.root on to the root", async () => {
			wrap(
				<TextFieldWithHelp
					label="Name"
					value=""
					onChange={noop}
					dirty
					slotProps={{ root: { className: "mine" } }}
				/>,
			);
			await screen.findByRole("textbox", { name: /^Name/ });
			const root = document.querySelector(".MuiFormControl-root");
			expect(root).toHaveClass("mine");
			// the field's own root props stay
			expect(root).toHaveAttribute("data-cc-dirty", "true");
		});

		it("[ISSUE-3483-ITEM-10] passes a slot given as a function on, called with the field's state", async () => {
			wrap(
				<TextFieldWithHelp
					label="Name"
					value=""
					onChange={noop}
					helperText="hint"
					error
					slotProps={{
						formHelperText: (state) => ({
							role: state.error ? "alert" : "status",
						}),
					}}
				/>,
			);
			await screen.findByRole("textbox", { name: "Name" });
			expect(screen.getByRole("alert")).toHaveTextContent("hint");
		});

		it("[ISSUE-3483-ITEM-10] passes the chosen option on to a select's onChange, as MUI's Select does", async () => {
			const onChange = vi.fn();
			wrap(
				<TextFieldWithHelp
					label="Status"
					select
					name="status"
					value="active"
					onChange={onChange}
				>
					<MenuItem value="active">Active</MenuItem>
					<MenuItem value="retired">Retired</MenuItem>
				</TextFieldWithHelp>,
			);
			fireEvent.mouseDown(
				await screen.findByRole("combobox", { name: "Status" }),
			);
			fireEvent.click(await screen.findByRole("option", { name: "Retired" }));
			expect(onChange).toHaveBeenCalledTimes(1);
			const [event, child] = onChange.mock.calls[0] as [
				React.ChangeEvent<HTMLInputElement>,
				React.ReactElement<{ value: string }>,
			];
			expect(event.target).toMatchObject({ name: "status", value: "retired" });
			expect(React.isValidElement(child)).toBe(true);
			expect(child.props.value).toBe("retired");
		});
	});

	describe("the info button", () => {
		it("[ISSUE-3485-ITEM-8] calls openInfo, and its click does not reach the field's onClick", async () => {
			const openInfo = vi.fn();
			const onClick = vi.fn();
			wrap(
				<TextFieldWithHelp
					label="Name"
					value=""
					onChange={noop}
					openInfo={openInfo}
					onClick={onClick}
				/>,
			);
			fireEvent.click(
				await screen.findByRole("button", { name: "More information" }),
			);
			expect(openInfo).toHaveBeenCalledTimes(1);
			expect(onClick).not.toHaveBeenCalled();
			// a click elsewhere in the field still reaches it
			fireEvent.click(screen.getByRole("textbox", { name: "Name" }));
			expect(onClick).toHaveBeenCalledTimes(1);
		});
	});
});

describe("TextFieldWithHelp: the input's description", () => {
	it.each([
		["the field's id", "timeout"],
		["a generated id", undefined],
	] as const)(
		"[ISSUE-3484-ITEM-33] an aria-describedby in slotProps.htmlInput is added after the helper text, with %s",
		async (_, id) => {
			wrap(
				<>
					<TextFieldWithHelp
						id={id}
						label="Timeout"
						value="30"
						onChange={noop}
						helperText="Between 1 and 60"
						slotProps={{ htmlInput: { "aria-describedby": "unit" } }}
					/>
					<span id="unit">seconds</span>
				</>,
			);
			const input = await screen.findByRole("textbox", { name: "Timeout" });
			if (id) expect(input.id).toBe(id);
			expect(input).toHaveAccessibleDescription("Between 1 and 60 seconds");
		},
	);

	it("[ISSUE-3484-ITEM-33] keeps the helper text when slotProps.htmlInput is a function", async () => {
		wrap(
			<>
				<TextFieldWithHelp
					label="Timeout"
					value="30"
					onChange={noop}
					helperText="Between 1 and 60"
					slotProps={{ htmlInput: () => ({ "aria-describedby": "unit" }) }}
				/>
				<span id="unit">seconds</span>
			</>,
		);
		const input = await screen.findByRole("textbox", { name: "Timeout" });
		expect(input).toHaveAccessibleDescription("Between 1 and 60 seconds");
	});

	it("[ISSUE-3484-ITEM-33] keeps the helper text in a select's description", async () => {
		wrap(
			<>
				<TextFieldWithHelp
					label="Status"
					select
					value="active"
					onChange={noop}
					helperText="Who can see it"
					slotProps={{ htmlInput: { "aria-describedby": "note" } }}
				>
					<MenuItem value="active">Active</MenuItem>
				</TextFieldWithHelp>
				<span id="note">Changes apply tomorrow</span>
			</>,
		);
		const combobox = await screen.findByRole("combobox", { name: "Status" });
		expect(combobox).toHaveAccessibleDescription(
			"Who can see it Changes apply tomorrow",
		);
	});

	it("[ISSUE-3484-ITEM-33] names the helper text once when slotProps.htmlInput already references it", async () => {
		wrap(
			<>
				<span id="unit">seconds</span>
				<TextFieldWithHelp
					id="timeout"
					label="Timeout"
					value="30"
					onChange={noop}
					helperText="Between 1 and 60"
					slotProps={{
						htmlInput: { "aria-describedby": "unit timeout-helper-text" },
					}}
				/>
			</>,
		);
		const input = await screen.findByRole("textbox", { name: "Timeout" });
		expect(input).toHaveAttribute(
			"aria-describedby",
			"unit timeout-helper-text",
		);
	});

	it("[ISSUE-3484-ITEM-33] without helper text only the given ids describe the input, and without them only the helper text", async () => {
		wrap(
			<>
				<TextFieldWithHelp
					label="Timeout"
					value="30"
					onChange={noop}
					slotProps={{ htmlInput: { "aria-describedby": "unit" } }}
				/>
				<span id="unit">seconds</span>
				<TextFieldWithHelp
					label="Retries"
					value="3"
					onChange={noop}
					helperText="At most 5"
				/>
			</>,
		);
		expect(
			await screen.findByRole("textbox", { name: "Timeout" }),
		).toHaveAttribute("aria-describedby", "unit");
		expect(
			screen.getByRole("textbox", { name: "Retries" }),
		).toHaveAccessibleDescription("At most 5");
	});

	it.each([
		["an empty", ""],
		["an undefined", undefined],
	] as const)(
		"[ISSUE-3484-ITEM-33] %s aria-describedby in slotProps.htmlInput keeps the helper text",
		async (_, describedBy) => {
			wrap(
				<TextFieldWithHelp
					label="Retries"
					value="3"
					onChange={noop}
					helperText="At most 5"
					slotProps={{ htmlInput: { "aria-describedby": describedBy } }}
				/>,
			);
			expect(
				await screen.findByRole("textbox", { name: "Retries" }),
			).toHaveAccessibleDescription("At most 5");
		},
	);
});
