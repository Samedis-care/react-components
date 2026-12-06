/**
 * FormContextData.setCustomFieldMounted: a custom field (setCustomFieldDirty,
 * setPostSubmitHandler) whose control is not mounted follows the Form's onlySubmitMounted
 * like the value of an unmounted model field.
 *
 * The page registers a post-submit handler and a dirty flag under the custom field "custom"
 * and leaves both set; the tests mark the field mounted or not.
 */
import { describe, expect, it, vi } from "vitest";
import { act } from "@testing-library/react";
import {
	capture,
	loaded,
	makeModel,
	mountForm,
	settle,
	setupFormTests,
	Sink,
	TestFormProps,
	trySubmit,
} from "./formFixture";

setupFormTests();

/**
 * Mounts the form on record "1" with the dirty flag and the post-submit handler of the
 * custom field "custom" set
 * @param formProps Form props
 */
const mountWithCustomField = async (formProps: TestFormProps) => {
	const sink: Sink = {};
	const result = mountForm(makeModel(), capture(sink), formProps);
	await loaded(sink);
	const handler = vi.fn();
	act(() => {
		sink.ctx!.setPostSubmitHandler("custom", handler);
		sink.ctx!.setCustomFieldDirty("custom", true);
	});
	await settle();
	return { ...result, sink, handler };
};

/**
 * Saves whether or not the form is dirty
 */
const save = async (sink: Sink) => {
	await act(async () => {
		await sink.ctx!.submit({ ignoreDirtyCheck: true, submitToServer: true });
	});
	await settle();
};

describe("Form: setCustomFieldMounted", () => {
	it("[ISSUE-3505-ITEM-25] a custom field never marked counts as mounted under onlySubmitMounted", async () => {
		const { sink, handler } = await mountWithCustomField({
			onlySubmitMounted: true,
		});
		expect(sink.ctx!.dirty).toBe(true);

		expect(await trySubmit(sink)).toBeNull();
		await settle();
		expect(handler).toHaveBeenCalledTimes(1);
	});

	it("[ISSUE-3505-ITEM-25] a custom field marked as not mounted follows the Form's current onlySubmitMounted, for its dirty flag and its post-submit handler", async () => {
		const { sink, handler, rerenderWith } = await mountWithCustomField({
			onlySubmitMounted: true,
		});

		act(() => sink.ctx!.setCustomFieldMounted("custom", false));
		await settle();
		expect(sink.ctx!.dirty, "on").toBe(false);
		await save(sink);
		expect(handler, "on").not.toHaveBeenCalled();

		rerenderWith({ onlySubmitMounted: false });
		await settle();
		expect(sink.ctx!.dirty, "off").toBe(true);
		await save(sink);
		expect(handler, "off").toHaveBeenCalledTimes(1);

		rerenderWith({ onlySubmitMounted: true });
		await settle();
		expect(sink.ctx!.dirty, "on again").toBe(false);
		await save(sink);
		expect(handler, "on again").toHaveBeenCalledTimes(1);

		// mounted again
		act(() => sink.ctx!.setCustomFieldMounted("custom", true));
		await settle();
		expect(sink.ctx!.dirty, "mounted again").toBe(true);
		await save(sink);
		expect(handler, "mounted again").toHaveBeenCalledTimes(2);
	});

	it("[ISSUE-3505-ITEM-25] marking a custom field as not mounted announces the dirty change before React re-renders", async () => {
		const { sink } = await mountWithCustomField({ onlySubmitMounted: true });
		const events: boolean[] = [];
		sink.ctx!.addEventListener("dirty", (event) => events.push(event.dirty));

		act(() => {
			sink.ctx!.setCustomFieldMounted("custom", false);
			expect(events.at(-1)).toBe(false);
			expect(sink.ctx!.dirty).toBe(true);
		});
		act(() => {
			sink.ctx!.setCustomFieldMounted("custom", true);
			expect(events.at(-1)).toBe(true);
		});
	});

	it("[ISSUE-3505-ITEM-25] in a flow form, staged changes of a custom field marked as not mounted count toward stagedDirty and are saved", async () => {
		// a flow form has onlySubmitMounted unless a stage config turns it off
		const { sink, handler } = await mountWithCustomField({ flowEngine: true });
		act(() => {
			sink.ctx!.setCustomFieldDirty("custom", "staged");
			sink.ctx!.setCustomFieldMounted("custom", false);
		});
		await settle();
		expect(sink.ctx!.stagedDirty).toBe(true);
		expect(sink.ctx!.dirty).toBe(false);

		await save(sink);
		expect(handler).toHaveBeenCalledTimes(1);
	});
});
