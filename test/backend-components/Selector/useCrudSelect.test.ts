import React from "react";
import { describe, it, expect, vi, afterEach, onTestFinished } from "vitest";
import {
	renderHook,
	render,
	act,
	waitFor,
	cleanup,
} from "@testing-library/react";
import useCrudSelect, {
	CrudSelectDispatch,
	UseCrudSelectParams,
	UseCrudSelectResult,
} from "../../../src/backend-components/Selector/useCrudSelect";
import { Connector, ModelUnknown } from "../../../src/backend-integration";
import { BaseSelectorData, getStringLabel } from "../../../src/standalone";
import PartialApplyError from "../../../src/backend-components/Form/PartialApplyError";
import LazyConnector from "../../../src/backend-integration/Connector/LazyConnector";
import type ApiConnector from "../../../src/backend-integration/Connector/ApiConnector";

afterEach(cleanup);

interface JoinData extends BaseSelectorData {
	/** extra per-join-record metadata collected on add */
	note?: string;
}

/**
 * Minimal in-memory connector that records create/update/delete calls so the
 * tests can assert which backend operations the hook triggered.
 */
const makeConnector = (initial: Record<string, unknown>[] = []) => {
	let nextId = 100;
	const create = vi.fn((data: Record<string, unknown>) => {
		const record = { ...data, id: String(nextId++) };
		return Promise.resolve([record, {}]);
	});
	const update = vi.fn((data: Record<string, unknown>) =>
		Promise.resolve([data, {}]),
	);
	const del = vi.fn(() => Promise.resolve(undefined));
	const index = vi.fn(() =>
		Promise.resolve([
			initial,
			{ totalRows: initial.length, filteredRows: initial.length },
		]),
	);
	const connector = {
		index,
		create,
		update,
		delete: del,
	} as unknown as Connector;
	return { connector, create, update, delete: del, index };
};

const baseParams = (
	connector: Connector,
	overrides: Partial<UseCrudSelectParams<ModelUnknown, JoinData>>,
): UseCrudSelectParams<ModelUnknown, JoinData> => ({
	connector,
	serialize: (data) => ({ source_id: data.value, note: data.note }),
	deserialize: (record) => ({
		value: record.id as string,
		label: "L" + (record.id as string),
		note: record.note as string | undefined,
	}),
	deserializeModel: (record) => ({
		label: "L" + (record.id as string),
		note: record.note as string | undefined,
	}),
	getIdOfData: (data) => data.value,
	...overrides,
});

const renderCrudSelect = (
	params: UseCrudSelectParams<ModelUnknown, JoinData>,
) => renderHook(() => useCrudSelect(params, { current: null }));

describe("useCrudSelect prepareNewEntry", () => {
	it("augments a new entry before it is serialized/created", async () => {
		const { connector, create } = makeConnector();
		const serialize = vi.fn((data: JoinData): Record<string, unknown> => ({
			source_id: data.value,
			note: data.note,
		}));
		const prepareNewEntry = vi.fn((entry: JoinData) =>
			Promise.resolve({ ...entry, note: "2026-06-19" }),
		);

		const { result } = renderCrudSelect(
			baseParams(connector, { serialize, prepareNewEntry }),
		);
		await waitFor(() => expect(result.current.loading).toBe(false));

		await act(async () => {
			await result.current.handleSelect(
				["a"],
				[{ value: "a", label: "Alpha" }],
			);
		});

		expect(prepareNewEntry).toHaveBeenCalledTimes(1);
		// serialize received the augmented entry
		expect(serialize).toHaveBeenCalledWith(
			expect.objectContaining({ value: "a", note: "2026-06-19" }),
		);
		expect(create).toHaveBeenCalledTimes(1);
		// augmentation reflected in selection (carried through serialize -> create -> deserialize)
		expect(result.current.selected).toHaveLength(1);
		expect(result.current.selected[0].note).toBe("2026-06-19");
		expect(result.current.error).toBeNull();
	});

	it("cancels an add cleanly when prepareNewEntry resolves null (no error, selection unchanged)", async () => {
		const { connector, create } = makeConnector();
		const prepareNewEntry = vi.fn(() => Promise.resolve(null));

		const { result } = renderCrudSelect(
			baseParams(connector, { prepareNewEntry }),
		);
		await waitFor(() => expect(result.current.loading).toBe(false));

		await act(async () => {
			await result.current.handleSelect(
				["a"],
				[{ value: "a", label: "Alpha" }],
			);
		});

		expect(prepareNewEntry).toHaveBeenCalledTimes(1);
		expect(create).not.toHaveBeenCalled();
		expect(result.current.selected).toHaveLength(0);
		expect(result.current.error).toBeNull();
	});

	it("does NOT call prepareNewEntry for removals or updates", async () => {
		const {
			connector,
			update,
			delete: del,
		} = makeConnector([{ id: "1", note: "initial" }]);
		const prepareNewEntry = vi.fn((entry: JoinData) => Promise.resolve(entry));

		const { result } = renderCrudSelect(
			baseParams(connector, { prepareNewEntry }),
		);
		await waitFor(() => expect(result.current.loading).toBe(false));
		expect(result.current.selected).toHaveLength(1);

		// update the existing entry (changed metadata)
		await act(async () => {
			await result.current.handleSelect(
				["1"],
				[{ value: "1", label: "L1", note: "changed" }],
			);
		});
		expect(update).toHaveBeenCalledTimes(1);

		// remove the existing entry
		await act(async () => {
			await result.current.handleSelect([], []);
		});
		expect(del).toHaveBeenCalledTimes(1);

		expect(prepareNewEntry).not.toHaveBeenCalled();
		expect(result.current.error).toBeNull();
	});

	it("runs prepareNewEntry sequentially for batched adds (no overlap, input order preserved)", async () => {
		const { connector } = makeConnector();
		let active = 0;
		let maxActive = 0;
		const completionOrder: string[] = [];
		const prepareNewEntry = vi.fn(async (entry: JoinData) => {
			active++;
			maxActive = Math.max(maxActive, active);
			await new Promise((resolve) => setTimeout(resolve, 5));
			completionOrder.push(entry.value);
			active--;
			return entry;
		});

		const { result } = renderCrudSelect(
			baseParams(connector, { prepareNewEntry }),
		);
		await waitFor(() => expect(result.current.loading).toBe(false));

		await act(async () => {
			await result.current.handleSelect(
				["a", "b", "c"],
				[
					{ value: "a", label: "Alpha" },
					{ value: "b", label: "Beta" },
					{ value: "c", label: "Gamma" },
				],
			);
		});

		expect(prepareNewEntry).toHaveBeenCalledTimes(3);
		// never two in flight at once
		expect(maxActive).toBe(1);
		// resolved in the same order they were added
		expect(completionOrder).toEqual(["a", "b", "c"]);
		expect(result.current.selected).toHaveLength(3);
	});

	it("is backwards compatible: omitting prepareNewEntry adds entries directly", async () => {
		const { connector, create } = makeConnector();

		const { result } = renderCrudSelect(baseParams(connector, {}));
		await waitFor(() => expect(result.current.loading).toBe(false));

		await act(async () => {
			await result.current.handleSelect(
				["a"],
				[{ value: "a", label: "Alpha" }],
			);
		});

		expect(create).toHaveBeenCalledTimes(1);
		expect(result.current.selected).toHaveLength(1);
		expect(result.current.error).toBeNull();
	});

	it("modelToSelectorData assigns a stable (non-random) value to unpersisted entries", async () => {
		// Reproduces the removal bug: unpersisted entries used to get a fresh
		// `Math.random()` value on every rebuild, so handleSelect (which keys
		// new/changed/deleted off `value`) reclassified the survivors as new
		// and re-ran prepareNewEntry for each. The value must be stable.
		const { connector } = makeConnector();
		const { result } = renderCrudSelect(
			baseParams(connector, {
				// stable id derived from the record, not from `value`
				deserializeModel: (record) => ({
					label: "L" + (record.id as string),
					note: record.note as string | undefined,
				}),
				getIdOfData: (data) => getStringLabel(data),
			}),
		);
		await waitFor(() => expect(result.current.loading).toBe(false));

		// same record id rebuilt twice -> identical value
		const a1 = await result.current.modelToSelectorData({ id: "7" });
		const a2 = await result.current.modelToSelectorData({ id: "7" });
		expect(a1.value).toBe(a2.value);
		expect(a1.value).toBe("to-create-L7");

		// different record id -> different value
		const b = await result.current.modelToSelectorData({ id: "8" });
		expect(b.value).not.toBe(a1.value);
	});

	it("surfaces a thrown error from prepareNewEntry via error state (genuine failure)", async () => {
		const { connector, create } = makeConnector();
		const prepareNewEntry = vi.fn(() =>
			Promise.reject(new Error("collection failed")),
		);

		const { result } = renderCrudSelect(
			baseParams(connector, { prepareNewEntry }),
		);
		await waitFor(() => expect(result.current.loading).toBe(false));

		await act(async () => {
			await result.current.handleSelect(
				["a"],
				[{ value: "a", label: "Alpha" }],
			);
		});

		expect(create).not.toHaveBeenCalled();
		expect(result.current.error).toBeInstanceOf(Error);
		expect(result.current.error?.message).toBe("Alpha: collection failed");
		expect(result.current.selected).toHaveLength(0);
	});
});

