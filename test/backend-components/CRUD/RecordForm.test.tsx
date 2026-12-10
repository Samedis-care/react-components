/**
 * CRUD's record page: the handoff from "new" to the saved record, the reset when another
 * record opens, the customProps it gives the page, the CrudDispatch, and what happens around
 * a save.
 */
import React, { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import {
	act,
	fireEvent,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import { createMemoryHistory } from "history";
import {
	CrudDispatch,
	CrudFormProps,
} from "../../../src/backend-components/CRUD";
import { PageProps } from "../../../src/backend-components/Form/Form";
import FormField from "../../../src/backend-components/Form/Field";
import DefaultFormPage from "../../../src/backend-components/Form/DefaultFormPage";
import DefaultErrorComponent from "../../../src/backend-components/Form/DefaultErrorComponent";
import { Model, ModelUnknown } from "../../../src/backend-integration";
import MockConnector from "../../../src/stories/test-utils/MockConnector";
import { Framework } from "../../../src/framework";
import {
	ALL,
	connectorOf,
	CP,
	crudEl,
	fillCreateForm,
	gridWrapper,
	holdCreates,
	lastGrid,
	LOAD,
	pageLog,
	peopleModel,
	renderPlain,
	renderRouted,
	SetPerms,
	setupCrudTests,
} from "./crudFixture";
import {
	findLeavePrompt,
	leavePrompts,
	PeopleModel,
} from "../Form/pageFixture";

setupCrudTests();

const saveButton = () => screen.getByRole("button", { name: "Save" });

/**
 * Changes Alice's first name and waits until Save is enabled
 */
const editAlice = async (value = "AliceX") => {
	const input = await screen.findByDisplayValue("Alice", undefined, LOAD);
	fireEvent.change(input, { target: { value } });
	await waitFor(() => expect(saveButton()).toBeEnabled());
	return input;
};

/**
 * Freezes Date (only Date: timers stay real); the grid's refresh token and the Form's key
 * are the time in ms
 * @returns A function that moves the clock on
 */
const freezeDate = () => {
	let clock = 1_000_000;
	vi.useFakeTimers({ toFake: ["Date"] });
	vi.setSystemTime(clock);
	return () => {
		clock += 1000;
		vi.setSystemTime(clock);
	};
};

/**
 * Renders the CRUD again with other props, in the tree renderPlain mounted it in
 * @param result What renderPlain returned
 * @param el The CRUD element
 */
const rerenderPlain = (
	result: ReturnType<typeof renderPlain>,
	el: React.ReactElement,
) =>
	result.rerender(
		<Framework>
			<SetPerms perms={ALL}>{el}</SetPerms>
		</Framework>,
	);

/**
 * Answers the "Leave form page?" prompt with Yes
 */
const confirmLeave = async () => {
	fireEvent.click(
		within(await findLeavePrompt()).getByRole("button", { name: "Yes" }),
	);
};

let newtonModels = 0;
/**
 * A people model of its own whose one record, Isaac Newton, has the id "newton", which
 * starts with "new"
 */
const newtonModel = () =>
	new Model(
		"u49-newton-own-" + String(newtonModels++),
		peopleModel().fields,
		new MockConnector([
			{
				id: "newton",
				first_name: "Isaac",
				last_name: "Newton",
				email: "isaac@example.com",
				department: "Physics",
			},
		]),
	);

describe("after a save", () => {
	it("routed: saving a new record replaces <url>/new with <url>/<id> and keeps the same Form", async () => {
		const tick = freezeDate();
		try {
			const onSubmit = vi.fn();
			const h = createMemoryHistory({ initialEntries: ["/rec/new"] });
			renderRouted(
				h,
				crudEl(peopleModel(), {
					formProps: { errorComponent: DefaultErrorComponent, onSubmit },
				}),
			);
			const inputs = await fillCreateForm();
			const tokenBefore = lastGrid().forceRefreshToken;
			tick();
			fireEvent.click(saveButton());
			await waitFor(() => expect(h.location.pathname).toBe("/rec/9"));
			// replaced, not pushed
			expect(h.index).toBe(0);
			await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
			const [data, submitted, old] = onSubmit.mock.calls[0] as Record<
				string,
				unknown
			>[];
			expect(data.id).toBe("9");
			expect(data.first_name).toBe("v0");
			expect(submitted.first_name).toBe("v0");
			expect(old).toBeDefined();
			expect(lastGrid().forceRefreshToken).not.toBe(tokenBefore);
			await waitFor(() =>
				expect(screen.getByTestId("form-id")).toHaveTextContent("9"),
			);
			// the same Form: the field nodes and the page instance are kept
			expect(screen.getAllByRole("textbox")[0]).toBe(inputs[0]);
			expect(inputs[0]).toHaveValue("v0");
			expect(pageLog.mounts).toBe(1);
		} finally {
			vi.useRealTimers();
		}
	});

	it("routed: a second save of the created record updates it", async () => {
		const model = peopleModel();
		const connector = connectorOf(model as unknown as PeopleModel);
		const h = createMemoryHistory({ initialEntries: ["/rec/new"] });
		renderRouted(h, crudEl(model));
		const inputs = await fillCreateForm();
		fireEvent.click(saveButton());
		await waitFor(() =>
			expect(screen.getByTestId("form-id")).toHaveTextContent("9"),
		);
		const update = vi.spyOn(connector, "update");
		const create = vi.spyOn(connector, "create");
		fireEvent.change(inputs[0], { target: { value: "changed" } });
		await waitFor(() => expect(saveButton()).toBeEnabled());
		fireEvent.click(saveButton());
		await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
		expect((update.mock.calls[0][0] as { id: string }).id).toBe("9");
		expect(create).not.toHaveBeenCalled();
	});

	it("routed: saving an existing record stays where it is (also on a tab) and reloads the grid", async () => {
		const tick = freezeDate();
		try {
			const onSubmit = vi.fn();
			const h = createMemoryHistory({ initialEntries: ["/rec/1/more"] });
			renderRouted(
				h,
				crudEl(peopleModel(), {
					formProps: { errorComponent: DefaultErrorComponent, onSubmit },
				}),
			);
			await editAlice();
			const tokenBefore = lastGrid().forceRefreshToken;
			tick();
			fireEvent.click(saveButton());
			await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
			expect(h.location.pathname).toBe("/rec/1/more");
			expect(h.index).toBe(0);
			expect(lastGrid().forceRefreshToken).not.toBe(tokenBefore);
		} finally {
			vi.useRealTimers();
		}
	});

	it("disableRouting: saving a new record switches to it and keeps the same Form", async () => {
		renderPlain(
			crudEl(peopleModel(), { disableRouting: true, initialView: "new" }),
		);
		const inputs = await fillCreateForm();
		fireEvent.click(saveButton());
		await waitFor(() =>
			expect(screen.getByTestId("form-id")).toHaveTextContent("9"),
		);
		expect(screen.getAllByRole("textbox")[0]).toBe(inputs[0]);
		expect(inputs[0]).toHaveValue("v0");
		expect(pageLog.mounts).toBe(1);
	});

	it("disableRouting: a create form closed during the save stays closed", async () => {
		const model = peopleModel();
		const ref = React.createRef<CrudDispatch>();
		const onSubmit = vi.fn();
		const held = holdCreates(model);
		renderPlain(
			crudEl(
				model,
				{
					disableRouting: true,
					initialView: "new",
					formProps: { errorComponent: DefaultErrorComponent, onSubmit },
				},
				ref,
			),
		);
		await fillCreateForm();
		fireEvent.click(saveButton());
		await waitFor(() => expect(held.spy).toHaveBeenCalled());
		// the form has unsaved changes while it saves, so leaving asks first
		act(() => ref.current!.showOverview());
		await confirmLeave();
		await waitFor(() => expect(screen.queryByTestId("form-id")).toBeNull());
		await held.release();
		await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
		expect(screen.queryByTestId("form-id")).toBeNull();
		expect(gridWrapper()).not.toHaveClass("Mui-hidden");
	});

	it("[ISSUE-3507-ITEM-3] routed: leaving the create form while it saves keeps the user where they went", async () => {
		const model = peopleModel();
		const onSubmit = vi.fn();
		const held = holdCreates(model);
		const h = createMemoryHistory({ initialEntries: ["/rec/new"] });
		renderRouted(
			h,
			crudEl(model, {
				formProps: { errorComponent: DefaultErrorComponent, onSubmit },
			}),
		);
		await fillCreateForm();
		fireEvent.click(saveButton());
		await waitFor(() => expect(held.spy).toHaveBeenCalled());
		// the form has unsaved changes while it saves, so leaving asks first
		act(() => h.push("/other"));
		await confirmLeave();
		expect(await screen.findByText("OTHER PAGE")).toBeInTheDocument();
		await held.release();
		await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
		expect(h.location.pathname).toBe("/other");
		expect(h.index).toBe(1);
	});

	it("[ISSUE-3507-ITEM-3] routed: going back to the list while it saves keeps the list", async () => {
		const tick = freezeDate();
		try {
			const model = peopleModel();
			const onSubmit = vi.fn();
			const held = holdCreates(model);
			const h = createMemoryHistory({ initialEntries: ["/rec/new"] });
			renderRouted(
				h,
				crudEl(model, {
					formProps: { errorComponent: DefaultErrorComponent, onSubmit },
				}),
			);
			await fillCreateForm();
			fireEvent.click(saveButton());
			await waitFor(() => expect(held.spy).toHaveBeenCalled());
			act(() => h.push("/rec"));
			await confirmLeave();
			await waitFor(() => expect(screen.queryByTestId("form-id")).toBeNull());
			const tokenBefore = lastGrid().forceRefreshToken;
			tick();
			await held.release();
			await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
			expect(h.location.pathname).toBe("/rec");
			expect(h.index).toBe(1);
			expect(screen.queryByTestId("form-id")).toBeNull();
			expect(gridWrapper()).not.toHaveClass("Mui-hidden");
			// the list shows the created record
			expect(lastGrid().forceRefreshToken).not.toBe(tokenBefore);
		} finally {
			vi.useRealTimers();
		}
	});

	it("[ISSUE-3507-ITEM-3] routed: opening another record while it saves keeps that record", async () => {
		const model = peopleModel();
		const onSubmit = vi.fn();
		const held = holdCreates(model);
		const h = createMemoryHistory({ initialEntries: ["/rec/new"] });
		renderRouted(
			h,
			crudEl(model, {
				formProps: { errorComponent: DefaultErrorComponent, onSubmit },
			}),
		);
		await fillCreateForm();
		fireEvent.click(saveButton());
		await waitFor(() => expect(held.spy).toHaveBeenCalled());
		act(() => h.push("/rec/1"));
		await confirmLeave();
		await screen.findByDisplayValue("Alice", undefined, LOAD);
		await held.release();
		await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
		expect(h.location.pathname).toBe("/rec/1");
		expect(h.index).toBe(1);
		expect(screen.getByTestId("form-id")).toHaveTextContent("1");
		expect(screen.getByDisplayValue("Alice")).toBeInTheDocument();
	});

	it("[ISSUE-3507-ITEM-3] routed: a create form opened again after leaving the saving one stays a create form", async () => {
		const model = peopleModel();
		const onSubmit = vi.fn();
		const held = holdCreates(model);
		const h = createMemoryHistory({ initialEntries: ["/rec/new"] });
		renderRouted(
			h,
			crudEl(model, {
				formProps: { errorComponent: DefaultErrorComponent, onSubmit },
			}),
		);
		await fillCreateForm();
		fireEvent.click(saveButton());
		await waitFor(() => expect(held.spy).toHaveBeenCalled());
		act(() => h.push("/other"));
		await confirmLeave();
		await screen.findByText("OTHER PAGE");
		// a new CRUD with an empty create form
		act(() => h.push("/rec/new"));
		await waitFor(() =>
			expect(screen.getByTestId("form-id")).toHaveTextContent("null"),
		);
		await held.release();
		await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
		expect(h.location.pathname).toBe("/rec/new");
		expect(h.index).toBe(2);
		expect(screen.getByTestId("form-id")).toHaveTextContent("null");
	});

	it("[ISSUE-3507-ITEM-3] routed: a tab opened while it saves is where the saved record opens", async () => {
		const model = peopleModel();
		const held = holdCreates(model);
		const h = createMemoryHistory({ initialEntries: ["/rec/new"] });
		renderRouted(h, crudEl(model));
		const inputs = await fillCreateForm();
		fireEvent.click(saveButton());
		await waitFor(() => expect(held.spy).toHaveBeenCalled());
		// inside the form page: no prompt, the same Form
		act(() => h.push("/rec/new/more"));
		expect(h.location.pathname).toBe("/rec/new/more");
		await held.release();
		await waitFor(() => expect(h.location.pathname).toBe("/rec/9/more"));
		// the tab's entry is replaced, not pushed
		expect(h.index).toBe(1);
		await waitFor(() =>
			expect(screen.getByTestId("form-id")).toHaveTextContent("9"),
		);
		expect(screen.getAllByRole("textbox")[0]).toBe(inputs[0]);
	});

	it("[ISSUE-3507-ITEM-3] disableRouting: opening another record while it saves keeps that record", async () => {
		const model = peopleModel();
		const ref = React.createRef<CrudDispatch>();
		const onSubmit = vi.fn();
		const held = holdCreates(model);
		renderPlain(
			crudEl(
				model,
				{
					disableRouting: true,
					initialView: "new",
					formProps: { errorComponent: DefaultErrorComponent, onSubmit },
				},
				ref,
			),
		);
		await fillCreateForm();
		fireEvent.click(saveButton());
		await waitFor(() => expect(held.spy).toHaveBeenCalled());
		act(() => ref.current!.openView("1"));
		await confirmLeave();
		await screen.findByDisplayValue("Alice", undefined, LOAD);
		await held.release();
		await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
		await act(async () => {});
		expect(screen.getByTestId("form-id")).toHaveTextContent("1");
		expect(screen.getByDisplayValue("Alice")).toBeInTheDocument();
	});

	it("[ISSUE-3507-ITEM-5] routed: a create form opened again from the list while the first one saves stays a create form", async () => {
		const model = peopleModel();
		const ref = React.createRef<CrudDispatch>();
		const onSubmit = vi.fn();
		const held = holdCreates(model);
		const h = createMemoryHistory({ initialEntries: ["/rec/new"] });
		renderRouted(
			h,
			crudEl(
				model,
				{ formProps: { errorComponent: DefaultErrorComponent, onSubmit } },
				ref,
			),
		);
		await fillCreateForm();
		fireEvent.click(saveButton());
		await waitFor(() => expect(held.spy).toHaveBeenCalled());
		act(() => h.push("/rec"));
		await confirmLeave();
		await waitFor(() => expect(screen.queryByTestId("form-id")).toBeNull());
		// New: a create form of its own, which the user starts to fill
		act(() => ref.current!.openView("new"));
		const [input] = await screen.findAllByRole("textbox", undefined, LOAD);
		fireEvent.change(input, { target: { value: "typed" } });
		await held.release();
		await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
		await act(async () => {});
		expect(h.location.pathname).toBe("/rec/new");
		expect(screen.getByTestId("form-id")).toHaveTextContent("null");
		expect(screen.getAllByRole("textbox")[0]).toBe(input);
		expect(input).toHaveValue("typed");
	});

	it("[ISSUE-3507-ITEM-5] disableRouting: a create form opened again from the list while the first one saves stays a create form", async () => {
		const model = peopleModel();
		const ref = React.createRef<CrudDispatch>();
		const onSubmit = vi.fn();
		const held = holdCreates(model);
		renderPlain(
			crudEl(
				model,
				{
					disableRouting: true,
					initialView: "new",
					formProps: { errorComponent: DefaultErrorComponent, onSubmit },
				},
				ref,
			),
		);
		await fillCreateForm();
		fireEvent.click(saveButton());
		await waitFor(() => expect(held.spy).toHaveBeenCalled());
		act(() => ref.current!.showOverview());
		await confirmLeave();
		await waitFor(() => expect(screen.queryByTestId("form-id")).toBeNull());
		act(() => ref.current!.openView("new"));
		const [input] = await screen.findAllByRole("textbox", undefined, LOAD);
		fireEvent.change(input, { target: { value: "typed" } });
		await held.release();
		await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
		await act(async () => {});
		expect(screen.getByTestId("form-id")).toHaveTextContent("null");
		expect(screen.getAllByRole("textbox")[0]).toBe(input);
		expect(input).toHaveValue("typed");
	});

	it("[ISSUE-3507-ITEM-10] saving a record whose id starts with 'new' keeps its sub-route", async () => {
		const base = peopleModel();
		const model = new Model(
			"u49-newton",
			base.fields,
			new MockConnector([
				{
					id: "newton",
					first_name: "Isaac",
					last_name: "Newton",
					email: "isaac@example.com",
					department: "Physics",
				},
			]),
		);
		const onSubmit = vi.fn();
		const h = createMemoryHistory({ initialEntries: ["/rec/newton/history"] });
		renderRouted(
			h,
			crudEl(model, {
				formProps: { errorComponent: DefaultErrorComponent, onSubmit },
			}),
		);
		fireEvent.change(
			await screen.findByDisplayValue("Isaac", undefined, LOAD),
			{
				target: { value: "Isaac2" },
			},
		);
		await waitFor(() => expect(saveButton()).toBeEnabled());
		fireEvent.click(saveButton());
		await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
		expect(h.location.pathname).toBe("/rec/newton/history");
	});

	it("[ISSUE-3507-ITEM-10] routed: saving a record whose id starts with 'new' does not navigate", async () => {
		const onSubmit = vi.fn();
		const h = createMemoryHistory({ initialEntries: ["/rec/newton/history"] });
		renderRouted(
			h,
			crudEl(newtonModel(), {
				formProps: { errorComponent: DefaultErrorComponent, onSubmit },
			}),
		);
		fireEvent.change(
			await screen.findByDisplayValue("Isaac", undefined, LOAD),
			{ target: { value: "Isaac2" } },
		);
		await waitFor(() => expect(saveButton()).toBeEnabled());
		const navigations = vi.fn();
		const unlisten = h.listen(navigations);
		try {
			fireEvent.click(saveButton());
			await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
			// no replace of the location by itself, which would reset the page's scroll position
			expect(navigations).not.toHaveBeenCalled();
		} finally {
			unlisten();
		}
	});

	it.each(["NEW", "%6Eew"])(
		"[ISSUE-3507-ITEM-10] routed: the create form at <url>/%s moves on to the record it saves, on the same tab",
		async (segment) => {
			const h = createMemoryHistory({
				initialEntries: [`/rec/${segment}/more`],
			});
			renderRouted(h, crudEl(peopleModel()));
			const inputs = await fillCreateForm();
			expect(screen.getByTestId("form-id")).toHaveTextContent("null");
			fireEvent.click(saveButton());
			await waitFor(() => expect(h.location.pathname).toBe("/rec/9/more"));
			expect(h.index).toBe(0);
			await waitFor(() =>
				expect(screen.getByTestId("form-id")).toHaveTextContent("9"),
			);
			// the same Form
			expect(screen.getAllByRole("textbox")[0]).toBe(inputs[0]);
		},
	);

	it('[ISSUE-3507-ITEM-10] disableRouting: the create form openView("NEW") opens moves on to the record it saves', async () => {
		const ref = React.createRef<CrudDispatch>();
		renderPlain(crudEl(peopleModel(), { disableRouting: true }, ref));
		await screen.findByTestId("grid", undefined, LOAD);
		act(() => ref.current!.openView("NEW"));
		const inputs = await fillCreateForm();
		expect(screen.getByTestId("form-id")).toHaveTextContent("null");
		fireEvent.click(saveButton());
		await waitFor(() =>
			expect(screen.getByTestId("form-id")).toHaveTextContent("9"),
		);
		expect(screen.getAllByRole("textbox")[0]).toBe(inputs[0]);
	});
});

/**
 * A page with state of its own (not form state), to tell a remount from a reused page
 */
const CountingPage = (props: PageProps<ModelUnknown, CrudFormProps>) => {
	const [count, setCount] = useState(0);
	pageLog.current = props;
	return (
		<DefaultFormPage {...props} autoBack={false}>
			<FormField name="first_name" />
			<button type={"button"} onClick={() => setCount((c) => c + 1)}>
				Bump
			</button>
			<div data-testid={"count"}>{"bumped " + String(count)}</div>
		</DefaultFormPage>
	);
};

describe("switching records", () => {
	// The next record is cached in these tests (visited before): the Form then shows it
	// without a loader, so only CRUD's new Form key separates the two records (ISSUE-3501-ITEM-2).
	it("disableRouting: opening another record starts a fresh page, also when that record is cached", async () => {
		const ref = React.createRef<CrudDispatch>();
		const tick = freezeDate();
		try {
			renderPlain(
				crudEl(
					peopleModel(),
					{ disableRouting: true, initialView: "2" },
					ref,
					CountingPage,
				),
			);
			await screen.findByDisplayValue("Bob", undefined, LOAD);
			tick();
			act(() => ref.current!.openView("1"));
			await screen.findByDisplayValue("Alice", undefined, LOAD);
			fireEvent.click(screen.getByRole("button", { name: "Bump" }));
			expect(screen.getByTestId("count")).toHaveTextContent("bumped 1");
			tick();
			act(() => ref.current!.openView("2"));
			expect(
				await screen.findByDisplayValue("Bob", undefined, LOAD),
			).toBeInTheDocument();
			expect(screen.getByTestId("count")).toHaveTextContent("bumped 0");
		} finally {
			vi.useRealTimers();
		}
	});

	it("routed: switching away from a dirty record asks first, and the next record shows none of the edit", async () => {
		const h = createMemoryHistory({ initialEntries: ["/rec/2"] });
		renderRouted(h, crudEl(peopleModel()));
		await screen.findByDisplayValue("Bob", undefined, LOAD);
		act(() => pageLog.current!.customProps.open("1"));
		await editAlice("Edited on 1");
		act(() => pageLog.current!.customProps.open("2"));
		fireEvent.click(
			within(await findLeavePrompt()).getByRole("button", { name: "Yes" }),
		);
		expect(
			await screen.findByDisplayValue("Bob", undefined, LOAD),
		).toBeInTheDocument();
		expect(h.location.pathname).toBe("/rec/2");
		expect(screen.queryByDisplayValue("Edited on 1")).toBeNull();
		act(() => pageLog.current!.customProps.open("1"));
		expect(
			await screen.findByDisplayValue("Alice", undefined, LOAD),
		).toBeInTheDocument();
	});

	it("routed: opening 'new' from a record gives an empty create form", async () => {
		const h = createMemoryHistory({ initialEntries: ["/rec/1"] });
		renderRouted(h, crudEl(peopleModel()));
		await screen.findByDisplayValue("Alice", undefined, LOAD);
		act(() => pageLog.current!.customProps.open("new"));
		await waitFor(() =>
			expect(screen.getByTestId("form-id")).toHaveTextContent("null"),
		);
		expect(screen.queryByDisplayValue("Alice")).toBeNull();
		expect(h.location.pathname).toBe("/rec/new");
	});

	it("[ISSUE-3507-ITEM-2] disableRouting: opening another record from a dirty one asks first", async () => {
		const ref = React.createRef<CrudDispatch>();
		renderPlain(
			crudEl(peopleModel(), { disableRouting: true, initialView: "1" }, ref),
		);
		await editAlice("Edited on 1");
		act(() => ref.current!.openView("2"));
		expect(await findLeavePrompt()).toBeInTheDocument();
		expect(screen.getByDisplayValue("Edited on 1")).toBeInTheDocument();
	});

	it("[ISSUE-3507-ITEM-2] disableRouting: showOverview from outside the form asks before dropping a dirty record", async () => {
		const ref = React.createRef<CrudDispatch>();
		renderPlain(
			crudEl(peopleModel(), { disableRouting: true, initialView: "1" }, ref),
		);
		await editAlice("Edited on 1");
		act(() => ref.current!.showOverview());
		expect(await findLeavePrompt()).toBeInTheDocument();
		expect(screen.getByDisplayValue("Edited on 1")).toBeInTheDocument();
	});

	it("[ISSUE-3507-ITEM-2] disableRouting: No keeps the dirty record with its edit, calls no goBackCallback, and it still asks", async () => {
		const ref = React.createRef<CrudDispatch>();
		const goBackCallback = vi.fn();
		renderPlain(
			crudEl(
				peopleModel(),
				{ disableRouting: true, initialView: "1", goBackCallback },
				ref,
			),
		);
		await editAlice("Edited on 1");
		act(() => ref.current!.showOverview());
		fireEvent.click(
			within(await findLeavePrompt()).getByRole("button", { name: "No" }),
		);
		await waitFor(() => expect(leavePrompts()).toHaveLength(0));
		await act(async () => {});
		expect(goBackCallback).not.toHaveBeenCalled();
		expect(screen.getByTestId("form-id")).toHaveTextContent("1");
		expect(screen.getByDisplayValue("Edited on 1")).toBeInTheDocument();
		act(() => ref.current!.openView("2"));
		expect(await findLeavePrompt()).toBeInTheDocument();
	});

	it("[ISSUE-3507-ITEM-2] disableRouting: after Yes the page's open shows the other record, and the edit is gone", async () => {
		renderPlain(
			crudEl(peopleModel(), { disableRouting: true, initialView: "1" }),
		);
		await editAlice("Edited on 1");
		act(() => pageLog.current!.customProps.open("2"));
		await confirmLeave();
		expect(
			await screen.findByDisplayValue("Bob", undefined, LOAD),
		).toBeInTheDocument();
		expect(screen.getByTestId("form-id")).toHaveTextContent("2");
		// record 2 is clean: back to record 1 without asking
		act(() => pageLog.current!.customProps.open("1"));
		expect(
			await screen.findByDisplayValue("Alice", undefined, LOAD),
		).toBeInTheDocument();
		expect(screen.queryByDisplayValue("Edited on 1")).toBeNull();
	});

	it("[ISSUE-3507-ITEM-2] disableRouting: the page's goBack asks once, and goBackCallback runs only after Yes", async () => {
		const goBackCallback = vi.fn();
		renderPlain(
			crudEl(peopleModel(), {
				disableRouting: true,
				initialView: "1",
				goBackCallback,
			}),
		);
		await editAlice("Edited on 1");
		// a block body: the page's goBack returns a promise (it may ask first)
		act(() => {
			pageLog.current!.customProps.goBack();
		});
		fireEvent.click(
			within(await findLeavePrompt()).getByRole("button", { name: "No" }),
		);
		await waitFor(() => expect(leavePrompts()).toHaveLength(0));
		await act(async () => {});
		expect(goBackCallback).not.toHaveBeenCalled();
		expect(screen.getByTestId("form-id")).toHaveTextContent("1");
		act(() => {
			pageLog.current!.customProps.goBack();
		});
		await confirmLeave();
		// CRUD's own switch, which goBack starts, does not ask a second time
		await waitFor(() => expect(screen.queryByTestId("form-id")).toBeNull());
		expect(goBackCallback).toHaveBeenCalledTimes(1);
		expect(gridWrapper()).not.toHaveClass("Mui-hidden");
	});

	it("[ISSUE-3507-ITEM-2] disableRouting: a switch while the question is open asks no second time, and Yes shows the latest view", async () => {
		const ref = React.createRef<CrudDispatch>();
		const goBackCallback = vi.fn();
		renderPlain(
			crudEl(
				peopleModel(),
				{ disableRouting: true, initialView: "1", goBackCallback },
				ref,
			),
		);
		await editAlice("Edited on 1");
		act(() => ref.current!.showOverview());
		await findLeavePrompt();
		act(() => ref.current!.openView("2"));
		await act(async () => {});
		expect(leavePrompts()).toHaveLength(1);
		await confirmLeave();
		expect(
			await screen.findByDisplayValue("Bob", undefined, LOAD),
		).toBeInTheDocument();
		// the overview was replaced by the later switch
		expect(goBackCallback).not.toHaveBeenCalled();
	});

	it("[ISSUE-3507-ITEM-2] disableRouting: Yes calls the goBackCallback of the latest render", async () => {
		const model = peopleModel();
		const ref = React.createRef<CrudDispatch>();
		const first = vi.fn();
		const second = vi.fn();
		const props = (goBackCallback: () => void): CP => ({
			disableRouting: true,
			initialView: "1",
			goBackCallback,
		});
		const result = renderPlain(crudEl(model, props(first), ref));
		await editAlice("Edited on 1");
		act(() => ref.current!.showOverview());
		await findLeavePrompt();
		rerenderPlain(result, crudEl(model, props(second), ref));
		await confirmLeave();
		await waitFor(() => expect(screen.queryByTestId("form-id")).toBeNull());
		expect(first).not.toHaveBeenCalled();
		expect(second).toHaveBeenCalledTimes(1);
	});

	it("[ISSUE-3507-ITEM-2] disableRouting: a question whose record page is gone holds back no later switch", async () => {
		const model = peopleModel();
		const ref = React.createRef<CrudDispatch>();
		const extra: CP = { disableRouting: true, initialView: "1" };
		const result = renderPlain(crudEl(model, extra, ref));
		await editAlice("Edited on 1");
		act(() => ref.current!.openView("2"));
		await findLeavePrompt();
		// the app drops the record page, and its question with it
		rerenderPlain(result, crudEl(model, extra, ref, false));
		await waitFor(() => expect(leavePrompts()).toHaveLength(0));
		act(() => ref.current!.showOverview());
		expect(gridWrapper()).not.toHaveClass("Mui-hidden");
	});

	it("[ISSUE-3507-ITEM-5] opening another record within the same millisecond still starts a fresh page", async () => {
		const ref = React.createRef<CrudDispatch>();
		const tick = freezeDate();
		try {
			renderPlain(
				crudEl(
					peopleModel(),
					{ disableRouting: true, initialView: "1" },
					ref,
					CountingPage,
				),
			);
			await screen.findByDisplayValue("Alice", undefined, LOAD);
			tick();
			act(() => ref.current!.openView("2"));
			await screen.findByDisplayValue("Bob", undefined, LOAD);
			tick();
			act(() => ref.current!.openView("1"));
			await screen.findByDisplayValue("Alice", undefined, LOAD);
			fireEvent.click(screen.getByRole("button", { name: "Bump" }));
			expect(screen.getByTestId("count")).toHaveTextContent("bumped 1");
			// no tick: the same millisecond as the previous switch
			act(() => ref.current!.openView("2"));
			await screen.findByDisplayValue("Bob", undefined, LOAD);
			expect(screen.getByTestId("count")).toHaveTextContent("bumped 0");
		} finally {
			vi.useRealTimers();
		}
	});

	it("[ISSUE-3507-ITEM-5] 'save and new' in one go gives an empty create form", async () => {
		renderPlain(
			crudEl(peopleModel(), { disableRouting: true, initialView: "new" }),
		);
		const inputs = await fillCreateForm();
		await act(async () => {
			await pageLog.current!.submit();
			pageLog.current!.customProps.open("new");
		});
		await waitFor(() =>
			expect(screen.getByTestId("form-id")).toHaveTextContent("null"),
		);
		expect(screen.getAllByRole("textbox")[0]).toHaveValue("");
		expect(inputs[0]).not.toBeInTheDocument();
	});

	it("[ISSUE-3507-ITEM-5] disableRouting: opening another record and this one again in one go starts a fresh page", async () => {
		const ref = React.createRef<CrudDispatch>();
		renderPlain(
			crudEl(
				peopleModel(),
				{ disableRouting: true, initialView: "1" },
				ref,
				CountingPage,
			),
		);
		await screen.findByDisplayValue("Alice", undefined, LOAD);
		fireEvent.click(screen.getByRole("button", { name: "Bump" }));
		expect(screen.getByTestId("count")).toHaveTextContent("bumped 1");
		act(() => {
			ref.current!.openView("2");
			ref.current!.openView("1");
		});
		await waitFor(() =>
			expect(screen.getByTestId("count")).toHaveTextContent("bumped 0"),
		);
		expect(
			await screen.findByDisplayValue("Alice", undefined, LOAD),
		).toBeInTheDocument();
	});

	it("[ISSUE-3507-ITEM-5] routed: opening another record and this one again in one go starts a fresh page", async () => {
		const h = createMemoryHistory({ initialEntries: ["/rec/1"] });
		renderRouted(h, crudEl(peopleModel(), {}, undefined, CountingPage));
		await screen.findByDisplayValue("Alice", undefined, LOAD);
		fireEvent.click(screen.getByRole("button", { name: "Bump" }));
		expect(screen.getByTestId("count")).toHaveTextContent("bumped 1");
		act(() => {
			h.push("/rec/2");
			h.push("/rec/1");
		});
		await waitFor(() =>
			expect(screen.getByTestId("count")).toHaveTextContent("bumped 0"),
		);
		expect(
			await screen.findByDisplayValue("Alice", undefined, LOAD),
		).toBeInTheDocument();
	});

	it("[ISSUE-3507-ITEM-5] opening the record shown or one of its tabs keeps the page", async () => {
		const ref = React.createRef<CrudDispatch>();
		const h = createMemoryHistory({ initialEntries: ["/rec/1"] });
		renderRouted(h, crudEl(peopleModel(), {}, ref, CountingPage));
		await screen.findByDisplayValue("Alice", undefined, LOAD);
		fireEvent.click(screen.getByRole("button", { name: "Bump" }));
		act(() => h.push("/rec/1/more"));
		act(() => ref.current!.openView("1"));
		await act(async () => {});
		expect(h.location.pathname).toBe("/rec/1");
		expect(screen.getByTestId("count")).toHaveTextContent("bumped 1");
	});

	it("[ISSUE-3507-ITEM-5] routed: 'save and new' in one go gives an empty create form", async () => {
		const h = createMemoryHistory({ initialEntries: ["/rec/new"] });
		renderRouted(h, crudEl(peopleModel()));
		const inputs = await fillCreateForm();
		await act(async () => {
			await pageLog.current!.submit();
			pageLog.current!.customProps.open("new");
		});
		await waitFor(() =>
			expect(screen.getByTestId("form-id")).toHaveTextContent("null"),
		);
		expect(h.location.pathname).toBe("/rec/new");
		expect(screen.getAllByRole("textbox")[0]).toHaveValue("");
		expect(inputs[0]).not.toBeInTheDocument();
	});
});

describe("CrudDispatch", () => {
	it("[ISSUE-3507-ITEM-5] refreshGrid reloads the grid on every call, also twice within one millisecond", async () => {
		const ref = React.createRef<CrudDispatch>();
		freezeDate();
		try {
			renderPlain(crudEl(peopleModel(), { disableRouting: true }, ref));
			await screen.findByTestId("grid");
			const tokens = [lastGrid().forceRefreshToken];
			act(() => ref.current!.refreshGrid());
			tokens.push(lastGrid().forceRefreshToken);
			act(() => ref.current!.refreshGrid());
			tokens.push(lastGrid().forceRefreshToken);
			expect(new Set(tokens).size).toBe(3);
		} finally {
			vi.useRealTimers();
		}
	});
});
