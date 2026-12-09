import React, { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	within,
} from "@testing-library/react";
import { createTheme, Theme, ThemeProvider } from "@mui/material";
import {
	BaseSelectorData,
	BaseSelectorLoadHandler,
	BaseSelectorProps,
	selectorLocalLoadHandler,
} from "../../src/standalone/Selector/BaseSelector";
import SingleSelect from "../../src/standalone/Selector/SingleSelect";
import ccI18n from "../../src/i18n";
import {
	DistributiveOmit,
	PartialExcept,
} from "../../src/utils/distributiveOmit";
import DialogContextProvider from "../../src/framework/DialogContextProvider";
import {
	configureErrorReporting,
	getErrorReportingConfig,
} from "../../src/framework/ErrorReporting";

// jsdom has "ontouchstart" on window, so TextFieldWithHelp would add its touch
// Clear button next to Autocomplete's own one
vi.mock("../../src/utils/isTouchDevice", () => ({ default: () => false }));

afterEach(async () => {
	cleanup();
	vi.restoreAllMocks();
	if (ccI18n.language !== "en") {
		await act(async () => {
			await ccI18n.changeLanguage("en");
		});
	}
});

const WARNING_COLOR = "rgb(237, 108, 2)";
const theme = createTheme({ palette: { warning: { main: WARNING_COLOR } } });

/** lets the option loads started by the last event settle */
const flush = async () => {
	for (let i = 0; i < 10; i++) await act(() => Promise.resolve());
};

const COUNTRIES: BaseSelectorData[] = [
	{ value: "de", label: "Germany", group: "EU" },
	{ value: "fr", label: "France", group: "EU" },
	{ value: "gb", label: "United Kingdom" },
	{ value: "us", label: "United States", group: "ZZ" },
];
const GERMANY = COUNTRIES[0];
const FRANCE = COUNTRIES[1];
const loadCountries = selectorLocalLoadHandler(COUNTRIES);

const optionTexts = () =>
	screen.queryAllByRole("option").map((option) => option.textContent ?? "");

type SingleProps = BaseSelectorProps<BaseSelectorData, false>;
type HostProps = PartialExcept<
	DistributiveOmit<SingleProps, "selected" | "onSelect">,
	"displaySwitch" | "switchLabel" | "defaultSwitchValue"
> & {
	initial?: BaseSelectorData | null;
	onSel?: (value: BaseSelectorData | null) => void;
};

/** a controlled SingleSelect, labelled "Country", over COUNTRIES */
const Host = ({ initial = null, onSel, ...other }: HostProps) => {
	const [selected, setSelected] = useState<BaseSelectorData | null>(initial);
	return (
		<SingleSelect
			label="Country"
			onLoad={loadCountries}
			{...other}
			selected={selected}
			onSelect={(value) => {
				onSel?.(value);
				setSelected(value);
			}}
		/>
	);
};

const renderUi = (ui: React.ReactElement, t: Theme = theme) =>
	render(<ThemeProvider theme={t}>{ui}</ThemeProvider>);

const combobox = () => screen.getByRole<HTMLInputElement>("combobox");

/** renders, focuses the input (typing needs focus) and opens the list */
const mountOpen = async (ui: React.ReactElement) => {
	const result = renderUi(ui);
	await flush();
	const input = combobox();
	act(() => input.focus());
	fireEvent.mouseDown(input);
	await flush();
	return { input, ...result };
};

const type = async (input: HTMLInputElement, text: string) => {
	fireEvent.change(input, { target: { value: text } });
	await flush();
};

const key = async (input: HTMLInputElement, keyName: string) => {
	fireEvent.keyDown(input, { key: keyName });
	await flush();
};

/** The part of Node's process this file uses (the test config has no Node types) */
interface RejectionEvents {
	listeners(event: "unhandledRejection"): ((reason: unknown) => void)[];
	removeAllListeners(event: "unhandledRejection"): void;
	on(event: "unhandledRejection", listener: (reason: unknown) => void): void;
	off(event: "unhandledRejection", listener: (reason: unknown) => void): void;
}
const nodeProcess = (globalThis as unknown as { process: RejectionEvents })
	.process;