describe("useCrudSelect partial failures", () => {
	const rejectFor =
		(badSourceIds: string[]) =>
		(connector: ReturnType<typeof makeConnector>) => {
			const original = connector.create.getMockImplementation()!;
			connector.create.mockImplementation((data: Record<string, unknown>) =>
				badSourceIds.includes(data.source_id as string)
					? Promise.reject(new Error("duplicate_key_error"))
					: original(data),
			);
		};

	it("keeps every create which went through when another one fails", async () => {
		const mock = makeConnector();
		rejectFor(["b"])(mock);

		const { result } = renderCrudSelect(baseParams(mock.connector, {}));
		await waitFor(() => expect(result.current.loading).toBe(false));

		await act(async () => {
			await result.current.handleSelect(
				["a", "b", "c"],
				[
					{ value: "a", label: "Alpha" },
					{ value: "b", label: "Beta" },
					{ value: "c", label: "Gamma" },
				],
			);
		});

		expect(mock.create).toHaveBeenCalledTimes(3);
		expect(result.current.selected).toHaveLength(2);
		expect(result.current.initialRawData).toHaveLength(2);
		const error = result.current.error as PartialApplyError<JoinData>;
		expect(error).toBeInstanceOf(PartialApplyError);
		expect(error.failures).toHaveLength(1);
		expect(error.failures[0].action).toBe("create");
		expect(error.failures[0].entry.value).toBe("b");
		expect(error.message).toBe("Beta: duplicate_key_error");
	});

	it("reflects removals which went through when a create in the same change fails", async () => {
		const mock = makeConnector([{ id: "1" }, { id: "2" }]);
		rejectFor(["a"])(mock);

		const { result } = renderCrudSelect(baseParams(mock.connector, {}));
		await waitFor(() => expect(result.current.selected).toHaveLength(2));

		await act(async () => {
			await result.current.handleSelect(
				["2", "a"],
				[
					{ value: "2", label: "L2" },
					{ value: "a", label: "Alpha" },
				],
			);
		});

		expect(mock.delete).toHaveBeenCalledTimes(1);
		expect(result.current.selected.map((entry) => entry.value)).toEqual(["2"]);
		expect(result.current.error?.message).toBe("Alpha: duplicate_key_error");
	});

	it("keeps an entry selected when its removal is refused", async () => {
		const mock = makeConnector([{ id: "1" }, { id: "2" }]);
		mock.delete.mockImplementation(((id: string) =>
			id === "1"
				? Promise.reject(new Error("in use"))
				: Promise.resolve(undefined)) as () => Promise<undefined>);

		const { result } = renderCrudSelect(
			baseParams(mock.connector, {
				serialize: (data) => ({ id: data.value }),
			}),
		);
		await waitFor(() => expect(result.current.selected).toHaveLength(2));

		await act(async () => {
			await result.current.handleSelect([], []);
		});

		expect(mock.delete).toHaveBeenCalledTimes(2);
		expect(result.current.selected.map((entry) => entry.value)).toEqual(["1"]);
		const error = result.current.error as PartialApplyError<JoinData>;
		expect(error.failures.map((failure) => failure.action)).toEqual(["delete"]);
	});

	it("keeps the previous entry when its update is refused", async () => {
		const mock = makeConnector([{ id: "1", note: "initial" }]);
		mock.update.mockImplementation(() => Promise.reject(new Error("locked")));

		const { result } = renderCrudSelect(baseParams(mock.connector, {}));
		await waitFor(() => expect(result.current.selected).toHaveLength(1));

		await act(async () => {
			await result.current.handleSelect(
				["1"],
				[{ value: "1", label: "L1", note: "changed" }],
			);
		});

		expect(result.current.selected[0].note).toBe("initial");
		expect(result.current.error?.message).toBe("L1: locked");
	});

	it("clears the error once a later change goes through", async () => {
		const mock = makeConnector();
		rejectFor(["b"])(mock);

		const { result } = renderCrudSelect(baseParams(mock.connector, {}));
		await waitFor(() => expect(result.current.loading).toBe(false));

		await act(async () => {
			await result.current.handleSelect(["b"], [{ value: "b", label: "Beta" }]);
		});
		expect(result.current.error).not.toBeNull();

		await act(async () => {
			await result.current.handleSelect(
				["a"],
				[{ value: "a", label: "Alpha" }],
			);
		});
		expect(result.current.error).toBeNull();
		expect(result.current.selected).toHaveLength(1);
	});
});

// ---------------------------------------------------------------------------
// A join collection as the apps have it: rows { id, source_id, note } behind the
// connector, entries whose value is the row id and whose getIdOfData is the
// looked-up record's id (source_id), new entries with value "to-create-<source>".
// Every request is logged ("create:s1", "update:j1:b", "delete:j1"); a delete of
// a row that is gone is refused like a 404. Creates and deletes can be held in
// flight to overlap two changes.
// ---------------------------------------------------------------------------

interface SourceJoinData extends BaseSelectorData {
	source_id: string;
	note?: string;
}

const makeBackend = (initial: Record<string, unknown>[] = []) => {
	const rows = new Map<string, Record<string, unknown>>();
	initial.forEach((row) => rows.set(row.id as string, { ...row }));
	let nextId = 100;
	const calls: string[] = [];
	const gates: { create?: Promise<void>; delete?: Promise<void> } = {};
	let createsInFlight = 0;
	let maxCreatesInFlight = 0;
	const create = vi.fn(async (data: Record<string, unknown>) => {
		createsInFlight++;
		maxCreatesInFlight = Math.max(maxCreatesInFlight, createsInFlight);
		if (gates.create) await gates.create;
		createsInFlight--;
		calls.push("create:" + String(data.source_id));
		const record = { ...data, id: String(nextId++) };
		rows.set(record.id, record);
		return [record, {}];
	});
	const update = vi.fn((data: Record<string, unknown>) => {
		calls.push("update:" + String(data.id) + ":" + String(data.note));
		rows.set(data.id as string, { ...rows.get(data.id as string), ...data });
		return Promise.resolve([data, {}]);
	});
	const del = vi.fn(async (id: string) => {
		if (gates.delete) await gates.delete;
		calls.push("delete:" + String(id));
		if (!rows.has(id)) throw new Error("not found " + String(id));
		rows.delete(id);
	});
	const index = vi.fn(() => {
		const list = Array.from(rows.values()).map((row) => ({ ...row }));
		return Promise.resolve([
			list,
			{ totalRows: list.length, filteredRows: list.length },
		]);
	});
	/** holds every create (or delete) until the returned function is called */
	const hold = (kind: "create" | "delete") => {
		let release!: () => void;
		gates[kind] = new Promise<void>((resolve) => (release = resolve));
		return () => {
			gates[kind] = undefined;
			release();
		};
	};
	return {
		connector: { index, create, update, delete: del } as unknown as Connector,
		rows,
		calls,
		create,
		update,
		del,
		index,
		hold,
		maxCreatesInFlight: () => maxCreatesInFlight,
	};
};
type Backend = ReturnType<typeof makeBackend>;

// a new entry has no row id yet: leave it out, the backend assigns it
const joinSerialize = (data: SourceJoinData) => ({
	id: data.value.startsWith("to-create-") ? undefined : data.value,
	source_id: data.source_id,
	note: data.note,
});
const joinDeserialize = (record: Record<string, unknown>): SourceJoinData => ({
	value: record.id as string,
	label: "L" + String(record.source_id),
	source_id: record.source_id as string,
	note: record.note as string | undefined,
});
const joinParams = (
	connector: Connector | null,
	overrides: Partial<UseCrudSelectParams<ModelUnknown, SourceJoinData>> = {},
): UseCrudSelectParams<ModelUnknown, SourceJoinData> => ({
	connector,
	serialize: joinSerialize,
	deserialize: joinDeserialize,
	deserializeModel: (record) => ({
		label: "L" + String(record.id),
		source_id: record.id as string,
	}),
	getIdOfData: (data) => data.source_id,
	...overrides,
});
/** a search result picked in the field, as modelToSelectorData builds it */
const pick = (source: string): SourceJoinData => ({
	value: "to-create-" + source,
	label: "L" + source,
	source_id: source,
});
const values = (entries: BaseSelectorData[]) =>
	entries.map((entry) => entry.value);

const mountJoins = (
	be: Backend,
	overrides: Partial<UseCrudSelectParams<ModelUnknown, SourceJoinData>> = {},
) => {
	const ref = React.createRef<CrudSelectDispatch<SourceJoinData>>();
	const hook = renderHook(() =>
		useCrudSelect(joinParams(be.connector, overrides), ref),
	);
	return { ref, ...hook };
};

/**
 * Starts addToSelection in a sync act and returns its promise, to be awaited
 * outside of act: the queue is worked by an effect, which only runs once the act
 * scope is flushed, so awaiting it inside an async act never resolves
 */
const startAdd = (
	ref: React.RefObject<CrudSelectDispatch<SourceJoinData> | null>,
	entry: SourceJoinData,
) => {
	let pending!: Promise<void>;
	act(() => {
		pending = ref.current!.addToSelection(entry);
	});
	return pending;
};

