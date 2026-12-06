import React, { useCallback, useMemo } from "react";
import useCCThemeProps from "../../utils/internal/useCCThemeProps";
// From the defining files, not the standalone index: that index loads the DataGrid, whose
// backend filter styles this component, so importing this module first would hand the
// filter an undefined component.
import BaseSelector, {
	BaseSelectorLoadResult,
	BaseSelectorProps,
	SelectorLruOptions,
} from "../../standalone/Selector/BaseSelector";
import { MultiSelectorData } from "../../standalone/Selector/MultiSelect";
import { ModelUnknown } from "../../backend-integration/Model/Model";
import {
	BackendMultiSelectProps,
	useSelectedCache,
} from "./BackendMultiSelect";
import useDebouncedLoad from "./useDebouncedLoad";
import { DistributiveOmit } from "../../utils/distributiveOmit";

/**
 * Props of BackendMultipleSelect: BackendMultiSelect's (see there; the selection is
 * resolved the same way), with BaseSelector's `classes`. The props of BackendMultiSelect's
 * list of selected entries (`selectedEntryRenderer`, `selectedSort`, `confirmDelete`,
 * `added`, `removed`, `readOnly`) are left out: the selection is shown in the field.
 */
export type BackendMultipleSelectProps<
	M extends ModelUnknown,
	DataT extends MultiSelectorData,
> = DistributiveOmit<
	BackendMultiSelectProps<M, DataT>,
	| "classes"
	| "readOnly"
	| "selectedEntryRenderer"
	| "selectedSort"
	| "confirmDelete"
	| "added"
	| "removed"
> &
	Pick<BaseSelectorProps<DataT, true>, "classes">;

/**
 * Themable subset of BackendMultipleSelectProps (used for theme defaultProps)
 * @remarks Excludes the props which are specific to a single instance (model, selection, callbacks)
 */
export type BackendMultipleSelectThemeProps = DistributiveOmit<
	BackendMultipleSelectProps<ModelUnknown, MultiSelectorData>,
	| "model"
	| "modelFetch"
	| "modelToSelectorData"
	| "selected"
	| "selectedEntries"
	| "onSelect"
	| "initialData"
	| "lru"
>;

/**
 * Backend connected BaseSelector with multiple=true
 * @constructor
 */
const BackendMultipleSelect = <
	M extends ModelUnknown,
	DataT extends MultiSelectorData,
>(
	inProps: BackendMultipleSelectProps<M, DataT>,
) => {
	const props = useCCThemeProps({
		props: inProps,
		name: "CcBackendMultipleSelect",
	});
	const {
		model,
		disableRequestBatching,
		// eslint-disable-next-line @typescript-eslint/no-unused-vars
		modelToSelectorData,
		searchResultLimit,
		// eslint-disable-next-line @typescript-eslint/no-unused-vars
		onSelect,
		// eslint-disable-next-line @typescript-eslint/no-unused-vars
		selected: selectedIds,
		// eslint-disable-next-line @typescript-eslint/no-unused-vars
		selectedEntries,
		// eslint-disable-next-line @typescript-eslint/no-unused-vars
		initialData,
		searchDebounceTime,
		sort,
		switchFilterName,
		lru,
		error,
		busy,
		...otherProps
	} = props;
	const modelFetch = props.modelFetch ?? model;

	const { selected, handleSelect, loadError, loading, convert } =
		useSelectedCache(props);

	const handleLoad = useCallback(
		async (
			search: string,
			switchValue: boolean,
		): Promise<BaseSelectorLoadResult<DataT>> => {
			const [records, meta] = await model.index({
				page: 1,
				rows: searchResultLimit ?? 25,
				quickFilter: search,
				sort: sort,
				additionalFilters: switchFilterName
					? { [switchFilterName]: switchValue }
					: undefined,
			});
			return {
				options: await Promise.all(records.map(convert)),
				total: meta.filteredRows ?? meta.totalRows,
			};
		},
		[model, convert, searchResultLimit, sort, switchFilterName],
	);

	const handleLoadLruRecord = useCallback(
		async (id: string): Promise<DataT> => {
			const [data] = await modelFetch.getCached(id, {
				batch: !disableRequestBatching,
				dontReportNotFoundInBatch: true,
			});
			return convert(data);
		},
		[disableRequestBatching, modelFetch, convert],
	);

	const lruConfig: SelectorLruOptions<DataT> | undefined = useMemo(
		() =>
			lru
				? {
						...lru,
						loadData: handleLoadLruRecord,
					}
				: undefined,
		[lru, handleLoadLruRecord],
	);

	const debouncedLoad = useDebouncedLoad(handleLoad, searchDebounceTime ?? 500);
	return (
		<BaseSelector<DataT, true>
			multiple={true}
			{...otherProps}
			error={error || loadError}
			busy={busy || loading}
			onLoad={debouncedLoad}
			onSelect={handleSelect}
			selected={selected}
			{...(switchFilterName
				? { displaySwitch: true as const, switchLabel: props.switchLabel }
				: { displaySwitch: false as const })}
			lru={lruConfig}
		/>
	);
};

export default React.memo(
	BackendMultipleSelect,
) as typeof BackendMultipleSelect;
