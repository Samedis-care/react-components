import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
} from "@testing-library/react";
import { createTheme, Theme, ThemeProvider } from "@mui/material";
import type {} from "../../src/theme-def";
import DialogContextProvider, {
	DialogContextType,
	useDialogContext,
} from "../../src/framework/DialogContextProvider";
// Dialog/Utils before the component modules, as in the other dialog tests
import {
	showConfirmDialog,
	showErrorDialog,
	showInfoDialog,
	showInputDialog,
} from "../../src/non-standalone/Dialog/Utils";
import { ConfirmDialog } from "../../src/non-standalone/Dialog/ConfirmDialog";
import { ErrorDialog } from "../../src/non-standalone/Dialog/ErrorDialog";
import { InfoDialog } from "../../src/non-standalone/Dialog/InfoDialog";
import { InputDialog } from "../../src/non-standalone/Dialog/InputDialog";
import { FormDialog } from "../../src/non-standalone/Dialog/FormDialog";
import type {
	IDialogButtonConfig,
	IDialogConfigInput,
} from "../../src/non-standalone/Dialog/Types";

afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
});

/** the slots every dialog of the folder has */
const commonSlots = [
	"root",
	"title",
	"content",
	"message",
	"actions",
	"button",
] as const;
type Slot = (typeof commonSlots)[number] | "textField" | "status";

/**
 * the elements of the open dialog, per slot. `button`: the last button, which no dialog
 * focuses when it opens (CC's focus ring on a focused button takes precedence)
 */
const slotElements = (): Record<Slot, HTMLElement | null> => {
	const paper = screen.getByRole("dialog");
	const byId = (attribute: string) =>
		document.getElementById(paper.getAttribute(attribute) ?? "");
	return {
		root: paper.closest<HTMLElement>(".MuiDialog-root"),
		title: byId("aria-labelledby"),
		content: paper.querySelector<HTMLElement>(".MuiDialogContent-root"),
		message: byId("aria-describedby"),
		actions: paper.querySelector<HTMLElement>(".MuiDialogActions-root"),
		button: paper.querySelector<HTMLElement>(
			".MuiDialogActions-root > .MuiButton-root:last-child",
		),
		textField: paper.querySelector<HTMLElement>(".MuiTextField-root"),
		status: paper.querySelector<HTMLElement>('[role="status"]'),
	};
};

/** the slot's element, which has to exist */
const slotElement = (slot: Slot): HTMLElement => {
	const element = slotElements()[slot];
	if (!element) throw new Error(`no element for slot ${slot}`);
	return element;
};

/** a class name per slot */
const slotClasses = <K extends Slot>(slots: readonly K[], prefix: string) =>
	Object.fromEntries(
		slots.map((slot) => [slot, `${prefix}-${slot}`]),
	) as Record<K, string>;

/** a distinct outline offset per slot, which no dialog part sets itself */
const slotOffset = (slot: Slot) =>
	`${["root", "title", "content", "message", "actions", "button", "textField", "status"].indexOf(slot) + 1}px`;

type OffsetOverride = (props: {
	theme: Pick<Theme, "spacing">;
}) => Record<string, string>;

/** style overrides that give each slot its outline offset, as theme functions */
const offsetOverrides = <K extends Slot>(slots: readonly K[]) => {
	const overrides = {} as Record<K, OffsetOverride>;
	for (const slot of slots)
		overrides[slot] = ({ theme }) => ({
			outlineOffset: slotOffset(slot),
			// the theme reaches the function
			outlineWidth: theme.spacing(0.25),
		});
	return overrides;
};

const expectOffsets = (slots: readonly Slot[]) => {
	for (const slot of slots) {
		const style = getComputedStyle(slotElement(slot));
		expect(style.outlineOffset, slot).toBe(slotOffset(slot));
		expect(style.outlineWidth, slot).toBe("2px");
	}
};

const expectClasses = (slots: readonly Slot[], prefix: string) => {
	for (const slot of slots)
		expect(slotElement(slot), slot).toHaveClass(`${prefix}-${slot}`);
};

const buttons: IDialogButtonConfig[] = [{ text: "OK" }, { text: "Cancel" }];