/** lets pending promise callbacks and the state updates they cause run */
const flush = async () => {
	await act(async () => {});
	await act(async () => {});
};

// ---------------------------------------------------------------------------
// Bugs: these assert the correct behavior and fail until the entry in BUGS.md
// is fixed
// ---------------------------------------------------------------------------

describe("useCrudSelect bugs", () => {
	it("[ISSUE-3509-ITEM-1] two picks made while the first create is in flight are both listed", async () => {
		const be = makeBackend();
		const { result } = mountJoins(be);
		await waitFor(() => expect(result.current.loading).toBe(false));
		const release = be.hold("create");
		let first!: Promise<void>;
		let second!: Promise<void>;
		act(() => {
			first = result.current.handleSelect(["to-create-s1"], [pick("s1")]);
		});
		// the field does not list s1 yet, so the next pick reports only s2
		act(() => {
			second = result.current.handleSelect(["to-create-s2"], [pick("s2")]);
		});
		release();
		await act(async () => {
			await first;
			await second;
		});
		expect(be.calls).toEqual(["create:s1", "create:s2"]);
		expect(
			result.current.selected.map((entry) => entry.source_id).sort(),
		).toEqual(["s1", "s2"]);
	});

	it("[ISSUE-3509-ITEM-1] removing a second entry while the first removal is in flight does not bring the first back", async () => {
		const be = makeBackend([
			{ id: "j1", source_id: "s1" },
			{ id: "j2", source_id: "s2" },
			{ id: "j3", source_id: "s3" },
		]);
		const { result } = mountJoins(be);
		await waitFor(() => expect(result.current.selected).toHaveLength(3));
		const [j1, j2, j3] = result.current.selected;
		const release = be.hold("delete");
		let first!: Promise<void>;
		let second!: Promise<void>;
		act(() => {
			first = result.current.handleSelect(["j2", "j3"], [j2, j3]);
		});
		// the field still lists j1 while its delete is pending
		act(() => {
			second = result.current.handleSelect(["j1", "j3"], [j1, j3]);
		});
		release();
		await act(async () => {
			await first;
			await second;
		});
		expect(Array.from(be.rows.keys())).toEqual(["j3"]);
		expect(values(result.current.selected)).toEqual(["j3"]);
	});

	it("[ISSUE-3509-ITEM-1] a removal reported twice while its delete is in flight deletes the row once and shows no error", async () => {
		const be = makeBackend([
			{ id: "j1", source_id: "s1" },
			{ id: "j2", source_id: "s2" },
		]);
		const { result } = mountJoins(be);
		await waitFor(() => expect(result.current.selected).toHaveLength(2));
		const [, j2] = result.current.selected;
		const release = be.hold("delete");
		let first!: Promise<void>;
		let second!: Promise<void>;
		// a double click on the remove button of j1
		act(() => {
			first = result.current.handleSelect(["j2"], [j2]);
		});
		act(() => {
			second = result.current.handleSelect(["j2"], [j2]);
		});
		release();
		await act(async () => {
			await first;
			await second;
		});
		expect(be.calls).toEqual(["delete:j1"]);
		expect(values(result.current.selected)).toEqual(["j2"]);
		expect(result.current.error).toBeNull();
	});

	it("[ISSUE-3509-ITEM-1] the same option picked twice before its create returns is created once", async () => {
		const be = makeBackend();
		const { result } = mountJoins(be);
		await waitFor(() => expect(result.current.loading).toBe(false));
		const release = be.hold("create");
		let first!: Promise<void>;
		let second!: Promise<void>;
		act(() => {
			first = result.current.handleSelect(["to-create-s1"], [pick("s1")]);
		});
		// the field still offers s1, and it is picked again
		act(() => {
			second = result.current.handleSelect(["to-create-s1"], [pick("s1")]);
		});
		release();
		await act(async () => {
			await first;
			await second;
		});
		expect(be.calls).toEqual(["create:s1"]);
		expect(values(result.current.selected)).toEqual(["100"]);
		expect(result.current.error).toBeNull();
	});

	it("[ISSUE-3509-ITEM-1] a removal made while a pick is being created keeps the pick, and the pick keeps the removal", async () => {
		const be = makeBackend([
			{ id: "j1", source_id: "s1" },
			{ id: "j2", source_id: "s2" },
		]);
		const { result } = mountJoins(be);
		await waitFor(() => expect(result.current.selected).toHaveLength(2));
		const [j1, j2] = result.current.selected;
		const release = be.hold("create");
		let first!: Promise<void>;
		let second!: Promise<void>;
		act(() => {
			first = result.current.handleSelect(
				["j1", "j2", "to-create-s3"],
				[j1, j2, pick("s3")],
			);
		});
		// the field does not list s3 yet when j1 is removed
		act(() => {
			second = result.current.handleSelect(["j2"], [j2]);
		});
		release();
		await act(async () => {
			await first;
			await second;
		});
		expect(Array.from(be.rows.keys())).toEqual(["j2", "100"]);
		expect(values(result.current.selected)).toEqual(["j2", "100"]);
	});

	it("[ISSUE-3509-ITEM-1] addToSelection while a pick is in flight lists both, and does not create the picked record again", async () => {
		const be = makeBackend();
		const { ref, result } = mountJoins(be);
		await waitFor(() => expect(result.current.loading).toBe(false));
		const release = be.hold("create");
		let picked!: Promise<void>;
		act(() => {
			picked = result.current.handleSelect(["to-create-s2"], [pick("s2")]);
		});
		const added = startAdd(ref, pick("s1"));
		const addedAgain = startAdd(ref, pick("s2"));
		release();
		await act(async () => {
			await picked;
		});
		await added;
		await addedAgain;
		await flush();
		expect([...be.calls].sort()).toEqual(["create:s1", "create:s2"]);
		expect(
			result.current.selected.map((entry) => entry.source_id).sort(),
		).toEqual(["s1", "s2"]);
	});

	it("[ISSUE-3509-ITEM-1] an update that a change made before it was applied reports again is written once, and that change's removal goes through", async () => {
		const be = makeBackend([
			{ id: "j1", source_id: "s1", note: "a" },
			{ id: "j2", source_id: "s2" },
		]);
		const { result } = mountJoins(be);
		await waitFor(() => expect(result.current.selected).toHaveLength(2));
		const [j1, j2] = result.current.selected;
		const edited = { ...j1, note: "b" };
		let first!: Promise<void>;
		let second!: Promise<void>;
		act(() => {
			first = result.current.handleSelect(["j1", "j2"], [edited, j2]);
			// the field lists its edited copy at once, and j2 is removed from there
			second = result.current.handleSelect(["j1"], [{ ...edited }]);
		});
		await act(async () => {
			await first;
			await second;
		});
		expect(be.calls).toEqual(["update:j1:b", "delete:j2"]);
		expect(values(result.current.selected)).toEqual(["j1"]);
		expect(result.current.selected[0].note).toBe("b");
		expect(result.current.error).toBeNull();
	});

	it("[ISSUE-3509-ITEM-1] a removal reported twice while its delete is in flight is sent once when the backend refuses it, and its error stays", async () => {
		const be = makeBackend([
			{ id: "j1", source_id: "s1" },
			{ id: "j2", source_id: "s2" },
		]);
		const { result } = mountJoins(be);
		await waitFor(() => expect(result.current.selected).toHaveLength(2));
		const [, j2] = result.current.selected;
		let refuse!: () => void;
		const refusal = new Promise<void>((resolve) => (refuse = resolve));
		be.del.mockImplementationOnce(async (id: string) => {
			await refusal;
			be.calls.push("delete:" + id);
			throw new Error("in use");
		});
		let first!: Promise<void>;
		let second!: Promise<void>;
		act(() => {
			first = result.current.handleSelect(["j2"], [j2]);
		});
		act(() => {
			second = result.current.handleSelect(["j2"], [j2]);
		});
		refuse();
		await act(async () => {
			await first;
			await second;
		});
		expect(be.calls).toEqual(["delete:j1"]);
		expect(values(result.current.selected)).toEqual(["j1", "j2"]);
		expect(result.current.error?.message).toBe("Ls1: in use");
	});

	it("[ISSUE-3509-ITEM-1] a pick reported twice while its create is in flight is sent once when the backend refuses it", async () => {
		const be = makeBackend();
		const { result } = mountJoins(be);
		await waitFor(() => expect(result.current.loading).toBe(false));
		let refuse!: () => void;
		const refusal = new Promise<void>((resolve) => (refuse = resolve));
		be.create.mockImplementationOnce(async (data: Record<string, unknown>) => {
			await refusal;
			be.calls.push("create:" + String(data.source_id));
			throw new Error("duplicate_key_error");
		});
		let first!: Promise<void>;
		let second!: Promise<void>;
		act(() => {
			first = result.current.handleSelect(["to-create-s1"], [pick("s1")]);
		});
		act(() => {
			second = result.current.handleSelect(["to-create-s1"], [pick("s1")]);
		});
		refuse();
		await act(async () => {
			await first;
			await second;
		});
		expect(be.calls).toEqual(["create:s1"]);
		expect(result.current.selected).toEqual([]);
		expect(result.current.error?.message).toBe("Ls1: duplicate_key_error");
	});

	it("[ISSUE-3509-ITEM-1] a pick and a removal reported again from a render before they settled write nothing", async () => {
		const be = makeBackend([{ id: "j1", source_id: "s1" }]);
		const { result } = mountJoins(be);
		await waitFor(() => expect(result.current.selected).toHaveLength(1));
		const [j1] = result.current.selected;
		// the field's handler of this render, which lists j1 only
		const stale = result.current.handleSelect;
		await act(async () => {
			await result.current.handleSelect(
				["j1", "to-create-s2"],
				[j1, pick("s2")],
			);
		});
		await act(async () => {
			await result.current.handleSelect(["100"], [result.current.selected[1]]);
		});
		await act(async () => {
			await stale(["j1", "to-create-s2"], [j1, pick("s2")]);
		});
		await act(async () => {
			await stale([], []);
		});
		expect(be.calls).toEqual(["create:s2", "delete:j1"]);
		expect(values(result.current.selected)).toEqual(["100"]);
		expect(result.current.error).toBeNull();
	});

	it("[ISSUE-3509-ITEM-1] with a LazyConnector and a deserialize that waits, as in a Form, picks and removals made meanwhile are all listed, and a removal reported twice is listed as removed once", async () => {
		const be = makeBackend([
			{ id: "j1", source_id: "s1" },
			{ id: "j2", source_id: "s2" },
		]);
		const lazy = new LazyConnector(
			be.connector as unknown as ApiConnector,
			false,
		);
		let reading: Promise<void> | null = null;
		const { result } = renderHook(() =>
			useCrudSelect(
				joinParams(lazy, {
					deserialize: async (record) => {
						if (reading) await reading;
						return joinDeserialize(record);
					},
				}),
				{ current: null },
			),
		);
		await waitFor(() => expect(result.current.selected).toHaveLength(2));
		const [j1, j2] = result.current.selected;
		let read!: () => void;
		reading = new Promise<void>((resolve) => (read = resolve));
		let changes!: Promise<void>[];
		// each made in the field before the one before it is listed
		act(() => {
			changes = [
				result.current.handleSelect(
					["j1", "j2", "to-create-s3"],
					[j1, j2, pick("s3")],
				),
				result.current.handleSelect(
					["j1", "j2", "to-create-s4"],
					[j1, j2, pick("s4")],
				),
				result.current.handleSelect(["j2"], [j2]),
				result.current.handleSelect(["j2"], [j2]),
			];
		});
		reading = null;
		read();
		await act(async () => {
			await Promise.all(changes);
		});
		expect(result.current.selected.map((entry) => entry.source_id)).toEqual([
			"s2",
			"s3",
			"s4",
		]);
		expect(result.current.added).toHaveLength(2);
		expect(values(result.current.removed)).toEqual(["j1"]);
		// nothing is sent before the Form saves
		expect(be.calls).toEqual([]);
	});

	it("[ISSUE-3509-ITEM-1] a change waiting for the one before it writes nothing if writes are blocked when its turn comes", async () => {
		const be = makeBackend();
		const ref = React.createRef<CrudSelectDispatch<SourceJoinData>>();
		const { result, rerender } = renderHook(
			({ blockWrites }: { blockWrites: boolean }) =>
				useCrudSelect(joinParams(be.connector, { blockWrites }), ref),
			{ initialProps: { blockWrites: false } },
		);
		await waitFor(() => expect(result.current.loading).toBe(false));
		const release = be.hold("create");
		let first!: Promise<void>;
		let second!: Promise<void>;
		act(() => {
			first = result.current.handleSelect(["to-create-s1"], [pick("s1")]);
		});
		// its create is sent
		await flush();
		act(() => {
			second = result.current.handleSelect(["to-create-s2"], [pick("s2")]);
		});
		// a Form's save starts while the first pick is written
		rerender({ blockWrites: true });
		release();
		await act(async () => {
			await first;
			await second;
		});
		expect(be.calls).toEqual(["create:s1"]);
		expect(values(result.current.selected)).toEqual(["100"]);
	});

	it("[ISSUE-3509-ITEM-1] a change whose turn comes once the control has unmounted writes nothing, and addToSelection rejects", async () => {
		const be = makeBackend();
		const { ref, result, unmount } = mountJoins(be);
		await waitFor(() => expect(result.current.loading).toBe(false));
		const release = be.hold("create");
		let first!: Promise<void>;
		let second!: Promise<void>;
		act(() => {
			first = result.current.handleSelect(["to-create-s1"], [pick("s1")]);
		});
		// its create is sent
		await flush();
		act(() => {
			second = result.current.handleSelect(["to-create-s2"], [pick("s2")]);
		});
		const added = startAdd(ref, pick("s3")).then(
			() => null,
			(e: unknown) => e,
		);
		unmount();
		release();
		await first;
		await second;
		expect(await added).toBeInstanceOf(Error);
		expect(be.calls).toEqual(["create:s1"]);
	});

	it("[ISSUE-3509-ITEM-3] a create that went through stays listed when deserializing its response fails", async () => {
		const be = makeBackend();
		let failDeserialize = false;
		const { result } = mountJoins(be, {
			deserialize: (record) =>
				failDeserialize
					? Promise.reject(new Error("lookup failed"))
					: joinDeserialize(record),
		});
		await waitFor(() => expect(result.current.loading).toBe(false));
		failDeserialize = true;
		await act(async () => {
			await result.current.handleSelect(["to-create-s1"], [pick("s1")]);
		});
		expect(be.calls).toEqual(["create:s1"]);
		// the row exists in the backend: it is listed, so it can be removed and is not picked again
		expect(values(result.current.selected)).toEqual(["100"]);
	});

	it("[ISSUE-3509-ITEM-3] a deserialize that fails after a create went through is reported as a read of the listed entry, not as a failed create", async () => {
		const be = makeBackend();
		const createImpl = be.create.getMockImplementation()!;
		be.create.mockImplementation((data: Record<string, unknown>) =>
			data.source_id === "s3"
				? Promise.reject(new Error("refused"))
				: createImpl(data),
		);
		const { result } = mountJoins(be, {
			deserialize: (record) =>
				record.source_id === "s2"
					? Promise.reject(new Error("lookup failed"))
					: joinDeserialize(record),
		});
		await waitFor(() => expect(result.current.loading).toBe(false));
		await act(async () => {
			await result.current.handleSelect(
				["to-create-s1", "to-create-s2", "to-create-s3"],
				[pick("s1"), pick("s2"), pick("s3")],
			);
		});
		expect(be.calls).toEqual(["create:s1", "create:s2"]);
		// s2 is listed as it was picked, under the id of its row
		expect(result.current.selected).toEqual([
			joinDeserialize({ id: "100", source_id: "s1" }),
			{ ...pick("s2"), value: "101" },
		]);
		expect(result.current.initialRawData.map((record) => record.id)).toEqual([
			"100",
			"101",
		]);
		const error = result.current.error as PartialApplyError<SourceJoinData>;
		expect(error).toBeInstanceOf(PartialApplyError);
		expect(
			error.failures.map(
				(failure) => failure.action + ":" + failure.entry.value,
			),
		).toEqual(["create:to-create-s3", "read:101"]);
		expect(error.failures[1].entry).toBe(result.current.selected[1]);
		expect(error.failures[1].error.message).toBe("lookup failed");
		expect(error.message).toBe("Ls3: refused; Ls2: lookup failed");
	});

	it("[ISSUE-3509-ITEM-3] the field is handed the listed entry for a row whose deserialize failed, and removing it deletes the row", async () => {
		const be = makeBackend();
		const deserialize = vi.fn(() =>
			Promise.reject<SourceJoinData>(new Error("lookup failed")),
		);
		const { result } = mountJoins(be, { deserialize });
		await waitFor(() => expect(result.current.loading).toBe(false));
		await act(async () => {
			await result.current.handleSelect(["to-create-s1"], [pick("s1")]);
		});
		const [listed] = result.current.selected;
		// the field builds the entries of the rows through modelToSelectorData
		await expect(
			result.current.modelToSelectorData(result.current.initialRawData[0]),
		).resolves.toBe(listed);
		expect(deserialize).toHaveBeenCalledTimes(1);
		await act(async () => {
			await result.current.handleSelect([], []);
		});
		expect(be.calls).toEqual(["create:s1", "delete:100"]);
		expect(result.current.selected).toEqual([]);
		expect(result.current.error).toBeNull();
	});

	it("[ISSUE-3509-ITEM-3] addToSelection lists a create whose response cannot be deserialized, and rejects with the read failure", async () => {
		const be = makeBackend();
		const { ref, result } = mountJoins(be, {
			deserialize: () => Promise.reject(new Error("lookup failed")),
		});
		await waitFor(() => expect(result.current.loading).toBe(false));
		const outcome = await startAdd(ref, pick("s1")).then(
			() => null,
			(e: unknown) => e,
		);
		await flush();
		expect(outcome).toBeInstanceOf(PartialApplyError);
		const error = outcome as PartialApplyError<SourceJoinData>;
		expect(error.failures.map((failure) => failure.action)).toEqual(["read"]);
		expect(error.failures[0].entry).toBe(result.current.selected[0]);
		expect(values(result.current.selected)).toEqual(["100"]);
		expect(result.current.initialRawData.map((record) => record.id)).toEqual([
			"100",
		]);
		await expect(
			result.current.modelToSelectorData(result.current.initialRawData[0]),
		).resolves.toBe(result.current.selected[0]);
		// it is listed, so adding it again is skipped
		await startAdd(ref, pick("s1"));
		await flush();
		expect(be.calls).toEqual(["create:s1"]);
	});

	it("[ISSUE-3509-ITEM-7] addToSelection runs prepareNewEntry like a pick", async () => {
		const be = makeBackend();
		const prepareNewEntry = vi.fn((entry: SourceJoinData) =>
			Promise.resolve({ ...entry, note: "prepared" }),
		);
		const { ref, result } = mountJoins(be, { prepareNewEntry });
		await waitFor(() => expect(result.current.loading).toBe(false));
		await startAdd(ref, pick("s1"));
		expect(prepareNewEntry).toHaveBeenCalledTimes(1);
		expect(be.create).toHaveBeenCalledWith(
			expect.objectContaining({ source_id: "s1", note: "prepared" }),
		);
	});

	it("[ISSUE-3509-ITEM-7] addToSelection settles its promise when the control unmounts before working it", async () => {
		const be = makeBackend();
		let releaseIndex!: () => void;
		const indexImpl = be.index.getMockImplementation()!;
		be.index.mockImplementationOnce(async () => {
			await new Promise<void>((resolve) => (releaseIndex = resolve));
			return indexImpl();
		});
		const { ref, unmount } = mountJoins(be);
		const pending = startAdd(ref, pick("s1"));
		let settled = false;
		pending.then(
			() => (settled = true),
			() => (settled = true),
		);
		unmount();
		releaseIndex();
		await flush();
		expect(be.create).not.toHaveBeenCalled();
		expect(settled).toBe(true);
	});

	it("[ISSUE-3509-ITEM-7] addToSelection creates nothing when prepareNewEntry resolves null, and reports one that throws in error", async () => {
		const be = makeBackend();
		let fail = false;
		const prepareNewEntry = vi.fn(() =>
			fail ? Promise.reject(new Error("no date")) : Promise.resolve(null),
		);
		const { ref, result } = mountJoins(be, { prepareNewEntry });
		await waitFor(() => expect(result.current.loading).toBe(false));
		await startAdd(ref, pick("s1"));
		await flush();
		expect(prepareNewEntry).toHaveBeenCalledTimes(1);
		expect(result.current.selected).toEqual([]);
		expect(result.current.error).toBeNull();

		fail = true;
		const outcome = await startAdd(ref, pick("s1")).then(
			() => null,
			(e: unknown) => e,
		);
		await flush();
		expect(be.create).not.toHaveBeenCalled();
		expect(result.current.selected).toEqual([]);
		const error = result.current.error as PartialApplyError<SourceJoinData>;
		expect(error).toBeInstanceOf(PartialApplyError);
		expect(error.message).toBe("Ls1: no date");
		expect(error.failures.map((failure) => failure.action)).toEqual(["create"]);
		expect(outcome).toBe(error);
	});

	it("[ISSUE-3509-ITEM-7] addToSelection reports a refused create in error and rejects with it, an entry already selected leaves error as it is, and a create that goes through clears it", async () => {
		const be = makeBackend([{ id: "j1", source_id: "s0" }]);
		be.create.mockImplementationOnce(() =>
			Promise.reject(new Error("refused")),
		);
		const { ref, result } = mountJoins(be);
		await waitFor(() => expect(result.current.loading).toBe(false));
		const outcome = await startAdd(ref, pick("s1")).then(
			() => null,
			(e: unknown) => e,
		);
		await flush();
		const error = result.current.error as PartialApplyError<SourceJoinData>;
		expect(error).toBeInstanceOf(PartialApplyError);
		expect(error.message).toBe("Ls1: refused");
		expect(
			error.failures.map(
				(failure) => failure.action + ":" + failure.entry.value,
			),
		).toEqual(["create:to-create-s1"]);
		expect(outcome).toBe(error);
		expect(values(result.current.selected)).toEqual(["j1"]);

		// nothing to write
		await startAdd(ref, pick("s0"));
		await flush();
		expect(result.current.error).toBe(error);

		await startAdd(ref, pick("s1"));
		await flush();
		expect(be.calls).toEqual(["create:s1"]);
		expect(values(result.current.selected)).toEqual(["j1", "100"]);
		expect(result.current.error).toBeNull();
	});

	it("[ISSUE-3509-ITEM-7] addToSelection rejects with an AbortError when the control unmounts before working it", async () => {
		const be = makeBackend();
		let releaseIndex!: () => void;
		const indexImpl = be.index.getMockImplementation()!;
		be.index.mockImplementationOnce(async () => {
			await new Promise<void>((resolve) => (releaseIndex = resolve));
			return indexImpl();
		});
		const { ref, unmount } = mountJoins(be);
		const outcome = startAdd(ref, pick("s1")).then(
			() => null,
			(e: unknown) => e,
		);
		unmount();
		releaseIndex();
		const error = await outcome;
		expect(error).toBeInstanceOf(Error);
		expect((error as Error).name).toBe("AbortError");
		expect(be.create).not.toHaveBeenCalled();
	});

	it("[ISSUE-3509-ITEM-9] the PartialApplyError names an entry without a label by its value instead of throwing", async () => {
		const be = makeBackend([
			{ id: "j1", source_id: "s1" },
			{ id: "j2", source_id: "s2" },
		]);
		be.del.mockImplementation(() => Promise.reject(new Error("refused")));
		const { result } = mountJoins(be, {
			// entries as untyped code builds them: without a label, or with an empty one
			deserialize: (record) =>
				({
					value: record.id as string,
					label: record.id === "j2" ? "" : undefined,
					source_id: record.source_id as string,
				}) as unknown as SourceJoinData,
		});
		await waitFor(() => expect(result.current.selected).toHaveLength(2));
		let thrown: unknown = null;
		await act(async () => {
			try {
				await result.current.handleSelect([], []);
			} catch (e) {
				thrown = e;
			}
		});
		expect(thrown).toBeNull();
		const error = result.current.error as PartialApplyError<SourceJoinData>;
		expect(error).toBeInstanceOf(PartialApplyError);
		expect(error.message).toBe("j1: refused; j2: refused");
		expect(values(result.current.selected)).toEqual(["j1", "j2"]);
	});

	it("[ISSUE-3509-ITEM-9] a prepareNewEntry that rejects with something other than an Error is reported, not thrown", async () => {
		const be = makeBackend();
		let reason: unknown = undefined;
		const { result } = mountJoins(be, {
			// the bug is about rejections that are not Errors
			// eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
			prepareNewEntry: () => Promise.reject(reason),
		});
		await waitFor(() => expect(result.current.loading).toBe(false));
		let thrown: unknown = null;
		await act(async () => {
			try {
				await result.current.handleSelect(["to-create-s1"], [pick("s1")]);
			} catch (e) {
				thrown = e;
			}
		});
		expect(thrown).toBeNull();
		let error = result.current.error as PartialApplyError<SourceJoinData>;
		expect(error).toBeInstanceOf(PartialApplyError);
		expect(error.failures[0].error).toBeInstanceOf(Error);
		expect(error.message).toBe("Ls1: undefined");

		// a string is the reason's text, and the reason is kept as its cause
		reason = "no date";
		await act(async () => {
			await result.current.handleSelect(["to-create-s2"], [pick("s2")]);
		});
		error = result.current.error as PartialApplyError<SourceJoinData>;
		expect(error.message).toBe("Ls2: no date");
		expect(error.failures[0].error.cause).toBe("no date");
		expect(be.create).not.toHaveBeenCalled();
	});

	it("[ISSUE-3509-ITEM-9] writes the connector refuses with something other than an Error, and a deserialize that fails so after a create, are reported, and addToSelection rejects with the report", async () => {
		const be = makeBackend([{ id: "j1", source_id: "s1" }]);
		const createImpl = be.create.getMockImplementation()!;
		// the bug is about rejections that are not Errors
		// eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
		be.del.mockImplementation(() => Promise.reject(undefined));
		be.create.mockImplementation((data: Record<string, unknown>) =>
			data.source_id === "s2"
				? // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
					Promise.reject("duplicate")
				: createImpl(data),
		);
		let failDeserialize = false;
		const { ref, result } = mountJoins(be, {
			deserialize: (record) =>
				failDeserialize
					? // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
						Promise.reject("lookup failed")
					: joinDeserialize(record),
		});
		await waitFor(() => expect(result.current.selected).toHaveLength(1));

		let thrown: unknown = null;
		await act(async () => {
			try {
				await result.current.handleSelect([], []);
			} catch (e) {
				thrown = e;
			}
		});
		expect(thrown).toBeNull();
		expect(result.current.error).toBeInstanceOf(PartialApplyError);
		expect(result.current.error?.message).toBe("Ls1: undefined");
		expect(values(result.current.selected)).toEqual(["j1"]);

		const outcome = await startAdd(ref, pick("s2")).then(
			() => null,
			(e: unknown) => e,
		);
		await flush();
		expect(outcome).toBeInstanceOf(PartialApplyError);
		expect(outcome).toBe(result.current.error);
		expect((outcome as Error).message).toBe("Ls2: duplicate");

		failDeserialize = true;
		await act(async () => {
			await result.current.handleSelect(
				["j1", "to-create-s3"],
				[joinDeserialize({ id: "j1", source_id: "s1" }), pick("s3")],
			);
		});
		const error = result.current.error as PartialApplyError<SourceJoinData>;
		expect(error.failures.map((failure) => failure.action)).toEqual(["read"]);
		expect(error.failures[0].error).toBeInstanceOf(Error);
		expect(error.message).toBe("Ls3: lookup failed");
		expect(values(result.current.selected)).toEqual(["j1", "100"]);
	});

	it("[ISSUE-3509-ITEM-9] with a LazyConnector, a save the backend refuses with something other than an Error rejects with the error that names the entry", async () => {
		const be = makeBackend();
		// the bug is about rejections that are not Errors
		// eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
		be.create.mockImplementation(() => Promise.reject(undefined));
		const lazy = new LazyConnector(
			be.connector as unknown as ApiConnector,
			false,
		);
		const { result } = renderHook(() =>
			useCrudSelect(joinParams(lazy), { current: null }),
		);
		await waitFor(() => expect(result.current.loading).toBe(false));
		await act(async () => {
			await result.current.handleSelect(["to-create-s1"], [pick("s1")]);
		});
		let outcome: unknown = null;
		await act(async () => {
			outcome = await lazy.workQueue().then(
				() => null,
				(e: unknown) => e,
			);
		});
		expect(outcome).toBeInstanceOf(PartialApplyError);
		const error = outcome as PartialApplyError<SourceJoinData>;
		expect(error.message).toBe("Ls1: undefined");
		expect(error.failures[0].error).toBeInstanceOf(Error);
	});

	it("[ISSUE-3509-ITEM-9] a load the connector refuses with something other than an Error is reported as a failed load", async () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
		onTestFinished(() => warn.mockRestore());
		const be = makeBackend();
		// the bug is about rejections that are not Errors
		// eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
		be.index.mockImplementation(() => Promise.reject(undefined));
		const { result } = mountJoins(be);
		await waitFor(() => expect(result.current.loading).toBe(false));
		expect(result.current.loadError).toBeInstanceOf(Error);
	});

	it("[ISSUE-3505-ITEM-10] a mount lists the connector's rows and writes nothing, also under StrictMode and with an initialSelected passed from untyped code", async () => {
		const be = makeBackend([{ id: "j1", source_id: "s1" }]);
		const { result } = renderHook(
			() =>
				useCrudSelect(
					joinParams(be.connector, {
						// @ts-expect-error initialSelected was removed: the selection is the connector's rows
						initialSelected: [{ value: "j1", label: "Ls1", source_id: "s1" }],
					}),
					{ current: null },
				),
			{ wrapper: React.StrictMode },
		);
		await waitFor(() => expect(result.current.loading).toBe(false));
		await flush();
		expect(be.index).toHaveBeenCalled();
		expect(be.calls).toEqual([]);
		expect(values(result.current.selected)).toEqual(["j1"]);
		expect(result.current.error).toBeNull();
	});

	it("[ISSUE-3505-ITEM-10] with a LazyConnector, as in a Form, a mount queues nothing: the untouched control has no pending changes", async () => {
		const be = makeBackend([{ id: "j1", source_id: "s1" }]);
		const lazy = new LazyConnector(
			be.connector as unknown as ApiConnector,
			false,
		);
		const { result } = renderHook(
			() =>
				useCrudSelect(
					joinParams(lazy, {
						// @ts-expect-error initialSelected was removed: the selection is the connector's rows
						initialSelected: [{ value: "j1", label: "Ls1", source_id: "s1" }],
					}),
					{ current: null },
				),
			{ wrapper: React.StrictMode },
		);
		await waitFor(() => expect(result.current.loading).toBe(false));
		await flush();
		expect(lazy.isQueueEmpty()).toBe(true);
		expect(result.current.pendingChanges).toBe(false);
		expect(result.current.added).toEqual([]);
		expect(values(result.current.selected)).toEqual(["j1"]);
	});

	it("[ISSUE-3509-ITEM-10] onChange is not called with an empty selection before the rows are loaded", async () => {
		const be = makeBackend([{ id: "j1", source_id: "s1" }]);
		const seen: number[] = [];
		const { result } = mountJoins(be, {
			onChange: (selected) => seen.push(selected.length),
		});
		await waitFor(() => expect(result.current.loading).toBe(false));
		await flush();
		expect(seen).not.toContain(0);
	});

	it("[ISSUE-3509-ITEM-10] onChange is not called again when the parent passes a new callback", async () => {
		const be = makeBackend([{ id: "j1", source_id: "s1" }]);
		const seen: number[] = [];
		const { result, rerender } = renderHook(() =>
			useCrudSelect(
				// an inline callback, a new function on every render
				joinParams(be.connector, {
					onChange: (selected) => seen.push(selected.length),
				}),
				{ current: null },
			),
		);
		await waitFor(() => expect(result.current.selected).toHaveLength(1));
		await flush();
		const callsAfterLoad = seen.length;
		rerender();
		rerender();
		await flush();
		expect(seen).toHaveLength(callsAfterLoad);
	});

	it("[ISSUE-3509-ITEM-10] onChange reports the loaded entries once, also under StrictMode, and a load without rows as no entries", async () => {
		const mount = (
			backend: Backend,
			onChange: (selected: SourceJoinData[]) => void,
		) =>
			renderHook(
				() =>
					useCrudSelect(joinParams(backend.connector, { onChange }), {
						current: null,
					}),
				{ wrapper: React.StrictMode },
			);
		const onChange = vi.fn<(selected: SourceJoinData[]) => void>();
		const onChangeEmpty = vi.fn<(selected: SourceJoinData[]) => void>();
		const withRows = mount(
			makeBackend([{ id: "j1", source_id: "s1" }]),
			onChange,
		);
		const withoutRows = mount(makeBackend(), onChangeEmpty);
		await waitFor(() => {
			expect(withRows.result.current.loading).toBe(false);
			expect(withoutRows.result.current.loading).toBe(false);
		});
		await flush();
		expect(onChange).toHaveBeenCalledTimes(1);
		expect(values(onChange.mock.calls[0][0])).toEqual(["j1"]);
		expect(onChangeEmpty.mock.calls).toEqual([[[]]]);
	});

	it("[ISSUE-3509-ITEM-10] onChange reports each change once: a pick, an update and a removal that went through", async () => {
		const be = makeBackend([{ id: "j1", source_id: "s1", note: "a" }]);
		const onChange = vi.fn<(selected: SourceJoinData[]) => void>();
		const { result } = mountJoins(be, { onChange });
		await waitFor(() => expect(result.current.loading).toBe(false));
		await flush();
		onChange.mockClear();

		await act(async () => {
			await result.current.handleSelect(
				["j1", "to-create-s2"],
				[result.current.selected[0], pick("s2")],
			);
		});
		await act(async () => {
			const [first, second] = result.current.selected;
			await result.current.handleSelect(
				["j1", "100"],
				[{ ...first, note: "b" }, second],
			);
		});
		await act(async () => {
			await result.current.handleSelect(["100"], [result.current.selected[1]]);
		});
		await flush();

		expect(be.calls).toEqual(["create:s2", "update:j1:b", "delete:j1"]);
		expect(
			onChange.mock.calls.map(([selected]) =>
				selected.map((entry) => `${entry.value}:${entry.note ?? "-"}`),
			),
		).toEqual([["j1:a", "100:-"], ["j1:b", "100:-"], ["100:-"]]);
	});

	it("[ISSUE-3509-ITEM-10] a change that leaves the same entries is not reported, also when the field hands back its copies of them: a refused pick, a cancelled prepareNewEntry", async () => {
		const be = makeBackend([{ id: "j1", source_id: "s1" }]);
		const onChange = vi.fn<(selected: SourceJoinData[]) => void>();
		const { result } = mountJoins(be, {
			onChange,
			// the pick of s3 is cancelled
			prepareNewEntry: (entry) => (entry.source_id === "s3" ? null : entry),
		});
		await waitFor(() => expect(result.current.loading).toBe(false));
		await flush();
		onChange.mockClear();
		be.create.mockRejectedValueOnce(new Error("refused"));

		// the field reports its own copy of the listed entry
		await act(async () => {
			await result.current.handleSelect(
				["j1", "to-create-s2"],
				[{ ...result.current.selected[0] }, pick("s2")],
			);
		});
		expect(result.current.error?.message).toBe("Ls2: refused");
		await act(async () => {
			await result.current.handleSelect(
				["j1", "to-create-s3"],
				[{ ...result.current.selected[0] }, pick("s3")],
			);
		});
		await flush();

		expect(be.calls).toEqual([]);
		expect(values(result.current.selected)).toEqual(["j1"]);
		expect(onChange).not.toHaveBeenCalled();
	});

	it("[ISSUE-3509-ITEM-10] a change is reported to the callback of the latest render, not to one passed before", async () => {
		const be = makeBackend([{ id: "j1", source_id: "s1" }]);
		const first = vi.fn<(selected: SourceJoinData[]) => void>();
		const second = vi.fn<(selected: SourceJoinData[]) => void>();
		const { result, rerender } = renderHook(
			({ onChange }) =>
				useCrudSelect(joinParams(be.connector, { onChange }), {
					current: null,
				}),
			{ initialProps: { onChange: first } },
		);
		await waitFor(() => expect(result.current.loading).toBe(false));
		await flush();
		rerender({ onChange: second });
		await act(async () => {
			await result.current.handleSelect(
				["j1", "to-create-s2"],
				[result.current.selected[0], pick("s2")],
			);
		});
		await flush();

		expect(first).toHaveBeenCalledTimes(1);
		expect(second).toHaveBeenCalledTimes(1);
		expect(values(second.mock.calls[0][0])).toEqual(["j1", "100"]);
	});

	it("[ISSUE-3509-ITEM-10] onChange is not called when the load fails", async () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
		onTestFinished(() => warn.mockRestore());
		const be = makeBackend();
		be.index.mockRejectedValue(new Error("offline"));
		const onChange = vi.fn<(selected: SourceJoinData[]) => void>();
		const { result } = mountJoins(be, { onChange });
		await waitFor(() => expect(result.current.loadError).not.toBeNull());
		await flush();
		expect(onChange).not.toHaveBeenCalled();
	});

	it("[ISSUE-3509-ITEM-10] a parent that stores the reported ids, with an inline callback, renders a few times and not again and again", async () => {
		const be = makeBackend([{ id: "j1", source_id: "s1" }]);
		// from this many renders on the parent stores nothing more, so that a render loop ends
		// and fails the test instead of hanging it
		const renderLimit = 50;
		let renders = 0;
		const { result } = renderHook(() => {
			renders++;
			const [ids, setIds] = React.useState<string[]>([]);
			const { loading } = useCrudSelect(
				joinParams(be.connector, {
					// a new function on every render, which stores a new array
					onChange: (selected) => {
						if (renders < renderLimit) setIds(values(selected));
					},
				}),
				{ current: null },
			);
			return { ids, loading };
		});
		await waitFor(() => expect(result.current.loading).toBe(false));
		await flush();
		expect(renders).toBeLessThan(10);
		expect(result.current.ids).toEqual(["j1"]);
	});

	it("[ISSUE-3509-ITEM-11] an entry that differs only in titleTooltip or freeSolo writes nothing", async () => {
		const be = makeBackend([{ id: "j1", source_id: "s1" }]);
		const { result } = mountJoins(be);
		await waitFor(() => expect(result.current.selected).toHaveLength(1));
		await act(async () => {
			await result.current.handleSelect(
				["j1"],
				[
					{
						...result.current.selected[0],
						titleTooltip: "Assigned by Alice",
						freeSolo: true,
					},
				],
			);
		});
		expect(be.calls).toEqual([]);
	});

	it("[ISSUE-3505-ITEM-9] the field's copies of the listed entries are written only where serialize returns something else, also when deserialize builds a new object, array and Date per call", async () => {
		const be = makeBackend([
			{ id: "j1", source_id: "s1", note: "a" },
			{ id: "j2", source_id: "s2", note: "b" },
		]);
		const deserialize = (record: Record<string, unknown>) => ({
			...joinDeserialize(record),
			at: new Date(0),
			tags: ["t"],
			meta: { by: "Alice" },
		});
		// sends the whole entry, the new objects included
		const { result } = mountJoins(be, {
			deserialize,
			serialize: (data) => ({ ...data, id: data.value }),
		});
		await waitFor(() => expect(result.current.selected).toHaveLength(2));
		// the field lists its own copies, deserialized from the same rows
		const [first, second] = result.current.initialRawData.map(deserialize);

		await act(async () => {
			await result.current.handleSelect(
				["j1", "j2"],
				[first, { ...second, note: "c" }],
			);
		});

		expect(be.calls).toEqual(["update:j2:c"]);
		expect(result.current.selected.map((entry) => entry.note)).toEqual([
			"a",
			"c",
		]);
		expect(result.current.error).toBeNull();
	});

	it("[ISSUE-3505-ITEM-9] a changed entry whose serialize fails is reported as a failed update and keeps its listed entry", async () => {
		const be = makeBackend([{ id: "j1", source_id: "s1", note: "a" }]);
		const { result } = mountJoins(be, {
			serialize: (data) => {
				if (data.note === "bad") throw new Error("cannot serialize");
				return joinSerialize(data);
			},
		});
		await waitFor(() => expect(result.current.selected).toHaveLength(1));

		await act(async () => {
			await result.current.handleSelect(
				["j1"],
				[{ ...result.current.selected[0], note: "bad" }],
			);
		});

		expect(be.calls).toEqual([]);
		expect(result.current.selected[0].note).toBe("a");
		const error = result.current.error as PartialApplyError<SourceJoinData>;
		expect(error.failures.map((failure) => failure.action)).toEqual(["update"]);
		expect(error.message).toBe("Ls1: cannot serialize");
	});

	it("[ISSUE-3510-ITEM-20] an id the field reports without its entry, still loading there, keeps its row and its place", async () => {
		const be = makeBackend([
			{ id: "j1", source_id: "s1", note: "a" },
			{ id: "j2", source_id: "s2" },
		]);
		const { result } = mountJoins(be);
		await waitFor(() => expect(result.current.selected).toHaveLength(2));
		const [first, second] = result.current.selected;
		// j1 is listed as "Loading…" in the field, which reports its id but no entry for it
		await act(async () => {
			await result.current.handleSelect(
				["j1", "j2", "to-create-s3"],
				[second, pick("s3")],
			);
		});
		await act(async () => {
			await result.current.handleSelect(
				["j1", "100"],
				result.current.selected.filter((entry) => entry.source_id === "s3"),
			);
		});
		expect(be.calls).toEqual(["create:s3", "delete:j2"]);
		expect(values(result.current.selected)).toEqual(["j1", "100"]);
		expect(result.current.selected[0]).toBe(first);
		expect(result.current.error).toBeNull();
	});
});

