import { QueryKey } from "@tanstack/react-query";
import { ModelUnknown, PageVisibility } from "./Model";
declare class RequestBatching {
    /**
     * Time in milliseconds in which no new request shall be added to the batch for the batch to be processed (debounce timer)
     */
    static BATCH_DURATION: number;
    /**
     * Max delay in milliseconds of requests added to the batch. This timer forces the batch to be processed even if BATCH_DURATION would make it wait
     * => limits max delay/latency
     */
    static MAX_BATCH_TIME: number;
    /**
     * Max amount of requests in a single batch
     */
    static MAX_BATCH_REQUESTS: number;
    private static batchPromises;
    private static batchNonce;
    private static batchGets;
    private static batchLastAdded;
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
    static get(id: string, model: ModelUnknown, visibility?: keyof PageVisibility, queryKey?: QueryKey): Promise<Record<string, unknown>>;
    /**
     * Deserializes the record of each get of a batch and puts the records into the queries
     * that load them, in one notification
     * @param gets The gets of the batch
     * @param records The records the batch's index request returned, as the connector returns them
     * @param model The model
     * @returns What each get gets: its record, deserialized with its visibility, or why it has none
     */
    private static settle;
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
    private static fill;
}
export default RequestBatching;