const confirmProps = {
	title: "Delete records?",
	message: "Really delete 3 entries?",
	textButtonYes: "Yes",
	textButtonNo: "No",
	handlerButtonYes: () => {},
	handlerButtonNo: () => {},
};

const inputProps: IDialogConfigInput = {
	title: "Rename",
	message: "Enter a new name",
	textButtonYes: "Save",
	textButtonNo: "Cancel",
	textFieldLabel: "Name",
	textFieldValidator: () => true,
	handlerButtonYes: () => {},
	handlerButtonNo: () => {},
};

/** the dialogs that ErrorDialog renders, and so its theme name styles */
const errorDialogs: [string, (props: object) => React.ReactElement][] = [
	[
		"ErrorDialog",
		(props) => (
			<ErrorDialog
				title="Error"
				message="Failed"
				buttons={buttons}
				{...props}
			/>
		),
	],
	[
		"InfoDialog",
		(props) => (
			<InfoDialog title="Info" message="Saved" buttons={buttons} {...props} />
		),
	],
	["ConfirmDialog", (props) => <ConfirmDialog {...confirmProps} {...props} />],
];

const formDialog = (props: object) => (
	<FormDialog
		title="Details"
		message="Fill in the details"
		inputs={<input aria-label="Details" />}
		buttons={buttons}
		{...props}
	/>
);

const themed = (theme: Theme, children: React.ReactNode) => (
	<ThemeProvider theme={theme}>{children}</ThemeProvider>
);

describe("ErrorDialog, InfoDialog and ConfirmDialog: CcErrorDialog", () => {
	it.each(errorDialogs)(
		"[ISSUE-3497-ITEM-28] %s: the theme's CcErrorDialog styleOverrides style each slot",
		(_name, dialog) => {
			const theme = createTheme({
				components: {
					CcErrorDialog: { styleOverrides: offsetOverrides(commonSlots) },
				},
			});
			render(themed(theme, dialog({})));
			expectOffsets(commonSlots);
		},
	);

	it.each(errorDialogs)(
		"[ISSUE-3497-ITEM-28] %s: className and classes reach the root and each slot",
		(_name, dialog) => {
			render(
				dialog({
					className: "app-dialog",
					classes: slotClasses(commonSlots, "prop"),
				}),
			);
			expect(slotElement("root")).toHaveClass("app-dialog");
			expectClasses(commonSlots, "prop");
			// every button, not only the first
			for (const button of screen.getAllByRole("button"))
				expect(button).toHaveClass("prop-button");
		},
	);

	it.each(errorDialogs)(
		"[ISSUE-3497-ITEM-28] %s: the theme's CcErrorDialog defaultProps apply, and the dialog's own props replace them",
		(_name, dialog) => {
			const theme = createTheme({
				components: {
					CcErrorDialog: {
						defaultProps: {
							className: "theme-dialog",
							classes: slotClasses(commonSlots, "theme"),
						},
					},
				},
			});
			const { rerender } = render(themed(theme, dialog({})));
			expect(slotElement("root")).toHaveClass("theme-dialog");
			expectClasses(commonSlots, "theme");
			rerender(
				themed(
					theme,
					dialog({ className: "own", classes: { title: "own-title" } }),
				),
			);
			expect(slotElement("root")).toHaveClass("own");
			expect(slotElement("root")).not.toHaveClass("theme-dialog");
			expect(slotElement("title")).toHaveClass("own-title");
			expect(slotElement("title")).not.toHaveClass("theme-title");
		},
	);

	it("[ISSUE-3497-ITEM-28] the theme's root override sets the width of the visible box, over MUI's", () => {
		const theme = createTheme({
			components: {
				CcErrorDialog: {
					styleOverrides: {
						root: { "& .MuiDialog-paper": { maxWidth: 800 } },
					},
				},
			},
		});
		render(themed(theme, errorDialogs[0][1]({})));
		expect(getComputedStyle(screen.getByRole("dialog")).maxWidth).toBe("800px");
	});

	it("[ISSUE-3497-ITEM-28] the theme's CcErrorDialog styles no InputDialog or FormDialog", () => {
		const theme = createTheme({
			components: {
				CcErrorDialog: {
					styleOverrides: offsetOverrides(commonSlots),
					defaultProps: { className: "theme-dialog" },
				},
			},
		});
		for (const dialog of [
			<InputDialog key="i" {...inputProps} />,
			formDialog({}),
		]) {
			const { unmount } = render(themed(theme, dialog));
			expect(slotElement("root")).not.toHaveClass("theme-dialog");
			for (const slot of commonSlots)
				expect(getComputedStyle(slotElement(slot)).outlineOffset).not.toBe(
					slotOffset(slot),
				);
			unmount();
		}
	});
});

