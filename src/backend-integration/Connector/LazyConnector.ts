import {
	AdvancedDeleteRequest,
	ModelFieldName,
	ModelGetResponse,
	ModelUnknown,
} from "../../backend-integration/Model/Model";
import type { IDataGridLoadDataParameters } from "../../standalone/DataGrid/DataGrid";
import Connector, { ResponseMeta } from "./Connector";
import ApiConnector from "./ApiConnector";
import last from "../../utils/last";

interface QueuedFunction {
	type: "create" | "update" | "delete";
	/**
	 * The record's id as mapId gives it: the real id once the backend has one, the fake id
	 * of a record whose create is still queued or being sent; null for an advanced delete
	 * @remarks Every lookup maps the id it is given before comparing, and index and read
	 *          map the ids of the records they hand out: a caller keeps the fake id of a
	 *          record created through this connector after the queue was worked.
	 */
	id: string | null;
	/**
	 * Sends the write
	 * @remarks update replaces it when it merges data into the entry, which is how
	 *          workQueue tells that an entry changed while it was being sent
	 */
	func: () => unknown;
	result: ModelGetResponse<ModelUnknown> | null;
	/**
	 * For a delete: the ids it covers. For an advanced delete only if it names the records
	 * it deletes (not inverted, without a filter): the backend alone knows the records of
	 * any other.
	 * @remarks Separate from id, which joins them for display, so that a single id can
	 *          be looked up and cancelled without parsing it back apart
	 */
	deleteIds?: string[];
	/**
	 * For a delete: the records it last hid from an index call
	 * @remarks Filled by index, read through getQueuedDeleteRecords. A caller which shows
	 *          a queued delete as pending and undoable cannot get the record anywhere
	 *          else: index no longer lists it, and read rejects for it.
	 */
	deletedRecords?: Record<string, unknown>[];
	/**
	 * For a delete covering more than one id: re-creates the request for a subset of them,
	 * an advanced delete as an advanced delete
	 * @remarks Closes over the model, which the queue does not otherwise retain, so that
	 *          cancelling one id can keep the request for the others. Never called with
	 *          an empty list — an entry with nothing left to delete is dropped instead.
	 */
	rebuildDelete?: (ids: string[]) => () => unknown;
	/**
	 * For a create: removes the record it creates, as delete does
	 * @remarks Closes over the model, as rebuildDelete does, for cancelQueuedOperation: a
	 *          create that workQueue is sending cannot be called back, so undoing it deletes
	 *          the record instead.
	 */
	deleteCreated?: () => void;
	/**
	 * For a delete: the writes of its records it took out of the queue that undoing the
	 * delete of a record brings back (see cancelQueuedOperation): an update, and the create
	 * of a record workQueue is sending, which becomes an update of the created record when
	 * an update is merged into it while it is sent
	 * @remarks Looked up through deleteIds: undoing the delete of a record brings back its
	 *          writes from the deletes that cover it. Left out: what workQueue sent all the
	 *          same, as the backend has it.
	 */
	replaced?: ReplacedWrite[];
}

/**
 * A write a delete took out of the queue, with the entries queued before it, so that undoing
 * the delete can put it back in its place
 */
interface ReplacedWrite {
	entry: QueuedFunction;
	before: QueuedFunction[];
}

/**
 * A queued write operation's kind
 */
export type QueuedOperation = QueuedFunction["type"];

/**
 * A queued create or update the backend refused when workQueue sent it
 */
export interface QueuedWriteFailure {
	/**
	 * The record's id as index and read hand it out: the fake id of a record whose create
	 * was refused, and of a record created through this connector by an earlier workQueue
	 */
	id: string;
	/**
	 * The write that was refused
	 */
	operation: "create" | "update";
	/**
	 * Why it was refused, as the real connector rejected
	 */
	error: Error;
}

/**
 * Makes the error workQueue rejects with when the backend refused writes, e.g. one that
 * names the records the way the control listing them does
 * @param failures The refused writes, in the order they were queued
 * @returns The error, or undefined to reject as without a factory
 * @see LazyConnector.setQueueErrorFactory
 */
export type QueueErrorFactory = (
	failures: QueuedWriteFailure[],
) => Error | undefined;

type QueueChangeHandler = (queue: QueuedFunction[]) => void;

export enum IndexEnhancementLevel {
	/**
	 * Pass though index call to backend
	 */
	None,
	/**
	 * Pass though index call to backend, append new records to the result and lay the
	 * fields of queued updates over the rows they change
	 */
	Basic,
}

