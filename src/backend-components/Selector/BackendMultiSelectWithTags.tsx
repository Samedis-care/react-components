import React, { useCallback, useMemo } from "react";
import useCCThemeProps from "../../utils/internal/useCCThemeProps";
import {
	BaseSelectorData,
	BaseSelectorLoadResult,
	MultiSelectorData,
	MultiSelectWithTags,
	MultiSelectWithTagsProps,
	SelectorLruOptions,
} from "../../standalone";
import {
	ModelGetResponse,
	ModelRecord,
	ModelUnknown,
} from "../../backend-integration";
import {
	BackendMultiSelectLruOptions,
	BackendMultiSelectProps,
	useSelectedCache,
} from "./BackendMultiSelect";
import { DataGridSortSetting } from "../../standalone/DataGrid/DataGrid";
import { BackendSingleSelectLruOptions } from "./BackendSingleSelect";
import useDebouncedLoad from "./useDebouncedLoad";
import { DistributiveOmit } from "../../utils/distributiveOmit";

/**
 * The switch of a backend multiselect with tags. `switchLabel` is required while
 * `switchFilterNameGroup` or `switchFilterNameData` shows the switch: the visible label
 * is its accessible name. The switch has a row of its own between the search field for
 * entries and the chips, at the right end, with its label before it.
 */
export type BackendMultiSelectWithTagsSwitchProps =
	| {
			/**
			 * Name of the switch filter for groups or undefined if disabled
			 * @default undefined
			 */
			switchFilterNameGroup?: undefined;
			/**
			 * Name of the switch filter for data or undefined if disabled
			 * @default undefined
			 */
			switchFilterNameData?: undefined;
			/**
			 * Label of the switch, which is also its accessible name: pass one with
			 * `switchFilterNameGroup` or `switchFilterNameData`.
			 */
			switchLabel?: React.ReactNode;
	  }
	| {
			/**
			 * Name of the switch filter for groups: with it, or `switchFilterNameData`, the
			 * field shows a switch.
			 */
			switchFilterNameGroup?: string;
			/**
			 * Name of the switch filter for data: with it, or `switchFilterNameGroup`, the
			 * field shows a switch.
			 */
			switchFilterNameData?: string;
			/**
			 * Label of the switch: its visible text and its accessible name.
			 */
			switchLabel: React.ReactNode;
	  };

/** Props of BackendMultiSelectWithTags */
export type BackendMultiSelectWithTagsProps<
	GroupModelT extends ModelUnknown,
	DataModelT extends ModelUnknown,
	GroupDataT extends BaseSelectorData,
	DataDataT extends MultiSelectorData,
> = DistributiveOmit<
	MultiSelectWithTagsProps<DataDataT, GroupDataT>,
	| "loadGroupEntries"
	| "loadDataOptions"
	| "loadGroupOptions"
	| "displaySwitch"
	| "switchLabel"
	| "selected"
	| "onChange"
	| "lruGroup"
	| "lruData"