describe("InputDialog: CcInputDialog", () => {
	const inputSlots = [...commonSlots, "textField", "status"] as const;

	it("[ISSUE-3497-ITEM-28] the theme's CcInputDialog styleOverrides style each slot", () => {
		const theme = createTheme({
			components: {
				CcInputDialog: { styleOverrides: offsetOverrides(inputSlots) },
			},
		});
		render(themed(theme, <InputDialog {...inputProps} />));
		expectOffsets(inputSlots);
	});

	it("[ISSUE-3497-ITEM-28] className and classes reach the root and each slot, both buttons included", () => {
		render(
			<InputDialog
				{...inputProps}
				className="app-dialog"
				classes={slotClasses(inputSlots, "prop")}
			/>,
		);
		expect(slotElement("root")).toHaveClass("app-dialog");
		expectClasses(inputSlots, "prop");
		expect(screen.getByRole("button", { name: "Cancel" })).toHaveClass(
			"prop-button",
		);
		expect(screen.getByRole("button", { name: "Save" })).toHaveClass(
			"prop-button",
		);
	});

	it("[ISSUE-3497-ITEM-28] the theme's CcInputDialog defaultProps apply, and the dialog's own props replace them", () => {
		const theme = createTheme({
			components: {
				CcInputDialog: {
					defaultProps: {
						className: "theme-dialog",
						classes: slotClasses(inputSlots, "theme"),
						textFieldErrorText: "Enter a name",
					},
				},
			},
		});
		const { rerender } = render(
			themed(
				theme,
				<InputDialog {...inputProps} textFieldValidator={() => false} />,
			),
		);
		expect(slotElement("root")).toHaveClass("theme-dialog");
		expectClasses(inputSlots, "theme");
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		expect(
			screen.getByRole("textbox", { name: "Name" }),
		).toHaveAccessibleDescription("Enter a name");
		rerender(
			themed(
				theme,
				<InputDialog
					{...inputProps}
					textFieldValidator={() => false}
					textFieldErrorText="Enter a new name"
					classes={{ textField: "own-field" }}
				/>,
			),
		);
		expect(
			screen.getByRole("textbox", { name: "Name" }),
		).toHaveAccessibleDescription("Enter a new name");
		expect(slotElement("textField")).toHaveClass("own-field");
		expect(slotElement("textField")).not.toHaveClass("theme-textField");
	});
});

describe("FormDialog: CcSimpleFormDialog", () => {
	it("[ISSUE-3497-ITEM-28] the theme's CcSimpleFormDialog styleOverrides style each slot", () => {
		const theme = createTheme({
			components: {
				CcSimpleFormDialog: { styleOverrides: offsetOverrides(commonSlots) },
			},
		});
		render(themed(theme, formDialog({})));
		expectOffsets(commonSlots);
	});

	it("[ISSUE-3497-ITEM-28] className and classes reach the root and each slot", () => {
		render(
			formDialog({
				className: "app-dialog",
				classes: slotClasses(commonSlots, "prop"),
			}),
		);
		expect(slotElement("root")).toHaveClass("app-dialog");
		expectClasses(commonSlots, "prop");
		for (const button of screen.getAllByRole("button"))
			expect(button).toHaveClass("prop-button");
	});

	it("[ISSUE-3497-ITEM-28] the theme's CcSimpleFormDialog defaultProps apply, and the dialog's own props replace them", () => {
		const theme = createTheme({
			components: {
				CcSimpleFormDialog: {
					defaultProps: {
						className: "theme-dialog",
						classes: slotClasses(commonSlots, "theme"),
					},
				},
			},
		});
		const { rerender } = render(themed(theme, formDialog({})));
		expect(slotElement("root")).toHaveClass("theme-dialog");
		expectClasses(commonSlots, "theme");
		rerender(themed(theme, formDialog({ classes: { actions: "own" } })));
		expect(slotElement("actions")).toHaveClass("own");
		expect(slotElement("actions")).not.toHaveClass("theme-actions");
	});

	it("[ISSUE-3497-ITEM-28] the theme's CcSimpleFormDialog is not FullFormDialog's CcFormDialog", () => {
		const theme = createTheme({
			components: {
				CcFormDialog: { styleOverrides: { content: { outlineOffset: "9px" } } },
				CcSimpleFormDialog: { defaultProps: { className: "simple" } },
			},
		});
		render(themed(theme, formDialog({})));
		expect(slotElement("root")).toHaveClass("simple");
		expect(getComputedStyle(slotElement("content")).outlineOffset).not.toBe(
			"9px",
		);
	});
});

