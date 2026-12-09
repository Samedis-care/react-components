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
import userEvent from "@testing-library/user-event";
import { Typography } from "@mui/material";
import { createMemoryHistory, MemoryHistory } from "history";
import { setFrameworkHistory } from "../../src/framework/History";
import DialogContextProvider, {
	DialogContextType,
	useDialogContext,
} from "../../src/framework/DialogContextProvider";
import ccI18n from "../../src/i18n";
import {
	showConfirmDialog,
	showConfirmDialogBool,
	showErrorDialog,
	showInfoDialog,
} from "../../src/non-standalone/Dialog/Utils";
import { ConfirmDialog } from "../../src/non-standalone/Dialog/ConfirmDialog";
import { ErrorDialog } from "../../src/non-standalone/Dialog/ErrorDialog";
import { InfoDialog } from "../../src/non-standalone/Dialog/InfoDialog";
import { InputDialog } from "../../src/non-standalone/Dialog/InputDialog";
import { FormDialog } from "../../src/non-standalone/Dialog/FormDialog";
import type {
	IDialogButtonConfig,
	IDialogConfigConfirm,
	IDialogConfigInput,
} from "../../src/non-standalone/Dialog/Types";
import FullFormDialog from "../../src/backend-components/Form/FormDialog";
import { runInNewContext } from "node:vm";
import ValidationError from "../../src/backend-components/Form/ValidationError";
import {
	configureErrorReporting,
	getErrorReportingConfig,
} from "../../src/framework/ErrorReporting";

let history: MemoryHistory;

beforeEach(() => {
	history = createMemoryHistory();
	setFrameworkHistory(history);
});

afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
});

let ctx: DialogContextType;

const Grab = () => {
	ctx = useDialogContext();
	return null;
};

const mount = () =>
	render(
		<DialogContextProvider>
			<Grab />
		</DialogContextProvider>,
	);

/** lets pending handler continuations and their state updates settle */
const flush = async () => {
	for (let i = 0; i < 10; i++) await act(() => Promise.resolve());
};

const push = (dialog: React.ReactNode) =>
	act(() => {
		ctx[0](dialog);
	});

const btn = (name: string) => screen.getByRole("button", { name });

/** all mounted dialogs, including the ones a dialog on top hides */
const dialogEls = () =>
	Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"]'));

const dialogCount = () => dialogEls().length;

/** the title texts of the mounted dialogs, bottom to top */
const openTitles = () =>
	dialogEls().map(
		(d) =>
			document.getElementById(d.getAttribute("aria-labelledby") ?? "")
				?.textContent,
	);
const escape = () =>
	fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
/** MUI counts a click as a backdrop click when mousedown hit the same element */
const backdrop = () => {
	const container = document.querySelector(".MuiDialog-container");
	if (!container) throw new Error("no dialog container");
	fireEvent.mouseDown(container);
	fireEvent.click(container);
};

const confirmProps = {
	title: "Delete records?",
	message: "Really delete 3 entries?",
	textButtonYes: "Yes",
	textButtonNo: "No",
};

const inputProps = (
	overrides: Partial<IDialogConfigInput> = {},
): IDialogConfigInput => ({
	title: "Rename",
	message: "Enter a new name",
	textButtonYes: "Save",
	textButtonNo: "Cancel",
	textFieldLabel: "Name",
	textFieldPlaceholder: "e.g. Pump",
	textFieldValidator: () => true,
	handlerButtonYes: vi.fn(),
	handlerButtonNo: vi.fn(),
	...overrides,
});

describe("showConfirmDialogBool and showConfirmDialog through the dialog", () => {
	it("[ISSUE-3497-ITEM-4] showConfirmDialog resolves with undefined on Yes and rejects with undefined on No", async () => {
		mount();
		let yesValue: unknown = "pending";
		act(() => {
			void showConfirmDialog(ctx[0], confirmProps).then((v: unknown) => {
				yesValue = v;
			});
		});
		fireEvent.click(btn("Yes"));
		await flush();

		let noReason: unknown = "pending";
		act(() => {
			showConfirmDialog(ctx[0], confirmProps).catch((e: unknown) => {
				noReason = e;
			});
		});
		fireEvent.click(btn("No"));
		await flush();
		expect({ yes: typeof yesValue, no: typeof noReason }).toEqual({
			yes: "undefined",
			no: "undefined",
		});
	});

	it("[ISSUE-3497-ITEM-2] code after await showConfirmDialogBool / showConfirmDialog navigates", async () => {
		const alert = vi.spyOn(window, "alert").mockImplementation(() => {});
		mount();
		act(() => {
			void (async () => {
				if (await showConfirmDialogBool(ctx[0], confirmProps))
					history.push("/bool");
			})();
		});
		fireEvent.click(btn("Yes"));
		await flush();
		expect(history.location.pathname).toBe("/bool");

		act(() => {
			void showConfirmDialog(ctx[0], confirmProps).then(() =>
				history.push("/plain"),
			);
		});
		fireEvent.click(btn("Yes"));
		await flush();
		expect(history.location.pathname).toBe("/plain");
		expect(alert).not.toHaveBeenCalled();
	});

	it("[ISSUE-3497-ITEM-2] code awaiting a promise that a pushed ConfirmDialog's handler resolves navigates", async () => {
		const alert = vi.spyOn(window, "alert").mockImplementation(() => {});
		mount();
		act(() => {
			void (async () => {
				const leave = await new Promise<boolean>((resolve) => {
					ctx[0](
						<ConfirmDialog
							{...confirmProps}
							handlerButtonYes={() => resolve(true)}
							handlerButtonNo={() => resolve(false)}
						/>,
					);
				});
				if (leave) history.push("/target");
			})();
		});
		fireEvent.click(btn("Yes"));
		await flush();
		expect({
			path: history.location.pathname,
			alerts: alert.mock.calls.length,
			open: dialogCount(),
		}).toEqual({ path: "/target", alerts: 0, open: 0 });
	});
});

describe("ErrorDialog / InfoDialog buttons", () => {
	it("[ISSUE-3497-ITEM-1] a dialog pushed from an InfoDialog button handler stays open; the InfoDialog closes", async () => {
		mount();
		push(
			<InfoDialog
				title="First"
				message="f"
				buttons={[
					{
						text: "Next",
						onClick: () => {
							void showInfoDialog(ctx[0], { title: "Second", message: "s" });
						},
					},
				]}
			/>,
		);
		fireEvent.click(btn("Next"));
		await flush();
		expect(openTitles()).toEqual(["Second"]);
	});

	it("[ISSUE-3497-ITEM-1] a dialog pushed while an async button handler runs stays open when the handler ends", async () => {
		mount();
		let release!: () => void;
		push(
			<InfoDialog
				title="First"
				message="f"
				buttons={[
					{
						text: "Save",
						onClick: () =>
							new Promise<void>((resolve) => {
								release = resolve;
							}),
					},
				]}
			/>,
		);
		fireEvent.click(btn("Save"));
		await flush();
		act(() => {
			void showErrorDialog(ctx[0], "Background error");
		});
		act(() => release());
		await flush();
		expect(openTitles()).toEqual(["An error occurred"]);
	});

	it.each([
		[
			"an InfoDialog button",
			() => (
				<InfoDialog
					title="Done"
					message="m"
					buttons={[{ text: "Go", onClick: () => history.push("/target") }]}
				/>
			),
		],
		[
			"ConfirmDialog's handlerButtonYes",
			() => (
				<ConfirmDialog
					{...confirmProps}
					textButtonYes="Go"
					handlerButtonYes={() => history.push("/target")}
					handlerButtonNo={() => {}}
				/>
			),
		],
	])(
		"[ISSUE-3497-ITEM-2] navigate() in %s navigates and closes the dialog",
		async (_label, make) => {
			const alert = vi.spyOn(window, "alert").mockImplementation(() => {});
			mount();
			push(make());
			fireEvent.click(btn("Go"));
			await flush();
			expect({
				path: history.location.pathname,
				alerts: alert.mock.calls.length,
				open: dialogCount(),
			}).toEqual({ path: "/target", alerts: 0, open: 0 });
		},
	);
});

