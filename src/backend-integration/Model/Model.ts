import Type from "./Type";
import Visibility, { getVisibility, VisibilityCallback } from "./Visibility";
import Connector, {
	ConnectorIndex2Params,
	ResponseMeta,
} from "../Connector/Connector";
import {
	hashKey,
	QueryKey,
	useMutation,
	UseMutationResult,
	useQuery,
	UseQueryOptions,
	UseQueryResult,
} from "@tanstack/react-query";
import {
	DataGridCustomFilterData,
	DataGridIdFilterData,
	IDataGridColumnDef,
	DataGridFilterParameters,
	IDataGridLoadDataParameters,
} from "../../standalone/DataGrid/DataGrid";
import ModelDataStore from "../Store";
import { dotToObject, getValueByDot } from "../../utils/dotUtils";
import deepAssign from "../../utils/deepAssign";
import deepClone from "../../utils/deepClone";
import isPlainObject from "../../utils/isPlainObject";
import throwError from "../../utils/throwError";
import RequestBatching from "./RequestBatching";
import { blobsToDataUris } from "../Connector/bodyFiles";
import { DistributiveOmit } from "../../utils/distributiveOmit";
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
const reportUnexpectedError = (
	err: unknown,
	source: string,
	modelId: string,
	signal?: AbortSignal,
) => {
	// an aborted request was dropped on purpose, whatever it then failed with
	if (signal?.aborted) return;
	captureError(err, {
		source,
		ignoreNames: [CcErrorNames.BackendError, "AbortError"],
		extra: { model: modelId },
	});
};

/**
 * Logs and reports through captureError (see configureErrorReporting) what an app's code
 * threw after a record was saved, which leaves the save a success
 * @param err What the app's code threw
 * @param source Where it was called from: "Model.hooks.onCreateOrUpdate" for the model's
 *               hook, "Model.triggerMutationEvent" for a "mutate" listener
 * @param culprit What threw, for the log, e.g. "A mutate listener"
 * @param modelId The id of the model, reported as extra.model
 * @param id The id of the saved record, reported as extra.id
 */
const reportAfterSaveError = (
	err: unknown,
	source: string,
	culprit: string,
	modelId: string,
	id: string,
) => {
	// eslint-disable-next-line no-console
	console.error(
		`[Components-Care] [${source}] ${culprit} threw after record ${id} of model ${modelId} was saved:`,
		err,
	);
	captureError(err, { source, extra: { model: modelId, id } });
};

/**
 * The message a validate function threw or rejected with: an Error's message or the string
 * itself
 * @param thrown What the validate function threw or rejected with
 * @returns The message, `null` for an empty one and for any other value
 */
const getThrownValidationMessage = (thrown: unknown): string | null =>
	(thrown instanceof Error
		? thrown.message
		: typeof thrown === "string"
			? thrown
			: null) || null;

export interface PageVisibility {
	overview: Visibility;
	edit: VisibilityCallback;
	create: VisibilityCallback;
}

export type ModelIdFilterData = DistributiveOmit<DataGridIdFilterData, "model">;
export type ModelCustomFilterData = DataGridCustomFilterData;

export interface ModelFieldDefinition<
	TypeT,
	KeyT extends ModelFieldName,
	VisibilityT extends PageVisibility,
	CustomT,
> {
	/**
	 * The Renderer of the field
	 */
	type: Type<TypeT>;
	/**
	 * The visibility settings of the field
	 */
	visibility: VisibilityT;
	/**
	 * The label to display to the user
	 */
	getLabel: () => string;
	/**
	 * Custom label shown in DataGrid settings (not column label, use getColumnLabel for that)
	 * @remarks Used for BackendDataGrid
	 * @default return value of getLabel
	 */
	getHeaderName?: () => string;
	/**
	 * Enable filtering? (for BackendDataGrid)
	 */
	filterable?: boolean;
	/**
	 * Enable sorting? (for BackendDataGrid)
	 */
	sortable?: boolean;
	/**
	 * Column width settings (for BackendDataGrid)
	 */
	columnWidth?:
		IDataGridColumnDef["width"] | (() => IDataGridColumnDef["width"]);
	/**
	 * Custom label for grid column header (not DataGrid settings, use getHeaderName for that)
	 * @remarks Used for BackendDataGrid
	 * @default return value of getLabel
	 */
	getColumnLabel?: () => string;
	/**
	 * The default value
	 */
	getDefaultValue?: () => Promise<TypeT> | TypeT;
	/**
	 * Callback to validate field
	 * @param value The value of this field
	 * @param values All field values
	 * @param field This field
	 * @remarks A `required` visibility doesn't validate (see Visibility.required): a field
	 *          that must not be saved empty refuses an empty value here, e.g. with
	 *          `validatePresence`. Throwing or rejecting makes the field invalid too (see
	 *          Model.validate for its message); return the message instead.
	 */
	validate?(
		value: TypeT,
		values: Record<string, unknown>,
		field: ModelFieldDefinition<TypeT, KeyT, VisibilityT, CustomT>,
	): Promise<string | null> | string | null;
	/**
	 * Callback to validate field to provide optional hints
	 * @see validate
	 */
	validateHint?(
		value: TypeT,
		values: Record<string, unknown>,
		field: ModelFieldDefinition<TypeT, KeyT, VisibilityT, CustomT>,
	): Promise<string | null> | string | null;
	/**
	 * User-defined data
	 */
	customData: CustomT;
	/**
	 * onChange event handler, fired before changes have been saved
	 * @param value The new value
	 * @param model The model definition
	 * @param setFieldValue Allows setting of other values
	 * @param getFieldValue Allow getting another field value
	 * @returns The updated value (can be modified by this handler)
	 */
	onChange?(
		value: TypeT,
		model: ModelUnknown,
		setFieldValue: ModelSetFieldValue<KeyT>,
		getFieldValue: ModelGetFieldValue<KeyT>,
	): TypeT;
	/**
	 * The referenced model for backend connected data types.
	 * @param id The current record ID
	 * @param values Subset of the current record (select relevant data with getRelationModelValues)
	 */
	getRelationModel?: (
		id: string | null,
		values: Record<string, unknown>,
	) => ModelUnknown;
	/**
	 * The fields of this model getRelationModel gets in its values
	 */
	getRelationModelValues?: KeyT[];
}