describe("useCrudSelect: a disabled control", () => {
	const mountDisabled = (be: Backend) => {
		const ref = React.createRef<CrudSelectDispatch<SourceJoinData>>();
		const hook = renderHook(
			({ disabled }: { disabled: boolean }) =>
				useCrudSelect(joinParams(be.connector, { disabled }), ref),
			{ initialProps: { disabled: true } },
		);
		return { ref, ...hook };
	};

	it("[ISSUE-3505-ITEM-5] writes nothing: handleSelect ignores picks, updates and removals, and addToSelection rejects", async () => {
		const be = makeBackend([{ id: "j1", source_id: "s1", note: "a" }]);
		const { ref, result } = mountDisabled(be);
		await waitFor(() => expect(result.current.loading).toBe(false));
		expect(result.current.disabled).toBe(true);

		await act(async () => {
			await result.current.handleSelect(
				["j1", "to-create-s2"],
				[{ ...result.current.selected[0], note: "b" }, pick("s2")],
			);
		});
		await act(async () => {
			await result.current.handleSelect([], []);
		});
		const outcome = await startAdd(ref, pick("s3")).then(
			() => null,
			(e: unknown) => e,
		);
		await flush();

		expect(outcome).toBeInstanceOf(Error);
		expect(be.calls).toEqual([]);
		expect(values(result.current.selected)).toEqual(["j1"]);
		expect(result.current.selected[0].note).toBe("a");
		expect(result.current.error).toBeNull();
	});

	it("[ISSUE-3505-ITEM-5] takes writes again once it is enabled", async () => {
		const be = makeBackend([{ id: "j1", source_id: "s1" }]);
		const { ref, result, rerender } = mountDisabled(be);
		await waitFor(() => expect(result.current.loading).toBe(false));

		rerender({ disabled: false });
		expect(result.current.disabled).toBe(false);
		await startAdd(ref, pick("s2"));
		await flush();
		await act(async () => {
			await result.current.handleSelect(
				[result.current.selected[1].value],
				[result.current.selected[1]],
			);
		});

		expect(be.calls).toEqual(["create:s2", "delete:j1"]);
		expect(values(result.current.selected)).toEqual(["100"]);
	});
});