/** The part of Node's process this file uses (the test config has no Node types) */
interface RejectionEvents {
	listeners(event: "unhandledRejection"): ((reason: unknown) => void)[];
	removeAllListeners(event: "unhandledRejection"): void;
	on(event: "unhandledRejection", listener: (reason: unknown) => void): void;
	off(event: "unhandledRejection", listener: (reason: unknown) => void): void;
}
const nodeProcess = (globalThis as unknown as { process: RejectionEvents })
	.process;

describe("rejected button handlers", () => {
	let rejections: unknown[] = [];
	let savedListeners: ((reason: unknown) => void)[] = [];
	const collectRejection = (reason: unknown) => {
		rejections.push(reason);
	};
	beforeEach(() => {
		// the unhandled rejections are the bug: collect them instead of letting
		// Vitest fail the whole run with them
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

	it("[ISSUE-3497-ITEM-3] a rejecting InfoDialog button handler keeps the dialog open and is not an unhandled rejection", async () => {
		mount();
		const onClose = vi.fn();
		push(
			<InfoDialog
				title="T"
				message="M"
				onClose={onClose}
				buttons={[
					{
						text: "Save",
						onClick: () => Promise.reject(new Error("save failed")),
					},
				]}
			/>,
		);
		fireEvent.click(btn("Save"));
		await flush();
		await settleRejections();
		// the error shows in an error dialog over the dialog
		expect(openTitles()).toEqual(["T", "An error occurred"]);
		expect(screen.getByRole("dialog")).toHaveTextContent("save failed");
		fireEvent.click(btn("OK"));
		await flush();
		expect({
			open: dialogCount(),
			enabled: !btn("Save").hasAttribute("aria-disabled"),
			onClose: onClose.mock.calls.length,
			unhandled: rejections.map(String),
		}).toEqual({ open: 1, enabled: true, onClose: 0, unhandled: [] });
	});

	it("[ISSUE-3497-ITEM-3] a rejecting FormDialog button handler is not an unhandled rejection", async () => {
		mount();
		push(
			<FormDialog
				title="T"
				message="M"
				inputs={null}
				onClose={vi.fn()}
				buttons={[
					{
						text: "Save",
						onClick: () => Promise.reject(new Error("save failed")),
					},
				]}
			/>,
		);
		fireEvent.click(btn("Save"));
		await flush();
		await settleRejections();
		expect(rejections.map(String)).toEqual([]);
	});

	it("[ISSUE-3497-ITEM-3] a rejecting FormDialog button handler keeps the dialog open with its inputs and shows the error over it", async () => {
		mount();
		const onClose = vi.fn();
		push(
			<FormDialog
				title="T"
				message="M"
				inputs={<input aria-label="Name" defaultValue="Pump" />}
				onClose={onClose}
				buttons={[
					{
						text: "Save",
						onClick: () => Promise.reject(new Error("save failed")),
					},
				]}
			/>,
		);
		fireEvent.change(screen.getByRole("textbox", { name: "Name" }), {
			target: { value: "Pump 2" },
		});
		fireEvent.click(btn("Save"));
		await flush();
		await settleRejections();
		expect(openTitles()).toEqual(["T", "An error occurred"]);
		expect(screen.getByRole("dialog")).toHaveTextContent("save failed");
		fireEvent.click(btn("OK"));
		await flush();
		expect({
			open: openTitles(),
			value: screen.getByRole<HTMLInputElement>("textbox", { name: "Name" })
				.value,
			enabled: !btn("Save").hasAttribute("aria-disabled"),
			onClose: onClose.mock.calls.length,
		}).toEqual({
			open: ["T"],
			value: "Pump 2",
			enabled: true,
			onClose: 0,
		});
	});

	it("[ISSUE-3497-ITEM-3] a ConfirmDialog handler that throws keeps the dialog open and shows the error over it", async () => {
		mount();
		push(
			<ConfirmDialog
				{...confirmProps}
				handlerButtonYes={() => {
					throw new Error("no permission");
				}}
				handlerButtonNo={() => {}}
			/>,
		);
		fireEvent.click(btn("Yes"));
		await flush();
		await settleRejections();
		expect({
			open: openTitles(),
			unhandled: rejections.map(String),
		}).toEqual({
			open: ["Delete records?", "An error occurred"],
			unhandled: [],
		});
		expect(screen.getByRole("dialog")).toHaveTextContent("no permission");
	});

	it.each([
		[
			"ErrorDialog",
			"ErrorDialog.onClick",
			(onClick: () => Promise<void>) => (
				<ErrorDialog
					title="T"
					message="M"
					buttons={[{ text: "Save", onClick }]}
				/>
			),
		],
		[
			"FormDialog",
			"FormDialog.onClick",
			(onClick: () => Promise<void>) => (
				<FormDialog
					title="T"
					message="M"
					inputs={null}
					buttons={[{ text: "Save", onClick }]}
				/>
			),
		],
	])(
		"[ISSUE-3497-ITEM-3] %s reports a rejected handler's error to the error reporter",
		async (_label, source, make) => {
			const configBefore = { ...getErrorReportingConfig() };
			const report = vi.fn();
			configureErrorReporting({ report, shouldReport: () => true });
			try {
				mount();
				const failure = new Error("save failed");
				push(make(() => Promise.reject(failure)));
				fireEvent.click(btn("Save"));
				await flush();
				expect(report.mock.calls).toEqual([
					[failure, expect.objectContaining({ source })],
				]);
			} finally {
				configureErrorReporting(configBefore);
			}
		},
	);

	it("[ISSUE-3497-ITEM-3] rendered outside a DialogContext, a rejected handler's error is logged to the console", async () => {
		const consoleError = vi
			.spyOn(console, "error")
			.mockImplementation(() => {});
		const failure = new Error("save failed");
		render(
			<ErrorDialog
				title="T"
				message="M"
				onClose={vi.fn()}
				buttons={[{ text: "Save", onClick: () => Promise.reject(failure) }]}
			/>,
		);
		fireEvent.click(btn("Save"));
		await flush();
		await settleRejections();
		expect(consoleError).toHaveBeenCalledWith(
			"[Components-Care] [ErrorDialog.onClick]",
			failure,
		);
		expect({
			open: openTitles(),
			unhandled: rejections.map(String),
		}).toEqual({ open: ["T"], unhandled: [] });
	});
});

describe("InputDialog and showInputDialog", () => {
	it("[ISSUE-3497-ITEM-25] Enter in the field submits the value", async () => {
		const user = userEvent.setup();
		mount();
		const yes = vi.fn();
		push(<InputDialog {...inputProps({ handlerButtonYes: yes })} />);
		await user.type(
			screen.getByRole("textbox", { name: "Name" }),
			"Pump{Enter}",
		);
		expect(yes).toHaveBeenCalledWith("Pump");
	});

	it("[ISSUE-3497-ITEM-8] an InputDialog pushed from another InputDialog's Save handler starts with an empty field", () => {
		mount();
		push(
			<InputDialog
				{...inputProps({
					title: "First",
					handlerButtonYes: () =>
						ctx[0](<InputDialog {...inputProps({ title: "Second" })} />),
				})}
			/>,
		);
		fireEvent.change(screen.getByRole("textbox"), {
			target: { value: "carry" },
		});
		fireEvent.click(btn("Save"));
		expect(screen.getByRole("dialog")).toHaveAccessibleName("Second");
		expect(screen.getByRole("textbox")).toHaveValue("");
	});
});

describe("InputDialog validation", () => {
	it("[ISSUE-3497-ITEM-16] a value the validator rejects is identified in text, not by color only", () => {
		mount();
		push(
			<InputDialog
				{...inputProps({ textFieldValidator: (v) => v.length >= 3 })}
			/>,
		);
		const input = screen.getByRole("textbox", { name: "Name" });
		fireEvent.change(input, { target: { value: "ab" } });
		fireEvent.click(btn("Save"));
		expect(input).toHaveAttribute("aria-invalid", "true");
		expect(input).toHaveAccessibleDescription();
	});

	it("[ISSUE-3497-ITEM-16] the field is described by textFieldErrorText while the validator rejects its value", () => {
		mount();
		push(
			<InputDialog
				{...inputProps({
					textFieldValidator: (v) => v.length >= 3,
					textFieldErrorText: "Enter at least 3 characters",
				})}
			/>,
		);
		const input = screen.getByRole("textbox", { name: "Name" });
		expect(input).toHaveAttribute("aria-invalid", "false");
		expect(input).not.toHaveAttribute("aria-describedby");

		fireEvent.change(input, { target: { value: "ab" } });
		expect(input).toHaveAttribute("aria-invalid", "true");
		expect(input).toHaveAccessibleDescription("Enter at least 3 characters");

		fireEvent.change(input, { target: { value: "abc" } });
		expect(input).toHaveAttribute("aria-invalid", "false");
		expect(input).not.toHaveAttribute("aria-describedby");
		expect(
			screen.queryByText("Enter at least 3 characters"),
		).not.toBeInTheDocument();
	});

	it.each([
		["without textFieldErrorText", undefined],
		["with an empty textFieldErrorText", ""],
	])(
		"[ISSUE-3497-ITEM-16] %s the error text is the translated default",
		(_label, textFieldErrorText) => {
			mount();
			push(
				<InputDialog
					{...inputProps({
						textFieldValidator: () => false,
						textFieldErrorText,
					})}
				/>,
			);
			fireEvent.click(btn("Save"));
			expect(
				screen.getByRole("textbox", { name: "Name" }),
			).toHaveAccessibleDescription(
				ccI18n.t("non-standalone.dialog.input-dialog.invalid"),
			);
			expect(
				ccI18n.t("non-standalone.dialog.input-dialog.invalid"),
			).not.toMatch(/input-dialog/);
		},
	);

	it("[ISSUE-3497-ITEM-16] a rejected Yes keeps the dialog open and moves focus to the field", () => {
		mount();
		const yes = vi.fn();
		push(
			<InputDialog
				{...inputProps({
					textFieldValidator: (v) => v === "pump@example.com",
					handlerButtonYes: yes,
				})}
			/>,
		);
		const input = screen.getByRole("textbox", { name: "Name" });
		// never typed: the empty value is rejected too
		btn("Save").focus();
		fireEvent.click(btn("Save"));
		expect(input).toHaveFocus();
		expect(input).toHaveAttribute("aria-invalid", "true");

		fireEvent.change(input, { target: { value: "pump@example" } });
		btn("Save").focus();
		fireEvent.click(btn("Save"));
		expect(input).toHaveFocus();
		expect(yes).not.toHaveBeenCalled();
		expect(openTitles()).toEqual(["Rename"]);

		fireEvent.change(input, { target: { value: "pump@example.com" } });
		fireEvent.click(btn("Save"));
		expect(yes).toHaveBeenCalledWith("pump@example.com");
		expect(openTitles()).toEqual([]);
	});
});

describe("InputDialog: a validator replaced after mount", () => {
	/** rendered without pushDialog, its validator closing over names that load later */
	const props = (taken: string[], handlerButtonYes = vi.fn()) =>
		inputProps({
			textFieldValidator: (v) => !taken.includes(v),
			textFieldErrorText: "The name is taken",
			handlerButtonYes,
		});

	it("[ISSUE-3497-ITEM-29] rendered with a validator that now accepts the value, the field shows no error text and Yes calls the handler", () => {
		const yes = vi.fn();
		const { rerender } = render(<InputDialog {...props(["Pump"], yes)} />);
		const input = screen.getByRole("textbox", { name: "Name" });
		fireEvent.change(input, { target: { value: "Pump" } });
		expect(input).toHaveAttribute("aria-invalid", "true");
		expect(input).toHaveAccessibleDescription("The name is taken");

		rerender(<InputDialog {...props([], yes)} />);
		expect(input).toHaveAttribute("aria-invalid", "false");
		expect(input).not.toHaveAttribute("aria-describedby");
		expect(screen.queryByText("The name is taken")).not.toBeInTheDocument();

		fireEvent.click(btn("Save"));
		expect(yes).toHaveBeenCalledExactlyOnceWith("Pump");
	});

	it("[ISSUE-3497-ITEM-29] rendered with a validator that now rejects the value, the field shows the error text at once and Yes does not call the handler", () => {
		const yes = vi.fn();
		const { rerender } = render(<InputDialog {...props([], yes)} />);
		const input = screen.getByRole("textbox", { name: "Name" });
		fireEvent.change(input, { target: { value: "Pump" } });
		expect(input).toHaveAttribute("aria-invalid", "false");

		rerender(<InputDialog {...props(["Pump"], yes)} />);
		expect(input).toHaveAttribute("aria-invalid", "true");
		expect(input).toHaveAccessibleDescription("The name is taken");

		btn("Save").focus();
		fireEvent.click(btn("Save"));
		expect(yes).not.toHaveBeenCalled();
		expect(input).toHaveFocus();
	});

	it("[ISSUE-3497-ITEM-29] rendered with a validator that now accepts the value, the status region no longer holds the error text", async () => {
		const user = userEvent.setup();
		const { rerender } = render(<InputDialog {...props(["Pump"])} />);
		const input = screen.getByRole("textbox", { name: "Name" });
		const status = within(screen.getByRole("dialog")).getByRole("status");
		await user.type(input, "Pump{Enter}");
		expect(status).toHaveTextContent(/^The name is taken$/);

		rerender(<InputDialog {...props([])} />);
		expect(status).toBeEmptyDOMElement();
	});

	it("[ISSUE-3497-ITEM-29] a validator replaced before anything was typed or submitted marks nothing yet", () => {
		const { rerender } = render(<InputDialog {...props([])} />);
		rerender(<InputDialog {...props([""])} />);
		const input = screen.getByRole("textbox", { name: "Name" });
		expect(input).toHaveAttribute("aria-invalid", "false");
		expect(input).not.toHaveAttribute("aria-describedby");
	});
});

describe("InputDialog: Enter in the field", () => {
	it("[ISSUE-3497-ITEM-25] Yes is the submit button of the field's form, and No is not", () => {
		mount();
		push(<InputDialog {...inputProps()} />);
		const input = screen.getByRole<HTMLInputElement>("textbox", {
			name: "Name",
		});
		const yes = screen.getByRole<HTMLButtonElement>("button", {
			name: "Save",
		});
		const no = screen.getByRole<HTMLButtonElement>("button", {
			name: "Cancel",
		});
		expect(input.form).not.toBeNull();
		expect(yes).toHaveAttribute("type", "submit");
		expect(yes.form).toBe(input.form);
		expect(no).toHaveAttribute("type", "button");
		expect(no.form).toBeNull();
	});

	it("[ISSUE-3497-ITEM-25] slotProps.yesButton does not change Yes's type or form", () => {
		mount();
		push(
			<InputDialog
				{...inputProps({
					slotProps: { yesButton: { type: "button", form: "other" } },
				})}
			/>,
		);
		const yes = screen.getByRole<HTMLButtonElement>("button", {
			name: "Save",
		});
		expect(yes).toHaveAttribute("type", "submit");
		expect(yes.form).toBe(
			screen.getByRole<HTMLInputElement>("textbox", { name: "Name" }).form,
		);
	});

	it("[ISSUE-3497-ITEM-25] a rejected Enter keeps the dialog open and focus in the field, and a status region reads the error text out", async () => {
		const user = userEvent.setup();
		mount();
		const yes = vi.fn();
		push(
			<InputDialog
				{...inputProps({
					textFieldValidator: (v) => v.length >= 3,
					textFieldErrorText: "Enter at least 3 characters",
					handlerButtonYes: yes,
				})}
			/>,
		);
		const input = screen.getByRole("textbox", { name: "Name" });
		// in the page before it has anything to say, so screen readers follow it
		const status = within(screen.getByRole("dialog")).getByRole("status");
		expect(status).toBeEmptyDOMElement();

		await user.type(input, "ab{Enter}");
		expect(yes).not.toHaveBeenCalled();
		expect(openTitles()).toEqual(["Rename"]);
		expect(input).toHaveFocus();
		expect(input).toHaveAttribute("aria-invalid", "true");
		expect(input).toHaveAccessibleDescription("Enter at least 3 characters");
		expect(status).toHaveTextContent(/^Enter at least 3 characters$/);

		// a second rejected Enter is read out again: the text is a new node
		const first = status.firstChild;
		await user.keyboard("{Enter}");
		expect(status).toHaveTextContent(/^Enter at least 3 characters$/);
		expect(status.firstChild).not.toBe(first);

		// a change ends the announcement
		await user.type(input, "c");
		expect(status).toBeEmptyDOMElement();
		await user.keyboard("{Enter}");
		expect(yes).toHaveBeenCalledExactlyOnceWith("abc");
		expect(openTitles()).toEqual([]);
	});

	it("[ISSUE-3497-ITEM-25] a rejected Yes moves focus to the field, whose description says what is wrong, and adds nothing to the status region", async () => {
		const user = userEvent.setup();
		mount();
		push(<InputDialog {...inputProps({ textFieldValidator: () => false })} />);
		const input = screen.getByRole("textbox", { name: "Name" });
		await user.click(btn("Save"));
		expect(input).toHaveFocus();
		expect(input).toHaveAccessibleDescription(
			ccI18n.t("non-standalone.dialog.input-dialog.invalid"),
		);
		expect(
			within(screen.getByRole("dialog")).getByRole("status"),
		).toBeEmptyDOMElement();
	});

	it("[ISSUE-3497-ITEM-25] the browser does not check required and type on Yes: textFieldValidator decides and the dialog shows its error text", () => {
		mount();
		const yes = vi.fn();
		push(
			<InputDialog
				{...inputProps({
					textFieldValidator: (v) => v.includes("@"),
					textFieldErrorText: "Enter an e-mail address",
					handlerButtonYes: yes,
					slotProps: { textField: { type: "email", required: true } },
				})}
			/>,
		);
		const input = screen.getByRole("textbox", { name: "Name" });
		btn("Save").focus();
		fireEvent.click(btn("Save"));
		expect(input).toHaveAttribute("aria-invalid", "true");
		expect(input).toHaveAccessibleDescription("Enter an e-mail address");
		expect(input).toHaveFocus();

		// not an e-mail address to the browser, but textFieldValidator accepts it
		fireEvent.change(input, { target: { value: "max@" } });
		fireEvent.click(btn("Save"));
		expect(yes).toHaveBeenCalledExactlyOnceWith("max@");
	});

	it("[ISSUE-3497-ITEM-25] Enter or Yes in an InputDialog rendered in a form submits only the dialog", async () => {
		const user = userEvent.setup();
		const outer = vi.fn((evt: React.FormEvent) => evt.preventDefault());
		const yes = vi.fn();
		render(
			<form onSubmit={outer}>
				<InputDialog {...inputProps({ handlerButtonYes: yes })} />
			</form>,
		);
		await user.type(
			screen.getByRole("textbox", { name: "Name" }),
			"Pump{Enter}",
		);
		expect(yes).toHaveBeenCalledExactlyOnceWith("Pump");
		await user.click(btn("Save"));
		expect(yes).toHaveBeenCalledTimes(2);
		expect(outer).not.toHaveBeenCalled();
	});
});

describe("rendered without pushDialog", () => {
	/** renders a dialog from state, as `{open && <Dialog onClose={…} />}` */
	const InlineHost = (props: {
		make: (onClose: () => void) => React.ReactNode;
	}) => {
		const [open, setOpen] = useState(true);
		return open ? <>{props.make(() => setOpen(false))}</> : null;
	};
	const mountInline = (make: (onClose: () => void) => React.ReactNode) =>
		render(
			<DialogContextProvider>
				<Grab />
				<InlineHost make={make} />
			</DialogContextProvider>,
		);

	it.each([
		[
			"InfoDialog's button",
			(onClose: () => void) => (
				<InfoDialog
					title="Inline"
					message="m"
					onClose={onClose}
					buttons={[{ text: "Go" }]}
				/>
			),
			() => fireEvent.click(btn("Go")),
		],
		[
			"ConfirmDialog's Yes",
			(onClose: () => void) => (
				<ConfirmDialog
					{...confirmProps}
					title="Inline"
					textButtonYes="Go"
					onClose={onClose}
					handlerButtonYes={() => {}}
					handlerButtonNo={() => {}}
				/>
			),
			() => fireEvent.click(btn("Go")),
		],
		[
			"InputDialog's Escape",
			(onClose: () => void) => (
				<InputDialog {...inputProps({ title: "Inline", onClose })} />
			),
			() => fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" }),
		],
		[
			"FormDialog's button",
			(onClose: () => void) => (
				<FormDialog
					title="Inline"
					message="m"
					inputs={null}
					onClose={onClose}
					buttons={[{ text: "Go" }]}
				/>
			),
			() => fireEvent.click(btn("Go")),
		],
	])(
		"[ISSUE-3497-ITEM-1] %s closes the dialog through onClose and leaves a pushed dialog open",
		async (_label, make, close) => {
			const error = vi.spyOn(console, "error");
			mountInline(make);
			// not a modal, so the inline dialog's controls stay reachable by role
			push(<div>pushed dialog</div>);
			expect(openTitles()).toEqual(["Inline"]);
			close();
			await flush();
			expect(openTitles()).toEqual([]);
			expect(screen.queryByText("pushed dialog")).not.toBeNull();
			expect(error).not.toHaveBeenCalled();
		},
	);

	it("[ISSUE-3497-ITEM-1] without onClose a button closes nothing and throws nothing", async () => {
		const error = vi.spyOn(console, "error");
		mountInline(() => (
			<ErrorDialog title="Inline" message="m" buttons={[{ text: "OK" }]} />
		));
		fireEvent.click(btn("OK"));
		await flush();
		expect(openTitles()).toEqual(["Inline"]);
		expect(error).not.toHaveBeenCalled();
	});

	it("[ISSUE-3497-ITEM-10] a FormDialog button runs its handler once and keeps the dialog while it runs, Escape included; onClose follows the handler once", async () => {
		let finish: () => void = () => {};
		const onSave = vi.fn(
			() =>
				new Promise<void>((resolve) => {
					finish = resolve;
				}),
		);
		const closed = vi.fn();
		mountInline((onClose) => (
			<FormDialog
				title="Inline"
				message="m"
				inputs={null}
				onClose={() => {
					closed();
					onClose();
				}}
				buttons={[{ text: "Save", onClick: onSave }]}
			/>
		));
		fireEvent.click(btn("Save"));
		fireEvent.click(btn("Save"));
		escape();
		await flush();
		expect(onSave).toHaveBeenCalledTimes(1);
		expect(openTitles()).toEqual(["Inline"]);
		expect(closed).not.toHaveBeenCalled();
		act(() => finish());
		await flush();
		expect(openTitles()).toEqual([]);
		expect(closed).toHaveBeenCalledTimes(1);
	});

	it("[ISSUE-3497-ITEM-1] in the content of a pushed FullFormDialog, an InfoDialog closes through its onClose, not the FullFormDialog", async () => {
		const ContentWithInfo = () => {
			const [open, setOpen] = useState(true);
			return open ? (
				<InfoDialog
					title="Inline"
					message="m"
					onClose={() => setOpen(false)}
					buttons={[{ text: "Go" }]}
				/>
			) : null;
		};
		mount();
		push(
			<FullFormDialog dialogTitle="Edit">
				<ContentWithInfo />
			</FullFormDialog>,
		);
		expect(openTitles()).toEqual(["Edit", "Inline"]);
		fireEvent.click(btn("Go"));
		await flush();
		expect(openTitles()).toEqual(["Edit"]);
	});
});

describe("showErrorDialog and showInfoDialog", () => {
	it("[ISSUE-3497-ITEM-5] showErrorDialog(undefined) shows the generic error dialog instead of throwing", () => {
		mount();
		let thrown: unknown = null;
		act(() => {
			try {
				void showErrorDialog(ctx[0], undefined);
			} catch (e) {
				thrown = e;
			}
		});
		expect(thrown).toBeNull();
		expect(screen.getByRole("dialog")).toHaveAccessibleName(
			"An error occurred",
		);
	});

	it.each([
		["undefined", undefined],
		["null", null],
		["a number", 500],
		[
			"an object with a value that is not a string",
			{ status: 500, message: "Internal" },
		],
		["an empty object", {}],
	])(
		"[ISSUE-3497-ITEM-5] %s gets the generic error title and a fallback message",
		(_name, value) => {
			mount();
			act(() => {
				void showErrorDialog(ctx[0], value);
			});
			const dialog = screen.getByRole("dialog");
			expect(dialog).toHaveAccessibleName("An error occurred");
			expect(dialog).toHaveAccessibleDescription(
				"No further details are available. Try again.",
			);
			expect(within(dialog).queryByRole("list")).toBeNull();
		},
	);

	it("[ISSUE-3497-ITEM-5] an Error from another realm shows its message under the generic title", () => {
		mount();
		const error: unknown = runInNewContext('new Error("Connection lost")');
		expect(error instanceof Error).toBe(false);
		act(() => {
			void showErrorDialog(ctx[0], error);
		});
		const dialog = screen.getByRole("dialog");
		expect(dialog).toHaveAccessibleName("An error occurred");
		expect(dialog).toHaveAccessibleDescription("Connection lost");
	});

	it("[ISSUE-3497-ITEM-5] a ValidationError lists its messages under the validation title", () => {
		mount();
		act(() => {
			void showErrorDialog(
				ctx[0],
				new ValidationError("error", {
					name: "Name is required",
					email: "Email is invalid",
				}),
			);
		});
		const dialog = screen.getByRole("dialog");
		expect(dialog).toHaveAccessibleName("Error on validation");
		expect(
			within(dialog)
				.getAllByRole("listitem")
				.map((item) => item.textContent),
		).toEqual(["Name is required", "Email is invalid"]);
	});

	it.each([
		[
			"a ValidationError with an empty result",
			new ValidationError("error", {}),
		],
		[
			"an Error named CcValidationError without a result",
			Object.assign(new Error("Check the form"), { name: "CcValidationError" }),
		],
	])(
		"[FOLLOWUP-VALIDATIONRESULT-LEGACY] %s shows its message under the generic error title",
		(_name, error) => {
			mount();
			act(() => {
				void showErrorDialog(ctx[0], error);
			});
			const dialog = screen.getByRole("dialog");
			expect(dialog).toHaveAccessibleName("An error occurred");
			// the accessible description drops the trailing space of an empty key list
			expect(dialog).toHaveAccessibleDescription(error.message.trim());
		},
	);

	it.each([
		[
			"an object of messages",
			{ name: "Name is required", email: "Email is invalid" },
		],
		["{ title, message }", { title: "Not saved", message: "Try again" }],
	])(
		"[FOLLOWUP-VALIDATIONRESULT-LEGACY] %s is no ValidationError: it gets the generic error title and the fallback message, not a list",
		(_name, value) => {
			mount();
			act(() => {
				void showErrorDialog(ctx[0], value);
			});
			const dialog = screen.getByRole("dialog");
			expect(dialog).toHaveAccessibleName("An error occurred");
			expect(dialog).toHaveAccessibleDescription(
				"No further details are available. Try again.",
			);
			expect(within(dialog).queryByRole("list")).toBeNull();
		},
	);

	it("[ISSUE-3497-ITEM-6] showInfoDialog calls the onClose it is given once the dialog closed", async () => {
		mount();
		const onClose = vi.fn();
		act(() => {
			void showInfoDialog(ctx[0], { title: "T", message: "M", onClose });
		});
		fireEvent.click(btn("OK"));
		await flush();
		expect(onClose).toHaveBeenCalledTimes(1);
	});

	it("[ISSUE-3497-ITEM-6] showInfoDialog calls onClose once a button's handler has ended, before the code awaiting the dialog continues", async () => {
		mount();
		const order: string[] = [];
		act(() => {
			void showInfoDialog(ctx[0], {
				title: "T",
				message: "M",
				onClose: () => order.push("onClose"),
				buttons: [
					{
						text: "Open",
						onClick: async () => {
							await Promise.resolve();
							order.push("handler ended");
						},
					},
				],
			}).then(() => order.push("settled"));
		});
		fireEvent.click(btn("Open"));
		await flush();
		expect(order).toEqual(["handler ended", "onClose", "settled"]);
	});

	it.each<
		[string, (dlg: ReturnType<typeof showInfoDialog>) => Promise<void> | void]
	>([
		[
			"Escape",
			() => {
				fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
			},
		],
		["the promise's close()", (dlg) => act(() => dlg.close())],
		[
			"the promise's close() twice",
			(dlg) => {
				act(() => dlg.close());
				act(() => dlg.close());
			},
		],
		[
			"OK, and the promise's close() after it",
			async (dlg) => {
				fireEvent.click(btn("OK"));
				await flush();
				act(() => dlg.close());
			},
		],
	])(
		"[ISSUE-3497-ITEM-6] showInfoDialog calls onClose once when %s closes the dialog",
		async (_name, closeDialog) => {
			mount();
			const onClose = vi.fn();
			let dlg!: ReturnType<typeof showInfoDialog>;
			act(() => {
				dlg = showInfoDialog(ctx[0], { title: "T", message: "M", onClose });
			});
			await closeDialog(dlg);
			await flush();
			expect(dialogCount()).toBe(0);
			expect(onClose).toHaveBeenCalledTimes(1);
		},
	);

	it("[ISSUE-3497-ITEM-6] showInfoDialog calls onClose once when a button's handler closes the dialog with the promise's close()", async () => {
		mount();
		const onClose = vi.fn();
		act(() => {
			const dlg = showInfoDialog(ctx[0], {
				title: "T",
				message: "M",
				onClose,
				buttons: [
					{
						text: "Open",
						onClick: () => {
							dlg.close();
						},
					},
				],
			});
		});
		fireEvent.click(btn("Open"));
		await flush();
		expect(dialogCount()).toBe(0);
		expect(onClose).toHaveBeenCalledTimes(1);
	});
});

describe("FormDialog", () => {
	it("[ISSUE-3497-ITEM-9] renders a button's color", () => {
		mount();
		push(
			<FormDialog
				title="T"
				message="M"
				inputs={null}
				buttons={[{ text: "Submit" }, { text: "Cancel", color: "secondary" }]}
			/>,
		);
		expect(btn("Cancel")).toHaveClass("MuiButton-colorSecondary");
	});

	it("[ISSUE-3497-ITEM-10] runs an async handler once per activation and keeps the dialog while it runs", async () => {
		mount();
		const onClose = vi.fn();
		const onClick = vi.fn(() => new Promise<void>(() => {}));
		push(
			<FormDialog
				title="T"
				message="M"
				inputs={null}
				onClose={onClose}
				buttons={[{ text: "Save", dontClose: true, onClick }]}
			/>,
		);
		const save = btn("Save");
		act(() => {
			save.click();
			save.click();
		});
		escape();
		await flush();
		expect({
			calls: onClick.mock.calls.length,
			open: dialogCount(),
			onClose: onClose.mock.calls.length,
		}).toEqual({ calls: 1, open: 1, onClose: 0 });
	});

	it("[ISSUE-3497-ITEM-3] keeps the dialog open and busy while a button's handler runs, then closes it and calls onClose", async () => {
		mount();
		const onClose = vi.fn();
		let finish: () => void = () => {};
		const onClick = () =>
			new Promise<void>((resolve) => {
				finish = resolve;
			});
		push(
			<FormDialog
				title="T"
				message="M"
				inputs={null}
				onClose={onClose}
				buttons={[{ text: "Save", onClick }]}
			/>,
		);
		fireEvent.click(btn("Save"));
		await flush();
		expect({
			open: dialogCount(),
			busy: screen.getByRole("dialog").getAttribute("aria-busy"),
			onClose: onClose.mock.calls.length,
		}).toEqual({ open: 1, busy: "true", onClose: 0 });
		act(() => finish());
		await flush();
		expect({
			open: dialogCount(),
			onClose: onClose.mock.calls.length,
		}).toEqual({ open: 0, onClose: 1 });
	});

	/** a handler whose promise the test settles with `finish` */
	const pendingHandler = () => {
		let resolve: () => void = () => {};
		const handler = vi.fn(
			() =>
				new Promise<void>((res) => {
					resolve = res;
				}),
		);
		return { handler, finish: () => act(() => resolve()) };
	};
	const spinner = (name: string) =>
		btn(name).querySelector('[role="progressbar"]');

	it("[ISSUE-3497-ITEM-10] while a handler runs, the dialog is aria-busy, its buttons are aria-disabled but not disabled, and the pressed one shows a hidden spinner", async () => {
		mount();
		const save = pendingHandler();
		push(
			<FormDialog
				title="T"
				message="M"
				inputs={null}
				buttons={[
					{ text: "Save", dontClose: true, onClick: save.handler },
					{ text: "Cancel" },
				]}
			/>,
		);
		const dialog = screen.getByRole("dialog");
		expect(dialog).not.toHaveAttribute("aria-busy");
		expect(btn("Save")).not.toHaveAttribute("aria-disabled");
		expect(spinner("Save")).toBeNull();
		fireEvent.click(btn("Save"));
		await flush();
		expect(dialog).toHaveAttribute("aria-busy", "true");
		for (const name of ["Save", "Cancel"]) {
			expect(btn(name)).toHaveAttribute("aria-disabled", "true");
			expect(btn(name)).not.toBeDisabled();
			expect(btn(name)).toHaveClass("Mui-disabled");
		}
		expect(spinner("Save")).toHaveAttribute("aria-hidden", "true");
		expect(spinner("Cancel")).toBeNull();
		expect(btn("Save")).toHaveAccessibleName("Save");
		save.finish();
		await flush();
		expect(dialog).not.toHaveAttribute("aria-busy");
		for (const name of ["Save", "Cancel"]) {
			expect(btn(name)).not.toHaveAttribute("aria-disabled");
			expect(btn(name)).not.toHaveClass("Mui-disabled");
		}
		expect(spinner("Save")).toBeNull();
		// the next activation runs the handler again
		fireEvent.click(btn("Save"));
		await flush();
		expect(save.handler).toHaveBeenCalledTimes(2);
	});

	it("[ISSUE-3497-ITEM-10] while a handler runs, the other buttons and the backdrop are ignored; once it has ended, the backdrop closes the dialog", async () => {
		mount();
		const onClose = vi.fn();
		const onCancel = vi.fn();
		const save = pendingHandler();
		push(
			<FormDialog
				title="T"
				message="M"
				inputs={null}
				onClose={onClose}
				buttons={[
					{ text: "Save", dontClose: true, onClick: save.handler },
					{ text: "Cancel", onClick: onCancel },
				]}
			/>,
		);
		fireEvent.click(btn("Save"));
		await flush();
		fireEvent.click(btn("Cancel"));
		backdrop();
		await flush();
		expect(onCancel).not.toHaveBeenCalled();
		expect(dialogCount()).toBe(1);
		expect(onClose).not.toHaveBeenCalled();
		save.finish();
		await flush();
		backdrop();
		await flush();
		expect(dialogCount()).toBe(0);
		expect(onClose).toHaveBeenCalledTimes(1);
	});
});

describe("message content and description", () => {
	const blockText = "Type your e-mail address to confirm.";
	const block = <Typography color="error">{blockText}</Typography>;
	/** React reports each invalid nesting once per module, so check the DOM */
	const pAncestorOfBlock = () =>
		screen.getByText(blockText).parentElement?.closest("p")?.tagName ?? null;
	it.each([
		["InputDialog", () => <InputDialog {...inputProps({ message: block })} />],
		[
			"FormDialog",
			() => (
				<FormDialog
					title="T"
					message={block}
					inputs={null}
					buttons={[{ text: "OK" }]}
				/>
			),
		],
	])(
		"[ISSUE-3497-ITEM-7] %s renders a block message outside a <p>",
		(_label, make) => {
			mount();
			push(make());
			// a <p> inside a <p> is invalid HTML, React logs "In HTML, <p> cannot be
			// a descendant of <p>"
			expect(pAncestorOfBlock()).toBeNull();
		},
	);
	/**
	 * the tag of the closest <span> or <p> around the element, null without one. Both may
	 * hold only inline content: a block inside one is invalid HTML, which React does not
	 * report for a <span>
	 */
	const inlineAncestor = (element: HTMLElement) =>
		element.parentElement?.closest("span, p")?.tagName ?? null;
	it.each([
		[
			"ErrorDialog",
			() =>
				push(
					<ErrorDialog title="T" message={block} buttons={[{ text: "OK" }]} />,
				),
		],
		[
			"InfoDialog",
			() =>
				push(
					<InfoDialog title="T" message={block} buttons={[{ text: "OK" }]} />,
				),
		],
		[
			"ConfirmDialog",
			() =>
				push(
					<ConfirmDialog
						{...confirmProps}
						message={block}
						handlerButtonYes={() => {}}
						handlerButtonNo={() => {}}
					/>,
				),
		],
		[
			"showInfoDialog",
			() =>
				act(() => {
					void showInfoDialog(ctx[0], { title: "T", message: block });
				}),
		],
		[
			"InputDialog",
			() => push(<InputDialog {...inputProps({ message: block })} />),
		],
		[
			"FormDialog",
			() =>
				push(
					<FormDialog
						title="T"
						message={block}
						inputs={null}
						buttons={[{ text: "OK" }]}
					/>,
				),
		],
	])(
		"[ISSUE-3497-ITEM-31] %s renders a block message with no <span> or <p> around it",
		(_label, open) => {
			mount();
			open();
			expect(inlineAncestor(screen.getByText(blockText))).toBeNull();
		},
	);
	it("[ISSUE-3497-ITEM-31] showErrorDialog lists a ValidationError's messages with no <span> or <p> around the list", () => {
		mount();
		act(() => {
			void showErrorDialog(
				ctx[0],
				new ValidationError("error", { name: "Name is required" }),
			);
		});
		const list = within(screen.getByRole("dialog")).getByRole("list");
		expect(inlineAncestor(list)).toBeNull();
	});
	it.each([
		[
			"ConfirmDialog",
			() => (
				<ConfirmDialog
					{...confirmProps}
					handlerButtonYes={() => {}}
					handlerButtonNo={() => {}}
				/>
			),
		],
		[
			"InputDialog",
			() => (
				<InputDialog {...inputProps({ message: "Really delete 3 entries?" })} />
			),
		],
		[
			"FormDialog",
			() => (
				<FormDialog
					title="T"
					message="Really delete 3 entries?"
					inputs={null}
					buttons={[{ text: "OK" }]}
				/>
			),
		],
	])(
		"[ISSUE-3497-ITEM-15] %s: the message is the dialog's accessible description",
		(_label, make) => {
			mount();
			push(make());
			expect(screen.getByRole("dialog")).toHaveAccessibleDescription(
				"Really delete 3 entries?",
			);
		},
	);
	it("[ISSUE-3497-ITEM-15] showErrorDialog: the error message is the dialog's accessible description", () => {
		mount();
		act(() => {
			void showErrorDialog(ctx[0], new Error("Request failed (500)"));
		});
		expect(screen.getByRole("dialog")).toHaveAccessibleName(
			"An error occurred",
		);
		expect(screen.getByRole("dialog")).toHaveAccessibleDescription(
			"Request failed (500)",
		);
	});
	it("[ISSUE-3497-ITEM-15] two open dialogs are each described by their own message", () => {
		mount();
		push(
			<ConfirmDialog
				{...confirmProps}
				handlerButtonYes={() => {}}
				handlerButtonNo={() => {}}
			/>,
		);
		push(
			<InputDialog
				{...inputProps({ message: "Enter the name of the copy" })}
			/>,
		);
		push(
			<FormDialog
				title="T"
				message="Fill in the user"
				inputs={null}
				buttons={[{ text: "OK" }]}
			/>,
		);
		const descriptions = dialogEls().map((dialog) =>
			document.getElementById(dialog.getAttribute("aria-describedby") ?? ""),
		);
		expect(descriptions.map((element) => element?.textContent)).toEqual([
			"Really delete 3 entries?",
			"Enter the name of the copy",
			"Fill in the user",
		]);
		expect(new Set(descriptions).size).toBe(3);
	});
});

describe("accessibility props", () => {
	it("[ISSUE-3497-ITEM-24] textFieldHelperText describes the field, and the error text takes its place while the validator rejects the value", () => {
		mount();
		push(
			<InputDialog
				{...inputProps({
					textFieldValidator: (v) => v.length >= 3,
					textFieldHelperText: "Use 3 or more characters",
					textFieldErrorText: "Enter at least 3 characters",
				})}
			/>,
		);
		const input = screen.getByRole("textbox", { name: "Name" });
		expect(input).toHaveAccessibleDescription("Use 3 or more characters");
		expect(input).toHaveAttribute("aria-invalid", "false");

		fireEvent.change(input, { target: { value: "ab" } });
		expect(input).toHaveAccessibleDescription("Enter at least 3 characters");
		expect(
			screen.queryByText("Use 3 or more characters"),
		).not.toBeInTheDocument();

		fireEvent.change(input, { target: { value: "abc" } });
		expect(input).toHaveAccessibleDescription("Use 3 or more characters");
		expect(
			screen.queryByText("Enter at least 3 characters"),
		).not.toBeInTheDocument();
	});

	it("[ISSUE-3497-ITEM-24] slotProps.textField gives the field its type, autocomplete, required state and input attributes, and the dialog still owns its value", () => {
		mount();
		const yes = vi.fn();
		push(
			<InputDialog
				{...inputProps({
					textFieldLabel: "E-mail address",
					textFieldValidator: (v) => v.includes("@"),
					handlerButtonYes: yes,
					slotProps: {
						textField: {
							type: "email",
							autoComplete: "email",
							required: true,
							name: "email",
							slotProps: { htmlInput: { maxLength: 254 } },
						},
					},
				})}
			/>,
		);
		const input = screen.getByRole("textbox", { name: "E-mail address" });
		expect(input).toHaveAttribute("type", "email");
		expect(input).toHaveAttribute("autocomplete", "email");
		expect(input).toBeRequired();
		expect(input).toHaveAttribute("name", "email");
		expect(input).toHaveAttribute("maxlength", "254");
		// the dialog's own props stay: the field is focused, controlled and validated
		expect(input).toHaveFocus();
		fireEvent.change(input, { target: { value: "pump@example.com" } });
		fireEvent.click(btn("Save"));
		expect(yes).toHaveBeenCalledWith("pump@example.com");
	});

	it("[ISSUE-3497-ITEM-24] without slotProps.textField the field is a plain text input that is not required", () => {
		mount();
		push(<InputDialog {...inputProps()} />);
		const input = screen.getByRole("textbox", { name: "Name" });
		expect(input).toHaveAttribute("type", "text");
		expect(input).not.toBeRequired();
		expect(input).not.toHaveAttribute("aria-describedby");
	});

	const extraDescription = () => {
		const element = document.createElement("p");
		element.id = "extra-description";
		element.textContent = "This cannot be undone.";
		document.body.appendChild(element);
		return () => element.remove();
	};
	const alertDialogSlotProps = {
		dialog: {
			role: "alertdialog" as const,
			"aria-describedby": "extra-description",
		},
	};

	it.each([
		[
			"ConfirmDialog",
			() => (
				<ConfirmDialog
					{...confirmProps}
					handlerButtonYes={() => {}}
					handlerButtonNo={() => {}}
					slotProps={alertDialogSlotProps}
				/>
			),
		],
		[
			"InfoDialog",
			() => (
				<InfoDialog
					title={confirmProps.title}
					message={confirmProps.message}
					buttons={[{ text: "OK" }]}
					slotProps={alertDialogSlotProps}
				/>
			),
		],
		[
			"ErrorDialog",
			() => (
				<ErrorDialog
					title={confirmProps.title}
					message={confirmProps.message}
					buttons={[{ text: "OK" }]}
					slotProps={alertDialogSlotProps}
				/>
			),
		],
		[
			"InputDialog",
			() => (
				<InputDialog
					{...inputProps({
						title: confirmProps.title,
						message: confirmProps.message,
						slotProps: alertDialogSlotProps,
					})}
				/>
			),
		],
		[
			"FormDialog",
			() => (
				<FormDialog
					title={confirmProps.title}
					message={confirmProps.message}
					inputs={null}
					buttons={[{ text: "OK" }]}
					slotProps={alertDialogSlotProps}
				/>
			),
		],
	])(
		"[ISSUE-3497-ITEM-24] %s: slotProps.dialog sets the dialog's role and adds a description after the message",
		(_label, make) => {
			const removeDescription = extraDescription();
			try {
				mount();
				push(make());
				const dialog = screen.getByRole("alertdialog");
				expect(dialog).toHaveAccessibleName("Delete records?");
				expect(dialog).toHaveAccessibleDescription(
					"Really delete 3 entries? This cannot be undone.",
				);
			} finally {
				removeDescription();
			}
		},
	);

	it("[ISSUE-3497-ITEM-24] showConfirmDialog and showInfoDialog pass slotProps.dialog on", () => {
		const removeDescription = extraDescription();
		try {
			mount();
			act(() => {
				showConfirmDialog(ctx[0], {
					...confirmProps,
					slotProps: alertDialogSlotProps,
				}).catch(() => {});
			});
			expect(screen.getByRole("alertdialog")).toHaveAccessibleDescription(
				"Really delete 3 entries? This cannot be undone.",
			);
			act(() => {
				void showInfoDialog(ctx[0], {
					title: "Saved",
					message: "The device was saved.",
					slotProps: { dialog: { "aria-describedby": "extra-description" } },
				});
			});
			expect(screen.getByRole("dialog")).toHaveAccessibleDescription(
				"The device was saved. This cannot be undone.",
			);
		} finally {
			removeDescription();
		}
	});

	it("[ISSUE-3497-ITEM-24] slotProps.dialog keeps the dialog's busy state on its paper", async () => {
		mount();
		let finish = () => {};
		push(
			<InfoDialog
				title="Export"
				message="Export the devices?"
				buttons={[
					{
						text: "Export",
						onClick: () =>
							new Promise<void>((resolve) => {
								finish = resolve;
							}),
					},
				]}
				slotProps={{
					dialog: {
						slotProps: { paper: { id: "export-dialog" } },
					},
				}}
			/>,
		);
		const dialog = screen.getByRole("dialog");
		expect(dialog).toHaveAttribute("id", "export-dialog");
		expect(dialog).not.toHaveAttribute("aria-busy");
		fireEvent.click(btn("Export"));
		await flush();
		expect(dialog).toHaveAttribute("aria-busy", "true");
		expect(dialog).toHaveAttribute("id", "export-dialog");
		act(() => finish());
		await flush();
		expect(dialogCount()).toBe(0);
	});

	it.each([
		[
			"InfoDialog",
			(button: IDialogButtonConfig) => (
				<InfoDialog title="T" message="M" buttons={[button]} />
			),
		],
		[
			"FormDialog",
			(button: IDialogButtonConfig) => (
				<FormDialog title="T" message="M" inputs={null} buttons={[button]} />
			),
		],
	])(
		"[ISSUE-3497-ITEM-24] %s: a button takes the props of its slotProps.button, also while its handler runs",
		async (_label, make) => {
			const removeDescription = extraDescription();
			try {
				mount();
				let finish = () => {};
				push(
					make({
						text: "Delete",
						onClick: () =>
							new Promise<void>((resolve) => {
								finish = resolve;
							}),
						slotProps: {
							button: {
								"aria-describedby": "extra-description",
								className: "app-delete",
								id: "delete-button",
							},
						},
					}),
				);
				const button = btn("Delete");
				expect(button).toHaveAccessibleDescription("This cannot be undone.");
				expect(button).toHaveAttribute("id", "delete-button");
				expect(button).toHaveClass("app-delete");
				expect(button).not.toHaveClass("Mui-disabled");

				fireEvent.click(button);
				await flush();
				expect(button).toHaveAttribute("aria-disabled", "true");
				expect(button).toHaveClass("app-delete");
				expect(button).toHaveClass("Mui-disabled");
				expect(button).toHaveAccessibleDescription("This cannot be undone.");

				act(() => finish());
				await flush();
				expect(dialogCount()).toBe(0);
			} finally {
				removeDescription();
			}
		},
	);

	it.each([
		[
			"ConfirmDialog",
			(slotProps: IDialogConfigConfirm["slotProps"]) => (
				<ConfirmDialog
					{...confirmProps}
					handlerButtonYes={() => {}}
					handlerButtonNo={() => {}}
					slotProps={slotProps}
				/>
			),
			"Yes",
			"No",
		],
		[
			"InputDialog",
			(slotProps: IDialogConfigConfirm["slotProps"]) => (
				<InputDialog {...inputProps({ slotProps })} />
			),
			"Save",
			"Cancel",
		],
	])(
		"[ISSUE-3497-ITEM-24] %s: slotProps.yesButton and slotProps.noButton reach Yes and No",
		(_label, make, yesText, noText) => {
			const removeDescription = extraDescription();
			try {
				mount();
				push(
					make({
						yesButton: {
							"aria-describedby": "extra-description",
							id: "yes-button",
						},
						noButton: { id: "no-button" },
					}),
				);
				expect(btn(yesText)).toHaveAttribute("id", "yes-button");
				expect(btn(yesText)).toHaveAccessibleDescription(
					"This cannot be undone.",
				);
				expect(btn(noText)).toHaveAttribute("id", "no-button");
				expect(btn(noText)).not.toHaveAttribute("aria-describedby");
			} finally {
				removeDescription();
			}
		},
	);

	it("[ISSUE-3497-ITEM-24] the classes of slotProps are added to the dialog's own classes", () => {
		mount();
		push(
			<ErrorDialog
				title="T"
				message="M"
				buttons={[
					{ text: "OK", slotProps: { button: { className: "app-button" } } },
				]}
				className="own-root"
				classes={{ root: "slot-root", button: "slot-button" }}
				slotProps={{ dialog: { className: "app-dialog" } }}
			/>,
		);
		const root = screen.getByRole("dialog").closest(".MuiDialog-root");
		expect(root).toHaveClass("own-root", "slot-root", "app-dialog");
		expect(btn("OK")).toHaveClass("slot-button", "app-button");
	});

	it("[ISSUE-3497-ITEM-24] InputDialog adds the classes of slotProps to its field and buttons", () => {
		mount();
		push(
			<InputDialog
				{...inputProps({
					classes: {
						root: "slot-root",
						textField: "slot-field",
						button: "slot-button",
					},
					slotProps: {
						dialog: { className: "app-dialog" },
						textField: { className: "app-field" },
						yesButton: { className: "app-yes" },
						noButton: { className: "app-no" },
					},
				})}
			/>,
		);
		const root = screen.getByRole("dialog").closest(".MuiDialog-root");
		expect(root).toHaveClass("slot-root", "app-dialog");
		expect(
			screen
				.getByRole("textbox", { name: "Name" })
				.closest(".MuiTextField-root"),
		).toHaveClass("slot-field", "app-field");
		expect(btn("Save")).toHaveClass("slot-button", "app-yes");
		expect(btn("Cancel")).toHaveClass("slot-button", "app-no");
	});
});

describe("[ISSUE-3497-ITEM-38] a button handler that returns no promise closes its dialog before the code awaiting what it resolved continues", () => {
	/** the dialog the code under test came from, below the dialog it pushes */
	const pushBelow = () =>
		push(<InfoDialog title="Below" message="b" buttons={[]} />);

	/**
	 * pushes the dialog `make` returns, as an app pushes a dialog itself and awaits a promise
	 * its buttons resolve, then calls popDialog to close the dialog it came from
	 * @returns the answers the code got, in order
	 */
	const pushAwaitPop = (
		make: (resolve: (answer: string) => void) => React.ReactNode,
	) => {
		const answers: string[] = [];
		act(() => {
			void new Promise<string>((resolve) => {
				ctx[0](make(resolve));
			}).then((answer) => {
				answers.push(answer);
				ctx[1]();
			});
		});
		return answers;
	};

	it.each<
		[string, (resolve: (answer: string) => void) => React.ReactNode, string]
	>([
		[
			"ConfirmDialog's Yes",
			(resolve) => (
				<ConfirmDialog
					{...confirmProps}
					handlerButtonYes={() => resolve("Yes")}
					handlerButtonNo={() => resolve("No")}
				/>
			),
			"Yes",
		],
		[
			"ConfirmDialog's No",
			(resolve) => (
				<ConfirmDialog
					{...confirmProps}
					handlerButtonYes={() => resolve("Yes")}
					handlerButtonNo={() => resolve("No")}
				/>
			),
			"No",
		],
		[
			"an InfoDialog button",
			(resolve) => (
				<InfoDialog
					title="Saved"
					message="m"
					buttons={[{ text: "OK", onClick: () => resolve("OK") }]}
				/>
			),
			"OK",
		],
		[
			"an ErrorDialog button",
			(resolve) => (
				<ErrorDialog
					title="Upload failed"
					message="m"
					buttons={[
						{ text: "Retry", onClick: () => resolve("Retry") },
						{ text: "Cancel", onClick: () => resolve("Cancel") },
					]}
				/>
			),
			"Retry",
		],
		[
			"a FormDialog button",
			(resolve) => (
				<FormDialog
					title="Rename"
					message="m"
					inputs={<input aria-label="Name" />}
					buttons={[{ text: "Save", onClick: () => resolve("Save") }]}
				/>
			),
			"Save",
		],
	])(
		"[ISSUE-3497-ITEM-38] %s: popDialog after the await closes the dialog below, not this one",
		async (_name, make, button) => {
			mount();
			pushBelow();
			const answers = pushAwaitPop(make);
			fireEvent.click(btn(button));
			await flush();
			expect({ answers, open: openTitles() }).toEqual({
				answers: [button],
				open: [],
			});
		},
	);

	it("[ISSUE-3497-ITEM-38] a dialog pushes a ConfirmDialog, awaits Yes, then calls popDialog: that dialog and the confirm are gone, the one below stays", async () => {
		mount();
		pushBelow();
		push(
			<FormDialog
				title="Device"
				message="m"
				inputs={null}
				buttons={[
					{
						text: "Delete",
						// only popDialog closes it, not the end of this handler
						dontClose: true,
						onClick: async () => {
							const confirmed = await new Promise<boolean>((resolve) => {
								ctx[0](
									<ConfirmDialog
										{...confirmProps}
										handlerButtonYes={() => resolve(true)}
										handlerButtonNo={() => resolve(false)}
									/>,
								);
							});
							if (confirmed) ctx[1]();
						},
					},
				]}
			/>,
		);
		fireEvent.click(btn("Delete"));
		await flush();
		expect(openTitles()).toEqual(["Below", "Device", confirmProps.title]);
		fireEvent.click(btn("Yes"));
		await flush();
		expect(openTitles()).toEqual(["Below"]);
	});

	it("[ISSUE-3497-ITEM-38] a dialog rendered without pushDialog has called onClose when the code after the await asks the next question", async () => {
		interface Question {
			title: string;
			answer: (yes: boolean) => void;
		}
		const Questions = () => {
			const [question, setQuestion] = useState<Question | null>(null);
			const ask = (title: string) =>
				new Promise<boolean>((answer) => setQuestion({ title, answer }));
			return (
				<>
					<button
						onClick={async () => {
							await ask("First?");
							await ask("Second?");
						}}
					>
						Start
					</button>
					{question && (
						<ConfirmDialog
							{...confirmProps}
							title={question.title}
							onClose={() => setQuestion(null)}
							handlerButtonYes={() => question.answer(true)}
							handlerButtonNo={() => question.answer(false)}
						/>
					)}
				</>
			);
		};
		render(
			<DialogContextProvider>
				<Questions />
			</DialogContextProvider>,
		);
		fireEvent.click(btn("Start"));
		await flush();
		expect(openTitles()).toEqual(["First?"]);
		fireEvent.click(btn("Yes"));
		await flush();
		expect(openTitles()).toEqual(["Second?"]);
	});

	it("[ISSUE-3497-ITEM-38] a handler that returns a promise and calls close before it resolves: popDialog after the await closes the dialog below", async () => {
		mount();
		pushBelow();
		const answers = pushAwaitPop((resolve) => (
			<FormDialog
				title="Rename"
				message="m"
				inputs={null}
				buttons={[
					{
						text: "Save",
						onClick: async (close) => {
							await Promise.resolve();
							close();
							resolve("Save");
						},
					},
				]}
			/>
		));
		fireEvent.click(btn("Save"));
		await flush();
		expect({ answers, open: openTitles() }).toEqual({
			answers: ["Save"],
			open: [],
		});
	});
});