> &
	BackendMultiSelectWithTagsSwitchProps & {
		/**
		 * The selected data record IDs, resolved as BackendMultiSelect's `selected` (through
		 * `dataModelFetch`, see `disableRequestBatching`): a new `refreshToken` loads their
		 * records again, so an app that changed a record invalidates the model's queries
		 * before it changes `refreshToken`. They stay listed meanwhile.
		 */
		selected: string[];
		/**
		 * The entries of selected ids, for a parent that holds them itself, as
		 * BackendMultiSelect's `selectedEntries` (see there): an id with an entry here is
		 * listed with it, as it is, and neither looked up nor converted by `convData`
		 * @default undefined (every selected id is resolved as `selected` says)
		 */
		selectedEntries?: DataDataT[];
		/**
		 * Change event callback
		 * @param selected The ids of the new selection, in order
		 * @param raw The entries of these ids, in the same order. An id whose record is still
		 *        loading (listed as "Loading…") has no entry yet and is left out, so match the
		 *        entries to the ids by `value`, not by position.
		 */
		onChange?: (selected: string[], raw: DataDataT[]) => void;
		/**
		 * Records (model format) of selected ids, which are then shown without a request: a
		 * selected id with a record here is converted from it by `convData` once it is
		 * selected, not loaded through `dataModel`. A conversion that fails lists the id as
		 * "Error while fetching data", like a record that failed to load, without a lookup.
		 */
		initialData?: ModelRecord<DataModelT>[];
		/**
		 * The model the group search lists its options from (`groupModel.index`)
		 */
		groupModel: GroupModelT;
		/**
		 * The model the picked group's record and the group LRU entries (`lruGroup`) are
		 * loaded through; `groupModel` only serves the group search
		 * @default groupModel
		 */
		groupModelFetch?: GroupModelT;
		/**
		 * Callback that converts a model entry to a base selector entry
		 * @param data The record data (overview)
		 * @returns Selector data
		 * @remarks Selector data value must be set to ID
		 */
		convGroup: (
			data: ModelRecord<GroupModelT>,
		) => Promise<GroupDataT> | GroupDataT;
		/**
		 * Callback that gets the group entries for a given group record
		 * @param data The picked group's record, loaded through `groupModelFetch.getCached`
		 *        as its model's `enableRequestBatching` says (with `disableRequestBatching`,
		 *        through the connector's `read`)
		 * @returns Data selector entries
		 * @remarks Selector data value must be set to ID of data record
		 */
		getGroupDataEntries: (
			data: ModelGetResponse<GroupModelT>,
		) => Promise<DataDataT[]> | DataDataT[];
		/**
		 * The model the data search lists its options from (`dataModel.index`)
		 */
		dataModel: DataModelT;
		/**
		 * The model the selected records and the data LRU entries (`lruData`) are loaded
		 * through, as BackendMultiSelect's `modelFetch`; `dataModel` only serves the data
		 * search
		 * @default dataModel
		 * @remarks One with other react-query keys than the previous one (another model id
		 *          or cache keys) loads the listed records again through it. A new instance
		 *          of the same model (same keys) does not: it loads the same records.
		 */
		dataModelFetch?: DataModelT;
		/**
		 * Loads the records through the connector's `read` instead of batched lookups: the
		 * selected records, the LRU entries of both fields and the picked group's record. By
		 * default the selected records and the LRU entries are loaded batched, whatever the
		 * models' `enableRequestBatching` says, as in BackendMultiSelect (see its
		 * `disableRequestBatching`), and the picked group's record as its model says.
		 * @default false
		 */
		disableRequestBatching?: boolean;
		/**
		 * The amount of search results to load (`rows` of `groupModel.index` and
		 * `dataModel.index`)
		 * @default 25
		 */
		searchResultLimit?: number;
		/**
		 * Load error event: what the field lists for a selected id whose record fails to
		 * load, as BackendMultiSelect's `onLoadError` (see there); a drop is reported through
		 * `onChange`
		 */
		onLoadError?: BackendMultiSelectProps<DataModelT, DataDataT>["onLoadError"];
		/**
		 * Callback that converts a model entry to a multi selector entry
		 * @param data The record data (overview)
		 * @returns Selector data
		 * @remarks Selector data value must be set to ID. One that throws or rejects for a
		 *          selected record, loaded or from `initialData`, lists it as "Error while
		 *          fetching data", like a record that failed to load. A new function
		 *          converts the listed entries again from the records this field listed or
		 *          loaded for their ids, without a request (an entry a group pick added for
		 *          a record the field has not listed stays as it is). Pass a stable one
		 *          (module level, or useCallback/useMemo on what it reads): a new one on every
		 *          render converts the listed entries on every render.
		 */
		convData: (data: ModelRecord<DataModelT>) => Promise<DataDataT> | DataDataT;
		/**
		 * The debounce time in ms to wait for group searches
		 * @default 500
		 */
		groupSearchDebounceTime?: number;
		/**
		 * The debounce time in ms to wait for data searches
		 * @default 500
		 */
		dataSearchDebounceTime?: number;
		/**
		 * Sort settings for Groups
		 */
		groupSort?: DataGridSortSetting[];
		/**
		 * Sort settings for Data
		 */
		dataSort?: DataGridSortSetting[];
		/**
		 * LRU options for group selector: the recently picked groups, loaded through
		 * `groupModelFetch` (see `disableRequestBatching`)
		 */
		lruGroup?: BackendSingleSelectLruOptions<GroupDataT>;
		/**
		 * LRU options for data selector: the recently picked records, loaded through
		 * `dataModelFetch` as the selected records are (see `disableRequestBatching`)
		 */
		lruData?: BackendMultiSelectLruOptions<DataDataT>;
	};

