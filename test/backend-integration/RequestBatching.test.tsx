import { afterEach, describe, expect, it, vi } from "vitest";
import React, { Profiler, useEffect, useState } from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import {
	Model,
	ModelDataTypeStringRendererMUI,
	ModelGetOptions,
	ModelUnknown,
	ModelVisibilityEdit,
	ModelVisibilityHidden,
	useModelGet,
} from "../../src/backend-integration";
import ModelDataStore from "../../src/backend-integration/Store";
import MockConnector from "../../src/stories/test-utils/MockConnector";

afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
});

/**
 * More records than the 50 nested updates React 19 allows in a row
 */
const COUNT = 60;

/**
 * The commits that may follow a batch's response: the one that shows the records and the
 * one of the state the records' effects set, with room for one more
 */
const MAX_COMMITS = 4;

const ids = Array.from({ length: COUNT }, (_, index) => String(index + 1));

const records = () => ids.map((id) => ({ id, title: "T" + id }));

let modelCounter = 0;

/**
 * A model with request batching and the fields id and title
 * @param connector The connector, by default one holding records()
 */
const batchedModel = (
	connector: MockConnector = new MockConnector(records()),
): ModelUnknown =>
	new Model(
		"found-batch-" + String(modelCounter++),
		{
			id: {
				type: new ModelDataTypeStringRendererMUI(),
				getLabel: () => "ID",
				visibility: {
					overview: ModelVisibilityHidden,
					edit: ModelVisibilityHidden,
					create: ModelVisibilityHidden,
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
		connector,
		undefined,
		{ enableRequestBatching: true },
	);

/**
 * A record as a component got it: its data, and whether its query was still fetching then
 */
interface Seen {
	id: string;
	data: unknown;
	fetching: boolean;
}

interface RecordTitleProps {
	model: ModelUnknown;
	id: string;
	/**
	 * The get's options; notifyOnChangeProps "all" makes the record re-render on every change
	 * of its query, its fetch status too
	 */
	options?: ModelGetOptions & { notifyOnChangeProps?: "all" };
	/**
	 * Receives the record each time its data or its fetch status changes
	 */
	seen: Seen[];
}

/**
 * Loads a record with useModelGet and, as a Form seeds its values, puts its title into its
 * own state in an effect once loaded
 */
const RecordTitle = ({ model, id, options, seen }: RecordTitleProps) => {
	const { data, isFetching } = useModelGet(model, id, options);
	const [title, setTitle] = useState<string | null>(null);
	useEffect(() => {
		if (data) setTitle(data[0].title as string);
	}, [data]);
	useEffect(() => {
		if (data) seen.push({ id, data, fetching: isFetching });
	}, [data, id, isFetching, seen]);
	return <li>{title ?? "loading"}</li>;
};

/**
 * Mounts RecordTitle for every record, under a Profiler that counts the commits
 * @returns The commits so far, and the records as the components got them
 * @remarks "Maximum update depth exceeded" is thrown from react-query's notification, outside
 *          React's rendering, so no error boundary would see it: vitest fails the run on it
 */
const mountRecords = (
	model: ModelUnknown,
	options?: RecordTitleProps["options"],
) => {
	const commits = { count: 0 };
	const seen: Seen[] = [];
	const onRender = () => {
		commits.count++;
	};
	render(
		<QueryClientProvider client={ModelDataStore}>
			<Profiler id={"records"} onRender={onRender}>
				<ul>
					{ids.map((id) => (
						<RecordTitle
							key={id}
							model={model}
							id={id}
							options={options}
							seen={seen}
						/>
					))}
				</ul>
			</Profiler>
		</QueryClientProvider>,
	);
	return { commits, seen };
};

/**
 * The model's queries that are still fetching
 */
const fetching = (model: ModelUnknown) =>
	ModelDataStore.getQueryCache().findAll({
		queryKey: [model.modelId],
		fetchStatus: "fetching",
	});

/**
 * Waits until every record shows its title, with the given prefix
 */
const shown = async (prefix: string) => {
	await waitFor(
		() =>
			expect(screen.queryAllByText(new RegExp(`^${prefix}\\d+$`))).toHaveLength(
				COUNT,
			),
		{ timeout: 10000 },
	);
};

describe("useModelGet on a model with request batching", () => {
	it("[FOUND-BATCH-ONE-NOTIFICATION] the records of one batch reach their queries together, in a few commits", async () => {
		const connector = new MockConnector(records());
		const index = vi.spyOn(connector, "index");
		const { commits } = mountRecords(batchedModel(connector));
		const mounted = commits.count;
		await shown("T");
		expect(index).toHaveBeenCalledTimes(1);
		expect(commits.count - mounted).toBeLessThanOrEqual(MAX_COMMITS);
	});

	it("[FOUND-BATCH-ONE-NOTIFICATION] the queries' own fetches settling afterwards bring no record a second time", async () => {
		const model = batchedModel();
		// every change of the queries notifies, also each fetch going from fetching to idle
		const { commits, seen } = mountRecords(model, {
			notifyOnChangeProps: "all",
		});
		const mounted = commits.count;
		await shown("T");
		// waitFor leaves React's act() environment, which would render what the fetches notify
		// in one commit
		await waitFor(() => expect(fetching(model)).toEqual([]));
		// each record arrived once, with its fetch settled: no notification per record was due
		// afterwards, neither of other data nor of the fetch status
		expect(seen.map((record) => record.id).sort()).toEqual([...ids].sort());
		expect(seen.filter((record) => record.fetching)).toEqual([]);
		expect(commits.count - mounted).toBeLessThanOrEqual(MAX_COMMITS);
	});

	it("[FOUND-BATCH-ONE-NOTIFICATION] an index load reaches the batched records' queries together, in a few commits", async () => {
		const connector = new MockConnector(records());
		const model = batchedModel(connector);
		// a get that asks for a batch itself reads the records an index load caches
		const { commits } = mountRecords(model, { batch: true });
		await shown("T");
		ids.forEach((id) => connector.update({ id, title: "U" + id }));
		const loaded = commits.count;
		await model.index({ page: 1, rows: COUNT });
		await shown("U");
		expect(commits.count - loaded).toBeLessThanOrEqual(MAX_COMMITS);
	});
});

describe("getRaw on a model with request batching", () => {
	it("[FOUND-BATCH-ONE-NOTIFICATION] gets outside a query leave no cache entry", async () => {
		const model = batchedModel();
		const [[forEdit], [forOverview]] = await Promise.all([
			model.getRaw("1"),
			model.getRaw("2", { batch: true }),
		]);
		expect(forEdit).toMatchObject({ id: "1", title: "T1" });
		expect(forOverview).toMatchObject({ id: "2", title: "T2" });
		expect(
			ModelDataStore.getQueryCache().findAll({ queryKey: [model.modelId] }),
		).toEqual([]);
	});

	it("[FOUND-BATCH-ONE-NOTIFICATION] a get outside a query leaves the record's cached query as it is", async () => {
		const connector = new MockConnector(records());
		const model = batchedModel(connector);
		const [cached] = await model.getCached("1");
		connector.update({ id: "1", title: "U1" });
		const [loaded] = await model.getRaw("1");
		expect(loaded).toMatchObject({ title: "U1" });
		expect(ModelDataStore.getQueryData(model.getReactQueryKeyGet("1"))).toEqual(
			[cached, {}],
		);
	});

	it("[FOUND-BATCH-ONE-NOTIFICATION] a record missing from the batch's response rejects its own get only", async () => {
		const model = batchedModel();
		const [found, missing] = await Promise.allSettled([
			model.getCached("1"),
			model.getCached("missing", { dontReportNotFoundInBatch: true }),
		]);
		expect(found).toMatchObject({
			status: "fulfilled",
			value: [{ id: "1", title: "T1" }, {}],
		});
		expect(missing).toMatchObject({
			status: "rejected",
			reason: { name: "RequestBatchingError" },
		});
	});

	it("[FOUND-BATCH-ONE-NOTIFICATION] a batch whose request fails rejects each of its gets", async () => {
		const connector = new MockConnector(records());
		const failure = new Error("index failed");
		vi.spyOn(connector, "index").mockRejectedValue(failure);
		vi.spyOn(console, "error").mockImplementation(() => {});
		const model = batchedModel(connector);
		const results = await Promise.allSettled([
			model.getCached("1"),
			model.getCached("2", { batch: true }),
		]);
		expect(results).toEqual([
			{ status: "rejected", reason: failure },
			{ status: "rejected", reason: failure },
		]);
	});
});
