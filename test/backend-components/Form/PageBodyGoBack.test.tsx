import "@testing-library/jest-dom/vitest";
import React, { useContext, useState } from "react";
import { describe, it, expect, vi } from "vitest";
import {
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import { Framework, useDialogContext } from "../../../src/framework";
import { FrameworkHistory } from "../../../src/framework/History";
import {
	configureErrorReporting,
	defaultErrorReporter,
} from "../../../src/framework/ErrorReporting";
import Form, {
	PageProps,
	useFormContext,
	useFormContextLite,
} from "../../../src/backend-components/Form/Form";
import FormField from "../../../src/backend-components/Form/Field";
import DefaultFormPage from "../../../src/backend-components/Form/DefaultFormPage";
import DefaultErrorComponent from "../../../src/backend-components/Form/DefaultErrorComponent";
import FormDialog, {
	FormDialogDispatchContext,
} from "../../../src/backend-components/Form/FormDialog";
import FlowEngineBackButton from "../../../src/backend-components/Form/FlowEngine/FlowEngineBackButton";
import { EnhancedCustomProps } from "../../../src/backend-components/Form/BasicFormPage";
import { ModelUnknown } from "../../../src/backend-integration";
import {
	backButton,
	findLeavePrompt,
	leavePrompts,
	LOAD,
	makeDirty,
	makePage,
	makePeopleModel,
	mountDialogPage,
	mountPage,
	PeopleModel,
	saveButton,
	setupPageTests,
	TestCustomProps,
	TestPage,
	wait,
} from "./pageFixture";

setupPageTests();

/**
 * A DefaultFormPage around the first name whose body has a button "Body back" that calls
 * the goBack the page component got from the Form (PageProps.customProps)
 */
const PropsBackPage = (props: PageProps<PeopleModel, TestCustomProps>) => (
	<DefaultFormPage
		{...props}
		customProps={{
			...props.customProps,
			open: () => {},
			hasCustomSubmitHandler: false,
		}}
	>
		<FormField name="first_name" />
		<button type={"button"} onClick={() => void props.customProps.goBack()}>
			Body back
		</button>
	</DefaultFormPage>
);

/**
 * A button "Body back" in the page body that calls the goBack of the form context
 */
const ContextBack = () => {
	const { customProps } = useFormContext<ModelUnknown, TestCustomProps>();
	return (
		<button type={"button"} onClick={() => void customProps.goBack()}>
			Body back
		</button>
	);
};

/**
 * A button "Body back" in the page body that calls the goBack of the lite form context, as a
 * page layout does that shows a back action of its own
 */
const LiteContextBack = () => {
	const { customProps } = useFormContextLite<ModelUnknown, TestCustomProps>();
	return (
		<button type={"button"} onClick={() => void customProps.goBack()}>
			Body back
		</button>
	);
};

/**
 * A button "Body back" in the page body that calls goBack(forceRefresh, forceNavigate)
 */
const ForcedBack = () => {
	const { customProps } = useFormContextLite<
		ModelUnknown,
		EnhancedCustomProps<TestCustomProps>
	>();
	return (
		<button type={"button"} onClick={() => void customProps.goBack(true, true)}>
			Body back
		</button>
	);
};

const ContextBackPage = makePage({}, <ContextBack />);
const LiteContextBackPage = makePage({}, <LiteContextBack />);
const ForcedBackPage = makePage({}, <ForcedBack />);
const FlowBackPage = makePage(
	{},
	<FlowEngineBackButton>Cancel</FlowEngineBackButton>,
);

const bodyBack = () => screen.getByRole("button", { name: "Body back" });

/**
 * A Form page without a form page component: the first name and a button "Body back" that
 * calls the page's goBack, and "dirty" once the form is
 */
const NoFormPage = (props: PageProps<PeopleModel, TestCustomProps>) => {
	const { dirty } = useFormContextLite<PeopleModel>();
	return (
		<>
			<FormField name="first_name" />
			{dirty && <span>dirty</span>}
			<button type={"button"} onClick={() => void props.customProps.goBack()}>
				Body back
			</button>
		</>
	);
};

describe("[ISSUE-3503-ITEM-22] a back action in the page body", () => {
	it.each<[string, TestPage]>([
		["the page's customProps.goBack", PropsBackPage],
		["useFormContext().customProps.goBack", ContextBackPage],
		["useFormContextLite().customProps.goBack", LiteContextBackPage],
	])(
		"[ISSUE-3503-ITEM-22] %s asks on a dirty form like the footer's Back: No keeps the edit, Yes goes back",
		async (_name, Page) => {
			const { goBack } = mountPage(Page);
			const input = await makeDirty();
			fireEvent.click(bodyBack());
			fireEvent.click(
				within(await findLeavePrompt()).getByRole("button", { name: "No" }),
			);
			await waitFor(() => expect(leavePrompts()).toHaveLength(0));
			await wait(50);
			expect(goBack).not.toHaveBeenCalled();
			expect(input).toHaveValue("AliceX");

			fireEvent.click(bodyBack());
			fireEvent.click(
				within(await findLeavePrompt()).getByRole("button", { name: "Yes" }),
			);
			await waitFor(() => expect(goBack).toHaveBeenCalledTimes(1));
		},
	);

	it("[ISSUE-3503-ITEM-22] on a clean form the body's goBack goes back at once, without asking", async () => {
		const { goBack } = mountPage(PropsBackPage);
		await screen.findByDisplayValue("Alice", undefined, LOAD);
		fireEvent.click(bodyBack());
		await waitFor(() => expect(goBack).toHaveBeenCalledTimes(1));
		expect(leavePrompts()).toHaveLength(0);
	});

	it("[ISSUE-3503-ITEM-22] goBack(forceRefresh, forceNavigate) from the body leaves a dirty form without asking and passes forceRefresh on", async () => {
		const { goBack } = mountPage(ForcedBackPage);
		await makeDirty();
		fireEvent.click(bodyBack());
		await waitFor(() => expect(goBack).toHaveBeenCalledWith(true));
		await wait(50);
		expect(leavePrompts()).toHaveLength(0);
	});

	it("[ISSUE-3503-ITEM-22] the body's goBack after a save that just resolved goes back without asking", async () => {
		const SaveAndBack = () => {
			const { customProps, safeSubmit } = useFormContextLite<
				ModelUnknown,
				TestCustomProps
			>();
			return (
				<button
					type={"button"}
					onClick={() => {
						void safeSubmit().then((saved) => {
							if (saved) customProps.goBack(true);
						});
					}}
				>
					Approve
				</button>
			);
		};
		const { goBack } = mountPage(makePage({}, <SaveAndBack />));
		await makeDirty();
		fireEvent.click(screen.getByRole("button", { name: "Approve" }));
		await waitFor(() => expect(goBack).toHaveBeenCalledWith(true));
		await wait(50);
		expect(leavePrompts()).toHaveLength(0);
	});

	it("[ISSUE-3503-ITEM-22] a body goBack that navigates asks once, and Yes goes there", async () => {
		const goBack = vi.fn(() => FrameworkHistory.push("/list"));
		const { history } = mountPage(PropsBackPage, { goBack });
		await makeDirty();
		fireEvent.click(bodyBack());
		fireEvent.click(
			within(await findLeavePrompt()).getByRole("button", { name: "Yes" }),
		);
		await waitFor(() => expect(history.location.pathname).toBe("/list"));
		await wait(50);
		expect(leavePrompts()).toHaveLength(0);
		expect(goBack).toHaveBeenCalledTimes(1);
	});

	it("[ISSUE-3503-ITEM-22] a Form without a form page goes back without asking, as it takes no leave guard", async () => {
		const { goBack } = mountPage(NoFormPage);
		const input = await screen.findByDisplayValue("Alice", undefined, LOAD);
		fireEvent.change(input, { target: { value: "AliceX" } });
		await screen.findByText("dirty");
		fireEvent.click(bodyBack());
		await waitFor(() => expect(goBack).toHaveBeenCalledTimes(1));
		await wait(50);
		expect(leavePrompts()).toHaveLength(0);
	});

	it("[ISSUE-3503-ITEM-22] the body's goBack keeps its identity while the form turns dirty", async () => {
		const seen: TestCustomProps["goBack"][] = [];
		const Recorder = () => {
			seen.push(
				useFormContextLite<ModelUnknown, TestCustomProps>().customProps.goBack,
			);
			return null;
		};
		mountPage(makePage({}, <Recorder />));
		const input = await screen.findByDisplayValue("Alice", undefined, LOAD);
		const rendersBefore = seen.length;
		fireEvent.change(input, { target: { value: "AliceX" } });
		await waitFor(() =>
			expect(saveButton()).not.toHaveAttribute("aria-disabled"),
		);
		expect(seen.length).toBeGreaterThan(rendersBefore);
		expect(new Set(seen).size).toBe(1);
	});
});

describe("[ISSUE-3503-ITEM-22] FlowEngineBackButton", () => {
	it("[ISSUE-3503-ITEM-22] asks on a dirty form like the footer's Back: No keeps the edit, Yes goes back", async () => {
		const { goBack } = mountPage(FlowBackPage);
		const input = await makeDirty();
		fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
		fireEvent.click(
			within(await findLeavePrompt()).getByRole("button", { name: "No" }),
		);
		await waitFor(() => expect(leavePrompts()).toHaveLength(0));
		await wait(50);
		expect(goBack).not.toHaveBeenCalled();
		expect(input).toHaveValue("AliceX");

		fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
		fireEvent.click(
			within(await findLeavePrompt()).getByRole("button", { name: "Yes" }),
		);
		await waitFor(() => expect(goBack).toHaveBeenCalledTimes(1));
	});

	it("[ISSUE-3503-ITEM-22] an error thrown by the Form's goBack is reported and shown, as the footer's Back does", async () => {
		const report = vi.fn();
		configureErrorReporting({ report });
		try {
			const goBack = vi.fn(() => {
				throw new Error("boom from goBack");
			});
			mountPage(FlowBackPage, { goBack });
			await screen.findByDisplayValue("Alice", undefined, LOAD);
			fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
			const dialog = await screen.findByRole("dialog", {
				name: "An error occurred",
			});
			expect(dialog).toHaveTextContent("boom from goBack");
			expect(report).toHaveBeenCalledTimes(1);
			expect(report).toHaveBeenCalledWith(
				expect.objectContaining({ message: "boom from goBack" }),
				expect.objectContaining({ source: "BasicFormPage.goBack" }),
			);
		} finally {
			configureErrorReporting({ report: defaultErrorReporter });
		}
	});
});

describe("[ISSUE-3503-ITEM-22] a back action in the body of a form page in a FullFormDialog", () => {
	it("[ISSUE-3503-ITEM-22] the body's goBack (popDialog) asks on a dirty form: No keeps the dialog, Yes closes it after one question", async () => {
		const { open } = mountDialogPage(PropsBackPage);
		const input = await open();
		fireEvent.change(input, { target: { value: "AliceX" } });
		await waitFor(() =>
			expect(saveButton()).not.toHaveAttribute("aria-disabled"),
		);
		fireEvent.click(bodyBack());
		fireEvent.click(
			within(await findLeavePrompt()).getByRole("button", { name: "No" }),
		);
		await waitFor(() => expect(leavePrompts()).toHaveLength(0));
		expect(screen.getByRole("dialog", { name: "Edit person" })).toBeVisible();
		expect(input).toHaveValue("AliceX");

		fireEvent.click(bodyBack());
		fireEvent.click(
			within(await findLeavePrompt()).getByRole("button", { name: "Yes" }),
		);
		await waitFor(() =>
			expect(
				screen.queryByRole("dialog", { name: "Edit person", hidden: true }),
			).toBeNull(),
		);
		await wait(50);
		expect(leavePrompts()).toHaveLength(0);
	});

	it("[ISSUE-3503-ITEM-22] the footer's Back, confirmed, closes the FullFormDialog whose goBack is popDialog, not the question", async () => {
		const { open } = mountDialogPage(PropsBackPage);
		const input = await open();
		fireEvent.change(input, { target: { value: "AliceX" } });
		await waitFor(() =>
			expect(saveButton()).not.toHaveAttribute("aria-disabled"),
		);
		fireEvent.click(backButton());
		fireEvent.click(
			within(await findLeavePrompt()).getByRole("button", { name: "Yes" }),
		);
		await waitFor(() =>
			expect(
				screen.queryByRole("dialog", { name: "Edit person", hidden: true }),
			).toBeNull(),
		);
		expect(screen.getByRole("button", { name: "Open" })).toBeVisible();
	});
});

/**
 * A button "Done" that closes the FullFormDialog it is in with FormDialogDispatch.close
 */
const DialogClose = () => {
	const dispatch = useContext(FormDialogDispatchContext);
	return (
		<button type={"button"} onClick={() => void dispatch?.close()}>
			Done
		</button>
	);
};
const DialogClosePage = makePage({}, <DialogClose />);

describe("[ISSUE-3503-ITEM-22] FormDialogDispatch.close", () => {
	it("[ISSUE-3503-ITEM-22] closes the dialog as its X does: on a dirty form No keeps it and does not call onClose, Yes calls onClose once and closes it", async () => {
		const onClose = vi.fn();
		const { open } = mountDialogPage(DialogClosePage, {
			dialogProps: { onClose },
		});
		const input = await open();
		fireEvent.change(input, { target: { value: "AliceX" } });
		await waitFor(() =>
			expect(saveButton()).not.toHaveAttribute("aria-disabled"),
		);
		fireEvent.click(screen.getByRole("button", { name: "Done" }));
		fireEvent.click(
			within(await findLeavePrompt()).getByRole("button", { name: "No" }),
		);
		await waitFor(() => expect(leavePrompts()).toHaveLength(0));
		expect(onClose).not.toHaveBeenCalled();
		expect(screen.getByRole("dialog", { name: "Edit person" })).toBeVisible();
		expect(input).toHaveValue("AliceX");

		fireEvent.click(screen.getByRole("button", { name: "Done" }));
		fireEvent.click(
			within(await findLeavePrompt()).getByRole("button", { name: "Yes" }),
		);
		await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
		expect(
			screen.queryByRole("dialog", { name: "Edit person", hidden: true }),
		).toBeNull();
	});

	it("[ISSUE-3503-ITEM-22] on a clean form it closes the dialog at once and calls onClose", async () => {
		const onClose = vi.fn();
		const { open } = mountDialogPage(DialogClosePage, {
			dialogProps: { onClose },
		});
		await open();
		fireEvent.click(screen.getByRole("button", { name: "Done" }));
		await waitFor(() =>
			expect(
				screen.queryByRole("dialog", { name: "Edit person", hidden: true }),
			).toBeNull(),
		);
		expect(onClose).toHaveBeenCalledTimes(1);
		expect(leavePrompts()).toHaveLength(0);
	});

	it("[ISSUE-3503-ITEM-22] a Form's goBack that closes the dialog with close asks once: the footer's Back, confirmed, closes it", async () => {
		const model = makePeopleModel();
		const Page = makePage();
		const DialogForm = () => {
			const dispatch = useContext(FormDialogDispatchContext);
			const [customProps] = useState(() => ({
				goBack: () => void dispatch?.close(),
			}));
			return (
				<Form
					model={model}
					id={"1"}
					errorComponent={DefaultErrorComponent}
					customProps={customProps}
					disableRouting
				>
					{Page}
				</Form>
			);
		};
		const Opener = () => {
			const [pushDialog] = useDialogContext();
			return (
				<button
					type={"button"}
					onClick={() =>
						pushDialog(
							<FormDialog dialogTitle={"Edit person"}>
								<DialogForm />
							</FormDialog>,
						)
					}
				>
					Open
				</button>
			);
		};
		render(
			<Framework>
				<Opener />
			</Framework>,
		);
		fireEvent.click(screen.getByRole("button", { name: "Open" }));
		await makeDirty();
		fireEvent.click(backButton());
		fireEvent.click(
			within(await findLeavePrompt()).getByRole("button", { name: "Yes" }),
		);
		await waitFor(() =>
			expect(
				screen.queryByRole("dialog", { name: "Edit person", hidden: true }),
			).toBeNull(),
		);
		await wait(50);
		expect(leavePrompts()).toHaveLength(0);
	});

	it("[ISSUE-3503-ITEM-22] the dispatch keeps its identity when onClose changes, and close calls the onClose passed last", async () => {
		const dispatches: unknown[] = [];
		const Recorder = () => {
			dispatches.push(useContext(FormDialogDispatchContext));
			return <DialogClose />;
		};
		const first = vi.fn();
		const last = vi.fn();
		const Host = () => {
			const [late, setLate] = useState(false);
			return (
				<FormDialog dialogTitle={"Edit person"} onClose={late ? last : first}>
					<button type={"button"} onClick={() => setLate(true)}>
						Switch
					</button>
					<Recorder />
				</FormDialog>
			);
		};
		const Opener = () => {
			const [pushDialog] = useDialogContext();
			return (
				<button type={"button"} onClick={() => pushDialog(<Host />)}>
					Open
				</button>
			);
		};
		render(
			<Framework>
				<Opener />
			</Framework>,
		);
		fireEvent.click(screen.getByRole("button", { name: "Open" }));
		const switchButton = await screen.findByRole("button", { name: "Switch" });
		const rendersBefore = dispatches.length;
		fireEvent.click(switchButton);
		await waitFor(() =>
			expect(dispatches.length).toBeGreaterThan(rendersBefore),
		);
		fireEvent.click(screen.getByRole("button", { name: "Done" }));
		await waitFor(() => expect(last).toHaveBeenCalledTimes(1));
		expect(first).not.toHaveBeenCalled();
		expect(new Set(dispatches).size).toBe(1);
	});
});
