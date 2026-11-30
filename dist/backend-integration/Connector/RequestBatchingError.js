/**
 * The error a batched load of a record (Model.getCached / getRaw with `batch`, or a model
 * with `enableRequestBatching`) fails with when the batch did not return the record: the
 * backend has no record with that id, or none the user may see
 * @remarks Its message is for developers. isRecordNotFoundError tells it apart, together
 *          with the 404 of a load without batching. Its name is
 *          CcErrorNames.RequestBatchingError.
 * @see isRecordNotFoundError
 */
class RequestBatchingError extends Error {
    /**
     * A error raised by the request batching subsystem
     * @param msg The message (human-readable)
     */
    constructor(msg) {
        super(msg);
        this.name = "RequestBatchingError";
    }
}
export default RequestBatchingError;
