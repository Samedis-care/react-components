/**
 * Nested forms (FormProps.nestedFormName): saved, validated and counted as dirty by the
 * parent form, their state kept in the parent across an unmount, and their registration
 * following their props. The parent does not save while a nested form is loading
 * (FormContextData.nestedFormsLoading).
 */
import { describe, expect, it, vi } from "vitest";
import React from "react";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { computeAccessibleDescription } from "dom-accessibility-api";
import Form, {
	PageProps,
	useFormContext,
} from "../../../src/backend-components/Form/Form";
import DefaultErrorComponent from "../../../src/backend-components/Form/DefaultErrorComponent";
import DefaultFormPage from "../../../src/backend-components/Form/DefaultFormPage";
import FormField from "../../../src/backend-components/Form/Field";
import FlowEngineSaveButton from "../../../src/backend-components/Form/FlowEngine/FlowEngineSaveButton";
import FormAutoSave from "../../../src/backend-components/Form/FormAutoSave";
import Connector from "../../../src/backend-integration/Connector/Connector";
import { ModelUnknown } from "../../../src/backend-integration";
import ModelDataStore from "../../../src/backend-integration/Store";
import MockConnector from "../../../src/stories/test-utils/MockConnector";
import {
	capture,
	loaded,
	makeModel,
	mountForm,
	mountNested,
	recordData,
	settle,
	setupFormTests,
	Sink,
	trySubmit,
} from "./formFixture";

setupFormTests();

/**
 * Why the form does not save while a nested form is loading: the refusal of submit, and
 * the description of the Save buttons
 */
const LOADING = "The form can be saved once it has fully loaded";

/** The message of a caught error, else the value itself (null: nothing was thrown) */
const messageOf = (error: unknown) =>
	error instanceof Error ? error.message : error;

/**
 * Holds the connector's reads from now on until the returned function is called, as a
 * server that has not answered yet
 */
const holdReads = (connector: MockConnector) => {
	const read = connector.read.bind(connector);
	let release = () => {};
	const held = new Promise<void>((resolve) => (release = resolve));
	// spied on as a Connector, whose read may answer later
	const reader: Connector = connector;
	vi.spyOn(reader, "read").mockImplementation((id) =>
		held.then(() => read(id)),
	);
	return release;
};

/** The part of Node's process collectUnhandled uses (the test config has no Node types) */
interface RejectionEvents {
	listeners(event: "unhandledRejection"): ((reason: unknown) => void)[];
	removeAllListeners(event: "unhandledRejection"): void;
	on(event: "unhandledRejection", listener: (reason: unknown) => void): void;
	off(event: "unhandledRejection", listener: (reason: unknown) => void): void;
}

const nodeProcess = (globalThis as unknown as { process: RejectionEvents })
	.process;

/**
 * Runs `body` and returns the rejections it left unhandled, collected instead of failing
 * the whole run
 */
const collectUnhandled = async (
	body: () => Promise<void>,
): Promise<unknown[]> => {
	const vitestHandlers = nodeProcess.listeners("unhandledRejection");
	nodeProcess.removeAllListeners("unhandledRejection");
	const unhandled: unknown[] = [];
	const collect = (reason: unknown) => void unhandled.push(reason);
	nodeProcess.on("unhandledRejection", collect);
	try {
		await body();
		// unhandled rejections are reported on a later macrotask
		await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
	} finally {
		nodeProcess.off("unhandledRejection", collect);
		vitestHandlers.forEach((handler) =>
			nodeProcess.on("unhandledRejection", handler),
		);
	}
	return unhandled;
};