/**
 * Forwards all read calls (index, read) to the real connector directly but queues all writing calls (create, update, delete) which can be fired at once
 * @remarks Does not support relations, enhances read/index calls with locally updated data.
 *          With fakeReads, reads do not reach the real connector at all.
 */
class LazyConnector extends Connector {
	public realConnector: ApiConnector;
	/**
	 * Serve reads from the queue alone, without asking the backend
	 * @remarks For a collection whose parent record is not saved yet, so the backend has
	 *          nothing under it (and the real connector's endpoint names no parent):
	 *          index lists only the queued creates and updates, and read and update reject
	 *          for any other record. useLazyCrudConnector sets it for a new record and
	 *          clears it when the save sends the queue.
	 */
	public fakeReads: boolean;
	public indexEnhancement = IndexEnhancementLevel.Basic;
	private queue: QueuedFunction[] = [];
	private onQueueChange?: QueueChangeHandler;
	private queueListeners = new Set<QueueChangeHandler>();
	private queueErrorFactory: QueueErrorFactory | null = null;
	/**
	 * The creates workQueue is sending, by the fake id of their record, each with the
	 * entries workQueue went through before it
	 * @remarks The backend may have such a record already, so removing it queues its delete
	 *          instead of dropping its create (see mayBeOnBackend), and undoing that puts the
	 *          create back in its place in the queue (see cancelQueuedOperation).
	 */
	private sending = new Map<
		string,
		{ entry: QueuedFunction; before: QueuedFunction[] }
	>();
	// backend emulation
	private readonly FAKE_ID_PREFIX = "fake-id-";
	private fakeIdCounter = 0;
	private fakeIdMapping: Record<string, string> = {};
	private fakeIdMappingRev: Record<string, string> = {}; // reverse map

	constructor(
		connector: ApiConnector,
		fakeReads: boolean,
		onQueueChange?: QueueChangeHandler,
	) {
		super();

		this.onQueueChange = onQueueChange;
		this.realConnector = connector;
		this.fakeReads = fakeReads;
		if (this.realConnector.deleteAdvanced) {
			this.deleteAdvanced = this.handleAdvancedDelete;
		}
	}

	create(
		data: Record<string, unknown>,
		model: ModelUnknown | undefined,
	): ModelGetResponse<ModelUnknown> {
		const fakeId = `${this.FAKE_ID_PREFIX}${this.fakeIdCounter++}`;
		const returnData: ModelGetResponse<ModelUnknown> = [
			{
				...data,
				id: fakeId,
			},
			{},
		];

		this.queue.push({
			type: "create",
			id: fakeId,
			func: this.realConnector.create.bind(this.realConnector, data, model),
			result: returnData,
			deleteCreated: () => this.delete(fakeId, model),
		});

		this.onAfterOperation();

		return returnData;
	}

	/**
	 * Queues the delete of a record
	 * @param id The record's id as index hands it out: a fake one for a record created
	 *           through this connector
	 * @param model The model performing the request
	 * @remarks Replaces the create or update queued for the record. A record whose create
	 *          is still queued is not on the backend, so dropping its create is all it takes.
	 *          One whose create workQueue is sending at that moment may be, so its delete is
	 *          queued and sent by the next workQueue under its real id, see workQueue.
	 *          Undoing the delete (cancelQueuedOperation) brings back the update it replaced.
	 */
	delete(id: string, model: ModelUnknown | undefined): void {
		id = this.mapId(id);

		const replaced = this.replacedBy([id]);
		this.queue = this.queue.filter((entry) => !entry.id || entry.id !== id);

		if (!this.mayBeOnBackend(id)) {
			this.onAfterOperation();
			return;
		}

		this.queue.push({
			type: "delete",
			id: id,
			// a record whose create is being sent has no real id until the create went
			// through, so the id is mapped when the request is sent, as update does
			func: () => this.realConnector.delete(this.mapId(id), model),
			result: null,
			deleteIds: [id],
			// no rebuildDelete: cancelling the only id it covers drops the whole entry
			replaced,
		});

		this.onAfterOperation();
	}

