/**
 * What the Form's submit resolves to: whether it submitted (saved, deleted, or in flow mode
 * staged the values) or did nothing. Flow stage changes (goToStage) keep their stage on
 * false, see FlowEngine.test.tsx.
 *
 * Every test mounts a Form on record "1" of the formFixture model (title "T1").
 */
import { describe, expect, it, vi } from "vitest";
import { act } from "@testing-library/react";
import MockConnector from "../../../src/stories/test-utils/MockConnector";
import { FormSubmitOptions } from "../../../src/backend-components/Form/Form";
import {
	capture,
	loaded,
	makeModel,
	mountForm,
	recordData,
	settle,
	setupFormTests,
	Sink,
	TestFormProps,
} from "./formFixture";

setupFormTests();

/**
 * Mounts the form and waits until it shows record "1"
 * @returns The form sink and the spies of the connector's update and delete
 */
const setup = async (props: TestFormProps = {}) => {
	const connector = new MockConnector(recordData());
	const update = vi.spyOn(connector, "update");
	const remove = vi.spyOn(connector, "delete");
	const sink: Sink = {};
	mountForm(makeModel({}, connector), capture(sink), props);
	await loaded(sink);
	return { sink, update, remove };
};

/**
 * Submits through the context and returns what submit resolved to
 */
const submit = async (sink: Sink, params?: FormSubmitOptions) => {
	let result: boolean | undefined;
	await act(async () => {
		result = await sink.ctx!.submit(params);
	});
	await settle();
	return result;
};

describe("Form submit result", () => {
	it("[ISSUE-3504-ITEM-4] submit resolves true once it saved the record", async () => {
		const { sink, update } = await setup();
		act(() => sink.ctx!.setFieldValue("title", "x"));
		await settle();
		expect(await submit(sink)).toBe(true);
		expect(update).toHaveBeenCalledTimes(1);
	});

	it("[ISSUE-3504-ITEM-4] submit of a clean form resolves false, with ignoreDirtyCheck it saves and resolves true", async () => {
		const { sink, update } = await setup();
		expect(await submit(sink), "a clean form").toBe(false);
		expect(update).not.toHaveBeenCalled();
		expect(await submit(sink, { ignoreDirtyCheck: true })).toBe(true);
		expect(update).toHaveBeenCalledTimes(1);
	});

	it("[ISSUE-3504-ITEM-4] submit resolves false when preSubmit cancels, and when it throws", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		let cancel: () => boolean = () => true;
		const preSubmit = vi.fn(() => cancel());
		const { sink, update } = await setup({ preSubmit });
		act(() => sink.ctx!.setFieldValue("title", "x"));
		await settle();
		expect(await submit(sink), "preSubmit returned true").toBe(false);
		cancel = () => {
			throw new Error("check failed");
		};
		expect(await submit(sink), "preSubmit threw").toBe(false);
		expect(update).not.toHaveBeenCalled();
		cancel = () => false;
		expect(await submit(sink), "preSubmit returned false").toBe(true);
		expect(update).toHaveBeenCalledTimes(1);
	});

	it("[ISSUE-3504-ITEM-4] submit with deleteOnSubmit resolves true once it deleted the record", async () => {
		const onDeleted = vi.fn();
		const { sink, update, remove } = await setup({
			deleteOnSubmit: true,
			onDeleted,
		});
		act(() => sink.ctx!.setFieldValue("title", "x"));
		await settle();
		expect(await submit(sink)).toBe(true);
		expect(remove.mock.calls.map((call) => call[0])).toEqual(["1"]);
		expect(onDeleted).toHaveBeenCalledWith("1");
		expect(update).not.toHaveBeenCalled();
	});
});