describe("useCrudSelect: blocked writes", () => {
	it("[ISSUE-3505-ITEM-16] blockWrites writes nothing, as if disabled, and says so; once it ends the control takes writes again", async () => {
		const be = makeBackend([{ id: "j1", source_id: "s1", note: "a" }]);
		const ref = React.createRef<CrudSelectDispatch<SourceJoinData>>();
		const { result, rerender } = renderHook(
			({ blockWrites }: { blockWrites: boolean }) =>
				useCrudSelect(joinParams(be.connector, { blockWrites }), ref),
			{ initialProps: { blockWrites: true } },
		);
		await waitFor(() => expect(result.current.loading).toBe(false));
		const disabledWhileBlocked = result.current.disabled;

		await act(async () => {
			await result.current.handleSelect(
				["j1", "to-create-s2"],
				[{ ...result.current.selected[0], note: "b" }, pick("s2")],
			);
		});
		await act(async () => {
			await result.current.handleSelect([], []);
		});
		const outcome = await startAdd(ref, pick("s3")).then(
			() => null,
			(e: unknown) => e,
		);
		await flush();
		const callsWhileBlocked = [...be.calls];

		rerender({ blockWrites: false });
		await startAdd(ref, pick("s2"));
		await flush();

		expect(disabledWhileBlocked).toBe(true);
		expect(outcome).toBeInstanceOf(Error);
		expect(callsWhileBlocked).toEqual([]);
		expect(result.current.disabled).toBe(false);
		expect(be.calls).toEqual(["create:s2"]);
		expect(values(result.current.selected)).toEqual(["j1", "100"]);
	});
});