	async index(
		params: Partial<IDataGridLoadDataParameters> | undefined,
		model: ModelUnknown | undefined,
	): Promise<[Record<string, unknown>[], ResponseMeta, unknown?]> {
		let result: [Record<string, unknown>[], ResponseMeta, unknown?] = [
			[],
			{ totalRows: 0, filteredRows: 0 },
		];

		if (!this.fakeReads) {
			result = await this.realConnector.index(params, model);
		}

		if (this.indexEnhancement === IndexEnhancementLevel.None) return result;

		// map real ids to fake ids for consistency
		result[0] = result[0].map((entry) => ({
			...entry,
			id: this.unmapId((entry as Record<"id", string>).id),
		}));
		// ...which the queue compares in their mapped form, see QueuedFunction.id
		const queueIdOf = (record: Record<string, unknown>) =>
			this.mapId((record as Record<"id", string>).id);

		// enhance result with local data
		this.queue.forEach((entry) => {
			if (entry.type === "create") {
				result[0].push((entry.result as ModelGetResponse<ModelUnknown>)[0]);
				if (result[1].filteredRows) ++result[1].filteredRows;
				++result[1].totalRows;
			} else if (entry.type === "update") {
				const update = (entry.result as ModelGetResponse<ModelUnknown>)[0];
				// an update may carry only the fields it changes, so it is laid over the row
				// the backend lists, which keeps the row's other fields, its place in the list
				// and the id index hands out
				const updated = result[0].findIndex(
					(backendRecord) => queueIdOf(backendRecord) === entry.id,
				);
				if (updated === -1) {
					// a row the backend does not list (with fakeReads it lists none) has
					// nothing to lay the update over
					result[0].push(update);
				} else {
					const backendRecord = result[0][updated];
					result[0][updated] = {
						...backendRecord,
						...update,
						id: backendRecord.id,
					};
				}
			} else if (entry.type === "delete") {
				// deleteMultiple queues every id it was given as one entry
				const deletedIds = entry.deleteIds;
				if (!deletedIds) return;
				const hidden = result[0].filter((backendRecord) =>
					deletedIds.includes(queueIdOf(backendRecord)),
				);
				result[0] = result[0].filter(
					(backendRecord) => !deletedIds.includes(queueIdOf(backendRecord)),
				);
				// the delete has not been sent yet, so the backend still hands these out
				// on every index call. Keeping them is what lets a control which unmounted
				// and came back show the removal as pending, rather than as gone.
				if (hidden.length) entry.deletedRecords = hidden;
				// the counts are what a grid pages on, so they follow the rows out
				if (result[1].filteredRows) result[1].filteredRows -= hidden.length;
				result[1].totalRows -= hidden.length;
			}
		});
		return result;
	}

	/**
	 * Reads a record as it will be once the queue is worked
	 * @param id The record id — potentially a fake one, see getQueuedOperation
	 * @param model The model performing the request
	 * @returns A record whose create is queued: what the queue will create. A record with a
	 *          queued update: the backend's record with the update's fields laid over it
	 *          (with fakeReads the update alone, as index lists it). Any other record: the
	 *          backend's; with fakeReads a rejection ("Record not found"), as index lists
	 *          no record of the backend then, and the backend is not asked. A record from
	 *          the backend carries the id index lists it by, which for a record created
	 *          through this connector stays its fake id after the queue was worked,
	 *          whichever of its ids it was read by.
	 *          A fake id whose create was dropped before the queue was worked (the record
	 *          was removed again, or its create undone) rejects as not found as well: the
	 *          backend cannot have that record, so it is not asked.
	 *          A record whose delete is queued: a rejection ("data has been deleted"), as
	 *          index no longer lists it; the backend is not asked.
	 * @remarks Every failure is a rejection of the returned promise, never a synchronous
	 *          throw, so a caller can handle it on the promise alone.
	 */
	read(
		id: string,
		model: ModelUnknown | undefined,
	): Promise<ModelGetResponse<ModelUnknown>> | ModelGetResponse<ModelUnknown> {
		id = this.mapId(id);
		const localData = last(
			this.queue.filter(
				(entry) => entry.id === id || (entry.deleteIds?.includes(id) ?? false),
			),
		);
		if (!localData) {
			if (this.fakeReads)
				return Promise.reject(
					new Error(
						`[Components-Care] [LazyConnector] Record not found: ${id}`,
					),
				);
			return this.readFromBackend(id, model);
		}
		const queued = localData.result;
		if (!queued) return Promise.reject(new Error("data has been deleted"));
		if (localData.type === "create" || this.fakeReads) return queued;
		// an update may carry only the fields it changes
		return this.readFromBackend(id, model, queued[0]);
	}

	/**
	 * Reads a record from the backend, as index lists it
	 * @param id The record's id as mapId gives it: the id the backend knows it by, or a
	 *           fake id that maps to no real id
	 * @param model The model performing the request
	 * @param update The fields of a queued update of the record, laid over it
	 * @returns The record under the id index lists it by: its fake id, if it was created
	 *          through this connector. A fake id that maps to no real id rejects as not
	 *          found without asking the backend: its create was dropped before it was sent,
	 *          so the backend cannot have the record.
	 */
	private async readFromBackend(
		id: string,
		model: ModelUnknown | undefined,
		update?: Record<string, unknown>,
	): Promise<ModelGetResponse<ModelUnknown>> {
		if (id.startsWith(this.FAKE_ID_PREFIX))
			throw new Error(
				`[Components-Care] [LazyConnector] Record not found: ${id}`,
			);
		const [backendRecord, ...rest] = await this.realConnector.read(id, model);
		return [
			{
				...backendRecord,
				...update,
				id: this.unmapId((backendRecord as Record<"id", string>).id),
			},
			...rest,
		];
	}

