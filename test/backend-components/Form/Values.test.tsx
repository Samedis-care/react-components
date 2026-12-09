import { describe, expect, it, vi } from "vitest";
import React, { useEffect } from "react";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import Form, {
	useFormContext,
} from "../../../src/backend-components/Form/Form";
import FormField from "../../../src/backend-components/Form/Field";
import DefaultErrorComponent from "../../../src/backend-components/Form/DefaultErrorComponent";
import MockConnector from "../../../src/stories/test-utils/MockConnector";
import { Framework } from "../../../src/framework";
import {
	Model,
	ModelDataTypeAny,
	ModelUnknown,
	ModelVisibilityDisabled,
	ModelVisibilityDisabledReadOnly,
} from "../../../src/backend-integration";
import {
	capture,
	editRequired,
	loaded,
	makeModel,
	mountForm,
	recordData,
	required,
	settle,
	setupFormTests,
	Sink,
	trySubmit,
} from "./formFixture";
import ModelDataStore from "../../../src/backend-integration/Store";

setupFormTests();

describe("Form values: loading and initialRecord", () => {
	it("[ISSUE-3501-ITEM-1] an object value in initialRecord does not leak into the next create form", async () => {
		const model = makeModel();
		const first: Sink = {};
		mountForm(model, capture(first), {
			id: null,
			initialRecord: { loc: { de: "Prefill" }, address: { city: "Berlin" } },
		});
		await waitFor(() =>
			expect((first.ctx?.values.loc as Record<string, string>)?.de).toBe(
				"Prefill",
			),
		);
		cleanup();
		// the default record the next create form starts from, as cached for the model
		const cached = ModelDataStore.getQueryData(
			model.getReactQueryKey(null, false),
		) as [Record<string, unknown>, unknown];
		expect(cached[0].loc).toEqual({});
		expect(cached[0].address).toEqual({ city: "" });

		const second: Sink = {};
		mountForm(model, capture(second), { id: null });
		await loaded(second, "");
		expect(second.ctx!.values.loc).toEqual({});
		expect(second.ctx!.values.address).toEqual({ city: "" });
	});
});

