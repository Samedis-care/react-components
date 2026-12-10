/**
 * Nested forms (FormProps.nestedFormName): saved, validated and counted as dirty by the
 * parent form, their state kept in the parent across an unmount, and their registration
 * following their props.
 */
import { describe, expect, it, vi } from "vitest";
import React from "react";
import { act, screen } from "@testing-library/react";
import Form, {
	useFormContext,
} from "../../../src/backend-components/Form/Form";
import DefaultErrorComponent from "../../../src/backend-components/Form/DefaultErrorComponent";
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

	it("[ISSUE-3502-ITEM-5] a nested form whose record is still loading does not break the parent's save, and is saved with it once loaded", async () => {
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
		const whileLoading = await trySubmit(parent);
		const parentTitles = parentUpdate.mock.calls.map((call) => call[0].title);

		release();
		await loaded(child, "T2");
		act(() => child.ctx!.setFieldValue("title", "child edit"));
		await settle();
		const onceLoaded = await trySubmit(parent);
		expect({
			whileLoading:
				whileLoading instanceof Error ? whileLoading.message : whileLoading,
			parentTitles,
			onceLoaded: onceLoaded instanceof Error ? onceLoaded.message : onceLoaded,
			childTitles: childUpdate.mock.calls.map((call) => call[0].title),
		}).toEqual({
			whileLoading: null,
			parentTitles: ["parent edit"],
			onceLoaded: null,
			childTitles: ["child edit"],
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

	it("[ISSUE-3502-ITEM-5] the edits of a nested form shown again are saved with the parent while its record loads again", async () => {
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
		release();
		await settle();
		expect({
			error: error instanceof Error ? error.message : error,
			childTitles: childUpdate.mock.calls.map((call) => call[0].title),
		}).toEqual({ error: null, childTitles: ["edited"] });
	});

	it("[ISSUE-3502-ITEM-32] a parent saves while the record of a nested onlyWarnChanged form is loading, and its changes leave no rejection unhandled", async () => {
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
					.then(() => null, String);
			});
		});
		const parentUpdates = parentUpdate.mock.calls.length;
		release();
		await loaded(child, "T2");
		expect({
			unhandled: unhandled.map(String),
			hints,
			error,
			parentUpdates,
		}).toEqual({ unhandled: [], hints: {}, error: null, parentUpdates: 1 });
	});
});