describe("the show…Dialog helpers", () => {
	let ctx: DialogContextType;
	const Grab = () => {
		ctx = useDialogContext();
		return null;
	};
	const mount = (theme = createTheme()) =>
		render(
			themed(
				theme,
				<DialogContextProvider>
					<Grab />
				</DialogContextProvider>,
			),
		);

	it("[ISSUE-3497-ITEM-28] showInfoDialog, showConfirmDialog and showInputDialog pass className and classes to their dialog", () => {
		mount();
		const shows: (() => Promise<unknown>)[] = [
			() =>
				showInfoDialog(ctx[0], {
					title: "Info",
					message: "Saved",
					className: "app-dialog",
					classes: { title: "own-title", button: "own-button" },
				}),
			() =>
				showConfirmDialog(ctx[0], {
					...confirmProps,
					className: "app-dialog",
					classes: { title: "own-title", button: "own-button" },
				}),
			() =>
				showInputDialog(ctx[0], {
					...inputProps,
					className: "app-dialog",
					classes: { title: "own-title", button: "own-button" },
				}),
		];
		for (const show of shows) {
			let promise: Promise<unknown> | undefined;
			act(() => {
				promise = show();
			});
			promise?.catch(() => {});
			expect(slotElement("root")).toHaveClass("app-dialog");
			expect(slotElement("title")).toHaveClass("own-title");
			expect(slotElement("button")).toHaveClass("own-button");
			act(() => {
				(promise as ReturnType<typeof showInfoDialog>).close();
			});
		}
	});

	it("[ISSUE-3497-ITEM-28] showErrorDialog's dialog takes the theme's CcErrorDialog", () => {
		mount(
			createTheme({
				components: {
					CcErrorDialog: {
						defaultProps: { classes: { message: "theme-message" } },
						styleOverrides: offsetOverrides(commonSlots),
					},
				},
			}),
		);
		act(() => {
			void showErrorDialog(ctx[0], new Error("Failed"));
		});
		expect(slotElement("message")).toHaveClass("theme-message");
		// not its only button, which it focuses: CC's focus ring may show on it
		expectOffsets(commonSlots.filter((slot) => slot !== "button"));
	});
});

describe("button handlers", () => {
	it.each([
		[
			"ErrorDialog",
			(onClick: () => void) => (
				<ErrorDialog
					title="Error"
					message="Failed"
					buttons={[{ text: "OK", onClick, dontClose: true }]}
				/>
			),
		],
		[
			"FormDialog",
			(onClick: () => void) =>
				formDialog({ buttons: [{ text: "OK", onClick, dontClose: true }] }),
		],
	])(
		"[ISSUE-3497-ITEM-28] %s: a button runs the onClick of the buttons passed last",
		async (_name, dialog) => {
			const first = vi.fn();
			const second = vi.fn();
			const { rerender } = render(dialog(first));
			rerender(dialog(second));
			fireEvent.click(screen.getByRole("button", { name: "OK" }));
			await act(() => Promise.resolve());
			expect(first).not.toHaveBeenCalled();
			expect(second).toHaveBeenCalledTimes(1);
		},
	);
});