describe("Form values: refetch and record changes", () => {
	it("[ISSUE-3501-ITEM-10] a refetch replaces an unmodified object value, so a key removed on the server is gone", async () => {
		const connector = new MockConnector(recordData());
		const sink: Sink = {};
		mountForm(makeModel(undefined, connector), capture(sink));
		await loaded(sink);
		connector.update({ id: "1", note: "N1 server", loc: { de: "a" } });
		await act(async () => {
			await sink.ctx!.refetchForm();
		});
		// the refetch has arrived...
		await waitFor(() => expect(sink.ctx!.values.note).toBe("N1 server"));
		// ...and the translation deleted on the server is gone from the form too
		expect(sink.ctx!.values.loc).toEqual({ de: "a" });
		expect(sink.ctx!.dirty).toBe(false);
	});

	it("[ISSUE-3501-ITEM-10] a refetch replaces an unmodified nested object value, so no key the server dropped stays next to the new ones", async () => {
		const before = { new: { ready: 1 }, existing: { ready: 1, expected: 1 } };
		const after = { new: { committed: 1 }, existing: { committed: 2 } };
		const records = recordData();
		records[0].counts = before;
		const connector = new MockConnector(records);
		const sink: Sink = {};
		mountForm(
			makeModel(undefined, connector, {
				// a read-only value the page shows, e.g. counts the server keeps
				counts: {
					type: new ModelDataTypeAny(),
					getLabel: () => "Counts",
					visibility: {
						overview: ModelVisibilityDisabledReadOnly,
						edit: ModelVisibilityDisabledReadOnly,
						create: ModelVisibilityDisabled,
					},
					customData: null,
				},
			}),
			capture(sink),
		);
		await loaded(sink);
		expect(sink.ctx!.values.counts).toEqual(before);
		connector.update({ id: "1", note: "N1 server", counts: after });
		await act(async () => {
			await sink.ctx!.refetchForm();
		});
		await waitFor(() => expect(sink.ctx!.values.note).toBe("N1 server"));
		expect(sink.ctx!.values.counts).toEqual(after);
		expect(sink.ctx!.dirty).toBe(false);
	});

	it("[ISSUE-3501-ITEM-10] a refetch replaces an unmodified object value inside a dotted path and keeps the user's edit of the field next to it, also in what is saved", async () => {
		const records = recordData();
		records[0].address = { city: "C1", geo: { lat: 1, lng: 2 } };
		const connector = new MockConnector(records);
		const sink: Sink = {};
		mountForm(
			makeModel(undefined, connector, {
				"address.geo": {
					type: new ModelDataTypeAny(),
					getLabel: () => "Location",
					visibility: editRequired,
					customData: null,
				},
			}),
			capture(sink),
		);
		await loaded(sink);
		act(() => sink.ctx!.setFieldValue("address.city", "edited"));
		await settle();
		connector.update({
			id: "1",
			note: "N1 server",
			address: { city: "C1", geo: { lat: 1 } },
		});
		await act(async () => {
			await sink.ctx!.refetchForm();
		});
		await waitFor(() => expect(sink.ctx!.values.note).toBe("N1 server"));
		expect(sink.ctx!.values.address).toEqual({
			city: "edited",
			geo: { lat: 1 },
		});
		expect(sink.ctx!.dirtyFields["address.geo"]).toBe(false);
		expect(sink.ctx!.dirtyFields["address.city"]).toBe(true);
		const update = vi.spyOn(connector, "update");
		expect(await trySubmit(sink)).toBeNull();
		expect(update).toHaveBeenCalledTimes(1);
		expect(update.mock.calls[0][0].address).toEqual({
			city: "edited",
			geo: { lat: 1 },
		});
	});

	it("[ISSUE-3501-ITEM-2] switching to a record that is already cached shows that record, not the previous one's edits", async () => {
		const model = makeModel();
		await model.getCached("2");
		const sink: Sink = {};
		const r = mountForm(model, capture(sink));
		await loaded(sink);
		act(() => sink.ctx!.setFieldValue("title", "Edited for 1"));
		await settle();
		r.rerenderWith({ id: "2" });
		await waitFor(() => expect(sink.ctx!.values.id).toBe("2"));
		await settle();
		expect(sink.ctx!.values.title).toBe("T2");
		expect(sink.ctx!.values.loc).toEqual({ de: "x" });
		expect(sink.ctx!.touched.title).toBe(false);
		expect(sink.ctx!.dirty).toBe(false);
	});

	it("[ISSUE-3501-ITEM-2] switching to another record drops the previous record's errors", async () => {
		const sink: Sink = {};
		const r = mountForm(
			makeModel({ title: { validate: required } }),
			capture(sink, () => <FormField name={"title"} />),
		);
		await loaded(sink);
		act(() => sink.ctx!.setFieldValue("title", ""));
		await waitFor(() => expect(sink.ctx!.errors.title).toBe("required"));
		r.rerenderWith({ id: "2" });
		await loaded(sink, "T2");
		// what leaving the field does
		act(() => sink.ctx!.setFieldTouched("title"));
		await settle();
		expect(sink.ctx!.errors.title).toBeUndefined();
		expect(screen.queryByText("required")).toBeNull();
	});

	it("[ISSUE-3501-ITEM-2] switching from a record to a new one starts from the default values, so saving creates a record", async () => {
		const connector = new MockConnector(recordData());
		const create = vi.spyOn(connector, "create");
		const update = vi.spyOn(connector, "update");
		const sink: Sink = {};
		const r = mountForm(makeModel(undefined, connector), capture(sink));
		await loaded(sink);
		act(() => sink.ctx!.setFieldValue("note", "Edited for 1"));
		await settle();
		r.rerenderWith({ id: null });
		await loaded(sink, "");
		expect(sink.ctx!.values).not.toHaveProperty("id");
		expect(sink.ctx!.values.note).toBe("");
		expect(sink.ctx!.dirty).toBe(false);
		act(() => sink.ctx!.setFieldValue("title", "New"));
		expect(await trySubmit(sink)).toBeNull();
		expect(update).not.toHaveBeenCalled();
		expect(create).toHaveBeenCalledTimes(1);
	});

	it("[ISSUE-3501-ITEM-2] switching records mounts the page again and drops the custom state, as on a fresh mount", async () => {
		const model = makeModel();
		await model.getCached("2");
		const sink: Sink = {};
		let mounts = 0;
		const Page = () => {
			sink.ctx = useFormContext<ModelUnknown>();
			useEffect(() => {
				mounts++;
			}, []);
			return null;
		};
		const r = mountForm(model, Page);
		await loaded(sink);
		act(() => sink.ctx!.setCustomState<number>("tab", () => 2));
		expect(sink.ctx!.getCustomState("tab")).toBe(2);
		r.rerenderWith({ id: "2" });
		await loaded(sink, "T2");
		expect(mounts).toBe(2);
		expect(sink.ctx!.getCustomState("tab")).toBeUndefined();
	});

	it("[ISSUE-3505-ITEM-2] switching records drops the validation and submit handlers the previous page left registered", async () => {
		const model = makeModel();
		const sink: Sink = {};
		const ran = new Set<string>();
		// registers its handlers and never removes them, like a control that keeps them after
		// it unmounts so that the next save still covers it
		const Leftover = () => {
			const {
				setCustomValidationHandler,
				setCustomWarningHandler,
				setPreSubmitHandler,
				setPostSubmitHandler,
			} = useFormContext<ModelUnknown>();
			useEffect(() => {
				setCustomValidationHandler("leftover", () => {
					ran.add("validate");
					return {};
				});
				setCustomWarningHandler("leftover", () => {
					ran.add("warn");
					return {};
				});
				setPreSubmitHandler("leftover", () => {
					ran.add("pre");
				});
				setPostSubmitHandler("leftover", () => {
					ran.add("post");
				});
			}, [
				setCustomValidationHandler,
				setCustomWarningHandler,
				setPreSubmitHandler,
				setPostSubmitHandler,
			]);
			return null;
		};
		// shown for record 1 only
		const Page = () => {
			sink.ctx = useFormContext<ModelUnknown>();
			return sink.ctx.id === "1" ? <Leftover /> : null;
		};
		const r = mountForm(model, Page);
		await loaded(sink);
		act(() => sink.ctx!.setFieldValue("title", "Edited"));
		expect(await trySubmit(sink)).toBeNull();
		expect([...ran].sort()).toEqual(["post", "pre", "validate", "warn"]);

		r.rerenderWith({ id: "2" });
		await loaded(sink, "T2");
		ran.clear();
		act(() => sink.ctx!.setFieldValue("title", "T2 edited"));
		expect(await trySubmit(sink)).toBeNull();
		expect([...ran]).toEqual([]);
	});

	it("[ISSUE-3501-ITEM-2] a create form given the id of the record it has just saved keeps its values and its page", async () => {
		const sink: Sink = {};
		let mounts = 0;
		const Page = () => {
			sink.ctx = useFormContext<ModelUnknown>();
			useEffect(() => {
				mounts++;
			}, []);
			return null;
		};
		const r = mountForm(makeModel(undefined, new MockConnector([])), Page, {
			id: null,
		});
		await loaded(sink, "");
		act(() => sink.ctx!.setFieldValue("title", "New"));
		expect(await trySubmit(sink)).toBeNull();
		expect(sink.ctx!.values.id).toBe("1");
		act(() => sink.ctx!.setFieldValue("note", "after the save"));
		await settle();
		r.rerenderWith({ id: "1" });
		await settle();
		expect(sink.ctx!.values.title).toBe("New");
		expect(sink.ctx!.values.note).toBe("after the save");
		expect(sink.ctx!.dirty).toBe(true);
		expect(mounts).toBe(1);
	});

	it("[ISSUE-3501-ITEM-2] another model starts the form over, the same model created again does not", async () => {
		const first = makeModel();
		const second = makeModel();
		await second.getCached("1");
		const sink: Sink = {};
		let mounts = 0;
		const Page = () => {
			sink.ctx = useFormContext<ModelUnknown>();
			useEffect(() => {
				mounts++;
			}, []);
			return null;
		};
		const el = (model: ModelUnknown) => (
			<Framework>
				<Form
					model={model}
					id={"1"}
					errorComponent={DefaultErrorComponent}
					customProps={undefined}
					disableRouting
				>
					{Page}
				</Form>
			</Framework>
		);
		const r = render(el(first));
		await loaded(sink);
		act(() => sink.ctx!.setFieldValue("title", "Edited"));
		await settle();
		// the same model id and cache keys, in a new object
		r.rerender(el(new Model(first.modelId, first.fields, first.connector)));
		await settle();
		expect(sink.ctx!.values.title).toBe("Edited");
		expect(mounts).toBe(1);
		r.rerender(el(second));
		await loaded(sink);
		expect(sink.ctx!.touched.title).toBe(false);
		expect(sink.ctx!.dirty).toBe(false);
		expect(mounts).toBe(2);
	});
});

