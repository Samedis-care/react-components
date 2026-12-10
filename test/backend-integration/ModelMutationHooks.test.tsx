import {
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	type MockInstance,
	vi,
} from "vitest";
import React from "react";
import { act, renderHook } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import {
	Model,
	ModelDataTypeStringRendererMUI,
	ModelEventMutation,
	ModelHooks,
	ModelVisibilityDisabled,
	ModelVisibilityEdit,
	ModelVisibilityHidden,
	useModelMutation,
} from "../../src/backend-integration";
import ModelDataStore from "../../src/backend-integration/Store";
import {
	configureErrorReporting,
	ErrorReportingConfig,
	getErrorReportingConfig,
} from "../../src/framework/ErrorReporting";
import MockConnector from "../../src/stories/test-utils/MockConnector";

const wrapper = ({ children }: { children: React.ReactNode }) => (
	<QueryClientProvider client={ModelDataStore}>{children}</QueryClientProvider>
);

const createModel = (hooks?: ModelHooks) =>
	new Model(
		"mutation-hooks-" + Math.random().toString(16),
		{
			id: {
				type: new ModelDataTypeStringRendererMUI(),
				getLabel: () => "ID",
				visibility: {
					overview: ModelVisibilityDisabled,
					edit: ModelVisibilityHidden,
					create: ModelVisibilityDisabled,
				},
				customData: null,
			},
			title: {
				type: new ModelDataTypeStringRendererMUI(),
				getLabel: () => "Title",
				visibility: {
					overview: ModelVisibilityEdit,
					edit: ModelVisibilityEdit,
					create: ModelVisibilityEdit,
				},
				customData: null,
			},
		},
		new MockConnector([{ id: "1", title: "One" }]),
		undefined,
		{ hooks },
	);

type TestModel = ReturnType<typeof createModel>;

const report = vi.fn<ErrorReportingConfig["report"]>();
let configBefore: ErrorReportingConfig;
let consoleError: MockInstance<typeof console.error>;
// the mutate listeners live in a registry shared by every model, so each test removes its own
let listeners: [
	TestModel,
	ModelEventMutation<TestModel>,
	string | null | undefined,
][];

/**
 * Adds a mutate listener for the test (see Model.addEventHandler)
 * @param model The model to listen to
 * @param handler The listener
 * @param idFilter The record's id, undefined for any record, null for newly created ones
 */
const listen = (
	model: TestModel,
	handler: ModelEventMutation<TestModel>,
	idFilter?: string | null,
) => {
	model.addEventHandler("mutate", handler, idFilter);
	listeners.push([model, handler, idFilter]);
};

beforeEach(() => {
	configBefore = { ...getErrorReportingConfig() };
	report.mockClear();
	configureErrorReporting({ report });
	listeners = [];
	// the model logs what a hook or a listener threw
	consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
	listeners.forEach(([model, handler, idFilter]) =>
		model.removeEventHandler("mutate", handler, idFilter),
	);
	// the config is a module level singleton, so it leaks between tests
	configureErrorReporting(configBefore);
	vi.restoreAllMocks();
});

describe("[ISSUE-3501-ITEM-48] a failure after the save leaves the save a success", () => {
	it("[ISSUE-3501-ITEM-48] a save whose onCreateOrUpdate hook throws resolves with the saved record, which the cache holds and the mutate listeners hear of, and the hook's error is reported", async () => {
		const error = new TypeError("hook failed");
		const hook = vi.fn<NonNullable<ModelHooks["onCreateOrUpdate"]>>(() => {
			throw error;
		});
		const model = createModel({ onCreateOrUpdate: hook });
		const listener = vi.fn<ModelEventMutation<TestModel>>();
		listen(model, listener, "1");
		const { result } = renderHook(() => useModelMutation(model), {
			wrapper,
		});

		let saved: unknown;
		await act(async () => {
			saved = await result.current.mutateAsync({ id: "1", title: "Two" });
		});

		const record = [{ id: "1", title: "Two" }, {}];
		expect(saved).toEqual(record);
		expect(hook).toHaveBeenCalledWith(record);
		expect(
			ModelDataStore.getQueryData(model.getReactQueryKey("1", false)),
		).toEqual(record);
		expect(listener).toHaveBeenCalledWith(record);
		expect(report).toHaveBeenCalledTimes(1);
		expect(report).toHaveBeenCalledWith(error, {
			source: "Model.hooks.onCreateOrUpdate",
			extra: { model: model.modelId, id: "1" },
		});
		expect(consoleError).toHaveBeenCalledWith(
			expect.stringContaining("The onCreateOrUpdate hook threw"),
			error,
		);
	});

	it("[ISSUE-3501-ITEM-48] a save whose mutate listener throws resolves with the saved record, the listeners after it still hear of it, and the listener's error is reported", async () => {
		const error = new TypeError("listener failed");
		const model = createModel();
		const failing = vi.fn<ModelEventMutation<TestModel>>(() => {
			throw error;
		});
		const sameKey = vi.fn<ModelEventMutation<TestModel>>();
		const created = vi.fn<ModelEventMutation<TestModel>>();
		// the listeners for any record are called first, then those for a new record
		listen(model, failing);
		listen(model, sameKey);
		listen(model, created, null);
		const { result } = renderHook(() => useModelMutation(model), {
			wrapper,
		});

		let saved: unknown;
		await act(async () => {
			saved = await result.current.mutateAsync({ title: "New" });
		});

		const record = [{ id: "2", title: "New" }, {}];
		expect(saved).toEqual(record);
		expect(failing).toHaveBeenCalledWith(record);
		expect(sameKey).toHaveBeenCalledWith(record);
		expect(created).toHaveBeenCalledWith(record);
		expect(report).toHaveBeenCalledTimes(1);
		expect(report).toHaveBeenCalledWith(error, {
			source: "Model.triggerMutationEvent",
			extra: { model: model.modelId, id: "2" },
		});
		expect(consoleError).toHaveBeenCalledWith(
			expect.stringContaining("A mutate listener threw"),
			error,
		);
	});
});