describe("BaseSelector bugs", () => {
	let rejections: unknown[] = [];
	let savedListeners: ((reason: unknown) => void)[] = [];
	const collectRejection = (reason: unknown) => {
		rejections.push(reason);
	};
	beforeEach(() => {
		// unhandled rejections are part of some bugs below: collect them instead of
		// letting Vitest fail the whole run with them
		rejections = [];
		savedListeners = nodeProcess.listeners("unhandledRejection");
		nodeProcess.removeAllListeners("unhandledRejection");
		nodeProcess.on("unhandledRejection", collectRejection);
	});
	afterEach(async () => {
		await new Promise((resolve) => setTimeout(resolve, 0));
		nodeProcess.off("unhandledRejection", collectRejection);
		savedListeners.forEach((listener) =>
			nodeProcess.on("unhandledRejection", listener),
		);
	});
	/** Node reports unhandled rejections once the microtask queue is empty */
	const settleRejections = () =>
		act(() => new Promise((resolve) => setTimeout(resolve, 20)));

	it("[ISSUE-3487-ITEM-1] keeps the selected record when the user tabs through a freeSolo selector", async () => {
		const onSel = vi.fn();
		renderUi(<Host freeSolo initial={GERMANY} onSel={onSel} />);
		await flush();
		const input = combobox();
		act(() => input.focus());
		await flush();
		act(() => input.blur());
		await flush();
		expect(onSel).not.toHaveBeenCalled();
	});

	it("[ISSUE-3487-ITEM-1] does not call onSelect when a freeSolo selector holding a copy of the record is opened and left", async () => {
		// BackendSingleSelect passes such a copy; opening highlights the
		// selection, and leaving the field commits that highlight
		const onSel = vi.fn();
		const { input } = await mountOpen(
			<Host freeSolo initial={{ ...GERMANY }} onSel={onSel} />,
		);
		act(() => input.blur());
		await flush();
		expect(onSel).not.toHaveBeenCalled();
	});

	it("[ISSUE-3487-ITEM-1] keeps the selection when a freeSolo selector is left while Create is highlighted", async () => {
		const onSel = vi.fn();
		const { input } = await mountOpen(
			<Host freeSolo initial={GERMANY} onAddNew={() => null} onSel={onSel} />,
		);
		// ArrowUp wraps to the last entry, Create
		await key(input, "ArrowUp");
		act(() => input.blur());
		await flush();
		expect(onSel).not.toHaveBeenCalled();
	});

	it("[ISSUE-3487-ITEM-1] shows the selection again after a freeSolo selector is left while Create is highlighted", async () => {
		const onAddNew = vi.fn(() => null);
		const { input } = await mountOpen(
			<Host freeSolo initial={GERMANY} onAddNew={onAddNew} />,
		);
		await key(input, "ArrowUp");
		act(() => input.blur());
		await flush();
		expect(input).toHaveValue("Germany");
		expect(onAddNew).not.toHaveBeenCalled();
	});

	it("[ISSUE-3487-ITEM-1] keeps a free-text selection when the user tabs through a freeSolo selector", async () => {
		const onSel = vi.fn();
		renderUi(
			<Host
				freeSolo
				initial={{ value: "Narnia", label: "Narnia", freeSolo: true }}
				onSel={onSel}
			/>,
		);
		await flush();
		const input = combobox();
		expect(input).toHaveValue("Narnia");
		act(() => input.focus());
		act(() => input.blur());
		await flush();
		expect(onSel).not.toHaveBeenCalled();
	});

	it("[ISSUE-3487-ITEM-1] commits typed text as free text when an empty freeSolo selector is left", async () => {
		const onSel = vi.fn();
		const { input } = await mountOpen(<Host freeSolo onSel={onSel} />);
		await type(input, "Narnia");
		act(() => input.blur());
		await flush();
		expect(onSel.mock.calls).toEqual([
			[{ value: "Narnia", label: "Narnia", freeSolo: true }],
		]);
		expect(input).toHaveValue("Narnia");
	});

	it("[ISSUE-3487-ITEM-1] selects the option whose label was typed when an empty freeSolo selector is left", async () => {
		const onSel = vi.fn();
		const { input } = await mountOpen(<Host freeSolo onSel={onSel} />);
		await type(input, "France");
		act(() => input.blur());
		await flush();
		expect(onSel).toHaveBeenCalledTimes(1);
		expect(onSel.mock.calls[0][0]).toBe(FRANCE);
	});

	it("[ISSUE-3487-ITEM-1] keeps typed text that only a disabled option has as its label as free text", async () => {
		const onSel = vi.fn();
		const { input } = await mountOpen(
			<Host
				freeSolo
				onSel={onSel}
				onLoad={() => ({ options: [{ ...FRANCE, isDisabled: true }] })}
			/>,
		);
		await type(input, "France");
		act(() => input.blur());
		await flush();
		expect(onSel.mock.calls).toEqual([
			[{ value: "France", label: "France", freeSolo: true }],
		]);
	});

	it("[ISSUE-3487-ITEM-1] commits the option reached with the arrow keys when a freeSolo selector is left", async () => {
		const onSel = vi.fn();
		const { input } = await mountOpen(
			<Host freeSolo initial={GERMANY} onSel={onSel} />,
		);
		// the list opens on the selection, Germany; ArrowDown moves on to France
		await key(input, "ArrowDown");
		act(() => input.blur());
		await flush();
		expect(onSel).toHaveBeenCalledTimes(1);
		expect(onSel.mock.calls[0][0]).toBe(FRANCE);
	});

	it("[ISSUE-3487-ITEM-2] calls onSelect once when free text is committed with Enter", async () => {
		const onSel = vi.fn();
		const { input } = await mountOpen(<Host freeSolo onSel={onSel} />);
		await type(input, "Narnia");
		await key(input, "Enter");
		expect(onSel.mock.calls).toEqual([
			[{ value: "Narnia", label: "Narnia", freeSolo: true }],
		]);
	});

	it("[ISSUE-3487-ITEM-2] calls onSelect once when a freeSolo selector's option is clicked", async () => {
		const onSel = vi.fn();
		const { input } = await mountOpen(<Host freeSolo onSel={onSel} />);
		await type(input, "Ger");
		fireEvent.click(screen.getByRole("option", { name: "Germany" }));
		await flush();
		expect(onSel).toHaveBeenCalledTimes(1);
		expect(onSel.mock.calls[0][0]).toBe(GERMANY);
	});

	it("[ISSUE-3487-ITEM-2] calls onSelect once when a freeSolo selector's option is clicked after the pointer moved over it", async () => {
		const onSel = vi.fn();
		const { input } = await mountOpen(<Host freeSolo onSel={onSel} />);
		await type(input, "Ger");
		const germany = screen.getByRole("option", { name: "Germany" });
		fireEvent.mouseMove(germany);
		fireEvent.click(germany);
		await flush();
		expect(onSel.mock.calls).toEqual([[GERMANY]]);
		expect(input).toHaveValue("Germany");
	});

	it("[ISSUE-3487-ITEM-2] calls onSelect once when a freeSolo selector's option is picked with the arrow keys and Enter", async () => {
		const onSel = vi.fn();
		const { input } = await mountOpen(<Host freeSolo onSel={onSel} />);
		await type(input, "Ger");
		// the list starts with the typed text as free text, then Germany
		await key(input, "ArrowDown");
		await key(input, "ArrowDown");
		await key(input, "Enter");
		expect(onSel.mock.calls).toEqual([[GERMANY]]);
	});

	it("[ISSUE-3487-ITEM-2] calls onSelect once, with the created record, when Create is clicked in a freeSolo selector", async () => {
		const onSel = vi.fn();
		const created = { value: "nr", label: "Narnia" };
		const { input } = await mountOpen(
			<Host freeSolo onSel={onSel} onAddNew={() => Promise.resolve(created)} />,
		);
		await type(input, "Nar");
		fireEvent.click(screen.getByText("Create"));
		await flush();
		expect(onSel.mock.calls).toEqual([[created]]);
	});

	it("[ISSUE-3487-ITEM-2] still commits the option reached with the arrow keys when a freeSolo selector is left after a pick", async () => {
		const onSel = vi.fn();
		const { input } = await mountOpen(<Host freeSolo onSel={onSel} />);
		await type(input, "Ger");
		fireEvent.click(screen.getByRole("option", { name: "Germany" }));
		await flush();
		act(() => input.focus());
		fireEvent.mouseDown(input);
		await flush();
		// the list opens on the selection, Germany; ArrowDown moves on to France
		await key(input, "ArrowDown");
		act(() => input.blur());
		await flush();
		expect(onSel.mock.calls).toEqual([[GERMANY], [FRANCE]]);
	});

	it("[ISSUE-3487-ITEM-3] ends loading and handles the rejection when onLoad rejects", async () => {
		await mountOpen(
			<Host onLoad={() => Promise.reject(new Error("network down"))} />,
		);
		await settleRejections();
		expect(document.body).not.toHaveTextContent("Loading…");
		expect(rejections).toEqual([]);
	});

	it("[ISSUE-3487-ITEM-3] handles a rejecting onAddNew", async () => {
		const onSel = vi.fn();
		await mountOpen(
			<Host
				initial={GERMANY}
				onSel={onSel}
				onAddNew={() => Promise.reject(new Error("dialog crashed"))}
			/>,
		);
		fireEvent.click(screen.getByText("Create"));
		await flush();
		await settleRejections();
		expect(onSel).not.toHaveBeenCalled();
		expect(rejections).toEqual([]);
	});

	it("[ISSUE-3487-ITEM-3] says in the list's status that the options could not be loaded, and logs the failure once", async () => {
		const consoleError = vi
			.spyOn(console, "error")
			.mockImplementation(() => {});
		const failure = new Error("network down");
		await mountOpen(<Host onLoad={() => Promise.reject(failure)} />);
		expect(screen.getByRole("status")).toHaveTextContent(
			"The options could not be loaded.",
		);
		expect(optionTexts()).toEqual([]);
		// both loads at mount fail: the older one is dropped
		expect(consoleError.mock.calls).toEqual([
			["[Components-Care] [BaseSelector] onLoad failed:", failure],
		]);
	});

	it("[ISSUE-3487-ITEM-3] fails the load the same way when onLoad throws", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		await mountOpen(
			<Host
				onLoad={() => {
					throw new Error("bad query");
				}}
			/>,
		);
		await settleRejections();
		expect(screen.getByRole("status")).toHaveTextContent(
			"The options could not be loaded.",
		);
		expect(rejections).toEqual([]);
	});

	it("[ISSUE-3487-ITEM-3] says that the options could not be loaded above the entries the list still has", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		await mountOpen(
			<Host
				initial={GERMANY}
				onLoad={() => Promise.reject(new Error("network down"))}
				onAddNew={() => null}
			/>,
		);
		expect(optionTexts()).toEqual([
			"The options could not be loaded.",
			"Create",
			"Germany",
		]);
		expect(
			screen.getByRole("option", { name: "The options could not be loaded." }),
		).toHaveAttribute("aria-disabled", "true");
		expect(screen.getByRole("option", { name: "Create" })).toHaveAttribute(
			"aria-disabled",
			"false",
		);
	});

	it("[ISSUE-3487-ITEM-3] says that the options could not be loaded in a freeSolo selector without other entries", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		await mountOpen(
			<Host
				freeSolo
				onLoad={() => Promise.reject(new Error("network down"))}
			/>,
		);
		expect(optionTexts()).toEqual(["The options could not be loaded."]);
	});

	it("[ISSUE-3487-ITEM-3] lists the options again once a later load succeeds", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		let fail = true;
		const { input } = await mountOpen(
			<Host
				onLoad={(search) =>
					fail
						? Promise.reject(new Error("network down"))
						: loadCountries(search)
				}
			/>,
		);
		expect(screen.getByRole("status")).toHaveTextContent(
			"The options could not be loaded.",
		);
		fail = false;
		await type(input, "Fr");
		expect(optionTexts()).toEqual(["France"]);
		expect(document.body).not.toHaveTextContent("could not be loaded");
	});

	it("[ISSUE-3487-ITEM-3] drops the failure of a load that a newer one replaced", async () => {
		const consoleError = vi
			.spyOn(console, "error")
			.mockImplementation(() => {});
		const onLoad =
			vi.fn<BaseSelectorLoadHandler<BaseSelectorData>>(loadCountries);
		const { input } = await mountOpen(<Host onLoad={onLoad} />);
		let rejectOlder: (reason: unknown) => void = () => {};
		onLoad.mockImplementationOnce(
			() =>
				new Promise((_resolve, reject) => {
					rejectOlder = reject;
				}),
		);
		await type(input, "G");
		await type(input, "Fr");
		act(() => rejectOlder(new Error("late failure")));
		await flush();
		await settleRejections();
		expect(optionTexts()).toEqual(["France"]);
		expect(document.body).not.toHaveTextContent("could not be loaded");
		expect(consoleError).not.toHaveBeenCalled();
		expect(rejections).toEqual([]);
	});

	it("[ISSUE-3487-ITEM-3] keeps the selection, reports the error and shows it in an error dialog when onAddNew rejects", async () => {
		const configBefore = { ...getErrorReportingConfig() };
		const report = vi.fn();
		configureErrorReporting({ report, shouldReport: () => true });
		try {
			const onSel = vi.fn();
			const failure = new Error("dialog crashed");
			const { input } = await mountOpen(
				<DialogContextProvider>
					<Host
						initial={GERMANY}
						onSel={onSel}
						onAddNew={() => Promise.reject(failure)}
					/>
				</DialogContextProvider>,
			);
			fireEvent.click(screen.getByText("Create"));
			await flush();
			expect(await screen.findByRole("dialog")).toHaveTextContent(
				"dialog crashed",
			);
			expect(report.mock.calls).toEqual([
				[failure, expect.objectContaining({ source: "BaseSelector.onAddNew" })],
			]);
			expect(onSel).not.toHaveBeenCalled();
			expect(input).toHaveValue("Germany");
		} finally {
			configureErrorReporting(configBefore);
		}
	});

	it("[ISSUE-3487-ITEM-3] logs a rejecting onAddNew's error to the console outside a DialogContext", async () => {
		const consoleError = vi
			.spyOn(console, "error")
			.mockImplementation(() => {});
		const failure = new Error("dialog crashed");
		await mountOpen(<Host onAddNew={() => Promise.reject(failure)} />);
		fireEvent.click(screen.getByText("Create"));
		await flush();
		expect(consoleError.mock.calls).toEqual([
			["[Components-Care] [BaseSelector.onAddNew]", failure],
		]);
	});

	it("[ISSUE-3487-ITEM-3] commits nothing when onAddNew rejects in a freeSolo selector", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const onSel = vi.fn();
		const { input } = await mountOpen(
			<Host
				freeSolo
				onSel={onSel}
				onAddNew={() => Promise.reject(new Error("dialog crashed"))}
			/>,
		);
		await type(input, "Nar");
		fireEvent.click(screen.getByText("Create"));
		await flush();
		await settleRejections();
		expect(onSel).not.toHaveBeenCalled();
		expect(rejections).toEqual([]);
	});

	it("[ISSUE-3487-ITEM-17] names the combobox and its listbox with the label, with and without a selection", async () => {
		renderUi(<Host />);
		await flush();
		expect(screen.getByRole("combobox", { name: "Country" })).toBe(combobox());
		cleanup();
		const { input } = await mountOpen(<Host initial={GERMANY} />);
		expect(screen.getByRole("combobox", { name: "Country" })).toBe(input);
		expect(
			screen.getByRole("listbox", { name: "Country" }),
		).toBeInTheDocument();
	});

	it("[ISSUE-3487-ITEM-17] ties the label to the input that has the autocompleteId", async () => {
		const { input } = await mountOpen(<Host autocompleteId="country-input" />);
		expect(input).toHaveAttribute("id", "country-input");
		const label = screen.getByText("Country").closest("label");
		expect(label).toHaveAttribute("for", "country-input");
		expect(label).toHaveAttribute("id", "country-input-label");
		expect(screen.getByRole("listbox")).toHaveAttribute(
			"aria-labelledby",
			"country-input-label",
		);
	});

	it("[ISSUE-3487-ITEM-17] names each of several selectors without autocompleteId by its own label", async () => {
		renderUi(
			<>
				<Host />
				<Host label="Country of birth" initial={GERMANY} />
			</>,
		);
		await flush();
		const [first, second] = screen.getAllByRole("combobox");
		expect(first.id).not.toBe(second.id);
		expect(screen.getByRole("combobox", { name: "Country" })).toBe(first);
		expect(screen.getByRole("combobox", { name: "Country of birth" })).toBe(
			second,
		);
	});

	it("[ISSUE-3487-ITEM-17] names the combobox by its label when autocompleteId is empty", async () => {
		renderUi(<Host autocompleteId="" />);
		await flush();
		expect(combobox().id).not.toBe("");
		expect(screen.getByRole("combobox", { name: "Country" })).toBe(combobox());
	});

	it("[ISSUE-3487-ITEM-18] exposes grouped options inside groups named by their header", async () => {
		await mountOpen(<Host grouped noGroupLabel="Other" />);
		const eu = screen.getByRole("group", { name: "EU" });
		expect(
			within(eu)
				.getAllByRole("option")
				.map((option) => option.textContent),
		).toEqual(["Germany", "France"]);
		// a <ul>/<li> between the listbox and its options must not be exposed as a list
		screen.getAllByRole("option").forEach((option) => {
			const parent = option.parentElement?.closest("[role], ul, li");
			expect(parent?.getAttribute("role")).toMatch(/^(group|listbox)$/);
		});
	});

	it("[ISSUE-3487-ITEM-18] names every group by its header and leaves no list between the listbox and the options", async () => {
		await mountOpen(<Host grouped noGroupLabel="Other" />);
		const optionsOf = (name: string) =>
			within(screen.getByRole("group", { name }))
				.getAllByRole("option")
				.map((option) => option.textContent);
		expect(optionsOf("Other")).toEqual(["United Kingdom"]);
		expect(optionsOf("ZZ")).toEqual(["United States"]);
		const listbox = screen.getByRole("listbox");
		screen.getAllByRole("option").forEach((option) => {
			for (
				let element = option.parentElement;
				element && element !== listbox;
				element = element.parentElement
			) {
				if (/^(UL|OL|LI)$/.test(element.tagName))
					expect(element.getAttribute("role")).toMatch(
						/^(group|presentation|none)$/,
					);
			}
		});
	});

	it("[ISSUE-3487-ITEM-18] keeps MUI's group header and list, which the theme's MuiAutocomplete overrides style", async () => {
		const themed = createTheme({
			components: {
				MuiAutocomplete: {
					styleOverrides: {
						groupLabel: { color: "rgb(1, 2, 3)" },
						groupUl: { marginLeft: 7 },
					},
				},
			},
		});
		await mountOpen(
			<ThemeProvider theme={themed}>
				<Host grouped />
			</ThemeProvider>,
		);
		const group = screen.getByRole("group", { name: "EU" });
		const header = document.getElementById(
			group.getAttribute("aria-labelledby") ?? "",
		);
		expect(header).toHaveClass("MuiAutocomplete-groupLabel");
		expect(group).toHaveClass("MuiAutocomplete-groupUl");
		expect(getComputedStyle(header as HTMLElement).color).toBe("rgb(1, 2, 3)");
		expect(getComputedStyle(group).marginLeft).toBe("7px");
	});
});