// ---------------------------------------------------------------------------
// One connector per mount: the first connector that is not null is the collection the
// control lists and writes. A render that passes another one throws, for the app's error
// boundary to show; a key per collection switches collections.
// ---------------------------------------------------------------------------

/** an app's error boundary: hands on what it caught, and renders nothing then */
class Catch extends React.Component<
	{ onError: (error: Error) => void; children?: React.ReactNode },
	{ failed: boolean }
> {
	state = { failed: false };
	static getDerivedStateFromError() {
		return { failed: true };
	}
	componentDidCatch(error: Error) {
		this.props.onError(error);
	}
	render() {
		return this.state.failed ? null : this.props.children;
	}
}

/**
 * Renders the hook as the control "Joins" under an app's error boundary
 * @returns the hook's latest result, what the boundary caught, and a rerender with another
 *          connector, and key
 */
const renderJoins = (connector: Connector | null, key = "joins") => {
	const shown: {
		current: UseCrudSelectResult<ModelUnknown, SourceJoinData> | null;
	} = { current: null };
	const caught: Error[] = [];
	const Joins = (props: { connector: Connector | null }) => {
		shown.current = useCrudSelect(joinParams(props.connector), null, "Joins");
		return null;
	};
	const app = (next: Connector | null, nextKey: string) =>
		React.createElement(
			Catch,
			{ onError: (error: Error) => caught.push(error) },
			React.createElement(Joins, { key: nextKey, connector: next }),
		);
	const view = render(app(connector, key));
	return {
		shown,
		caught,
		rerender: (next: Connector | null, nextKey = key) =>
			view.rerender(app(next, nextKey)),
	};
};

