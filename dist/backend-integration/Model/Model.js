import { getVisibility } from "./Visibility";
import { hashKey, notifyManager, useMutation, useQuery, } from "@tanstack/react-query";
import ModelDataStore from "../Store";
import { dotToObject, getValueByDot } from "../../utils/dotUtils";
import deepAssign from "../../utils/deepAssign";
import deepClone from "../../utils/deepClone";
import isPlainObject from "../../utils/isPlainObject";
import throwError from "../../utils/throwError";
import RequestBatching from "./RequestBatching";
import { blobsToDataUris } from "../Connector/bodyFiles";
import { captureError, CcErrorNames } from "../../framework/ErrorReporting";
import ccI18n from "../../i18n";
/**
 * Reports a failed load through captureError (see configureErrorReporting), unless its
 * request was aborted
 * @param err The value the load rejected with
 * @param source The method that failed, e.g. "Model.index"
 * @param modelId The id of the model that failed, reported as extra.model
 * @param signal The signal of the request that failed, if any
 * @remarks An error named BackendError or AbortError is expected here (ignoreNames): the
 *          caller shows the backend's refusal, and an abort was asked for. The default
 *          policy honors that and skips a NetworkError too; an app's shouldReport decides
 *          for itself.
 */
const reportUnexpectedError = (err, source, modelId, signal) => {
    // an aborted request was dropped on purpose, whatever it then failed with
    if (signal?.aborted)
        return;
    captureError(err, {
        source,
        ignoreNames: [CcErrorNames.BackendError, "AbortError"],
        extra: { model: modelId },
    });
};
/**
 * The message a validate function threw or rejected with: an Error's message or the string
 * itself
 * @param thrown What the validate function threw or rejected with
 * @returns The message, `null` for an empty one and for any other value
 */
const getThrownValidationMessage = (thrown) => (thrown instanceof Error
    ? thrown.message
    : typeof thrown === "string"
        ? thrown
        : null) || null;
/**
 * React-Query's useQuery for the given model and record ID
 * @param model The model ID to load
 * @param id The record ID (or null to get default values on create)
 * @param options Extra options to pass to useQuery (defaults are provided for retry, staleTime and gcTime (last two only if configured in model))
 */
export const useModelGet = (model, id, options) => {
    return useQuery({
        queryKey: model.getReactQueryKeyGet(id, options),
        queryFn: () => model.getRaw(id, options),
        // 3 retries if we get network error
        retry: (count, err) => err.name === "NetworkError" && count < 3,
        ...model.cacheOptions,
        ...options,
    });
};
/**
 * React-Query's useQuery for the given model and index params
 * @param model The model ID to load
 * @param params The params to pass to fetchAll/index
 * @param options The useQuery options
 * @returns ModelIndexResponse where userMeta and meta is taken from the last call
 * @see Model.fetchAll
 */
export const useModelFetchAll = (model, params, options) => {
    return useQuery({
        queryKey: model.getReactQueryKeyFetchAll(params),
        queryFn: () => model.fetchAll(params),
        // 3 retries if we get network error
        retry: (count, err) => err.name === "NetworkError" && count < 3,
        ...model.cacheOptions,
        ...options,
    });
};
/**
 * React-Query's useQuery for one page of the given model's index
 * @param model The model to load
 * @param params The params to pass to index, rows: 0 to only count the records (if the connector supports it)
 * @param options The useQuery options
 * @returns ModelIndexResponse of that page
 * @remarks Mutations don't invalidate it (as with useModelFetchAll), Model.invalidateIndexQueries does for every page of the model
 * @see Model.index
 * @see Model.getReactQueryKeyIndex
 * @see Model.invalidateIndexQueries
 */
export const useModelIndex = (model, params, options) => {
    return useQuery({
        queryKey: model.getReactQueryKeyIndex(params),
        queryFn: () => model.index(params),
        // 3 retries if we get network error
        retry: (count, err) => err.name === "NetworkError" && count < 3,
        ...model.cacheOptions,
        ...options,
    });
};
/**
 * React-Query's useQuery for a range of the given model's index (by offset)
 * @param model The model to load
 * @param params The params to pass to index2
 * @param options The useQuery options
 * @returns ModelIndexResponse of that range
 * @remarks Mutations don't invalidate it (as with useModelFetchAll), Model.invalidateIndex2Queries does for every range of the model
 * @see Model.index2
 * @see Model.getReactQueryKeyIndex2
 * @see Model.invalidateIndex2Queries
 */
export const useModelIndex2 = (model, params, options) => {
    return useQuery({
        queryKey: model.getReactQueryKeyIndex2(params),
        queryFn: () => model.index2(params),
        // 3 retries if we get network error
        retry: (count, err) => err.name === "NetworkError" && count < 3,
        ...model.cacheOptions,
        ...options,
    });
};
/**
 * React-Query's useMutation to update/create a new record on backend. Once saved, the
 * record the connector returned is what the model's cache holds for its id (what getCached
 * and useModelGet return), hooks.onCreateOrUpdate is called with it, and the "mutate" event
 * fires (addEventHandler).
 * @param model The model
 * @param visibility The page the values were edited on: they are serialized with its field
 *                   visibilities, so a field disabled there is not sent. Defaults to "edit"
 *                   for an update (values.id set) and "create" for a create. BackendDataGrid's
 *                   inline edits pass "overview".
 * @see model.createOrUpdateRecordRaw
 */