	/**
	 * Queues an update of a record
	 * @param data The record's data, including its id as index hands it out (a fake one for
	 *             a record created through this connector)
	 * @param model The model performing the request
	 * @returns The record as the queue will write it: the whole record for an update of a
	 *          queued create, otherwise the fields given so far. Until the queue is worked,
	 *          index and read lay it over the record the backend has, so the fields it does
	 *          not carry keep the backend's values.
	 *          A fake id whose create was dropped before the queue was worked (the record
	 *          was removed again, or its create undone) rejects as not found, as read does,
	 *          and nothing is queued: the backend cannot have that record, so an update of
	 *          it could only be refused when the queue is worked.
	 *          A record whose delete is queued rejects ("data has been deleted"), as read
	 *          does, and nothing is queued: the delete removes the record when the queue
	 *          is worked, so the backend could only refuse an update of it. Cancelling the
	 *          delete first (cancelQueuedOperation) lets the record be updated again.
	 *          With fakeReads, a record that has nothing queued rejects as not found, as
	 *          read does, and nothing is queued: the parent record is not saved yet, so
	 *          there is no record under it to update, and the save would send the update to
	 *          the saved parent, which cannot have that record either.
	 * @remarks A record which already has a create or an update queued keeps that one
	 *          request, which then carries this data over the data queued before: what the
	 *          two requests would have written one after the other. An update of a queued
	 *          create is still sent as the create, under the fake id the create handed out.
	 *          While workQueue sends that request, the request takes this data all the same
	 *          and stays queued for the next workQueue, which sends it as an update of the
	 *          record under its real id if the create went through.
	 *          A failure is a rejection of the returned promise, never a synchronous throw.
	 */
	update(
		data: Record<ModelFieldName, unknown>,
		model: ModelUnknown | undefined,
	): Promise<ModelGetResponse<ModelUnknown>> | ModelGetResponse<ModelUnknown> {
		const queueId = this.mapId(data.id as string);
		if (this.queue.some((entry) => entry.deleteIds?.includes(queueId)))
			return Promise.reject(new Error("data has been deleted"));
		const previousQueueEntry = this.queue.find(
			(entry) =>
				(entry.type === "create" || entry.type === "update") &&
				entry.id === queueId,
		);
		if (
			!previousQueueEntry &&
			// with fakeReads the backend has no record under the parent, see read
			(this.fakeReads ||
				// a backend may hand out ids that are not strings
				(typeof queueId === "string" &&
					queueId.startsWith(this.FAKE_ID_PREFIX)))
		)
			return Promise.reject(
				new Error(
					`[Components-Care] [LazyConnector] Record not found: ${queueId}`,
				),
			);
		const record = { ...previousQueueEntry?.result?.[0], ...data };
		const { id, ...fields } = record;
		const result: ModelGetResponse<ModelUnknown> = [record, {}];
		const func = () =>
			// the entry's type as of the send: a create that went through while this was
			// merged into it leaves an update of the record it made, see workQueue
			previousQueueEntry?.type === "create"
				? this.realConnector.create(fields, model)
				: this.realConnector.update(
						{ ...fields, id: this.mapId(id as string) },
						model,
					);

		if (previousQueueEntry) {
			previousQueueEntry.func = func;
			previousQueueEntry.result = result;
		} else {
			this.queue.push({
				type: "update",
				id: queueId,
				func,
				result,
			});
		}

		this.onAfterOperation();

		return result;
	}

	/**
	 * Queues the delete of several records, as one request
	 * @param ids The records' ids as index hands them out, see delete
	 * @param model The model performing the request
	 * @remarks Treats each record as delete does.
	 */
	deleteMultiple(ids: string[], model?: ModelUnknown): void {
		ids = ids.map((id) => this.mapId(id));
		const replaced = this.replacedBy(ids);
		this.queue = this.queue.filter(
			(entry) => !entry.id || !ids.includes(entry.id),
		);
		ids = ids.filter((id) => this.mayBeOnBackend(id));
		if (ids.length === 0) {
			this.onAfterOperation();
			return;
		}
		// the ids are mapped when the request is sent, see delete
		const rebuildDelete = (remaining: string[]) => () =>
			this.realConnector.deleteMultiple(
				remaining.map((id) => this.mapId(id)),
				model,
			);
		this.queue.push({
			type: "delete",
			id: ids.join(","),
			func: rebuildDelete(ids),
			result: null,
			deleteIds: ids,
			rebuildDelete,
			replaced,
		});
		this.onAfterOperation();
	}