describe("useCrudSelect: one connector per mount", () => {
	it("[ISSUE-3509-ITEM-8] a render that passes another connector throws, the app's error boundary gets the error, and the other connector is neither loaded nor written", async () => {
		// React reports the error its boundary caught on the console
		const consoleError = vi
			.spyOn(console, "error")
			.mockImplementation(() => {});
		onTestFinished(() => consoleError.mockRestore());
		const a = makeBackend([{ id: "j1", source_id: "s1" }]);
		const b = makeBackend([{ id: "k9", source_id: "s9" }]);
		const joins = renderJoins(a.connector);
		await waitFor(() =>
			expect(values(joins.shown.current!.selected)).toEqual(["j1"]),
		);
		expect(joins.caught).toEqual([]);

		joins.rerender(b.connector);
		await flush();

		expect(joins.caught.map((error) => error.message)).toEqual([
			"[Components-Care] Joins: its connector changed. A CRUD select lists and writes one connector for as long as it is mounted: to show another collection, remount it with a key per collection (e.g. key={recordId}); otherwise pass the same connector on every render (e.g. from useMemo).",
		]);
		expect(b.index).not.toHaveBeenCalled();
		expect([...a.calls, ...b.calls]).toEqual([]);
	});

	it("[ISSUE-3509-ITEM-8] the same connector on every render, or null after it, throws nothing, loads the rows once, and the writes go to it", async () => {
		const a = makeBackend([
			{ id: "j1", source_id: "s1" },
			{ id: "j2", source_id: "s2" },
		]);
		const joins = renderJoins(a.connector);
		await waitFor(() =>
			expect(values(joins.shown.current!.selected)).toEqual(["j1", "j2"]),
		);

		joins.rerender(a.connector);
		joins.rerender(null);
		await flush();
		const [, j2] = joins.shown.current!.selected;
		await act(() => joins.shown.current!.handleSelect(["j2"], [j2]));

		expect(joins.caught).toEqual([]);
		expect(a.index).toHaveBeenCalledTimes(1);
		expect(a.calls).toEqual(["delete:j1"]);
		expect(values(joins.shown.current!.selected)).toEqual(["j2"]);
		expect(joins.shown.current!.error).toBeNull();
	});

	it("[ISSUE-3509-ITEM-8] a connector passed after null is loaded, also under StrictMode, and a pick made while it was null waits for its rows and goes to it", async () => {
		const a = makeBackend([{ id: "j1", source_id: "s1" }]);
		const ref = React.createRef<CrudSelectDispatch<SourceJoinData>>();
		const { result, rerender } = renderHook(
			({ connector }: { connector: Connector | null }) =>
				useCrudSelect(joinParams(connector), ref),
			{
				initialProps: { connector: null as Connector | null },
				wrapper: React.StrictMode,
			},
		);
		let settled = false;
		const pending = startAdd(ref, pick("s2")).finally(() => {
			settled = true;
		});
		await flush();
		expect(result.current.loading).toBe(true);
		expect(result.current.loadError).toBeNull();
		expect(settled).toBe(false);

		rerender({ connector: a.connector });
		await pending;
		await flush();
		expect(result.current.loading).toBe(false);
		expect(values(result.current.selected)).toEqual(["j1", "100"]);
		const [, picked] = result.current.selected;
		await act(() => result.current.handleSelect(["100"], [picked]));

		expect(a.calls).toEqual(["create:s2", "delete:j1"]);
		expect(values(result.current.selected)).toEqual(["100"]);
	});

	it("[ISSUE-3509-ITEM-8] addToSelection made while the connector is null waits, and rejects with an AbortError once the control unmounts", async () => {
		const ref = React.createRef<CrudSelectDispatch<SourceJoinData>>();
		const { unmount } = renderHook(() => useCrudSelect(joinParams(null), ref));
		let outcome: unknown = "pending";
		void startAdd(ref, pick("s1")).then(
			() => {
				outcome = null;
			},
			(e: unknown) => {
				outcome = e;
			},
		);
		await flush();
		const beforeUnmount = outcome;

		unmount();
		await flush();

		expect(beforeUnmount).toBe("pending");
		expect(outcome).toBeInstanceOf(Error);
		expect((outcome as Error).name).toBe("AbortError");
	});

	it("[ISSUE-3509-ITEM-8] a key per collection switches collections: the control mounted again lists the other connector's rows, and the writes go to it", async () => {
		const a = makeBackend([{ id: "j1", source_id: "s1" }]);
		const b = makeBackend([{ id: "k9", source_id: "s9" }]);
		const joins = renderJoins(a.connector, "a");
		await waitFor(() =>
			expect(values(joins.shown.current!.selected)).toEqual(["j1"]),
		);

		joins.rerender(b.connector, "b");
		await waitFor(() =>
			expect(values(joins.shown.current!.selected)).toEqual(["k9"]),
		);
		await act(() => joins.shown.current!.handleSelect([], []));

		expect(joins.caught).toEqual([]);
		expect(b.calls).toEqual(["delete:k9"]);
		expect(a.calls).toEqual([]);
		expect(joins.shown.current!.selected).toEqual([]);
	});

	it("[ISSUE-3509-ITEM-8] under StrictMode, the load of the effect's first run is dropped: answered late, it does not take back a pick made since", async () => {
		const be = makeBackend([{ id: "j1", source_id: "s1" }]);
		const indexImpl = be.index.getMockImplementation()!;
		let answerFirst!: () => void;
		be.index.mockImplementationOnce(() => {
			// the rows as they were when it was asked
			const rows = indexImpl();
			return new Promise<void>((resolve) => (answerFirst = resolve)).then(
				() => rows,
			);
		});
		const { result } = renderHook(
			() => useCrudSelect(joinParams(be.connector), { current: null }),
			{ wrapper: React.StrictMode },
		);
		await waitFor(() => expect(result.current.loading).toBe(false));
		const [j1] = result.current.selected;
		await act(() =>
			result.current.handleSelect(["j1", "to-create-s2"], [j1, pick("s2")]),
		);
		expect(values(result.current.selected)).toEqual(["j1", "100"]);

		answerFirst();
		await flush();

		expect(values(result.current.selected)).toEqual(["j1", "100"]);
		expect(result.current.initialRawData.map((row) => row.id)).toEqual([
			"j1",
			"100",
		]);
	});

	it("[ISSUE-3509-ITEM-8] under StrictMode, the load of the effect's first run is dropped: failing late, it does not fail the control", async () => {
		const be = makeBackend([{ id: "j1", source_id: "s1" }]);
		let failFirst!: () => void;
		be.index.mockImplementationOnce(
			() =>
				new Promise((_resolve, reject) => {
					failFirst = () => reject(new Error("timed out"));
				}),
		);
		const ref = React.createRef<CrudSelectDispatch<SourceJoinData>>();
		const { result } = renderHook(
			() => useCrudSelect(joinParams(be.connector), ref),
			{ wrapper: React.StrictMode },
		);
		await waitFor(() => expect(result.current.loading).toBe(false));

		failFirst();
		await flush();

		expect(result.current.loadError).toBeNull();
		expect(values(result.current.selected)).toEqual(["j1"]);
		await startAdd(ref, pick("s2"));
		await flush();
		expect(be.calls).toEqual(["create:s2"]);
		expect(values(result.current.selected)).toEqual(["j1", "100"]);
	});
});
