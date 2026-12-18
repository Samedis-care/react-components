import { notifyManager } from "@tanstack/react-query";
import sleep from "../../utils/sleep";
import RequestBatchingError from "../Connector/RequestBatchingError";
import ModelDataStore from "../Store";
class RequestBatching {
    /**
     * Time in milliseconds in which no new request shall be added to the batch for the batch to be processed (debounce timer)
     */
    static BATCH_DURATION = 10;
    /**
     * Max delay in milliseconds of requests added to the batch. This timer forces the batch to be processed even if BATCH_DURATION would make it wait
     * => limits max delay/latency
     */
    static MAX_BATCH_TIME = 50;
    /**
     * Max amount of requests in a single batch
     */
    static MAX_BATCH_REQUESTS = 100;
    static batchPromises = {};
    static batchNonce = {};
    static batchGets = {};
    static batchLastAdded = {};
    /**
     * Loads a record through a batched index request
     * @param id The record id
     * @param model The model
     * @param visibility The visibility to deserialize the record with: "edit" where the batch
     *                   stands in for a show (the model's enableRequestBatching), "overview"
     *                   where the caller asked for a batch
     * @param queryKey The key of the react-query query that loads the record with this get
     *                 (Model.getReactQueryKeyGet), if any
     * @returns The deserialized record
     * @throws RequestBatchingError if the batch did not return the record: the backend has no
     *         record with that id, or none the user may see (see isRecordNotFoundError)
     * @throws What the batch's index request rejected with, for each get of the batch
     * @remarks Gets of both visibilities share one request: the batch holds the records as the
     *          connector returns them, and each get deserializes its own.
     * @remarks Once the batch has its records, they go into the queries of its gets (queryKey)
     *          that are fetching, all in one react-query notification, and then the gets
     *          resolve. The components showing the records thus render them in one commit,
     *          however many records the batch holds, instead of one commit per record. A query
     *          that doesn't exist is not created, and one that isn't fetching keeps its data.
     */
    static async get(id, model, visibility = "overview", queryKey) {
        const batchKey = JSON.stringify(model.getReactQueryKey(null, true));
        const batchedGet = { id, visibility, queryKey };
        let promise;
        let position;
        if (batchKey in this.batchPromises &&
            this.batchGets[batchKey].length < this.MAX_BATCH_REQUESTS) {
            position = this.batchGets[batchKey].push(batchedGet) - 1;
            this.batchLastAdded[batchKey] = Date.now();
            promise = this.batchPromises[batchKey];
        }
        else {
            position = 0;
            // keep local references to the data we just created because the global vars might be overridden
            const batchGets = (this.batchGets[batchKey] = [batchedGet]);
            const batchStart = (this.batchLastAdded[batchKey] = Date.now());
            const batchNonce = (this.batchNonce[batchKey] =
                `${Date.now().toString()}-${Math.random()}`);
            this.batchPromises[batchKey] = promise = (async () => {
                await sleep(0); // 'return' here so batchPromises is saved
                // this is to prevent a rare bug under presumably high CPU load
                // the bug happens when MAX_BATCH_TIME expires and therefore the following while loop
                // immediately breaks, not yielding the execution flow by awaiting sleep.
                // this leads to the delete statements below being executed, before the promise for this async function call
                // can get saved.
                // thus batchPromises have a value, but everything else is empty, which leads to an undefined value in
                // the check whether the MAX_BATCH_REQUESTS have been reached (batchKey is in batchPromises, but batchGets
                // is undefined)
                // wait for the batch to ready
                while (batchGets.length < this.MAX_BATCH_REQUESTS) {
                    const now = Date.now();
                    const maxBatchTimeWait = batchStart + this.MAX_BATCH_TIME - now;
                    const nextRequestTimeWait = this.batchLastAdded[batchKey] + this.BATCH_DURATION - now;
                    const minWait = Math.min(maxBatchTimeWait, nextRequestTimeWait);
                    if (minWait <= 0)
                        break; // something timed out, we're ready
                    await sleep(minWait);
                }
                // if our nonce still matches there is no new instance using our key, so we clean up after us
                if (this.batchNonce[batchKey] === batchNonce) {
                    delete this.batchPromises[batchKey];
                    delete this.batchNonce[batchKey];
                    delete this.batchGets[batchKey];
                    delete this.batchLastAdded[batchKey];
                }
                // execute batch
                const [records] = await model.fetchAllRaw({
                    fieldFilter: {
                        id: {
                            type: "inSet",
                            value1: batchGets.map((get) => get.id).join(","),
                            value2: "",
                        },
                    },
                });
                return this.settle(batchGets, records, model);
            })();
        }
        const result = (await promise)[position];
        if (result.status === "rejected")
            throw result.reason;
        return result.value;
    }
    /**
     * Deserializes the record of each get of a batch and puts the records into the queries
     * that load them, in one notification
     * @param gets The gets of the batch
     * @param records The records the batch's index request returned, as the connector returns them
     * @param model The model
     * @returns What each get gets: its record, deserialized with its visibility, or why it has none
     */
    static async settle(gets, records, model) {
        const results = await Promise.allSettled(gets.map(async (get) => {
            const record = records.find((record) => record.id === get.id);
            if (!record)
                throw new RequestBatchingError("[Components-Care] [RequestBatching] Requested record not returned by backend: " +
                    JSON.stringify(model.getReactQueryKey(get.id, true)));
            return model.applySerialization(record, "deserialize", get.visibility);
        }));
        // one notification for the whole batch: each query settling on its own notifies on its
        // own, which renders one commit per record, and with more than 50 records whose
        // components set state once loaded (a Form seeds its values) React 19 stops with
        // "Maximum update depth exceeded"
        notifyManager.batch(() => {
            gets.forEach((get, position) => {
                const result = results[position];
                if (result.status === "fulfilled" && get.queryKey)
                    this.fill(get.queryKey, result.value);
            });
        });
        return results;
    }
    /**
     * Puts a record into the query that loads it, if that query is fetching
     * @param queryKey The query's key
     * @param record The record, deserialized for the query
     * @remarks The get resolves right after, so the query's own fetch settles, with the same
     *          record, before react-query delivers the notification (in a later task): the
     *          components get the record once, with its fetch settled, and nothing per record
     *          is left to notify. A query that doesn't exist is not created (a get outside a
     *          query leaves no cache entry), and one that isn't fetching (its fetch was
     *          cancelled, or a get outside it asked) keeps its data.
     */
    static fill(queryKey, record) {
        const query = ModelDataStore.getQueryCache().find({
            queryKey,
            exact: true,
        });
        if (query?.state.fetchStatus !== "fetching")
            return;
        ModelDataStore.setQueryData(queryKey, [record, {}]);
    }
}
export default RequestBatching;