	/**
	 * Queues an advanced delete; deleteAdvanced while the real connector has one
	 * @param req The request: without invert it deletes the ids, with invert everything
	 *            (matching its filter, if it has one) except the ids, see AdvancedDeleteRequest
	 * @param model The model performing the request
	 * @remarks A request that names the records it deletes (not inverted, without a filter)
	 *          is queued as deleteMultiple queues its ids: until the queue is worked, index
	 *          no longer lists them, read and update of them reject ("data has been
	 *          deleted"), getQueuedOperation reports their delete, and cancelling one of them
	 *          (cancelQueuedOperation) keeps the request for the others. The records of an
	 *          inverted or filtered request are known to the backend alone, so index, read
	 *          and update serve them as the backend has them until the queue is worked.
	 */
	handleAdvancedDelete = (
		req: AdvancedDeleteRequest,
		model?: ModelUnknown,
	): void => {
		const deleteAdvanced = this.realConnector.deleteAdvanced;
		if (!deleteAdvanced) throw new Error("deleteAdvanced got undefined!");
		// the ids as the queue and the backend know them, in a copy: the caller's request
		// keeps naming the records the way the caller does
		const ids = req[1].map((id) => this.mapId(id));
		req = req.length === 2 ? [req[0], ids] : [req[0], ids, req[2]];
		// only a request that names its records can be undone for one of them
		const replaced = req.length === 2 && !req[0] ? this.replacedBy(ids) : [];
		// optimize queue if filter is not active
		if (req.length === 2) {
			const [invert] = req;
			this.queue = this.queue.filter((entry) => {
				if (!entry.id) return true;
				const included = req[1].includes(entry.id);
				return invert ? included : !included;
			});
			req[1] = req[1].filter(
				(id) =>
					this.mayBeOnBackend(id) ||
					this.queue.find((entry) => entry.id === id),
			);
			if (!invert && req[1].length === 0) {
				this.onAfterOperation();
				return;
			}
		}
		/**
		 * The request with its ids as the backend knows them, keeping its length so a
		 * connector can tell a request without a filter from one with
		 */
		const mapRequest = (
			request: AdvancedDeleteRequest,
		): AdvancedDeleteRequest =>
			request.length === 2
				? [request[0], request[1].map((id) => this.mapId(id))]
				: [request[0], request[1].map((id) => this.mapId(id)), request[2]];
		// a record created in this batch has no server id when its delete is queued, so the
		// ids are mapped again when the request is sent, as update does
		const send = (request: AdvancedDeleteRequest) => () =>
			deleteAdvanced.call(this.realConnector, mapRequest(request), model);
		// the records of an inverted or filtered request are known to the backend alone
		const namesItsRecords = req.length === 2 && !req[0];
		this.queue.push({
			type: "delete",
			id: null,
			func: send(req),
			result: null,
			...(namesItsRecords && {
				deleteIds: req[1],
				rebuildDelete: (remaining: string[]) => send([false, remaining]),
				replaced,
			}),
		});
		this.onAfterOperation();
	};

	/**
	 * The write operation queued for a record, if any
	 * @param id The record id — potentially a fake one. A queue only exists before
	 *           workQueue has run, and a record created client side has no real id until
	 *           then, so a caller holding an id from this side of a submit may have either.
	 * @remarks Lets a caller tell a record that only exists in the queue from one that
	 *          is already on the server, which reads alone cannot: index and read serve
	 *          queued records as if they had been written.
	 */
	public getQueuedOperation(id: string): QueuedOperation | null {
		// the queue stores mapped ids throughout, so mapping the id being looked up is all
		// it takes to match — including across batches, where the caller still holds the
		// fake id of a record the backend now knows by a real one
		const mapped = this.mapId(id);
		const entry = this.queue.findLast(
			(entry) =>
				entry.id === mapped || (entry.deleteIds?.includes(mapped) ?? false),
		);
		return entry ? entry.type : null;
	}