export const useModelMutation = (model, visibility) => {
    return useMutation({
        mutationKey: [model.modelId, "create-or-update"],
        mutationFn: (values) => model.createOrUpdateRecordRaw(values, visibility),
        onSuccess: (responseData, inputData) => {
            const inputId = inputData.id;
            const id = responseData[0].id;
            if (!id) {
                throw new Error("Can't update null ID");
            }
            if (model.hooks.onCreateOrUpdate) {
                model.hooks.onCreateOrUpdate(responseData);
            }
            const updateForId = (id) => {
                ModelDataStore.setQueryData(model.getReactQueryKey(id, false), responseData);
                if (model.requestBatchingEnabled) {
                    ModelDataStore.setQueryData(model.getReactQueryKey(id, true), responseData);
                    ModelDataStore.setQueryData(model.getReactQueryKeyGet(id), responseData);
                }
                else {
                    ModelDataStore.removeQueries({
                        queryKey: model.getReactQueryKey(id, true),
                    });
                }
            };
            updateForId(id);
            if (inputId) {
                if (inputId === "singleton") {
                    updateForId(inputId);
                }
            }
            model.triggerMutationEvent(!inputId, responseData);
        },
    });
};
/**
 * React-Query's useMutation to delete a single record on backend
 * @param model The model
 */
export const useModelDelete = (model) => {
    return useMutation({
        mutationKey: [model.modelId, "delete"],
        mutationFn: model.deleteRaw.bind(model),
        onSuccess: (data, id) => model.invalidateCacheForId(id),
    });
};
/**
 * React-Query's useMutation to delete multiple records by ID on backend
 * @param model The model
 */
export const useModelDeleteMultiple = (model) => {
    return useMutation({
        mutationKey: [model.modelId, "delete-multi"],
        mutationFn: model.deleteMultipleRaw.bind(model),
        onSuccess: (data, ids) => {
            ids.forEach((id) => model.invalidateCacheForId(id));
        },
    });
};
/**
 * React-Query's useMutation to delete records using advanced filters on backend
 * @param model The model
 * @see model.deleteAdvancedRaw
 */
export const useModelDeleteAdvanced = (model) => {
    return useMutation({
        mutationKey: [model.modelId, "delete-adv"],
        mutationFn: model.deleteAdvancedRaw.bind(model),
        onSuccess: (data, req) => {
            // this function is likely to flush more than actually deleted
            const [invert, ids] = req;
            if (!invert) {
                ids.forEach((id) => model.invalidateCacheForId(id));
            }
            else {
                // delete everything from this model, unless ID matches
                ModelDataStore.removeQueries({
                    predicate: (query) => {
                        // only record keys hold an id there, lists hold their params (maybe none)
                        const id = query.queryKey[1]?.id;
                        return (query.queryKey[0] === model.modelId &&
                            (id === undefined || !ids.includes(id)));
                    },
                });
            }
        },
    });
};
/**
 * A data model: its fields and the connector to load and save them
 * @typeParam FieldsT The field definitions, inferred by the constructor
 * @typeParam KeyT The field names, follow from FieldsT
 */