export type ModelFieldName = "id" | string;

/**
 * Sets another field's value, as onChange gets it
 * @remarks a method signature, so a model typed with other field names still fits
 */
export type ModelSetFieldValue<KeyT extends ModelFieldName> = {
	set(
		field: KeyT,
		value: unknown,
		shouldValidate?: boolean,
		triggerOnChange?: boolean,
	): void;
}["set"];
/**
 * Gets another field's value, as onChange gets it
 * @see ModelSetFieldValue
 */
export type ModelGetFieldValue<KeyT extends ModelFieldName> = {
	get(field: KeyT): unknown;
}["get"];

/**
 * A field definition of any model
 */
export type ModelFieldDefinitionUnknown = ModelFieldDefinition<
	// any: Type<T> is invariant in T (RenderParams), so no other value type takes every field
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	any,
	ModelFieldName,
	PageVisibility,
	unknown
>;
/**
 * The field definitions of a model, by field name
 */
export type ModelFields = Record<ModelFieldName, ModelFieldDefinitionUnknown>;

/**
 * Rejects keys a field definition doesn't know (typos), which inferring the field definitions
 * would accept
 */
export type ModelFieldsNoExtraKeys<FieldsT> = {
	[K in keyof FieldsT]: string extends keyof FieldsT[K]
		? unknown // not an object literal, its keys are not known
		: {
				[
					P in Exclude<keyof FieldsT[K], keyof ModelFieldDefinitionUnknown>
				]: never;
			};
};

/**
 * Requires a field's getDefaultValue to return what its type holds, which the field definitions'
 * inference doesn't check. undefined falls back to the type's default value.
 */
export type ModelFieldsDefaultsMatchType<FieldsT> = {
	[K in keyof FieldsT]: {
		getDefaultValue?: () =>
			| Promise<ModelFieldValue<FieldsT[K]> | undefined>
			| ModelFieldValue<FieldsT[K]>
			| undefined;
	};
};

/**
 * Any model
 */

export type ModelUnknown = Model;

/**
 * What the type helpers need of a model: its field definitions
 */
export interface ModelLike {
	readonly fields: ModelFields;
}

/**
 * The field names of a model
 */
export type ModelFieldNames<M extends ModelLike> = keyof M["fields"] & string;

type IsAny<T> = 0 extends 1 & T ? true : false;

/**
 * The value type of a field definition
 */
export type ModelFieldValue<FieldT> = FieldT extends {
	type: Type<infer T>;
}
	? IsAny<T> extends true
		? unknown
		: T
	: never;

/**
 * The values of a model by field name (dot notation), as setFieldValue and getFieldValue see them
 */
export type ModelFieldValues<M extends ModelLike> =
	string extends keyof M["fields"]
		? Record<string, unknown>
		: {
				[K in ModelFieldNames<M>]: ModelFieldValue<M["fields"][K]>;
			};

type DotHead<K extends string> = K extends `${infer H}.${string}` ? H : K;

/**
 * A parent field's value merged with its child fields' object
 * @remarks a parent that may be null (or undefined) stays so: deserializing assigns it over the
 * child fields when it comes after them in the model
 */
type MergeParent<P, C> = unknown extends C
	? P
	: (NonNullable<P> & C) | Extract<P, null | undefined>;

/**
 * Turns dot notation keys into nested objects, the way Model and Form build records
 */
type DotsToNested<T> = {
	[H in DotHead<keyof T & string>]: MergeParent<
		H extends keyof T ? T[H] : unknown,
		[Extract<keyof T, `${H}.${string}`>] extends [never]
			? unknown
			: DotsToNested<{
					[
						P in keyof T & string as P extends `${H}.${infer R}` ? R : never
					]: T[P];
				}>
	>;
};

type Flatten<T> = T extends Date | Blob | readonly unknown[]
	? T
	: T extends object
		? { [K in keyof T]: Flatten<T[K]> }
		: T;

type DeepPartial<T> = T extends Date | Blob | readonly unknown[]
	? T
	: T extends object
		? { [K in keyof T]?: DeepPartial<T[K]> }
		: T;

/**
 * A record of a model: the deserialized data and the form values, fields in dot notation nested
 * @remarks a parent field (`a`) and its child fields (`a.b`) are merged into one object
 */
export type ModelRecord<M extends ModelLike> = string extends keyof M["fields"]
	? Record<string, unknown>
	: Flatten<DotsToNested<ModelFieldValues<M>>>;

/**
 * Some fields of a record of a model, as saving takes them: fields left out are not sent, and
 * an id of null (or none) creates a new record
 */
export type ModelRecordPartial<M extends ModelLike> = Omit<
	DeepPartial<ModelRecord<M>>,
	"id"
> & { id?: string | null };

/**
 * The custom data of a model's fields, a union over all fields
 */
export type ModelCustomData<M extends ModelLike> =
	M["fields"][keyof M["fields"]]["customData"];

/**
 * Any model whose fields all carry custom data of type CustomT
 */
export type ModelWithCustomData<CustomT> = Model<
	Record<
		ModelFieldName,
		ModelFieldDefinition<
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			any,
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			any,
			PageVisibility,
			CustomT
		>
	>
>;

/**
 * The related records of a record, by field name (records of the related models)
 */
export type ModelGetResponseRelations<M extends ModelLike> = Partial<
	Record<ModelFieldNames<M>, Record<ModelFieldName, unknown>[]>
>;

/**
 * Response for GET single data entry
 * @remarks Connectors return it for ModelUnknown: their data is not deserialized yet
 */
export type ModelGetResponse<M extends ModelLike> = [
	ModelRecord<M>, // the main data entry
	ModelGetResponseRelations<M>, // data in relations
	unknown?, // optional user-defined data
];

/**
 * Response for an index request
 * @remarks The records only hold the fields visible in the overview
 */
export type ModelIndexResponse<M extends ModelLike> = [
	records: ModelRecord<M>[],
	meta: ResponseMeta,
	userMeta?: unknown,
];

export type ModelFetchAllParams = Partial<
	Omit<IDataGridLoadDataParameters, "rows" | "page">
>;

