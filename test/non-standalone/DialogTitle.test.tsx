import React from "react";
import { describe, it, expect, vi, afterEach, beforeAll } from "vitest";
import {
	render,
	screen,
	fireEvent,
	cleanup,
	act,
	within,
} from "@testing-library/react";
import { Dialog, ThemeProvider, createTheme } from "@mui/material";
import ccI18n from "../../src/i18n";
import { waitForCcI18n } from "../waitForCcI18n";
import { DialogTitle } from "../../src/non-standalone/Dialog/DialogTitle";

beforeAll(async () => {
	await waitForCcI18n();
});
afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
});

const closeButton = () => screen.getByRole("button", { name: "Close" });
/** the names of the buttons in the element, in DOM order */
const buttonNames = (element: Element) =>
	within(element as HTMLElement)
		.getAllByRole("button")
		.map((b) => b.getAttribute("aria-label") ?? b.textContent);
/** the element the dialog's aria-labelledby points at */
const dialogLabel = () =>
	document.getElementById(
		screen.getByRole("dialog").getAttribute("aria-labelledby") ?? "",
	);

describe("DialogTitle", () => {
	it("shows the children and a close button named Close that calls onClose once", () => {
		const onClose = vi.fn();
		render(<DialogTitle onClose={onClose}>My Title</DialogTitle>);
		expect(screen.getByText("My Title")).toBeInTheDocument();
		fireEvent.click(closeButton());
		expect(onClose).toHaveBeenCalledTimes(1);
	});

	it("renders the close button only while onClose is set, and noTitle as a root class", () => {
		const { container, rerender } = render(
			<DialogTitle onClose={() => {}}>Title</DialogTitle>,
		);
		const root = () => container.firstElementChild;
		expect(root()).not.toHaveClass("CcDialogTitle-noTitle");
		rerender(<DialogTitle>Title</DialogTitle>);
		expect(screen.queryByRole("button")).toBeNull();
		rerender(
			<DialogTitle onClose={() => {}} noTitle>
				Other
			</DialogTitle>,
		);
		expect(screen.getByText("Other")).toBeInTheDocument();
		expect(closeButton()).toBeInTheDocument();
		expect(root()).toHaveClass("CcDialogTitle-noTitle");
		rerender(<DialogTitle onClose={() => {}}>Other</DialogTitle>);
		expect(root()).not.toHaveClass("CcDialogTitle-noTitle");
	});

	it("puts className and classes on their slots", () => {
		const { container } = render(
			<DialogTitle
				onClose={() => {}}
				className="own"
				classes={{
					root: "r",
					textWrapper: "tw",
					text: "t",
					closeButton: "cb",
				}}
			>
				My Title
			</DialogTitle>,
		);
		expect(container.firstElementChild).toHaveClass("r", "own");
		expect(screen.getByText("My Title")).toHaveClass("t");
		expect(screen.getByText("My Title").parentElement).toHaveClass("tw");
		expect(closeButton()).toHaveClass("cb");
	});

	it("takes theme defaultProps for CcDialogTitle; a prop beats the default", () => {
		const theme = createTheme({
			components: {
				CcDialogTitle: {
					defaultProps: { noTitle: true, className: "fromTheme" },
				},
			},
		});
		const { container, rerender } = render(
			<ThemeProvider theme={theme}>
				<DialogTitle>Title</DialogTitle>
			</ThemeProvider>,
		);
		expect(container.firstElementChild).toHaveClass(
			"fromTheme",
			"CcDialogTitle-noTitle",
		);
		rerender(
			<ThemeProvider theme={theme}>
				<DialogTitle noTitle={false}>Title</DialogTitle>
			</ThemeProvider>,
		);
		expect(container.firstElementChild).not.toHaveClass(
			"CcDialogTitle-noTitle",
		);
	});

	it("names the close button in the current language", async () => {
		try {
			await act(() => ccI18n.changeLanguage("de"));
			render(<DialogTitle onClose={() => {}}>Titel</DialogTitle>);
			expect(
				screen.getByRole("button", { name: "Schließen" }),
			).toBeInTheDocument();
		} finally {
			await act(() => ccI18n.changeLanguage("en"));
		}
	});

	it("names the MUI Dialog it is placed in", () => {
		render(
			<Dialog open>
				<DialogTitle>My Title</DialogTitle>
			</Dialog>,
		);
		expect(screen.getByRole("dialog")).toHaveAccessibleName("My Title");
		expect(dialogLabel()).toHaveTextContent("My Title");
	});

	it("[ISSUE-3497-ITEM-11] calls onClose without arguments", () => {
		const onClose = vi.fn();
		render(<DialogTitle onClose={onClose}>My Title</DialogTitle>);
		fireEvent.click(closeButton());
		expect(onClose).toHaveBeenCalledWith();
	});

	it("[ISSUE-3497-ITEM-11] calls the onClose passed last", () => {
		const first = vi.fn();
		const second = vi.fn();
		const { rerender } = render(
			<DialogTitle onClose={first}>My Title</DialogTitle>,
		);
		rerender(<DialogTitle onClose={second}>My Title</DialogTitle>);
		fireEvent.click(closeButton());
		expect({ first: first.mock.calls, second: second.mock.calls }).toEqual({
			first: [],
			second: [[]],
		});
	});

	it("[ISSUE-3497-ITEM-13] the element naming the dialog holds only the title: no close button, no second heading", () => {
		render(
			<Dialog open>
				<DialogTitle onClose={() => {}}>My Title</DialogTitle>
			</Dialog>,
		);
		// jsdom leaves the button out of the name; Chromium says "My Title Close"
		const label = dialogLabel();
		expect({
			buttonInLabel: !!label?.querySelector("button"),
			headings: within(screen.getByRole("dialog"))
				.getAllByRole("heading")
				.map((h) => h.tagName),
		}).toEqual({ buttonInLabel: false, headings: ["H2"] });
	});

	it("[ISSUE-3503-ITEM-18] shows action in the title row after the heading and before the close button, outside the element naming the dialog", () => {
		const { rerender } = render(
			<Dialog open>
				<DialogTitle
					onClose={() => {}}
					classes={{ action: "act" }}
					action={<button type="button">Open in new tab</button>}
				>
					My Title
				</DialogTitle>
			</Dialog>,
		);
		const action = screen.getByRole("button", { name: "Open in new tab" });
		expect({
			buttons: within(screen.getByRole("dialog"))
				.getAllByRole("button")
				.map((b) => b.getAttribute("aria-label") ?? b.textContent),
			inLabel: !!dialogLabel()?.contains(action),
			slotClass: !!action.parentElement?.classList.contains("act"),
		}).toEqual({
			buttons: ["Open in new tab", "Close"],
			inLabel: false,
			slotClass: true,
		});
		expect(screen.getByRole("dialog")).toHaveAccessibleName("My Title");
		rerender(
			<Dialog open>
				<DialogTitle onClose={() => {}} classes={{ action: "act" }}>
					My Title
				</DialogTitle>
			</Dialog>,
		);
		expect(document.querySelector(".act")).toBeNull();
	});

	it("[ISSUE-3503-ITEM-18] with noTitle, action is shown beside the close button and does not name the dialog", () => {
		render(
			<Dialog open>
				<DialogTitle
					noTitle
					onClose={() => {}}
					action={<button type="button">Act</button>}
				>
					{null}
				</DialogTitle>
			</Dialog>,
		);
		expect(
			within(screen.getByRole("dialog"))
				.getAllByRole("button")
				.map((b) => b.getAttribute("aria-label") ?? b.textContent),
		).toEqual(["Act", "Close"]);
		expect(dialogLabel()).toBeNull();
	});

	it("[FOLLOWUP-DIALOG-TITLE-ACTION] the controls slot holds the action and the close button, apart from the heading, and takes classes.controls", () => {
		render(
			<Dialog open>
				<DialogTitle
					onClose={() => {}}
					classes={{ controls: "ctl" }}
					action={<button type="button">Act</button>}
				>
					My Title
				</DialogTitle>
			</Dialog>,
		);
		const controls = document.querySelector(".ctl");
		expect({
			buttons: controls && buttonNames(controls),
			heading: !!controls?.querySelector("h2"),
		}).toEqual({ buttons: ["Act", "Close"], heading: false });
	});

	it("[ISSUE-3497-ITEM-14] with noTitle the dialog is not named by the close button and has no empty heading", () => {
		render(
			<Dialog open>
				<DialogTitle noTitle onClose={() => {}}>
					{null}
				</DialogTitle>
			</Dialog>,
		);
		// Chromium names this dialog "Close"
		expect({
			buttonInLabel: !!dialogLabel()?.querySelector("button"),
			emptyHeadings: within(screen.getByRole("dialog"))
				.queryAllByRole("heading")
				.filter((h) => !h.textContent?.trim()).length,
		}).toEqual({ buttonInLabel: false, emptyHeadings: 0 });
	});

	it("[ISSUE-3497-ITEM-14] with noTitle the children are shown outside any heading; a title shown later is the heading that names the dialog", () => {
		const { rerender } = render(
			<Dialog open>
				<DialogTitle noTitle onClose={() => {}}>
					<span>icon</span>
				</DialogTitle>
			</Dialog>,
		);
		expect(screen.getByText("icon")).toBeInTheDocument();
		expect(
			within(screen.getByRole("dialog")).queryAllByRole("heading"),
		).toHaveLength(0);
		expect(dialogLabel()).toBeNull();
		rerender(
			<Dialog open>
				<DialogTitle onClose={() => {}}>My Title</DialogTitle>
			</Dialog>,
		);
		expect(screen.getByRole("dialog")).toHaveAccessibleName("My Title");
		expect(
			within(screen.getByRole("dialog")).getByRole("heading"),
		).toHaveTextContent(/^My Title$/);
	});

	it("[ISSUE-3497-ITEM-21] an id keeps the dialog named by the title", () => {
		render(
			<Dialog open>
				<DialogTitle
					// @ts-expect-error id is no longer a prop: the Dialog's aria-labelledby sets the heading's id
					id="custom"
				>
					My Title
				</DialogTitle>
			</Dialog>,
		);
		expect(screen.getByRole("dialog")).toHaveAccessibleName("My Title");
	});

	it("[ISSUE-3497-ITEM-21] the Dialog's aria-labelledby is the heading's id, and the title names the dialog", () => {
		render(
			<Dialog open aria-labelledby="custom">
				<DialogTitle onClose={() => {}}>My Title</DialogTitle>
			</Dialog>,
		);
		expect(
			within(screen.getByRole("dialog")).getByRole("heading"),
		).toHaveAttribute("id", "custom");
		expect(screen.getByRole("dialog")).toHaveAccessibleName("My Title");
	});
});