	/**
	 * Drops the queued write operation for a record, undoing it
	 * @param id The record id — potentially a fake one, see getQueuedOperation
	 * @returns Was anything dropped, or the record of a create being sent deleted?
	 * @remarks A delete covering several records keeps the request for the ones that
	 *          were not cancelled. Has no effect once workQueue has run.
	 *          A create that workQueue is sending cannot be called back: undoing it deletes
	 *          the record, as delete does, which the next workQueue sends once the create
	 *          went through. Undoing that delete while the create is still being sent puts
	 *          the create back in its place in the queue.
	 *          Undoing a delete brings back the update of the record it replaced, in its
	 *          place in the queue, so the next workQueue sends it: index and read serve the
	 *          record with it again. Not if workQueue sent the update all the same, as the
	 *          record was removed while it was being sent: the backend has it.
	 */
	public cancelQueuedOperation(id: string): boolean {
		const mapped = this.mapId(id);
		const sending = this.sending.get(mapped);
		if (sending && this.queue.includes(sending.entry)) {
			sending.entry.deleteCreated?.();
			return true;
		}
		const replaced = this.takeReplaced(mapped);
		if (!this.dropQueued(mapped)) return false;
		if (sending) {
			// the record is wanted again. Its create goes back after the writes sent before
			// it, so that a refused create goes again before the deletes queued after it.
			const at = this.queue.findIndex(
				(entry) => !sending.before.includes(entry),
			);
			this.queue.splice(at === -1 ? this.queue.length : at, 0, sending.entry);
		}
		replaced.forEach((write) => this.putBack(write));
		this.onAfterOperation();
		return true;
	}

	/**
	 * The writes a delete of records takes out of the queue that undoing it brings back, see
	 * QueuedFunction.replaced
	 * @param ids The records' ids as mapId gives them
	 * @returns Their queued updates and the creates workQueue is sending, and what a queued
	 *          delete of one of them that the new one replaces took out before
	 */
	private replacedBy(ids: string[]): ReplacedWrite[] {
		return this.queue.flatMap((entry, index): ReplacedWrite[] => {
			if (entry.id === null || !ids.includes(entry.id)) return [];
			if (entry.type === "delete") return entry.replaced ?? [];
			// a create that is not being sent is dropped: the backend cannot have its record
			if (entry.type === "create" && !this.sending.has(entry.id)) return [];
			return [{ entry, before: this.queue.slice(0, index) }];
		});
	}

	/**
	 * Takes the writes of a record out of the deletes that replaced them
	 * @param mapped The record's id as mapId gives it
	 * @returns The writes, for cancelQueuedOperation to put back
	 */
	private takeReplaced(mapped: string): ReplacedWrite[] {
		const taken: ReplacedWrite[] = [];
		this.queue.forEach((entry) => {
			if (!entry.replaced || !entry.deleteIds?.includes(mapped)) return;
			taken.push(
				...entry.replaced.filter((write) => write.entry.id === mapped),
			);
			entry.replaced = entry.replaced.filter(
				(write) => write.entry.id !== mapped,
			);
		});
		return taken;
	}

	/**
	 * Puts a write a delete replaced back in its place in the queue: after the entries
	 * queued before it, before those queued after it
	 * @param write The write, with the entries queued before it
	 * @remarks A write that is back in the queue already stays where it is: the create of a
	 *          record workQueue is sending, see cancelQueuedOperation.
	 */
	private putBack({ entry, before }: ReplacedWrite): void {
		if (this.queue.includes(entry)) return;
		const at = this.queue.findIndex((queued) => !before.includes(queued));
		this.queue.splice(at === -1 ? this.queue.length : at, 0, entry);
	}

	/**
	 * Drops what the queue holds for a record: its create or update, and its id from the
	 * deletes that cover it
	 * @param mapped The record's id as mapId gives it
	 * @returns Was anything dropped?
	 * @remarks Tells no one: the caller notifies the queue listeners, or workQueue does
	 *          when it is done.
	 */
	private dropQueued(mapped: string): boolean {
		let cancelled = false;
		this.queue = this.queue.flatMap((entry) => {
			const matchesEntry = entry.id === mapped;
			const matchesDelete = entry.deleteIds?.includes(mapped) ?? false;
			if (!matchesEntry && !matchesDelete) return [entry];
			cancelled = true;
			if (entry.deleteIds) {
				const remaining = entry.deleteIds.filter(
					(deleteId) => deleteId !== mapped,
				);
				// nothing left to delete, or a single id entry that cannot be narrowed
				if (remaining.length === 0 || !entry.rebuildDelete) return [];
				return [
					{
						...entry,
						// an advanced delete keeps naming no single record, see QueuedFunction.id
						id: entry.id === null ? null : remaining.join(","),
						deleteIds: remaining,
						// the cancelled record is no longer pending removal, so it stops
						// being remembered as one (index remembers it under the id the
						// caller holds, the queue under the mapped one)
						deletedRecords: entry.deletedRecords?.filter((record) =>
							remaining.includes(
								this.mapId((record as Record<"id", string>).id),
							),
						),
						func: entry.rebuildDelete(remaining),
					},
				];
			}
			return [];
		});
		return cancelled;
	}