/**
 * Deletion request. If invert is false only delete ids array. If invert is true delete everything except the given ids
 * @param invert Invert the selection
 * @param ids The selection
 */
export type AdvancedDeleteRequest = [
	invert: boolean,
	ids: string[],
	filter?: DataGridFilterParameters,
];

export interface CacheOptions {
	/**
	 * Time to consider data valid in milliseconds
	 * @default 30s
	 */
	staleTime?: number;
	/**
	 * Time to keep data cached after it's no longer in use in milliseconds
	 * (react-query's gcTime), 0 to drop it at once
	 * @default 5m
	 */
	gcTime?: number;
}

export interface ModelGetOptions {
	/**
	 * Use batched requests
	 * @remarks true loads the record through an index request and deserializes it with the
	 *          overview visibility, e.g. for a list of records shown together. Not set, the
	 *          model's enableRequestBatching decides, and a batch then stands in for a show: the
	 *          record is deserialized with the edit visibility.
	 * @see ModelOptions.enableRequestBatching
	 */
	batch?: boolean;
	/**
	 * Dont report RequestBatchingError errors
	 */
	dontReportNotFoundInBatch?: boolean;
}

/**
 * React-Query's useQuery for the given model and record ID
 * @param model The model ID to load
 * @param id The record ID (or null to get default values on create)
 * @param options Extra options to pass to useQuery (defaults are provided for retry, staleTime and gcTime (last two only if configured in model))
 */