describe("Nested forms: bugs", () => {
	it("[ISSUE-3502-ITEM-5] a nested form whose record failed to load does not break the parent's save", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const parentConnector = new MockConnector(recordData());
		const parentUpdate = vi.spyOn(parentConnector, "update");
		const { parent } = mountNested(
			makeModel(),
			makeModel({}, parentConnector),
			{ id: "999" },
		);
		await loaded(parent);
		await screen.findByText(/not found/);
		act(() => parent.ctx!.setFieldValue("title", "parent edit"));
		await settle();
		const error = await trySubmit(parent);
		expect({
			error: error instanceof Error ? error.message : error,
			parentUpdates: parentUpdate.mock.calls.length,
		}).toEqual({ error: null, parentUpdates: 1 });
	});

	it("[ISSUE-3502-ITEM-5] a nested form whose record failed to load does not keep a parent with nestedSubmitBeforeParent from saving, and onSubmit runs", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const parentConnector = new MockConnector(recordData());
		const parentUpdate = vi.spyOn(parentConnector, "update");
		const onSubmit = vi.fn();
		const { parent } = mountNested(
			// a required field: a nested form without a record has nothing to validate either
			makeModel({ title: { validate: (v) => (v ? null : "required") } }),
			makeModel({}, parentConnector),
			{ id: "999", nestedSubmitBeforeParent: true },
			undefined,
			{ onSubmit },
		);
		await loaded(parent);
		await screen.findByText(/not found/);
		act(() => parent.ctx!.setFieldValue("title", "parent edit"));
		await settle();
		const error = await trySubmit(parent);
		expect({
			error: error instanceof Error ? error.message : error,
			parentUpdates: parentUpdate.mock.calls.length,
			onSubmit: onSubmit.mock.calls.length,
			parentDirty: parent.ctx!.dirty,
		}).toEqual({
			error: null,
			parentUpdates: 1,
			onSubmit: 1,
			parentDirty: false,
		});
	});

	it("[ISSUE-3502-ITEM-5] the parent does not save while a nested form's record is loading, says why, and saves both once it has loaded", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const parentConnector = new MockConnector(recordData());
		const parentUpdate = vi.spyOn(parentConnector, "update");
		const childConnector = new MockConnector(recordData());
		const childUpdate = vi.spyOn(childConnector, "update");
		const release = holdReads(childConnector);
		const { parent, child } = mountNested(
			makeModel({}, childConnector),
			makeModel({}, parentConnector),
		);
		await loaded(parent);
		act(() => parent.ctx!.setFieldValue("title", "parent edit"));
		await settle();
		const loadingFlag = parent.ctx!.nestedFormsLoading;
		const whileLoading = await trySubmit(parent);
		await settle();
		// the form's error component shows the refusal (DefaultErrorComponent: a dialog)
		const shown = screen.queryByText(LOADING) !== null;
		const updatesWhileLoading = parentUpdate.mock.calls.length;

		release();
		await loaded(child, "T2");
		act(() => child.ctx!.setFieldValue("title", "child edit"));
		await settle();
		const onceLoaded = await trySubmit(parent);
		expect({
			loadingFlag,
			whileLoading: messageOf(whileLoading),
			shown,
			updatesWhileLoading,
			loadedFlag: parent.ctx!.nestedFormsLoading,
			onceLoaded: messageOf(onceLoaded),
			parentTitles: parentUpdate.mock.calls.map((call) => call[0].title),
			childTitles: childUpdate.mock.calls.map((call) => call[0].title),
		}).toEqual({
			loadingFlag: true,
			whileLoading: LOADING,
			shown: true,
			updatesWhileLoading: 0,
			loadedFlag: false,
			onceLoaded: null,
			parentTitles: ["parent edit"],
			childTitles: ["child edit"],
		});
	});

	it("[ISSUE-3502-ITEM-5] while a nested form's record is loading, the parent's Save buttons are unavailable and say why", async () => {
		const parentConnector = new MockConnector(recordData());
		const parentUpdate = vi.spyOn(parentConnector, "update");
		const childConnector = new MockConnector(recordData());
		const release = holdReads(childConnector);
		const childModel = makeModel({}, childConnector);
		const child: Sink = {};
		const ChildPage = capture(child);
		const Page = (props: PageProps<ModelUnknown, undefined>) => (
			<DefaultFormPage
				{...props}
				customProps={{
					goBack: () => {},
					open: () => {},
					hasCustomSubmitHandler: false,
				}}
				autoBack={false}
			>
				<FormField name={"title"} />
				<FlowEngineSaveButton>{"Save all"}</FlowEngineSaveButton>
				<Form
					model={childModel}
					id={"2"}
					nestedFormName={"child"}
					errorComponent={DefaultErrorComponent}
					customProps={undefined}
				>
					{ChildPage}
				</Form>
			</DefaultFormPage>
		);
		mountForm(makeModel({}, parentConnector), Page);
		fireEvent.change(await screen.findByDisplayValue("T1"), {
			target: { value: "parent edit" },
		});
		await settle();
		const save = screen.getByRole("button", { name: "Save" });
		const saveAll = screen.getByRole("button", { name: "Save all" });
		const state = () => ({
			save: save.getAttribute("aria-disabled"),
			saveAll: saveAll.getAttribute("aria-disabled"),
			description: computeAccessibleDescription(save),
			saveAllDescription: computeAccessibleDescription(saveAll),
		});
		const whileLoading = state();
		fireEvent.mouseOver(save);
		const tooltip = (await screen.findByRole("tooltip")).textContent;
		fireEvent.click(save);
		fireEvent.click(saveAll);
		await settle();
		const updatesWhileLoading = parentUpdate.mock.calls.length;

		release();
		await loaded(child, "T2");
		const onceLoaded = state();
		fireEvent.click(save);
		await waitFor(() => expect(parentUpdate).toHaveBeenCalled());
		await settle();
		expect({
			whileLoading,
			tooltip,
			updatesWhileLoading,
			onceLoaded,
			parentTitles: parentUpdate.mock.calls.map((call) => call[0].title),
		}).toEqual({
			whileLoading: {
				save: "true",
				saveAll: "true",
				description: LOADING,
				saveAllDescription: LOADING,
			},
			tooltip: LOADING,
			updatesWhileLoading: 0,
			onceLoaded: {
				save: null,
				saveAll: null,
				description: "",
				saveAllDescription: "",
			},
			parentTitles: ["parent edit"],
		});
	});

	it("[ISSUE-3502-ITEM-5] FormAutoSave waits while a nested form's record is loading, and saves once it has loaded", async () => {
		const parentConnector = new MockConnector(recordData());
		const parentUpdate = vi.spyOn(parentConnector, "update");
		const childConnector = new MockConnector(recordData());
		const release = holdReads(childConnector);
		const childModel = makeModel({}, childConnector);
		const parent: Sink = {};
		const child: Sink = {};
		const ChildPage = capture(child);
		const ParentPage = () => {
			parent.ctx = useFormContext<ModelUnknown>();
			return (
				<>
					<FormAutoSave debounceTime={0} className={"auto-save"} />
					<Form
						model={childModel}
						id={"2"}
						nestedFormName={"child"}
						errorComponent={DefaultErrorComponent}
						customProps={undefined}
					>
						{ChildPage}
					</Form>
				</>
			);
		};
		mountForm(makeModel({}, parentConnector), ParentPage);
		await loaded(parent);
		act(() => parent.ctx!.setFieldValue("title", "parent edit"));
		await settle();
		// the auto-save's status region (the nested form's loader is a status too)
		const status = () => document.querySelector(".auto-save")?.textContent;
		const whileLoading = {
			updates: parentUpdate.mock.calls.length,
			status: status(),
		};

		release();
		await loaded(child, "T2");
		await waitFor(() => expect(parentUpdate).toHaveBeenCalled());
		await settle();
		expect({
			whileLoading,
			parentTitles: parentUpdate.mock.calls.map((call) => call[0].title),
			status: status(),
		}).toEqual({
			whileLoading: { updates: 0, status: "" },
			parentTitles: ["parent edit"],
			status: "Saved",
		});
	});

	it("[ISSUE-3502-ITEM-5] a form nested in a nested form holds up the parent's save until it has loaded", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const parentConnector = new MockConnector(recordData());
		const parentUpdate = vi.spyOn(parentConnector, "update");
		const innerConnector = new MockConnector(recordData());
		const release = holdReads(innerConnector);
		const innerModel = makeModel({}, innerConnector);
		const inner: Sink = {};
		const InnerPage = capture(inner);
		const { parent, child } = mountNested(
			makeModel(),
			makeModel({}, parentConnector),
			{},
			() => (
				<Form
					model={innerModel}
					id={"1"}
					nestedFormName={"inner"}
					errorComponent={DefaultErrorComponent}
					customProps={undefined}
				>
					{InnerPage}
				</Form>
			),
		);
		await loaded(parent);
		await loaded(child, "T2");
		act(() => parent.ctx!.setFieldValue("title", "parent edit"));
		await settle();
		const flagsWhileLoading = {
			parent: parent.ctx!.nestedFormsLoading,
			child: child.ctx!.nestedFormsLoading,
		};
		const whileLoading = await trySubmit(parent);
		const updatesWhileLoading = parentUpdate.mock.calls.length;

		release();
		await loaded(inner);
		const onceLoaded = await trySubmit(parent);
		expect({
			flagsWhileLoading,
			whileLoading: messageOf(whileLoading),
			updatesWhileLoading,
			loadedFlag: parent.ctx!.nestedFormsLoading,
			onceLoaded: messageOf(onceLoaded),
			parentTitles: parentUpdate.mock.calls.map((call) => call[0].title),
		}).toEqual({
			flagsWhileLoading: { parent: true, child: true },
			whileLoading: LOADING,
			updatesWhileLoading: 0,
			loadedFlag: false,
			onceLoaded: null,
			parentTitles: ["parent edit"],
		});
	});

	it("[ISSUE-3502-ITEM-5] a nested form the parent does not save (disableNestedSubmit) does not hold up its save while it loads", async () => {
		const parentConnector = new MockConnector(recordData());
		const parentUpdate = vi.spyOn(parentConnector, "update");
		const childConnector = new MockConnector(recordData());
		const release = holdReads(childConnector);
		const { parent, child } = mountNested(
			makeModel({}, childConnector),
			makeModel({}, parentConnector),
			{ disableNestedSubmit: true },
		);
		await loaded(parent);
		act(() => parent.ctx!.setFieldValue("title", "parent edit"));
		await settle();
		const loadingFlag = parent.ctx!.nestedFormsLoading;
		const error = await trySubmit(parent);
		const parentTitles = parentUpdate.mock.calls.map((call) => call[0].title);
		release();
		await loaded(child, "T2");
		expect({ loadingFlag, error: messageOf(error), parentTitles }).toEqual({
			loadingFlag: false,
			error: null,
			parentTitles: ["parent edit"],
		});
	});

	it("[ISSUE-3502-ITEM-5] a nested form switched to a record that fails to load drops out of the parent's save", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const parentConnector = new MockConnector(recordData());
		const parentUpdate = vi.spyOn(parentConnector, "update");
		const childConnector = new MockConnector(recordData());
		const childUpdate = vi.spyOn(childConnector, "update");
		const childModel = makeModel({}, childConnector);
		const parent: Sink = {};
		const child: Sink = {};
		const ChildPage = capture(child);
		let setChildId: (id: string) => void = () => {};
		const ParentPage = () => {
			parent.ctx = useFormContext<ModelUnknown>();
			const [childId, setId] = React.useState("2");
			setChildId = setId;
			return (
				<Form
					model={childModel}
					id={childId}
					nestedFormName={"child"}
					errorComponent={DefaultErrorComponent}
					customProps={undefined}
				>
					{ChildPage}
				</Form>
			);
		};
		mountForm(makeModel({}, parentConnector), ParentPage);
		await loaded(parent);
		await loaded(child, "T2");
		act(() => setChildId("999"));
		await screen.findByText(/not found/);
		act(() => parent.ctx!.setFieldValue("title", "parent edit"));
		await settle();
		const error = await trySubmit(parent);
		expect({
			error: error instanceof Error ? error.message : error,
			parentUpdates: parentUpdate.mock.calls.length,
			childUpdates: childUpdate.mock.calls.length,
		}).toEqual({ error: null, parentUpdates: 1, childUpdates: 0 });
	});

	it("[ISSUE-3502-ITEM-5] a nested form shown again holds up the parent's save while its record loads again", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const parentConnector = new MockConnector(recordData());
		const parentUpdate = vi.spyOn(parentConnector, "update");
		const childConnector = new MockConnector(recordData());
		const childUpdate = vi.spyOn(childConnector, "update");
		const childModel = makeModel({}, childConnector);
		const { parent, child, control } = mountNested(
			childModel,
			makeModel({}, parentConnector),
		);
		await loaded(parent);
		await loaded(child, "T2");
		act(() => child.ctx!.setFieldValue("title", "edited"));
		await settle();
		act(() => control.setShow(false));
		await settle();
		// the record leaves the query cache (react-query's gcTime), so it loads again
		ModelDataStore.removeQueries({
			queryKey: childModel.getReactQueryKey("2", false),
		});
		const release = holdReads(childConnector);
		act(() => control.setShow(true));
		await settle();
		act(() => parent.ctx!.setFieldValue("note", "parent edit"));
		await settle();
		const error = await trySubmit(parent);
		const sent = {
			parent: parentUpdate.mock.calls.length,
			child: childUpdate.mock.calls.length,
		};
		release();
		await settle();
		expect({ error: messageOf(error), sent }).toEqual({
			error: LOADING,
			sent: { parent: 0, child: 0 },
		});
	});

	it("[ISSUE-3502-ITEM-5] the edits a nested form kept in the parent are saved with it when its record then fails to load", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const childConnector = new MockConnector(recordData());
		const childUpdate = vi.spyOn(childConnector, "update");
		const childModel = makeModel({}, childConnector);
		const { parent, child, control } = mountNested(childModel);
		await loaded(parent);
		await loaded(child, "T2");
		act(() => child.ctx!.setFieldValue("title", "edited"));
		await settle();
		act(() => control.setShow(false));
		await settle();
		// the record leaves the query cache (react-query's gcTime), and may no longer be read
		ModelDataStore.removeQueries({
			queryKey: childModel.getReactQueryKey("2", false),
		});
		const reader: Connector = childConnector;
		vi.spyOn(reader, "read").mockImplementation(() => {
			throw new Error("No permission to read the record");
		});
		act(() => control.setShow(true));
		await screen.findByText(/No permission/);
		act(() => parent.ctx!.setFieldValue("note", "parent edit"));
		await settle();
		const error = await trySubmit(parent);
		expect({
			error: messageOf(error),
			loadingFlag: parent.ctx!.nestedFormsLoading,
			childTitles: childUpdate.mock.calls.map((call) => call[0].title),
		}).toEqual({ error: null, loadingFlag: false, childTitles: ["edited"] });
	});

	it("[ISSUE-3502-ITEM-32] while the record of a nested onlyWarnChanged form is loading, the parent's hint validation and changes leave no rejection unhandled, and its save goes through once it has loaded", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const parentConnector = new MockConnector(recordData());
		const parentUpdate = vi.spyOn(parentConnector, "update");
		const childConnector = new MockConnector(recordData());
		const release = holdReads(childConnector);
		const { parent, child } = mountNested(
			makeModel({}, childConnector),
			makeModel({}, parentConnector),
			{ onlyWarnChanged: true },
			undefined,
			{ onlyWarnChanged: true },
		);
		await loaded(parent);
		let hints: unknown = null;
		let error: unknown = null;
		const unhandled = await collectUnhandled(async () => {
			act(() => parent.ctx!.setFieldValue("title", "parent edit"));
			await settle();
			await act(async () => {
				hints = await Promise.resolve(parent.ctx!.validateForm("hint")).catch(
					String,
				);
				error = await parent
					.ctx!.submit({ ignoreWarnings: true })
					.then(() => null, messageOf);
			});
		});
		const updatesWhileLoading = parentUpdate.mock.calls.length;
		release();
		await loaded(child, "T2");
		let onceLoaded: unknown = null;
		await act(async () => {
			onceLoaded = await parent
				.ctx!.submit({ ignoreWarnings: true })
				.then(() => null, messageOf);
		});
		expect({
			unhandled: unhandled.map(String),
			hints,
			error,
			updatesWhileLoading,
			onceLoaded,
			parentUpdates: parentUpdate.mock.calls.length,
		}).toEqual({
			unhandled: [],
			hints: {},
			error: LOADING,
			updatesWhileLoading: 0,
			onceLoaded: null,
			parentUpdates: 1,
		});
	});
});