	/**
	 * Subscribes to every change of the queue, including it being emptied by workQueue
	 * @param listener Called with the new queue
	 * @returns Unsubscribe
	 * @remarks Separate from setQueueChangeHandler, which is a single slot owned by
	 *          useLazyCrudConnector. Anything rendering from the queue needs this: the
	 *          queue is not React state, so without it a component keeps showing the
	 *          pending state of writes that have since been sent.
	 */
	/**
	 * The records index hid because their delete is queued
	 * @returns The records as index listed them before their removal, in no particular
	 *          order: as the backend handed them out, with the fields of the update the
	 *          delete replaced laid over them, which undoing the delete brings back (see
	 *          cancelQueuedOperation)
	 * @remarks For a control which lists these as pending removals — see
	 *          `CrudFileUpload`. A record is remembered from the index call which hid it
	 *          and forgotten when the entry leaves the queue, so working the queue or
	 *          cancelling the delete drops it without anything else having to.
	 */
	public getQueuedDeleteRecords(): Record<string, unknown>[] {
		return this.queue.flatMap((entry) =>
			(entry.deletedRecords ?? []).map((record) => {
				// index hands out the ids a caller holds, the queue stores them mapped
				const id = this.mapId((record as Record<"id", string>).id);
				const update = entry.replaced?.find((write) => write.entry.id === id)
					?.entry.result?.[0];
				// laid over the record as index lays a queued update over its row
				return update ? { ...record, ...update, id: record.id } : record;
			}),
		);
	}

	public addQueueChangeListener(listener: QueueChangeHandler): () => void {
		this.queueListeners.add(listener);
		return () => {
			this.queueListeners.delete(listener);
		};
	}

	private onAfterOperation() {
		if (this.onQueueChange) this.onQueueChange(this.queue);
		this.queueListeners.forEach((listener) => listener(this.queue));
	}

	/**
	 * Lets the control that lists the records make the error workQueue rejects with when
	 * the backend refused writes
	 * @param factory Makes the error of the refused writes, see QueueErrorFactory
	 * @returns Removes this factory again; a factory set after it stays
	 * @remarks One factory at a time: a later one replaces it. CrudMultiSelect,
	 *          CrudMultiSelectWithGroups, CrudFileUpload and CrudMultiImage set one while
	 *          they are mounted, which names each refused write in a PartialApplyError: by
	 *          its entry's label, or by its file's or image's name.
	 */
	public setQueueErrorFactory(factory: QueueErrorFactory): () => void {
		this.queueErrorFactory = factory;
		return () => {
			if (this.queueErrorFactory === factory) this.queueErrorFactory = null;
		};
	}