export const useModelGet = <M extends ModelUnknown>(
	model: M,
	id: string | null,
	options?: Omit<
		UseQueryOptions<ModelGetResponse<M>, Error, ModelGetResponse<M>>,
		"queryKey" | "queryFn"
	> &
		ModelGetOptions,
): UseQueryResult<ModelGetResponse<M>, Error> => {
	return useQuery({
		queryKey: model.getReactQueryKeyGet(id, options),
		queryFn: () => model.getRaw(id, options),
		// 3 retries if we get network error
		retry: (count, err: Error) => err.name === "NetworkError" && count < 3,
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
export const useModelFetchAll = <M extends ModelUnknown>(
	model: M,
	params?: ModelFetchAllParams,
	options?: Omit<
		UseQueryOptions<ModelIndexResponse<M>, Error, ModelIndexResponse<M>>,
		"queryFn" | "queryKey"
	>,
): UseQueryResult<ModelIndexResponse<M>, Error> => {
	return useQuery({
		queryKey: model.getReactQueryKeyFetchAll(params),
		queryFn: () => model.fetchAll(params),
		// 3 retries if we get network error
		retry: (count, err: Error) => err.name === "NetworkError" && count < 3,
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
export const useModelIndex = <M extends ModelUnknown>(
	model: M,
	params?: Partial<IDataGridLoadDataParameters>,
	options?: Omit<
		UseQueryOptions<ModelIndexResponse<M>, Error, ModelIndexResponse<M>>,
		"queryFn" | "queryKey"
	>,
): UseQueryResult<ModelIndexResponse<M>, Error> => {
	return useQuery({
		queryKey: model.getReactQueryKeyIndex(params),
		queryFn: () => model.index(params),
		// 3 retries if we get network error
		retry: (count, err: Error) => err.name === "NetworkError" && count < 3,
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
export const useModelIndex2 = <M extends ModelUnknown>(
	model: M,
	params: ConnectorIndex2Params,
	options?: Omit<
		UseQueryOptions<ModelIndexResponse<M>, Error, ModelIndexResponse<M>>,
		"queryFn" | "queryKey"
	>,
): UseQueryResult<ModelIndexResponse<M>, Error> => {
	return useQuery({
		queryKey: model.getReactQueryKeyIndex2(params),
		queryFn: () => model.index2(params),
		// 3 retries if we get network error
		retry: (count, err: Error) => err.name === "NetworkError" && count < 3,
		...model.cacheOptions,
		...options,
	});
};

/**
 * React-Query's useMutation to update/create a new record on backend. Once saved, the
 * record the connector returned is what the model's cache holds for its id (what getCached
 * and useModelGet return), hooks.onCreateOrUpdate is called with it, and the "mutate" event
 * fires (addEventHandler).
 * An exception that hooks.onCreateOrUpdate or a "mutate" listener throws doesn't make the
 * save fail: it is logged and reported through captureError (see configureErrorReporting,
 * source "Model.hooks.onCreateOrUpdate" or "Model.triggerMutationEvent", with the model and
 * the record's id as extra.model and extra.id), the cache is still updated, the other
 * listeners still hear of the record, and the mutation succeeds with the saved record.
 * @param model The model
 * @param visibility The page the values were edited on: they are serialized with its field
 *                   visibilities, so a field disabled there is not sent. Defaults to "edit"
 *                   for an update (values.id set) and "create" for a create. BackendDataGrid's
 *                   inline edits pass "overview".
 * @see model.createOrUpdateRecordRaw
 */
export const useModelMutation = <M extends ModelUnknown, TContext = unknown>(
	model: M,
	visibility?: keyof PageVisibility,
): UseMutationResult<
	ModelGetResponse<M>,
	Error,
	ModelRecordPartial<M>,
	TContext
> => {
	return useMutation({
		mutationKey: [model.modelId, "create-or-update"],
		mutationFn: (values: ModelRecordPartial<M>) =>
			model.createOrUpdateRecordRaw(values, visibility),
		onSuccess: (responseData: ModelGetResponse<M>, inputData) => {
			const inputId = (inputData as { id: string | null }).id;
			const id = (responseData[0] as Record<"id", string>).id;
			if (!id) {
				throw new Error("Can't update null ID");
			}
			if (model.hooks.onCreateOrUpdate) {
				try {
					model.hooks.onCreateOrUpdate(responseData);
				} catch (e) {
					// the record is saved, so the mutation still succeeds with it
					reportAfterSaveError(
						e,
						"Model.hooks.onCreateOrUpdate",
						"The onCreateOrUpdate hook",
						model.modelId,
						id,
					);
				}
			}
			const updateForId = (id: string) => {
				ModelDataStore.setQueryData(
					model.getReactQueryKey(id, false),
					responseData,
				);
				if (model.requestBatchingEnabled) {
					ModelDataStore.setQueryData(
						model.getReactQueryKey(id, true),
						responseData,
					);
					ModelDataStore.setQueryData(
						model.getReactQueryKeyGet(id),
						responseData,
					);
				} else {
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
export const useModelDelete = <TContext = unknown>(
	model: ModelUnknown,
): UseMutationResult<void, Error, string, TContext> => {
	return useMutation({
		mutationKey: [model.modelId, "delete"],
		mutationFn: model.deleteRaw.bind(model),
		onSuccess: (data: void, id: string) => model.invalidateCacheForId(id),
	});
};

/**
 * React-Query's useMutation to delete multiple records by ID on backend
 * @param model The model
 */
export const useModelDeleteMultiple = <TContext = unknown>(
	model: ModelUnknown,
): UseMutationResult<void, Error, string[], TContext> => {
	return useMutation({
		mutationKey: [model.modelId, "delete-multi"],
		mutationFn: model.deleteMultipleRaw.bind(model),
		onSuccess: (data: void, ids: string[]) => {
			ids.forEach((id) => model.invalidateCacheForId(id));
		},
	});
};

/**
 * React-Query's useMutation to delete records using advanced filters on backend
 * @param model The model
 * @see model.deleteAdvancedRaw
 */
export const useModelDeleteAdvanced = <TContext = unknown>(
	model: ModelUnknown,
): UseMutationResult<void, Error, AdvancedDeleteRequest, TContext> => {
	return useMutation({
		mutationKey: [model.modelId, "delete-adv"],
		mutationFn: model.deleteAdvancedRaw.bind(model),
		onSuccess: (data: void, req: AdvancedDeleteRequest) => {
			// this function is likely to flush more than actually deleted
			const [invert, ids] = req;
			if (!invert) {
				ids.forEach((id) => model.invalidateCacheForId(id));
			} else {
				// delete everything from this model, unless ID matches
				ModelDataStore.removeQueries({
					predicate: (query): boolean => {
						// only record keys hold an id there, lists hold their params (maybe none)
						const id = (query.queryKey[1] as { id?: string } | undefined)?.id;
						return (
							query.queryKey[0] === model.modelId &&
							(id === undefined || !ids.includes(id))
						);
					},
				});
			}
		},
	});
};

/**
 * Mutation event handler
 * @param data The response data
 * @remarks An exception it throws is logged and reported, and doesn't fail the save (see
 *          Model.triggerMutationEvent)
 */
export type ModelEventMutation<M extends ModelLike> = (
	data: ModelGetResponse<M>,
) => void;

export interface ModelHooks {
	/**
	 * Hook fired on useModelMutation success, before the model's cache is updated and the
	 * "mutate" event fires
	 * @param data The saved record, as the connector returned it
	 * @remarks An exception it throws doesn't make the save fail: it is logged and reported
	 *          through captureError (see configureErrorReporting, source
	 *          "Model.hooks.onCreateOrUpdate"), and the mutation succeeds with the saved record.
	 */
	onCreateOrUpdate?: (data: ModelGetResponse<ModelUnknown>) => void;
}

export interface ModelOptions {
	/**
	 * Cache options
	 */
	cacheOptions?: CacheOptions;
	/**
	 * Hooks
	 */
	hooks?: ModelHooks;
	/**
	 * Enable request batching: uses index requests instead of show requests using field filter for ID inSet to reduce the number of GET requests
	 * Can be toggled for single requests using options there. This is the default value if not specified there
	 * @remarks Set it only if the index returns the same data as a show: a record batched because
	 *          of this option stands in for a show and is deserialized with the edit visibility.
	 *          A get that passes `batch: true` itself gets an overview record.
	 * @remarks configure RequestBatching class for performance tweaking
	 * @see RequestBatching
	 */
	enableRequestBatching?: boolean;
	/**
	 * Optional additional cache keys for index/fetchAll action
	 */
	cacheKeysIndex?: unknown;
}

/**
 * A data model: its fields and the connector to load and save them
 * @typeParam FieldsT The field definitions, inferred by the constructor
 * @typeParam KeyT The field names, follow from FieldsT
 */
class Model<
	FieldsT extends ModelFields = ModelFields,
	KeyT extends ModelFieldName = keyof FieldsT & string,
> {
	/**
	 * A unique model identifier, used for caching
	 */
	public readonly modelId: string;
	/**
	 * The actual model definition
	 */
	public readonly fields: FieldsT;
	/**
	 * The backend connector providing a CRUD interface for the model
	 */
	public connector: Connector;
	/**
	 * Optional additional cache keys
	 */
	public readonly cacheKeys?: unknown;
	/**
	 * Optional additional cache keys for index/fetchAll action
	 */
	public readonly cacheKeysIndex?: unknown;
	/**
	 * Caching options
	 */
	public cacheOptions?: CacheOptions;
	/**
	 * Hooks
	 */
	public readonly hooks: ModelHooks;
	/**
	 * @see ModelOptions.enableRequestBatching
	 */
	public readonly requestBatchingEnabled: boolean;
	/**
	 * The options passed in the constructor
	 * @readonly
	 */
	public readonly options?: Readonly<ModelOptions>;

	/**
	 * Global toggle to trigger auto validation of UX when constructor is called
	 */
	public static autoValidateUX = false;
	/**
	 * Throw errors when UX auto validation fails, only used when autoValidateUX is true
	 */
	public static autoValidateUXThrow = false;
	/**
	 * Print developer warnings?
	 */
	public static printDevWarnings = process.env.NODE_ENV === "development";

	/**
	 * The fields, by any field name
	 */
	private get fieldsByName(): ModelFields {
		return this.fields;
	}

	/**
	 * This model, as connectors and the event handlers of every model take it
	 */
	private get asModelUnknown(): ModelUnknown {
		return this as unknown as ModelUnknown;
	}

	/**
	 * Types deserialized data as records of this model: applySerialization and getDefaultValues
	 * build them from the field definitions
	 */
	private asRecords(data: Record<string, unknown>[]): ModelRecord<this>[] {
		return data as ModelRecord<this>[];
	}

	/**
	 * @see asRecords
	 */
	private asRecord(data: Record<string, unknown>): ModelRecord<this> {
		return data as ModelRecord<this>;
	}

	/**
	 * Creates a new model
	 * @param name A unique name for the model (modelId)
	 * @param model The actual model definition
	 * @param connector A backend connector
	 * @param cacheKeys The cache keys
	 * @param options Model options
	 */
	constructor(
		name: string,
		// KeyT comes from the keys alone: the onChange callbacks are typed with it before FieldsT is known
		model: FieldsT &
			Record<
				KeyT,
				ModelFieldDefinition<
					// eslint-disable-next-line @typescript-eslint/no-explicit-any
					any,
					NoInfer<KeyT>,
					PageVisibility,
					unknown
				>
			> &
			ModelFieldsNoExtraKeys<NoInfer<FieldsT>> &
			ModelFieldsDefaultsMatchType<NoInfer<FieldsT>>,
		connector: Connector,
		cacheKeys?: unknown,
		options?: ModelOptions,
	) {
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
		if (Model.autoValidateUX) this.validateUX(Model.autoValidateUXThrow);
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
	public async index(
		params: Partial<IDataGridLoadDataParameters> | undefined,
	): Promise<ModelIndexResponse<this>> {
		try {
			// a copy, so what the connector changes doesn't reach the caller's params (or the cache keys holding them)
			const [rawData, meta, userData] = await this.connector.index(
				deepClone(params),
				this.asModelUnknown,
			);
			return [await this.deserializeIndexRecords(rawData), meta, userData];
		} catch (err) {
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
	public async index2(
		params: ConnectorIndex2Params,
	): Promise<ModelIndexResponse<this>> {
		try {
			const [rawData, meta, userData] = await this.connector.index2(
				deepClone(params),
				this.asModelUnknown,
			);
			return [await this.deserializeIndexRecords(rawData), meta, userData];
		} catch (err) {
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
	private async deserializeIndexRecords(
		rawData: Record<string, unknown>[],
	): Promise<ModelRecord<this>[]> {
		return this.cacheIndexRecords(
			await Promise.all(
				rawData.map((data) =>
					this.applySerialization(data, "deserialize", "overview"),
				),
			),
		);
	}

	/**
	 * Cache index records for batched requests
	 * @param records The records to cache (from index response)
	 * @returns records Same as input
	 * @private
	 */
	private cacheIndexRecords(
		records: Record<string, unknown>[],
	): ModelRecord<this>[] {
		// cache records for batching
		records.forEach((record) => {
			ModelDataStore.setQueryData(
				this.getReactQueryKey(record.id as string, true),
				[record, {}],
			);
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
	public async fetchAll(
		params?: ModelFetchAllParams,
	): Promise<ModelIndexResponse<this>> {
		try {
			const [rawData, meta, userMeta] = await this.fetchAllRaw(params);
			return [await this.deserializeIndexRecords(rawData), meta, userMeta];
		} catch (err) {
			reportUnexpectedError(
				err,
				"Model.fetchAll",
				this.modelId,
				params?.signal,
			);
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
	public async fetchAllRaw(
		params?: ModelFetchAllParams,
	): Promise<
		[records: Record<string, unknown>[], meta: ResponseMeta, userMeta?: unknown]
	> {
		let page = 1;
		let perPage = 1000;
		let perPageDefault = true;
		let meta: ResponseMeta;
		let userMeta: unknown;
		const records: Record<string, unknown>[] = [];

		while (true) {
			// a copy, so what the connector changes doesn't reach the caller's params (or the cache keys holding them)
			const [tRecords, tMeta, tUserMeta] = await this.connector.index(
				deepClone({
					...params,
					rows: perPage,
					page,
				}),
				this.asModelUnknown,
			);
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
			if (records.length >= totalRows || tRecords.length === 0) break;
		}

		return [records, meta, userMeta];
	}

	/**
	 * Fetches all records using index calls and caches the result
	 * @param params The params to pass to index
	 * @returns ModelIndexResponse where userMeta and meta is taken from the last call
	 * @see fetchAll
	 */
	public async fetchAllCached(
		params?: ModelFetchAllParams,
	): Promise<ModelIndexResponse<this>> {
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
	public getReactQueryKey(id: string | null, batch: boolean): QueryKey {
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
	public getReactQueryKeyGet(
		id: string | null,
		options?: ModelGetOptions,
	): QueryKey {
		const key = this.getReactQueryKey(
			id,
			options?.batch ?? this.requestBatchingEnabled,
		);
		return this.isGetBatchedForEdit(options) ? [...key, "edit"] : key;
	}

	/**
	 * Does a get with these options load a batched record that stands in for a show?
	 * @param options The options of the get
	 * @returns true if the model's enableRequestBatching batches it, not options.batch
	 */
	private isGetBatchedForEdit(options: ModelGetOptions | undefined): boolean {
		return options?.batch === undefined && this.requestBatchingEnabled;
	}

	/**
	 * Gets the react-query cache key for this model (for fetch all)
	 * @param params The fetch all params
	 */
	public getReactQueryKeyFetchAll(params?: ModelFetchAllParams): QueryKey {
		return [this.modelId, params, this.cacheKeys, this.cacheKeysIndex];
	}

	/**
	 * Gets the react-query cache key for this model (for one index page)
	 * @param params The index params
	 * @see useModelIndex
	 */
	public getReactQueryKeyIndex(
		params?: Partial<IDataGridLoadDataParameters>,
	): QueryKey {
		// the marker keeps a page apart from a fetch all with the same filters
		return [this.modelId, "index", params, this.cacheKeys, this.cacheKeysIndex];
	}

	/**
	 * Gets the react-query cache key for this model (for an index2 range)
	 * @param params The index2 params
	 * @see useModelIndex2
	 */
	public getReactQueryKeyIndex2(params: ConnectorIndex2Params): QueryKey {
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
	public invalidateCacheForId(id: string) {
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
	public invalidateQueries(): Promise<void> {
		return this.invalidateQueriesUnder([this.modelId]);
	}

	/**
	 * Invalidates every page of this model's index (useModelIndex): any params and cacheKeysIndex,
	 * this model's cacheKeys
	 * @see getReactQueryKeyIndex
	 */
	public invalidateIndexQueries(): Promise<void> {
		return this.invalidateQueriesUnder([this.modelId, "index"]);
	}

	/**
	 * Invalidates every range of this model's index2 (useModelIndex2): any params and
	 * cacheKeysIndex, this model's cacheKeys
	 * @see getReactQueryKeyIndex2
	 */
	public invalidateIndex2Queries(): Promise<void> {
		return this.invalidateQueriesUnder([this.modelId, "index2"]);
	}

	/**
	 * Invalidates this model's queries under the key prefix which have this model's cacheKeys
	 * @param prefix The query key prefix, starting with the modelId
	 */
	private invalidateQueriesUnder(prefix: QueryKey): Promise<void> {
		const cacheKeys = hashKey([this.cacheKeys]);
		return ModelDataStore.invalidateQueries({
			queryKey: prefix,
			// the params or the record id come before the cacheKeys, so the prefix can't hold them
			predicate: ({ queryKey }) =>
				hashKey([Model.getCacheKeysOf(queryKey)]) === cacheKeys,
		});
	}

	/**
	 * Gets the cacheKeys out of a query key of a model
	 * @param queryKey The query key, as getReactQueryKey* build them
	 */
	private static getCacheKeysOf(queryKey: QueryKey): unknown {
		const marker = queryKey[1];
		// a fetch all key has its params (no id) where the others have their marker or record id
		const fetchAll = !(
			marker === "index" ||
			marker === "index2" ||
			(isPlainObject(marker) && "id" in marker)
		);
		return queryKey[fetchAll ? 2 : 3];
	}

	/**
	 * Provides a react-query useQuery hook for the given data id
	 * @param id The data record id
	 * @deprecated Use useModelGet(model, id) instead
	 */
	public get(id: string | null): UseQueryResult<ModelGetResponse<this>, Error> {
		// eslint-disable-next-line react-hooks/rules-of-hooks
		return useModelGet(this, id);
	}

	/**
	 * Provides cached access for the given data id
	 * @param id The data record id or null to obtain the default values
	 * @param options Request options
	 */
	public getCached(
		id: string | null,
		options?: ModelGetOptions,
	): Promise<ModelGetResponse<this>> {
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
	 */
	public async getRaw(
		id: string | null,
		options?: ModelGetOptions,
	): Promise<ModelGetResponse<this>> {
		try {
			if (!id) return [this.asRecord(await this.getDefaultValues()), {}];

			const batch = options?.batch ?? this.requestBatchingEnabled;

			if (batch) {
				const rawData = await RequestBatching.get(
					id,
					this.asModelUnknown,
					this.isGetBatchedForEdit(options) ? "edit" : "overview",
				);
				return [this.asRecord(rawData), {}];
			} else {
				const rawData = await this.connector.read(id, this.asModelUnknown);
				return this.deserializeResponse(rawData);
			}
		} catch (err) {
			if (!(
				options?.dontReportNotFoundInBatch &&
				err instanceof Error &&
				err.name === "RequestBatchingError"
			)) {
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
	private async deserializeResponse(
		rawData: ModelGetResponse<ModelUnknown>,
	): Promise<ModelGetResponse<this>> {
		const deserialized = await this.applySerialization(
			rawData[0],
			"deserialize",
			"edit",
		);
		return [
			this.asRecord(deserialized),
			Object.fromEntries(
				await Promise.all(
					Object.entries(rawData[1]).map(async (keyValue) => {
						const fieldName = keyValue[0];
						const values = keyValue[1] as Record<string, unknown>[];
						const refModel = this.fieldsByName[fieldName]?.getRelationModel;

						if (!refModel) {
							// eslint-disable-next-line no-console
							console.warn(
								"[Components-Care] [Model] Backend connector supplied related data, but no model is defined for this relationship (relationship name = " +
									fieldName +
									"). Data will be ignored.",
							);
						}

						return [
							fieldName,
							refModel
								? await Promise.all(
										values.map((value) =>
											refModel(
												deserialized.id as string | null,
												deserialized,
											).applySerialization(value, "deserialize", "edit"),
										),
									)
								: null,
						];
					}),
				),
			),
		];
	}

	/**
	 * Provides a react-query useMutation hook for creation or updates to an data entry
	 * @deprecated Use useModelMutation(model) instead
	 */
	public createOrUpdate<TContext = unknown>(): UseMutationResult<
		ModelGetResponse<this>,
		Error,
		ModelRecordPartial<this>,
		TContext
	> {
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
	public async createOrUpdateRecordRaw(
		values: ModelRecordPartial<this>,
		visibility?: keyof PageVisibility,
	): Promise<ModelGetResponse<this>> {
		const update = !!("id" in values && values.id);
		const serializedValues = await this.applySerialization(
			values,
			"serialize",
			visibility ?? (update ? "edit" : "create"),
		);
		if (update) {
			return this.deserializeResponse(
				await this.connector.update(serializedValues, this.asModelUnknown),
			);
		} else {
			delete serializedValues.id;
			return this.deserializeResponse(
				await this.connector.create(serializedValues, this.asModelUnknown),
			);
		}
	}

	/**
	 * Provides a react hook to delete a given record id
	 * @deprecated Use useModelDelete(model)
	 */
	public delete<TContext = unknown>(): UseMutationResult<
		void,
		Error,
		string,
		TContext
	> {
		// eslint-disable-next-line react-hooks/rules-of-hooks
		return useModelDelete(this.asModelUnknown);
	}

	/**
	 * Delete a single record in backend (does not affect local cache)
	 * @param id The ID to delete
	 */
	public async deleteRaw(id: string): Promise<void> {
		return this.connector.delete(id, this.asModelUnknown);
	}

	/**
	 * Provides a react hook to delete multiple records at once
	 * @deprecated Use useModelDeleteMultiple(model)
	 */
	public deleteMultiple<TContext = unknown>(): UseMutationResult<
		void,
		Error,
		string[],
		TContext
	> {
		// eslint-disable-next-line react-hooks/rules-of-hooks
		return useModelDeleteMultiple(this.asModelUnknown);
	}

	/**
	 * Deletes multiple record at once (does not affect local cache)
	 * @param ids The IDs to delete
	 */
	public async deleteMultipleRaw(ids: string[]): Promise<void> {
		return this.connector.deleteMultiple(ids, this.asModelUnknown);
	}

	/**
	 * Does the connector support delete all functionality?
	 */
	public doesSupportAdvancedDeletion(): boolean {
		return !!this.connector.deleteAdvanced;
	}

	/**
	 * Provides a react hook to mass delete data
	 * @deprecated Use useModelDeleteAdvanced(model)
	 */
	public deleteAdvanced<TContext = unknown>(): UseMutationResult<
		void,
		Error,
		AdvancedDeleteRequest,
		TContext
	> {
		// eslint-disable-next-line react-hooks/rules-of-hooks
		return useModelDeleteAdvanced(this.asModelUnknown);
	}

	/**
	 * Raw request to mass-delete data (does not affect local cache)
	 * @param req The deletion request
	 */
	public async deleteAdvancedRaw(req: AdvancedDeleteRequest): Promise<void> {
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
	public updateStoredData(
		id: string,
		batch: boolean,
		updater: (old: ModelRecord<this>) => ModelRecord<this>,
	): void {
		ModelDataStore.setQueryData(
			this.getReactQueryKey(id, batch),
			(data: ModelGetResponse<this> | undefined): ModelGetResponse<this> => {
				if (!data) throw new Error("Data not set");
				const [record, ...other] = data;
				return [updater(record), ...other];
			},
		);
	}

	/**
	 * Returns a data grid compatible column definition
	 */
	public toDataGridColumnDefinition(
		includeHidden = false,
	): IDataGridColumnDef[] {
		return (
			!includeHidden
				? Object.entries(this.fields).filter(
						(entry) => !entry[1].visibility.overview.disabled,
					)
				: Object.entries(this.fields)
		).map((entry) => {
			const key = entry[0];
			const value = entry[1];

			let filterData: IDataGridColumnDef["filterData"] = undefined;
			if (value.type.getFilterType() === "enum") {
				if (!value.type.getEnumValues)
					throw new Error(
						`Field ${key} Model Type Filter Type is enum, but getEnumValues not set`,
					);
				filterData = value.type
					.getEnumValues()
					.filter((value) => !(value.invisibleInGridFilter ?? value.invisible))
					.map((value) => ({
						getLabelText: value.getLabel,
						value: value.value,
						disabled: value.disabled,
						isDivider: value.isDivider,
					}));
			} else if (value.type.getFilterType() === "boolean") {
				filterData = [true, false].map((boolVal) => ({
					getLabelText: value.type.stringify.bind(value.type, boolVal),
					value: boolVal ? "true" : "false",
				}));
			} else if (
				value.type.getFilterType() === "id" &&
				value.filterable &&
				// idFilter null opts into manual ID entry: leaving filterData undefined makes
				// the grid render a plain text input instead of the ID selector
				value.type.idFilter !== null
			) {
				if (value.getRelationModelValues)
					throw new Error(
						`Unsupported grid column filter ID for field ${key} with relation model values`,
					);
				if (!value.getRelationModel)
					throw new Error(
						`Unsupported grid column filter ID for field ${key} without relation model`,
					);
				if (!value.type.idFilter)
					throw new Error(
						`Field ${key} with grid column filter of type ID has no idFilter props`,
					);
				filterData = {
					model: value.getRelationModel(null, {}),
					...value.type.idFilter,
				};
			} else if (value.type.getFilterType() === "custom" && value.filterable) {
				if (!value.type.customFilter)
					throw new Error(
						`Field ${key} with grid column filter of type CUSTOM has no customFilter props`,
					);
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
				hidden: value.visibility.overview.hidden,
				filterable: value.filterable,
				sortable: value.sortable,
				width:
					(typeof value.columnWidth === "function"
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
	public async validate(
		values: Record<string, unknown>,
		view?: "edit" | "create",
		fieldsToValidate?: KeyT[],
		type: "normal" | "hint" = "normal",
	): Promise<Record<string, string>> {
		const errors: Record<string, string> = {};
		const validationFunction = type === "normal" ? "validate" : "validateHint";

		await Promise.all(
			Object.keys(this.fields).map(async (field) => {
				// skip validations for fields which aren't defined in the model or which are disabled in the current view or aren't currently mounted
				const value = getValueByDot(field, values);
				if (value === undefined) return;

				try {
					const fieldDef = this.fieldsByName[field];
					if (
						view &&
						getVisibility(fieldDef.visibility[view], values, values).disabled
					)
						return;
					if (fieldsToValidate && !fieldsToValidate.includes(field as KeyT))
						return;

					// first apply type validation
					let error: string | null;
					try {
						const validate = fieldDef.type[validationFunction]?.bind(
							fieldDef.type,
						);
						error = validate
							? // a field's type takes the definition of that field

								await validate(value, fieldDef)
							: null;
					} catch (e) {
						// eslint-disable-next-line
						console.error(
							"[Components-Care] [Model.validate] Error during validation:",
							e,
						);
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
						} catch (e) {
							// eslint-disable-next-line
							console.error(
								"[Components-Care] [Model.validate] Error during validation:",
								e,
							);
							captureError(e, {
								source: "Model.validate",
								extra: { model: this.modelId, field },
							});
							error =
								getThrownValidationMessage(e) ??
								this.getValidationFailedMessage(field);
						}
					}

					if (error) errors[field] = error;
				} catch (e) {
					// eslint-disable-next-line no-console
					console.error(
						"[Components-Care] [Model.validate] Error during field validation:",
						field,
						value,
						e,
					);
					captureError(e, {
						source: "Model.validate",
						extra: { model: this.modelId, field },
					});
					// not a validate function's message: the generic text
					errors[field] = this.getValidationFailedMessage(field);
				}
			}),
		);

		return errors;
	}

	/**
	 * The validation error of a field whose validation threw no message to show
	 * @param field The field
	 * @returns `backend-integration.model.validation-failed` with the field's label, or with
	 *          its name when getLabel throws
	 */
	private getValidationFailedMessage(field: string): string {
		let attribute = field;
		try {
			attribute = this.fieldsByName[field].getLabel();
		} catch {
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
	protected async getDefaultValues(): Promise<Record<string, unknown>> {
		const data: Record<string, unknown> = {};
		const promises = Object.entries(this.fields)
			.filter(([field]) => {
				const create = this.fieldsByName[field].visibility.create;
				return typeof create === "function" || !create.disabled;
			})
			.map(async (entry) => {
				const [field, def] = entry as [KeyT, ModelFieldDefinitionUnknown];
				let defaultValue: unknown;
				if (def.getDefaultValue) {
					defaultValue = await def.getDefaultValue();
				}
				// handle cases where getDefaultValue: () => params.optionalValue. We can't set undefined here or it will skip validation
				if (defaultValue === undefined) {
					defaultValue = def.type.getDefaultValue();
				}
				if (defaultValue === undefined) {
					// leads to broken validations
					throw new Error(
						"defaultValue is undefined: " + this.modelId + ":" + field,
					);
				}
				// the fields inside an object field are merged into the object assigned for it (see applySerialization),
				// so each record needs its own and not the one getDefaultValue may hand out every time
				deepAssign(
					data,
					dotToObject(
						field,
						isPlainObject(defaultValue)
							? deepClone(defaultValue)
							: defaultValue,
					),
				);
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
	public async serialize(
		values: Record<string, unknown>,
		visibility: keyof PageVisibility,
	): Promise<string> {
		const serializable = await this.applySerialization(
			values,
			"serialize",
			visibility,
		);
		return JSON.stringify(await blobsToDataUris(serializable));
	}

	/**
	 * Deserializes the given JSON data back into a data record
	 * @param data The JSON string
	 * @param visibility The view whose visibility applies. A field disabled for the data is dropped, unless it is
	 *                   read-only or its visibility is a callback (an edit of the values may enable it).
	 */
	public async deserialize(
		data: string,
		visibility: keyof PageVisibility,
	): Promise<Record<string, unknown>> {
		const parsed = JSON.parse(data) as Record<string, unknown>;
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
	public async applySerialization(
		values: Record<string, unknown>,
		func: "serialize" | "deserialize",
		visibility: keyof PageVisibility,
	): Promise<Record<string, unknown>> {
		const copy: Record<string, unknown> = {};

		for (const key in this.fields) {
			if (!Object.prototype.hasOwnProperty.call(this.fields, key)) continue;

			const field = this.fields[key];

			const value = getValueByDot(key, values);
			if (value === undefined && func === "serialize") {
				continue;
			}

			// don't include disabled fields (except ID, and when deserializing disabled+readonly fields
			// and fields whose visibility callback may enable them once the values are edited)
			const visCallback = field.visibility[visibility];
			const visValue = getVisibility(visCallback, values, values);
			if (
				visValue.disabled &&
				(func === "serialize" ||
					!(visValue.readOnly || typeof visCallback === "function")) &&
				key !== "id"
			) {
				continue;
			}

			if (
				Model.printDevWarnings &&
				value === undefined &&
				func === "deserialize"
			) {
				// eslint-disable-next-line no-console
				console.log(
					`[Components-Care] [Model(id = ${this.modelId}).applySerialization(..., 'deserialize', '${visibility}')] Field ${key} cannot be found in values`,
					values,
				);
			}

			const serializeFunc = field.type[func];

			let result: unknown;
			if (serializeFunc) {
				result = (await serializeFunc(value)) as unknown;
			} else {
				result = value;
			}
			// deepAssign merges the fields inside an object field (result.found_at) into the object it
			// assigned for it, so that object has to be the copy's own and not the one in values
			deepAssign(
				copy,
				dotToObject(key, isPlainObject(result) ? deepClone(result) : result),
			);
		}

		return copy;
	}

	/**
	 * Find UX issues (dev util)
	 * @param throwErr If true throws an error, otherwise logs it to console as warning
	 * @remarks To enable this automatically set `Model.autoValidateUX = true; Model.autoValidateUXThrow = false/true;`
	 */
	public validateUX(throwErr = false): void {
		const report = (msg: string) =>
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
					report(
						`[Components-Care] [Model.validateUX] ${this.modelId}.${field} is visible in Grid but doesn't have label`,
					);
			}
		});
	}

	// EVENT HANDLERS

	/**
	 * static event handler registry
	 * @private
	 */
	private static eventHandlers: {
		mutate: Record<string, ModelEventMutation<ModelUnknown>[]>;
	} = {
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
	public addEventHandler(
		evt: "mutate",
		handler: ModelEventMutation<this>,
		idFilter?: string | null,
	) {
		const handlerKey = JSON.stringify(
			this.getReactQueryKey(idFilter === undefined ? "any" : idFilter, false),
		);
		// the registry holds the handlers of every model, each only gets this model's records
		const anyHandler = handler as ModelEventMutation<ModelUnknown>;
		if (!(handlerKey in Model.eventHandlers[evt])) {
			Model.eventHandlers[evt][handlerKey] = [anyHandler];
		} else {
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
	public removeEventHandler(
		evt: "mutate",
		handler: ModelEventMutation<this>,
		idFilter?: string | null,
	) {
		const handlerKey = JSON.stringify(
			this.getReactQueryKey(idFilter === undefined ? "any" : idFilter, false),
		);
		if (!(handlerKey in Model.eventHandlers[evt])) {
			return;
		}
		const handlers = Model.eventHandlers[evt][handlerKey];
		Model.eventHandlers[evt][handlerKey] = handlers.filter(
			(h) => h !== handler,
		);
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
	 * @remarks Doesn't throw: an exception a listener throws is logged and reported through
	 *          captureError (see configureErrorReporting, source "Model.triggerMutationEvent",
	 *          with the model and the record's id as extra.model and extra.id), and the other
	 *          listeners are still called.
	 */
	public triggerMutationEvent(isCreate: boolean, data: ModelGetResponse<this>) {
		const handlers = Model.eventHandlers.mutate;
		const id = (data[0] as Record<"id", string>).id;

		const keys: (string | null)[] = ["any", id];
		if (isCreate) keys.push(null);

		keys.forEach((key) => {
			const handlerKey = JSON.stringify(this.getReactQueryKey(key, false));
			if (handlerKey in handlers) {
				handlers[handlerKey].forEach((handler) => {
					try {
						handler(data);
					} catch (e) {
						// the record is saved: the other listeners still hear of it, and the
						// save still succeeds
						reportAfterSaveError(
							e,
							"Model.triggerMutationEvent",
							"A mutate listener",
							this.modelId,
							id,
						);
					}
				});
			}
		});
	}
}

export default Model;