class Model {
    /**
     * A unique model identifier, used for caching
     */
    modelId;
    /**
     * The actual model definition
     */
    fields;
    /**
     * The backend connector providing a CRUD interface for the model
     */
    connector;
    /**
     * Optional additional cache keys
     */
    cacheKeys;
    /**
     * Optional additional cache keys for index/fetchAll action
     */
    cacheKeysIndex;
    /**
     * Caching options
     */
    cacheOptions;
    /**
     * Hooks
     */
    hooks;
    /**
     * @see ModelOptions.enableRequestBatching
     */
    requestBatchingEnabled;
    /**
     * The options passed in the constructor
     * @readonly
     */
    options;
    /**
     * Global toggle to trigger auto validation of UX when constructor is called
     */
    static autoValidateUX = false;
    /**
     * Throw errors when UX auto validation fails, only used when autoValidateUX is true
     */
    static autoValidateUXThrow = false;
    /**
     * Print developer warnings?
     */
    static printDevWarnings = process.env.NODE_ENV === "development";
    /**
     * The fields, by any field name
     */
    get fieldsByName() {
        return this.fields;
    }
    /**
     * This model, as connectors and the event handlers of every model take it
     */
    get asModelUnknown() {
        return this;
    }
    /**
     * Types deserialized data as records of this model: applySerialization and getDefaultValues
     * build them from the field definitions
     */
    asRecords(data) {
        return data;
    }
    /**
     * @see asRecords
     */
    asRecord(data) {
        return data;
    }
    /**
     * Creates a new model
     * @param name A unique name for the model (modelId)
     * @param model The actual model definition
     * @param connector A backend connector
     * @param cacheKeys The cache keys
     * @param options Model options
     */
    constructor(name, 
    // KeyT comes from the keys alone: the onChange callbacks are typed with it before FieldsT is known
    model, connector, cacheKeys, options) {
        this.modelId = name;
        this.fields = model;
        this.connector = connector;
        this.options = options;
        this.cacheKeys = cacheKeys;
        this.cacheOptions = options?.cacheOptions ?? {
            staleTime: 30000,
        };
        this.hooks = options?.hooks ?? {};
        this.requestBatchingEnabled = options?.enableRequestBatching ?? false;
        this.cacheKeysIndex = options?.cacheKeysIndex;
        if (Model.autoValidateUX)
            this.validateUX(Model.autoValidateUXThrow);
    }
    /**
     * Loads a list of data entries by the given search params
     * @param params The search params, the connector gets a copy of them
     * @remarks A failure is reported through captureError (see configureErrorReporting,
     *          source "Model.index"), unless the request was aborted (params.signal
     *          aborted). The default policy also skips an error that the network or the
     *          backend caused (NetworkError, BackendError) and an AbortError. The caller
     *          gets the rejection either way.
     */
    async index(params) {
        try {
            // a copy, so what the connector changes doesn't reach the caller's params (or the cache keys holding them)
            const [rawData, meta, userData] = await this.connector.index(deepClone(params), this.asModelUnknown);
            return [await this.deserializeIndexRecords(rawData), meta, userData];
        }
        catch (err) {
            // an abort is not a failure: the caller dropped the request (params.signal)
            reportUnexpectedError(err, "Model.index", this.modelId, params?.signal);
            throw err;
        }
    }
    /**
     * Loads a list of data entries by the given search params. Works with offsets rather than pages
     * @param params The search params, the connector gets a copy of them
     * @remarks A failure is reported as index reports it, with the source "Model.index2",
     *          unless the request was aborted (params.signal aborted). The caller gets the
     *          rejection either way.
     * @see index
     */
    async index2(params) {
        try {
            const [rawData, meta, userData] = await this.connector.index2(deepClone(params), this.asModelUnknown);
            return [await this.deserializeIndexRecords(rawData), meta, userData];
        }
        catch (err) {
            // an abort is not a failure: the caller dropped the request (params.signal)
            reportUnexpectedError(err, "Model.index2", this.modelId, params?.signal);
            throw err;
        }
    }
    /**
     * Deserializes index records with the overview visibility and caches them for batched requests
     * @param rawData The records as the connector returns them
     * @returns The deserialized records
     */
    async deserializeIndexRecords(rawData) {
        return this.cacheIndexRecords(await Promise.all(rawData.map((data) => this.applySerialization(data, "deserialize", "overview"))));
    }
    /**
     * Cache index records for batched requests
     * @param records The records to cache (from index response)
     * @returns records Same as input
     * @remarks The records reach the queries that show them in one react-query notification,
     *          so those components render them in one commit, not one commit per record
     * @private
     */
    cacheIndexRecords(records) {
        // cache records for batching
        notifyManager.batch(() => {
            records.forEach((record) => {
                ModelDataStore.setQueryData(this.getReactQueryKey(record.id, true), [record, {}]);
            });
        });
        return this.asRecords(records);
    }
    /**
     * Fetches all records using index calls
     * @param params The params to pass to index
     * @returns ModelIndexResponse where userMeta and meta is taken from the last call
     * @remarks The records of fetchAllRaw, deserialized and cached as index does it. A
     *          failure is reported as index reports it, with the source "Model.fetchAll".
     *          The caller gets the rejection either way.
     * @see index
     */
    async fetchAll(params) {
        try {
            const [rawData, meta, userMeta] = await this.fetchAllRaw(params);
            return [await this.deserializeIndexRecords(rawData), meta, userMeta];
        }
        catch (err) {
            reportUnexpectedError(err, "Model.fetchAll", this.modelId, params?.signal);
            throw err;
        }
    }
    /**
     * Fetches all records using index calls, as the connector returns them
     * @param params The params to pass to the connector's index, which gets a copy of them
     * @returns The records, neither deserialized nor cached, and the meta and user meta of the last call
     * @remarks RequestBatching loads its batches with it, so each record of a batch can be
     *          deserialized for the get that asked for it. Errors are not reported here,
     *          fetchAll and getRaw report them.
     * @see fetchAll
     */
    async fetchAllRaw(params) {
        let page = 1;
        let perPage = 1000;
        let perPageDefault = true;
        let meta;
        let userMeta;
        const records = [];
        while (true) {
            // a copy, so what the connector changes doesn't reach the caller's params (or the cache keys holding them)
            const [tRecords, tMeta, tUserMeta] = await this.connector.index(deepClone({
                ...params,
                rows: perPage,
                page,
            }), this.asModelUnknown);
            // save data
            records.push(...tRecords);
            meta = tMeta;
            userMeta = tUserMeta;
            // calibrate defaults
            if (perPageDefault) {
                perPageDefault = false;
                perPage = tRecords.length;
            }
            page++;
            // finish condition
            const totalRows = meta.filteredRows ?? meta.totalRows;
            if (records.length >= totalRows || tRecords.length === 0)
                break;
        }
        return [records, meta, userMeta];
    }
    /**
     * Fetches all records using index calls and caches the result
     * @param params The params to pass to index
     * @returns ModelIndexResponse where userMeta and meta is taken from the last call
     * @see fetchAll
     */
    async fetchAllCached(params) {
        return ModelDataStore.fetchQuery({
            queryKey: this.getReactQueryKeyFetchAll(params),
            queryFn: () => this.fetchAll(params),
            ...this.cacheOptions,
        });
    }
    /**
     * Gets the react-query cache key for this model
     * @param id The record id
     * @param batch Is request batched (uses index action)?
     */
    getReactQueryKey(id, batch) {
        return [
            this.modelId,
            { id: id },
            batch ? (this.cacheKeysIndex ?? []) : null,
            this.cacheKeys,
        ];
    }
    /**
     * Gets the react-query cache key of a record as getCached and useModelGet load it
     * @param id The record id
     * @param options The options of the get
     * @returns getReactQueryKey(id, batch). A batch that comes from enableRequestBatching alone
     *          (options.batch not set) holds the record deserialized for edit, not for overview,
     *          so its key is getReactQueryKey(id, true) followed by "edit".
     */
    getReactQueryKeyGet(id, options) {
        const key = this.getReactQueryKey(id, options?.batch ?? this.requestBatchingEnabled);
        return this.isGetBatchedForEdit(options) ? [...key, "edit"] : key;
    }
    /**
     * Does a get with these options load a batched record that stands in for a show?
     * @param options The options of the get
     * @returns true if the model's enableRequestBatching batches it, not options.batch
     */
    isGetBatchedForEdit(options) {
        return options?.batch === undefined && this.requestBatchingEnabled;
    }
    /**
     * Gets the react-query cache key for this model (for fetch all)
     * @param params The fetch all params
     */
    getReactQueryKeyFetchAll(params) {
        return [this.modelId, params, this.cacheKeys, this.cacheKeysIndex];
    }
    /**
     * Gets the react-query cache key for this model (for one index page)
     * @param params The index params
     * @see useModelIndex
     */
    getReactQueryKeyIndex(params) {
        // the marker keeps a page apart from a fetch all with the same filters
        return [this.modelId, "index", params, this.cacheKeys, this.cacheKeysIndex];
    }
    /**
     * Gets the react-query cache key for this model (for an index2 range)
     * @param params The index2 params
     * @see useModelIndex2
     */
    getReactQueryKeyIndex2(params) {
        return [
            this.modelId,
            "index2",
            params,
            this.cacheKeys,
            this.cacheKeysIndex,
        ];
    }
    /**
     * Invalidates the cached data for record ID
     * @param id The record ID
     */
    invalidateCacheForId(id) {
        // prefix match: wipe all queries for this model + id regardless of cacheKeys/cacheKeysIndex
        void ModelDataStore.invalidateQueries({
            queryKey: [this.modelId, { id: id }],
            exact: false,
        });
    }
    /**
     * Invalidates all of this model's queries (records, batched or not, fetch all, index pages and
     * index2 ranges): any params and cacheKeysIndex, this model's cacheKeys
     * @see invalidateCacheForId
     */
    invalidateQueries() {
        return this.invalidateQueriesUnder([this.modelId]);
    }
    /**
     * Invalidates every page of this model's index (useModelIndex): any params and cacheKeysIndex,
     * this model's cacheKeys
     * @see getReactQueryKeyIndex
     */
    invalidateIndexQueries() {
        return this.invalidateQueriesUnder([this.modelId, "index"]);
    }
    /**
     * Invalidates every range of this model's index2 (useModelIndex2): any params and
     * cacheKeysIndex, this model's cacheKeys
     * @see getReactQueryKeyIndex2
     */
    invalidateIndex2Queries() {
        return this.invalidateQueriesUnder([this.modelId, "index2"]);
    }
    /**
     * Invalidates this model's queries under the key prefix which have this model's cacheKeys
     * @param prefix The query key prefix, starting with the modelId
     */
    invalidateQueriesUnder(prefix) {
        const cacheKeys = hashKey([this.cacheKeys]);
        return ModelDataStore.invalidateQueries({
            queryKey: prefix,
            // the params or the record id come before the cacheKeys, so the prefix can't hold them
            predicate: ({ queryKey }) => hashKey([Model.getCacheKeysOf(queryKey)]) === cacheKeys,
        });
    }
    /**
     * Gets the cacheKeys out of a query key of a model
     * @param queryKey The query key, as getReactQueryKey* build them
     */
    static getCacheKeysOf(queryKey) {
        const marker = queryKey[1];
        // a fetch all key has its params (no id) where the others have their marker or record id
        const fetchAll = !(marker === "index" ||
            marker === "index2" ||
            (isPlainObject(marker) && "id" in marker));
        return queryKey[fetchAll ? 2 : 3];
    }
    /**
     * Provides a react-query useQuery hook for the given data id
     * @param id The data record id
     * @deprecated Use useModelGet(model, id) instead
     */
    get(id) {
        // eslint-disable-next-line react-hooks/rules-of-hooks
        return useModelGet(this, id);
    }
    /**
     * Provides cached access for the given data id
     * @param id The data record id or null to obtain the default values
     * @param options Request options
     */
    getCached(id, options) {
        return ModelDataStore.fetchQuery({
            queryKey: this.getReactQueryKeyGet(id, options),
            queryFn: () => this.getRaw(id, options),
            ...this.cacheOptions,
        });
    }
    /**
     * Provides uncached access for the given data id
     * @param id The data record id or null to obtain the default values
     * @param options Request options
     * @remarks A failure is reported as index reports it, with the source "Model.getRaw",
     *          unless options.dontReportNotFoundInBatch skips a RequestBatchingError. The
     *          caller gets the rejection either way.
     * @remarks A batched get also puts its record into its query
     *          (getReactQueryKeyGet(id, options)) if that query is fetching, together with the
     *          other records of its batch (see RequestBatching.get)
     */
    async getRaw(id, options) {
        try {
            if (!id)
                return [this.asRecord(await this.getDefaultValues()), {}];
            const batch = options?.batch ?? this.requestBatchingEnabled;
            if (batch) {
                const rawData = await RequestBatching.get(id, this.asModelUnknown, this.isGetBatchedForEdit(options) ? "edit" : "overview", this.getReactQueryKeyGet(id, options));
                return [this.asRecord(rawData), {}];
            }
            else {
                const rawData = await this.connector.read(id, this.asModelUnknown);
                return this.deserializeResponse(rawData);
            }
        }
        catch (err) {
            if (!(options?.dontReportNotFoundInBatch &&
                err instanceof Error &&
                err.name === "RequestBatchingError")) {
                reportUnexpectedError(err, "Model.getRaw", this.modelId);
            }
            throw err;
        }
    }
    /**
     * Deserializes the given ModelGetResponse
     * @param rawData The data to deserialize
     * @private
     */
    async deserializeResponse(rawData) {
        const deserialized = await this.applySerialization(rawData[0], "deserialize", "edit");
        return [
            this.asRecord(deserialized),
            Object.fromEntries(await Promise.all(Object.entries(rawData[1]).map(async (keyValue) => {
                const fieldName = keyValue[0];
                const values = keyValue[1];
                const refModel = this.fieldsByName[fieldName]?.getRelationModel;
                if (!refModel) {
                    // eslint-disable-next-line no-console
                    console.warn("[Components-Care] [Model] Backend connector supplied related data, but no model is defined for this relationship (relationship name = " +
                        fieldName +
                        "). Data will be ignored.");
                }
                return [
                    fieldName,
                    refModel
                        ? await Promise.all(values.map((value) => refModel(deserialized.id, deserialized).applySerialization(value, "deserialize", "edit")))
                        : null,
                ];
            }))),
        ];
    }
    /**
     * Provides a react-query useMutation hook for creation or updates to an data entry
     * @deprecated Use useModelMutation(model) instead
     */
    createOrUpdate() {
        // eslint-disable-next-line react-hooks/rules-of-hooks
        return useModelMutation(this);
    }
    /**
     * Updates a single record on backend (doesn't update local cache)
     * @param values The new values (set id field to update)
     * @param visibility The page the values were edited on: they are serialized with its
     *                   field visibilities, so a field disabled there is not sent. Defaults to
     *                   "edit" for an update and "create" for a create.
     * @returns The record the connector returned, deserialized for edit
     */
    async createOrUpdateRecordRaw(values, visibility) {
        const update = !!("id" in values && values.id);
        const serializedValues = await this.applySerialization(values, "serialize", visibility ?? (update ? "edit" : "create"));
        if (update) {
            return this.deserializeResponse(await this.connector.update(serializedValues, this.asModelUnknown));
        }
        else {
            delete serializedValues.id;
            return this.deserializeResponse(await this.connector.create(serializedValues, this.asModelUnknown));
        }
    }
    /**
     * Provides a react hook to delete a given record id
     * @deprecated Use useModelDelete(model)
     */
    delete() {
        // eslint-disable-next-line react-hooks/rules-of-hooks
        return useModelDelete(this.asModelUnknown);
    }
    /**
     * Delete a single record in backend (does not affect local cache)
     * @param id The ID to delete
     */
    async deleteRaw(id) {
        return this.connector.delete(id, this.asModelUnknown);
    }
    /**
     * Provides a react hook to delete multiple records at once
     * @deprecated Use useModelDeleteMultiple(model)
     */
    deleteMultiple() {
        // eslint-disable-next-line react-hooks/rules-of-hooks
        return useModelDeleteMultiple(this.asModelUnknown);
    }
    /**
     * Deletes multiple record at once (does not affect local cache)
     * @param ids The IDs to delete
     */
    async deleteMultipleRaw(ids) {
        return this.connector.deleteMultiple(ids, this.asModelUnknown);
    }
    /**
     * Does the connector support delete all functionality?
     */
    doesSupportAdvancedDeletion() {
        return !!this.connector.deleteAdvanced;
    }
    /**
     * Provides a react hook to mass delete data
     * @deprecated Use useModelDeleteAdvanced(model)
     */
    deleteAdvanced() {
        // eslint-disable-next-line react-hooks/rules-of-hooks
        return useModelDeleteAdvanced(this.asModelUnknown);
    }
    /**
     * Raw request to mass-delete data (does not affect local cache)
     * @param req The deletion request
     */
    async deleteAdvancedRaw(req) {
        if (!this.connector.deleteAdvanced) {
            throw new Error("Connector doesn't support advanced deletion");
        }
        return this.connector.deleteAdvanced(req, this.asModelUnknown);
    }
    /**
     * Updates stored data (not relations)
     * @param id The id of the record to edit
     * @param batch Data from index response?
     * @param updater The function which updates the data
     */
    updateStoredData(id, batch, updater) {
        ModelDataStore.setQueryData(this.getReactQueryKey(id, batch), (data) => {
            if (!data)
                throw new Error("Data not set");
            const [record, ...other] = data;
            return [updater(record), ...other];
        });
    }
    /**
     * Returns a data grid compatible column definition
     */
    toDataGridColumnDefinition(includeHidden = false) {
        return (!includeHidden
            ? Object.entries(this.fields).filter((entry) => !entry[1].visibility.overview.disabled)
            : Object.entries(this.fields)).map((entry) => {
            const key = entry[0];
            const value = entry[1];
            let filterData = undefined;
            if (value.type.getFilterType() === "enum") {
                if (!value.type.getEnumValues)
                    throw new Error(`Field ${key} Model Type Filter Type is enum, but getEnumValues not set`);
                filterData = value.type
                    .getEnumValues()
                    .filter((value) => !(value.invisibleInGridFilter ?? value.invisible))
                    .map((value) => ({
                    getLabelText: value.getLabel,
                    value: value.value,
                    disabled: value.disabled,
                    isDivider: value.isDivider,
                }));
            }
            else if (value.type.getFilterType() === "boolean") {
                filterData = [true, false].map((boolVal) => ({
                    getLabelText: value.type.stringify.bind(value.type, boolVal),
                    value: boolVal ? "true" : "false",
                }));
            }
            else if (value.type.getFilterType() === "id" &&
                value.filterable &&
                // idFilter null opts into manual ID entry: leaving filterData undefined makes
                // the grid render a plain text input instead of the ID selector
                value.type.idFilter !== null) {
                if (value.getRelationModelValues)
                    throw new Error(`Unsupported grid column filter ID for field ${key} with relation model values`);
                if (!value.getRelationModel)
                    throw new Error(`Unsupported grid column filter ID for field ${key} without relation model`);
                if (!value.type.idFilter)
                    throw new Error(`Field ${key} with grid column filter of type ID has no idFilter props`);
                filterData = {
                    model: value.getRelationModel(null, {}),
                    ...value.type.idFilter,
                };
            }
            else if (value.type.getFilterType() === "custom" && value.filterable) {
                if (!value.type.customFilter)
                    throw new Error(`Field ${key} with grid column filter of type CUSTOM has no customFilter props`);
                filterData = {
                    ...value.type.customFilter,
                };
            }
            return {
                field: key,
                headerName: value.getHeaderName
                    ? value.getHeaderName()
                    : value.getLabel(),
                headerLabel: value.getColumnLabel ? value.getColumnLabel() : undefined,
                type: value.type.getFilterType(),
                filterData,
                // bound, as the type may implement it as a method that reads `this`
                serializeFilterValue: value.type.serializeFilterValue?.bind(value.type),
                hidden: value.visibility.overview.hidden,
                filterable: value.filterable,
                sortable: value.sortable,
                width: (typeof value.columnWidth === "function"
                    ? value.columnWidth()
                    : value.columnWidth) ??
                    (typeof value.type.dataGridColumnSizingHint === "function"
                        ? value.type.dataGridColumnSizingHint()
                        : value.type.dataGridColumnSizingHint),
            };
        });
    }
    /**
     * Validates the given values against the field defined validation rules
     * @param values The values to validate
     * @param view Optional view filter (only applies validations on fields present in given view)
     * @param fieldsToValidate List of fields to validate
     * @param type The validation type (normal = validate, hint = validateHint]
     * @remarks An error thrown while validating a field (by its type's or its own validate
     *          function, or by its visibility callback) is logged and reported through
     *          captureError (see configureErrorReporting, source "Model.validate", with the
     *          model and the field as extra), and the field is never valid then. A validate
     *          function that throws or rejects gives the field the thrown Error's message or
     *          the thrown string; for anything else (an empty message, another value), and for
     *          a throw outside the validate functions, the field gets
     *          `backend-integration.model.validation-failed` ("The {{attribute}} field could
     *          not be validated", with the field's label).
     */
    async validate(values, view, fieldsToValidate, type = "normal") {
        const errors = {};
        const validationFunction = type === "normal" ? "validate" : "validateHint";
        await Promise.all(Object.keys(this.fields).map(async (field) => {
            // skip validations for fields which aren't defined in the model or which are disabled in the current view or aren't currently mounted
            const value = getValueByDot(field, values);
            if (value === undefined)
                return;
            try {
                const fieldDef = this.fieldsByName[field];
                if (view &&
                    getVisibility(fieldDef.visibility[view], values, values).disabled)
                    return;
                if (fieldsToValidate && !fieldsToValidate.includes(field))
                    return;
                // first apply type validation
                let error;
                try {
                    const validate = fieldDef.type[validationFunction]?.bind(fieldDef.type);
                    error = validate
                        ? // a field's type takes the definition of that field
                            await validate(value, fieldDef)
                        : null;
                }
                catch (e) {
                    // eslint-disable-next-line
                    console.error("[Components-Care] [Model.validate] Error during validation:", e);
                    captureError(e, {
                        source: "Model.validate",
                        extra: { model: this.modelId, field },
                    });
                    error =
                        getThrownValidationMessage(e) ??
                            this.getValidationFailedMessage(field);
                }
                // then apply custom field validation if present
                const fieldValidation = fieldDef[validationFunction]?.bind(fieldDef);
                if (!error && fieldValidation) {
                    try {
                        error = await fieldValidation(value, values, fieldDef);
                    }
                    catch (e) {
                        // eslint-disable-next-line
                        console.error("[Components-Care] [Model.validate] Error during validation:", e);
                        captureError(e, {
                            source: "Model.validate",
                            extra: { model: this.modelId, field },
                        });
                        error =
                            getThrownValidationMessage(e) ??
                                this.getValidationFailedMessage(field);
                    }
                }
                if (error)
                    errors[field] = error;
            }
            catch (e) {
                // eslint-disable-next-line no-console
                console.error("[Components-Care] [Model.validate] Error during field validation:", field, value, e);
                captureError(e, {
                    source: "Model.validate",
                    extra: { model: this.modelId, field },
                });
                // not a validate function's message: the generic text
                errors[field] = this.getValidationFailedMessage(field);
            }
        }));
        return errors;
    }
    /**
     * The validation error of a field whose validation threw no message to show
     * @param field The field
     * @returns `backend-integration.model.validation-failed` with the field's label, or with
     *          its name when getLabel throws
     */
    getValidationFailedMessage(field) {
        let attribute = field;
        try {
            attribute = this.fieldsByName[field].getLabel();
        }
        catch {
            // the name stands in for a label that can't be read
        }
        return ccI18n.t("backend-integration.model.validation-failed", {
            attribute,
        });
    }
    /**
     * Gets an empty/default model data entry
     * @remarks Every field gets its default value except one whose create visibility is a
     *          disabled Visibility object. A visibility callback may enable its field once the
     *          user enters values, so its field gets a default value too, to be rendered and
     *          validated with when it is enabled.
     */
    async getDefaultValues() {
        const data = {};
        const promises = Object.entries(this.fields)
            .filter(([field]) => {
            const create = this.fieldsByName[field].visibility.create;
            return typeof create === "function" || !create.disabled;
        })
            .map(async (entry) => {
            const [field, def] = entry;
            let defaultValue;
            if (def.getDefaultValue) {
                defaultValue = await def.getDefaultValue();
            }
            // handle cases where getDefaultValue: () => params.optionalValue. We can't set undefined here or it will skip validation
            if (defaultValue === undefined) {
                defaultValue = def.type.getDefaultValue();
            }
            if (defaultValue === undefined) {
                // leads to broken validations
                throw new Error("defaultValue is undefined: " + this.modelId + ":" + field);
            }
            // the fields inside an object field are merged into the object assigned for it (see applySerialization),
            // so each record needs its own and not the one getDefaultValue may hand out every time
            deepAssign(data, dotToObject(field, isPlainObject(defaultValue)
                ? deepClone(defaultValue)
                : defaultValue));
        });
        await Promise.all(promises);
        return data;
    }
    /**
     * Serializes the given values into a JSON string
     * @param values The values to serialize
     * @param visibility The visibility of the field to check. Field will be dropped if visibility has disabled == true.
     * @remarks A file (Blob) is written as data URI, as JSON cannot carry it
     */
    async serialize(values, visibility) {
        const serializable = await this.applySerialization(values, "serialize", visibility);
        return JSON.stringify(await blobsToDataUris(serializable));
    }
    /**
     * Deserializes the given JSON data back into a data record
     * @param data The JSON string
     * @param visibility The view whose visibility applies. A field disabled for the data is dropped, unless it is
     *                   read-only or its visibility is a callback (an edit of the values may enable it).
     */
    async deserialize(data, visibility) {
        const parsed = JSON.parse(data);
        return await this.applySerialization(parsed, "deserialize", visibility);
    }
    /**
     * Applies the given serialization function to the data
     * @param values The data
     * @param func The function to apply
     * @param visibility The view whose visibility applies. A field disabled for the values is dropped; when
     *                   deserializing, one that is read-only or whose visibility is a callback (an edit of the
     *                   values may enable it) is kept. The id is always kept.
     * @returns A copy of the data
     */
    async applySerialization(values, func, visibility) {
        const copy = {};
        for (const key in this.fields) {
            if (!Object.prototype.hasOwnProperty.call(this.fields, key))
                continue;
            const field = this.fields[key];
            const value = getValueByDot(key, values);
            if (value === undefined && func === "serialize") {
                continue;
            }
            // don't include disabled fields (except ID, and when deserializing disabled+readonly fields
            // and fields whose visibility callback may enable them once the values are edited)
            const visCallback = field.visibility[visibility];
            const visValue = getVisibility(visCallback, values, values);
            if (visValue.disabled &&
                (func === "serialize" ||
                    !(visValue.readOnly || typeof visCallback === "function")) &&
                key !== "id") {
                continue;
            }
            if (Model.printDevWarnings &&
                value === undefined &&
                func === "deserialize") {
                // eslint-disable-next-line no-console
                console.log(`[Components-Care] [Model(id = ${this.modelId}).applySerialization(..., 'deserialize', '${visibility}')] Field ${key} cannot be found in values`, values);
            }
            const serializeFunc = field.type[func];
            let result;
            if (serializeFunc) {
                result = (await serializeFunc(value));
            }
            else {
                result = value;
            }
            // deepAssign merges the fields inside an object field (result.found_at) into the object it
            // assigned for it, so that object has to be the copy's own and not the one in values
            deepAssign(copy, dotToObject(key, isPlainObject(result) ? deepClone(result) : result));
        }
        return copy;
    }
    /**
     * Find UX issues (dev util)
     * @param throwErr If true throws an error, otherwise logs it to console as warning
     * @remarks To enable this automatically set `Model.autoValidateUX = true; Model.autoValidateUXThrow = false/true;`
     */
    validateUX(throwErr = false) {
        const report = (msg) => 
        // eslint-disable-next-line no-console
        throwErr ? throwError(msg) : console.warn(msg);
        // iterate over the whole definition
        Object.entries(this.fields).forEach((kv) => {
            const field = kv[0];
            const def = kv[1];
            // fields that are visibile in grid
            if (def.visibility.overview.grid) {
                // check if they have a label
                if (!def.getLabel().trim())
                    report(`[Components-Care] [Model.validateUX] ${this.modelId}.${field} is visible in Grid but doesn't have label`);
            }
        });
    }
    // EVENT HANDLERS
    /**
     * static event handler registry
     * @private
     */
    static eventHandlers = {
        mutate: {},
    };
    /**
     * Adds an event handler
     * @param evt The event to listen to
     * @param handler The handler
     * @param idFilter optional: id filter, undefined for any, null for newly created
     * @remarks Remove handler with removeEventHandler when done
     * @see removeEventHandler
     */
    addEventHandler(evt, handler, idFilter) {
        const handlerKey = JSON.stringify(this.getReactQueryKey(idFilter === undefined ? "any" : idFilter, false));
        // the registry holds the handlers of every model, each only gets this model's records
        const anyHandler = handler;
        if (!(handlerKey in Model.eventHandlers[evt])) {
            Model.eventHandlers[evt][handlerKey] = [anyHandler];
        }
        else {
            Model.eventHandlers[evt][handlerKey].push(anyHandler);
        }
    }
    /**
     * Removes an event handler
     * @param evt The event to unsubscribe from
     * @param handler The handler that was passed to addEventHandler (exact reference!)
     * @param idFilter optional: id filter, undefined for any, null for newly created. needs to be the same as in addEventHandler
     * @remarks Removes handler added by addEventHandler
     * @see addEventHandler
     */
    removeEventHandler(evt, handler, idFilter) {
        const handlerKey = JSON.stringify(this.getReactQueryKey(idFilter === undefined ? "any" : idFilter, false));
        if (!(handlerKey in Model.eventHandlers[evt])) {
            return;
        }
        const handlers = Model.eventHandlers[evt][handlerKey];
        Model.eventHandlers[evt][handlerKey] = handlers.filter((h) => h !== handler);
        if (Model.eventHandlers[evt][handlerKey].length === handlers.length) {
            throw new Error("Handler not unregistered as was not registered");
        }
        if (Model.eventHandlers[evt][handlerKey].length === 0)
            delete Model.eventHandlers[evt][handlerKey];
    }
    /**
     * Trigger the mutation event and call event listeners
     * @param isCreate Is the record just created
     * @param data The response data
     * @remarks used internally, usually not called by library using code
     */
    triggerMutationEvent(isCreate, data) {
        const handlers = Model.eventHandlers.mutate;
        const id = data[0].id;
        const keys = ["any", id];
        if (isCreate)
            keys.push(null);
        keys.forEach((key) => {
            const handlerKey = JSON.stringify(this.getReactQueryKey(key, false));
            if (handlerKey in handlers) {
                handlers[handlerKey].forEach((handler) => handler(data));
            }
        });
    }
}
export default Model;