/**
 * Themable subset of BackendMultiSelectWithTagsProps (used for theme defaultProps)
 * @remarks Excludes the props which are specific to a single instance (models, selection, callbacks)
 */
export type BackendMultiSelectWithTagsThemeProps = DistributiveOmit<
	BackendMultiSelectWithTagsProps<
		ModelUnknown,
		ModelUnknown,
		BaseSelectorData,
		MultiSelectorData
	>,
	| "groupModel"
	| "groupModelFetch"
	| "dataModel"
	| "dataModelFetch"
	| "convGroup"
	| "convData"
	| "getGroupDataEntries"
	| "selected"
	| "selectedEntries"
	| "onChange"
	| "initialData"
	| "lruGroup"
	| "lruData"
>;

/**
 * Backend connected MultiSelectWithTags: the group field searches `groupModel` and a
 * picked group adds the entries `getGroupDataEntries` returns for it; the data field
 * searches `dataModel`. The selection is a list of data record ids, resolved as
 * BackendMultiSelect's. It takes BackendMultiSelect's options: those of a model or a
 * search once per field (`groupModelFetch` and `dataModelFetch`, `groupSort` and
 * `dataSort`, …), `searchResultLimit` and `disableRequestBatching` for both.
 * @remarks Doesn't support custom data
 * @constructor
 */
const BackendMultiSelectWithTags = <
	GroupModelT extends ModelUnknown,
	DataModelT extends ModelUnknown,
	GroupDataT extends BaseSelectorData,
	DataDataT extends MultiSelectorData,