	/**
	 * Sends the queued writes to the real connector, in the order they were queued
	 * @returns Resolves once every write went through. Rejects if the backend refused a
	 *          create or update: with what the factory of setQueueErrorFactory makes of
	 *          the refused writes, otherwise with the refusal itself, or for several with
	 *          an AggregateError of them whose message joins theirs with "; ".
	 * @remarks
	 * - A refused create or update stays queued and does not stop the others: the creates
	 *   and updates queued after it are sent. The deletes queued after it are not: a
	 *   delete may be the second half of a replacement (a file uploaded again under its
	 *   name), which must not go while its replacement is not stored. They stay queued and
	 *   go once the writes before them went through.
	 * - A refused delete is dropped, as the record may be gone already.
	 * - What was sent leaves the queue, so a retry does not write it again. A write queued
	 *   while this runs stays queued, and so does an update merged into a create or update
	 *   while this sends it: the next workQueue writes it, as an update of the record under
	 *   its real id once the create went through.
	 * - A write removed or undone while this runs is not sent, unless it was sent already.
	 *   A record removed while this sends its create may be on the backend by then, so its
	 *   delete stays queued, as for any record the backend has, and the next workQueue
	 *   sends it under the record's real id. If the backend refused the create, there is
	 *   no record to delete and nothing to report: the delete leaves the queue.
	 * - The queue listeners hear of the queue once, when this is done, also when it rejects.
	 */
	public workQueue = async (): Promise<void> => {
		const sent = new Set<QueuedFunction>();
		const refused: QueuedWriteFailure[] = [];
		const toSend = [...this.queue];
		try {
			for (const [index, entry] of toSend.entries()) {
				// removed or undone while the writes before it were sent
				if (!this.queue.includes(entry)) continue;
				// a delete waits for the writes queued before it, see above
				if (entry.type === "delete" && refused.length > 0) continue;
				// update replaces it when it merges into the entry while this is sent
				const func = entry.func;
				// the record of a create being sent may be on the backend, see sending
				const fakeId = entry.type === "create" ? (entry.id as string) : null;
				if (fakeId !== null)
					this.sending.set(fakeId, { entry, before: toSend.slice(0, index) });
				try {
					const res: unknown = await func();
					if (entry.type === "create") {
						const realId = (
							res as [Record<"id", string>, Record<never, unknown>]
						)[0].id;
						this.fakeIdMapping[entry.id as string] = realId;
						this.fakeIdMappingRev[realId] = entry.id as string;
						this.renameQueuedDeletes(entry.id as string, realId);
						// what the update merged in is still to be written, to the record the
						// create made
						if (entry.func !== func) {
							entry.type = "update";
							entry.id = realId;
						}
					}
				} catch (e) {
					if (entry.type !== "delete") {
						// the record was removed while its create was sent, and the backend
						// does not have it, which is what the removal asked for
						if (fakeId !== null && !this.queue.includes(entry)) {
							this.dropQueued(fakeId);
							continue;
						}
						refused.push({
							id: this.unmapId(entry.id as string),
							operation: entry.type,
							error: e as Error,
						});
						continue;
					}
					// a refused delete is dropped: the record may be gone already
				} finally {
					if (fakeId !== null) this.sending.delete(fakeId);
				}
				// an update made while this was sent is not written yet, so its entry stays
				if (entry.func !== func) continue;
				sent.add(entry);
			}
		} finally {
			// What has been sent leaves the queue even when something after it threw, so
			// that a caller which fixes the problem and submits again does not write the
			// same records a second time. A refused write stays queued, and so does
			// anything queued while this was running.
			this.queue = this.queue.filter((entry) => !sent.has(entry));
			// A write removed while it was sent is on the backend: undoing the removal has
			// nothing to bring back.
			this.queue.forEach((entry) => {
				if (entry.replaced)
					entry.replaced = entry.replaced.filter(
						(write) => !sent.has(write.entry),
					);
			});
			this.onAfterOperation();
		}
		if (refused.length === 0) return;
		const errors = refused.map((failure) => failure.error);
		throw (
			this.queueErrorFactory?.(refused) ??
			(errors.length === 1
				? errors[0]
				: new AggregateError(
						errors,
						errors
							.map((error) =>
								error instanceof Error ? error.message : String(error),
							)
							.join("; "),
					))
		);
	};

	/**
	 * Maps a potentially fake ID to a real ID
	 * @param id The ID
	 * @remarks Only works after workQueue has been called
	 */
	public mapId(id: string): string {
		return this.fakeIdMapping[id] ?? id;
	}

	/**
	 * Maps a potentially real ID to a fake ID
	 * @param id The ID
	 */
	public unmapId(id: string): string {
		return this.fakeIdMappingRev[id] ?? id;
	}

	/**
	 * May the backend have the record?
	 * @param id The record's id as mapId gives it
	 * @returns false for a fake id that maps to no real id: the record's create is queued,
	 *          or was dropped before it was sent. True for one whose create workQueue is
	 *          sending, which may have gone through already.
	 */
	private mayBeOnBackend(id: string): boolean {
		return !id.startsWith(this.FAKE_ID_PREFIX) || this.sending.has(id);
	}

	/**
	 * Names a record by its real id in the deletes queued for it while workQueue sent its
	 * create
	 * @param fakeId The id the create handed out
	 * @param realId The id the backend gave the record
	 * @remarks The queue stores ids as mapId gives them, see QueuedFunction.id. The
	 *          requests themselves map their ids when they are sent.
	 */
	private renameQueuedDeletes(fakeId: string, realId: string): void {
		this.queue.forEach((entry) => {
			if (!entry.deleteIds?.includes(fakeId)) return;
			entry.deleteIds = entry.deleteIds.map((id) =>
				id === fakeId ? realId : id,
			);
			// an advanced delete keeps naming no single record, see QueuedFunction.id
			if (entry.id !== null) entry.id = entry.deleteIds.join(",");
		});
	}

	/**
	 * Is the work queue empty?
	 */
	public isQueueEmpty(): boolean {
		return this.queue.length === 0;
	}

	/**
	 * Set a new queue change handler
	 * @param newHandler The new handler
	 */
	public setQueueChangeHandler(newHandler: null | QueueChangeHandler): void {
		this.onQueueChange = newHandler ?? undefined;
	}
}

export default LazyConnector;