describe("Form values: handleBlur", () => {
	it("[ISSUE-3501-ITEM-25] takes the field name from data-name or id when the input has no name", async () => {
		const errors = vi.spyOn(console, "error").mockImplementation(() => {});
		const sink: Sink = {};
		mountForm(
			makeModel(),
			capture(sink, () => (
				<>
					<input data-testid={"by-data-name"} data-name={"title"} />
					<input data-testid={"by-id"} id={"note"} />
				</>
			)),
		);
		await loaded(sink);
		const blur = (testId: string) => {
			const el = screen.getByTestId(testId);
			act(() =>
				sink.ctx!.handleBlur({
					currentTarget: el,
					target: el,
				} as unknown as React.FocusEvent<HTMLInputElement & HTMLElement>),
			);
		};
		blur("by-data-name");
		blur("by-id");
		await settle();
		expect(sink.ctx!.touched.title).toBe(true);
		expect(sink.ctx!.touched.note).toBe(true);
		expect(errors).not.toHaveBeenCalled();
	});

	it("[ISSUE-3474-ITEM-3] takes the field name from the input that lost focus when its wrapper has the handler", async () => {
		const errors = vi.spyOn(console, "error").mockImplementation(() => {});
		const sink: Sink = {};
		mountForm(
			makeModel(),
			capture(sink, () => (
				<div onBlur={sink.ctx!.handleBlur}>
					<input data-testid={"wrapped"} name={"title"} />
				</div>
			)),
		);
		await loaded(sink);
		const input = screen.getByTestId("wrapped");
		act(() => input.focus());
		act(() => input.blur());
		await settle();
		expect(sink.ctx!.touched.title).toBe(true);
		expect(errors).not.toHaveBeenCalled();
	});
});