>(
	inProps: BackendMultiSelectWithTagsProps<
		GroupModelT,
		DataModelT,
		GroupDataT,
		DataDataT
	>,
) => {
	const props = useCCThemeProps({
		props: inProps,
		name: "CcBackendMultiSelectWithTags",
	});
	const {
		groupModel,
		groupModelFetch: groupModelFetchProp,
		convGroup,
		getGroupDataEntries,
		dataModel,
		dataModelFetch: dataModelFetchProp,
		convData,
		switchFilterNameData,
		switchFilterNameGroup,
		initialData,
		onChange,
		onLoadError,
		disableRequestBatching,
		searchResultLimit,
		groupSearchDebounceTime,
		dataSearchDebounceTime,
		selected: selectedIds,
		selectedEntries,
		dataSort,
		groupSort,
		lruGroup,
		lruData,
		error,
		busy,
		...selectorProps
	} = props;
	const groupModelFetch = groupModelFetchProp ?? groupModel;
	const dataModelFetch = dataModelFetchProp ?? dataModel;

	const { handleSelect, selected, loadError, loading, convert } =
		useSelectedCache({
			model: dataModel,
			modelFetch: dataModelFetch,
			disableRequestBatching,
			// also passed on to MultiSelectWithTags with the selectorProps
			refreshToken: props.refreshToken,
			modelToSelectorData: convData,
			initialData,
			onSelect: onChange,
			onLoadError,
			selected: selectedIds,
			selectedEntries,
		});

	const loadGroupEntries = useCallback(
		async (data: BaseSelectorData) => {
			return getGroupDataEntries(
				await groupModelFetch.getCached(
					data.value,
					disableRequestBatching ? { batch: false } : undefined,
				),
			);
		},
		[getGroupDataEntries, groupModelFetch, disableRequestBatching],
	);
	const loadGroupOptions = useCallback(
		async (
			query: string,
			switchValue: boolean,
		): Promise<BaseSelectorLoadResult<GroupDataT>> => {
			const [records, meta] = await groupModel.index({
				page: 1,
				rows: searchResultLimit ?? 25,
				quickFilter: query,
				sort: groupSort,
				additionalFilters: switchFilterNameGroup
					? { [switchFilterNameGroup]: switchValue }
					: undefined,
			});
			return {
				options: await Promise.all(
					records.map((record) => Promise.resolve(convGroup(record))),
				),
				total: meta.filteredRows ?? meta.totalRows,
			};
		},
		[
			convGroup,
			groupModel,
			searchResultLimit,
			groupSort,
			switchFilterNameGroup,
		],
	);
	const loadDataOptions = useCallback(
		async (
			query: string,
			switchValue: boolean,
		): Promise<BaseSelectorLoadResult<DataDataT>> => {
			const [records, meta] = await dataModel.index({
				page: 1,
				rows: searchResultLimit ?? 25,
				quickFilter: query,
				sort: dataSort,
				additionalFilters: switchFilterNameData
					? { [switchFilterNameData]: switchValue }
					: undefined,
			});
			return {
				options: await Promise.all(records.map(convert)),
				total: meta.filteredRows ?? meta.totalRows,
			};
		},
		[convert, dataModel, searchResultLimit, dataSort, switchFilterNameData],
	);

	// the LRU entries are looked up as the selected records are: batched, as overview
	// records, unless disableRequestBatching
	const handleLoadGroupRecord = useCallback(
		async (id: string): Promise<GroupDataT> => {
			const [data] = await groupModelFetch.getCached(id, {
				batch: !disableRequestBatching,
				dontReportNotFoundInBatch: true,
			});
			return convGroup(data);
		},
		[groupModelFetch, convGroup, disableRequestBatching],
	);

	const lruGroupConfig: SelectorLruOptions<GroupDataT> | undefined = useMemo(
		() =>
			lruGroup
				? {
						...lruGroup,
						loadData: handleLoadGroupRecord,
					}
				: undefined,
		[lruGroup, handleLoadGroupRecord],
	);

	const handleLoadDataRecord = useCallback(
		async (id: string): Promise<DataDataT> => {
			const [data] = await dataModelFetch.getCached(id, {
				batch: !disableRequestBatching,
				dontReportNotFoundInBatch: true,
			});
			return convert(data);
		},
		[dataModelFetch, convert, disableRequestBatching],
	);

	const lruDataConfig: SelectorLruOptions<DataDataT> | undefined = useMemo(
		() =>
			lruData
				? {
						...lruData,
						loadData: handleLoadDataRecord,
					}
				: undefined,
		[lruData, handleLoadDataRecord],
	);

	const debouncedGroupLoad = useDebouncedLoad(
		loadGroupOptions,
		groupSearchDebounceTime ?? 500,
	);
	const debouncedDataLoad = useDebouncedLoad(
		loadDataOptions,
		dataSearchDebounceTime ?? 500,
	);

	return (
		<MultiSelectWithTags
			{...selectorProps}
			error={error || loadError}
			busy={busy || loading}
			onChange={handleSelect}
			selected={selected}
			loadGroupEntries={loadGroupEntries}
			loadDataOptions={debouncedDataLoad}
			loadGroupOptions={debouncedGroupLoad}
			{...(switchFilterNameGroup || switchFilterNameData
				? { displaySwitch: true as const, switchLabel: props.switchLabel }
				: { displaySwitch: false as const })}
			lruGroup={lruGroupConfig}
			lruData={lruDataConfig}
		/>
	);
};

export default React.memo(
	BackendMultiSelectWithTags,
) as typeof BackendMultiSelectWithTags;
