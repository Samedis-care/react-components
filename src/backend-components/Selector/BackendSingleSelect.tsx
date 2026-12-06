import React, {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import useCCThemeProps from "../../utils/internal/useCCThemeProps";
// From the defining files, not the standalone index: that index loads the DataGrid, whose
// backend filter styles this component, so importing this module first would hand the
// filter an undefined component.
import {
	BaseSelectorData,
	BaseSelectorLoadResult,
	BaseSelectorProps,
	SelectorLruOptions,
} from "../../standalone/Selector/BaseSelector";
import SingleSelect from "../../standalone/Selector/SingleSelect";
import {
	ModelRecord,
	ModelUnknown,
} from "../../backend-integration/Model/Model";
import useCCTranslations from "../../utils/useCCTranslations";
import { DataGridSortSetting } from "../../standalone/DataGrid/DataGrid";
import getSelectedLoadErrorLabel from "./getSelectedLoadErrorLabel";
import getSelectedLoadKey from "./getSelectedLoadKey";
import {
	isSelectedLoadErrorEntry,
	makeSelectedLoadErrorEntry,
} from "./selectedLoadErrorEntry";
import useDebouncedLoad from "./useDebouncedLoad";
import { DistributiveOmit } from "../../utils/distributiveOmit";

/**
 * The `lru` option of BackendSingleSelect: SelectorLruOptions without `loadData`, as the
 * selector loads a remembered id's record itself (through `modelFetch`, else `model`)
 */
export type BackendSingleSelectLruOptions<DataT extends BaseSelectorData> =
	Omit<SelectorLruOptions<DataT>, "loadData">;

/**
 * The switch of a backend single select. `switchLabel` is required while a
 * `switchFilterName` shows the switch: the visible label is its accessible name.
 */
export type BackendSingleSelectSwitchProps = {
	/**
	 * Whether the switch is on when it appears: when the field mounts with
	 * `switchFilterName`, and each time `switchFilterName` is set after none. Changes
	 * while the switch is shown are ignored; from then on the user sets it. Removing
	 * `switchFilterName` turns the switch off.
	 * @default false
	 */
	defaultSwitchValue?: boolean;
} & (
	| {
			/**
			 * Name of the filter a switch above the field sets, e.g. `"include_inactive"` for a
			 * "Show inactive" switch. With it the field shows the switch, and every search sends
			 * `additionalFilters: { [switchFilterName]: true }` to `model.index` while the switch
			 * is on (`false` while it is off), so toggling it reloads the options. A new name
			 * applies from the next search.
			 * @default undefined (no switch, searches send no additionalFilters)
			 */
			switchFilterName?: undefined;
			/**
			 * Label of the switch, which is also its accessible name: pass one with
			 * `switchFilterName`. Ignored without `switchFilterName`.
			 */
			switchLabel?: React.ReactNode;
	  }
	| {
			switchFilterName: string;
			/**
			 * Label of the switch: its visible text and its accessible name.
			 */
			switchLabel: React.ReactNode;
	  }
);

/** Props of BackendSingleSelect */
export type BackendSingleSelectProps<M extends ModelUnknown> = DistributiveOmit<
	BaseSelectorProps<BaseSelectorData, false>,
	| "onLoad"
	| "selected"
	| "onSelect"
	| "lru"
	| "displaySwitch"
	| "switchLabel"
	| "defaultSwitchValue"
> &
	BackendSingleSelectSwitchProps & {
		/**
		 * The model the search lists its options from (`model.index`)
		 */
		model: M;
		/**
		 * The model the selected record and the LRU entries are loaded through (see
		 * `disableRequestBatching`); `model` only serves the search. A `modelFetch` without
		 * the filter of a `model` that leaves records out (e.g. inactive ones) still loads a
		 * selected record the search does not list; the LRU entries, loaded through it too,
		 * can then offer such a record while the search is empty.
		 * @default model
		 * @remarks One with other react-query keys than the previous one (another model id
		 *          or cache keys) loads the shown record again through it. A new instance
		 *          of the same model (same keys) does not: it loads the same records.
		 */
		modelFetch?: M;
		/**
		 * The debounce time for search in ms
		 * @default 500
		 */
		searchDebounceTime?: number;
		/**
		 * Callback that converts the model data to the actual data displayed in the selector
		 * @param modelData The model data
		 * @remarks One that throws or rejects for the selected record, loaded or from
		 *          `initialData`, shows it like a record that failed to load (see
		 *          `onLoadError`). A new function converts the shown entry again from its
		 *          record, without a request (labels built with `t` follow a language
		 *          switch). Pass a stable one (module level, or useCallback/useMemo on what it
		 *          reads): a new one on every render converts the shown entry on every render.
		 */
		modelToSelectorData: (
			modelData: ModelRecord<M>,
		) => Promise<BaseSelectorData> | BaseSelectorData;
		/**
		 * The amount of search results to load (`rows` of `model.index`)
		 * @default 25
		 */
		searchResultLimit?: number;
		/**
		 * Selection change handler: called when the user changes the selection in the field,
		 * and without user action with `null` when `onLoadError` drops the selected id (see
		 * there). While free text is shown, `onSelectFreeSolo("")` comes first (see there).
		 * @param value The id of the new selection, or null
		 */
		onSelect?: (value: string | null) => void;
		/**
		 * The id of the selected record, or null (undefined counts as null). Shown without a
		 * request from the entry just picked in the field (from the list, or the one
		 * `onAddNew` created), a matching `additionalOptions` entry or an `initialData`
		 * record, otherwise loaded through `modelFetch`. Until the record of this id is there,
		 * the field shows the translated "Loading…" (`backend-components.selector.loading`) and
		 * is busy (`aria-busy`, see `busy`), never shows the record of an earlier id, and a
		 * lookup of an earlier id that finishes later is
		 * discarded (also its error: no `onLoadError`, no `onSelect(null)`). An id
		 * `onLoadError` dropped is not shown, also while `selected` keeps it: the field is
		 * empty instead. Not shown while `selectedFreeSolo` is a non-empty string.
		 *
		 * The shown entry follows the props: a new `modelToSelectorData` converts it again
		 * from the record the field listed or loaded for the id, without a request (an
		 * `additionalOptions` entry, and one `onAddNew` returned for a record the field has
		 * not listed, are shown as they are); a `modelFetch` with other react-query keys or
		 * a new `refreshToken` loads it again through `modelFetch.getCached` (not an
		 * `additionalOptions` entry), so an app that changed the record invalidates the
		 * model's queries before it changes `refreshToken`. The field keeps showing the
		 * entry meanwhile.
		 */
		selected: string | null;
		/**
		 * Sort settings
		 */
		sort?: DataGridSortSetting[];
		/**
		 * Records (model format) of selected ids, which are then shown without a request: a
		 * selected id with a record here is converted from it by `modelToSelectorData` once it
		 * is selected, not loaded through `modelFetch`. A conversion that fails shows the id
		 * like a record that failed to load (see `onLoadError`), without a lookup.
		 */
		initialData?: ModelRecord<M>[];
		/**
		 * LRU settings: the recently picked records, loaded through `modelFetch` as the
		 * selected record is (see `disableRequestBatching`)
		 */
		lru?: BackendSingleSelectLruOptions<BaseSelectorData>;
		/**
		 * Load error event: what the field shows for the selected id when its record fails
		 * to load
		 * @param error The error that has been raised while loading, or by `modelToSelectorData`
		 *        while converting the loaded or `initialData` record.
		 *        `isRecordNotFoundError(error)` tells whether the backend has no such record,
		 *        with and without request batching.
		 * @param id The selected id whose record failed to load
		 * @return string Label for entry which failed loading
		 * @return undefined or "" The default label (see remarks)
		 * @return null To remove the entry, for a reference to a record that no longer
		 *         exists (e.g. when `isRecordNotFoundError(error)`): `onSelect(null)`, unless
		 *         `selected` changed meanwhile (a pick, a clear) or the field has unmounted.
		 *         This changes the value without user action, while the field mounts: a form
		 *         (the model renderers) takes `null` as a change of the field and is dirty,
		 *         so its next save unlinks the reference. The field is then empty, also while
		 *         `selected` keeps the id (without `onSelect`, or a parent that does not apply
		 *         `null`). While the field is mounted the id is not looked up or reported
		 *         again, also when `selected` comes back to it (a parent that brings it back,
		 *         such as a form reset to the stored value, keeps it in its value while the
		 *         field is empty), until a new load key (`modelFetch` with other react-query
		 *         keys, a new `refreshToken`) loads it again.
		 * @remarks Without it, the entry is labelled "Unknown entry" if the backend did not
		 *          return its record, else "Error while fetching data". While an entry
		 *          that failed to load is shown, with either label, the field is marked as
		 *          erroneous (`error`, so `aria-invalid="true"`). A record the backend did
		 *          not return is not reported to error tracking.
		 */
		onLoadError?: (error: Error, id: string) => string | null | undefined;
		/**
		 * Loads the records through the connector's `read` instead of batched lookups. By
		 * default the selected record and the LRU entries are loaded batched, whatever the
		 * model's `enableRequestBatching` says: the lookups that start together (also those
		 * of other fields over the same model) go into one `modelFetch.index` request
		 * filtered by `id inSet <ids>`, and the records arrive as overview records, the kind
		 * the search lists. Set it for a model whose index does not support that filter;
		 * `modelToSelectorData` then gets the record `read` returns.
		 * @default false
		 */
		disableRequestBatching?: boolean;
		/**
		 * Free text handler (with `freeSolo`, which requires it: the field throws while
		 * rendering without it). Called with the text the user commits, and with `""` when
		 * the user picks a record or clears the field while free text is shown (before
		 * `onSelect`), so the parent stores either the text or the record. Committing free
		 * text does not call `onSelect`: as the text is shown instead of `selected`, the
		 * parent clears the id itself.
		 * @param value The committed text, or `""` when the free text is replaced
		 */
		onSelectFreeSolo?: (value: string) => void;
		/**
		 * The free text the field shows. While it is a non-empty string it is shown instead
		 * of `selected`; `null`, `undefined` and `""` show `selected`.
		 */
		selectedFreeSolo?: string | null;
	};

/**
 * Themable subset of BackendSingleSelectProps (used for theme defaultProps)
 * @remarks Excludes the props which are specific to a single instance (model, selection,
 *          callbacks), and `freeSolo`, which takes an `onSelectFreeSolo` of the instance
 */
export type BackendSingleSelectThemeProps = DistributiveOmit<
	BackendSingleSelectProps<ModelUnknown>,
	| "model"
	| "modelFetch"
	| "modelToSelectorData"
	| "selected"
	| "onSelect"
	| "initialData"
	| "lru"
	| "freeSolo"
	| "selectedFreeSolo"
	| "onSelectFreeSolo"
>;

/**
 * The entry BackendSingleSelect shows for an id, and what it was made with
 */
interface ShownEntry<M extends ModelUnknown> {
	/**
	 * The entry
	 */
	entry: BaseSelectorData;
	/**
	 * The modelToSelectorData that converted it from the id's record. Null for an entry not
	 * converted from a record (an additionalOptions entry, one that failed to load, one
	 * onAddNew returned for a record the field has not listed): a new modelToSelectorData
	 * leaves it as it is.
	 */
	convertedBy: BackendSingleSelectProps<M>["modelToSelectorData"] | null;
	/**
	 * The load key (getSelectedLoadKey) when it was made: another one loads the entry again.
	 * Null for an additionalOptions entry, which is never loaded.
	 */
	loadKey: string | null;
}

const BackendSingleSelect = <M extends ModelUnknown>(
	inProps: BackendSingleSelectProps<M>,
) => {
	const props = useCCThemeProps({
		props: inProps,
		name: "CcBackendSingleSelect",
	});
	const {
		model,
		modelFetch: modelFetchProp,
		modelToSelectorData,
		searchResultLimit,
		onSelect,
		selected,
		initialData,
		searchDebounceTime,
		sort,
		switchFilterName,
		lru,
		onLoadError,
		additionalOptions,
		disableRequestBatching,
		freeSolo,
		selectedFreeSolo,
		onSelectFreeSolo,
		error,
		busy,
		refreshToken,
		...otherProps
	} = props;
	const modelFetch = modelFetchProp ?? model;
	const loadKey = getSelectedLoadKey(
		modelFetch,
		!disableRequestBatching,
		refreshToken,
	);

	if (freeSolo && !onSelectFreeSolo)
		throw new Error("freeSolo enabled, but no onSelectFreeSolo callback");

	// the entry picked from the list last, shown for its id until the effect below
	// has taken it into the cache, so a pick does not show "Loading…" in between
	const [picked, setPicked] = useState<BaseSelectorData | null>(null);
	const [selectedCache, setSelectedCache] = useState<ShownEntry<M> | null>(
		null,
	);
	// the record of each id this field listed, loaded or converted, by id: a new
	// modelToSelectorData converts the shown entry again from it, without a request
	const recordsById = useRef(new Map<string, ModelRecord<M>>());
	// the ids onLoadError dropped, with the load key of the lookup that dropped each: while
	// one is selected without an entry, the field is empty, also when the parent keeps it
	// (no onSelect, or one that does not apply null). It is looked up again only under
	// another load key, not for a new modelToSelectorData or when selected comes back to it.
	const [droppedIds, setDroppedIds] = useState<ReadonlyMap<string, string>>(
		() => new Map(),
	);

	const { t } = useCCTranslations();

	// converts a record for the list (an option, an LRU entry) and keeps the record, so a
	// pick of its entry can be converted again
	const convert = useCallback(
		async (record: ModelRecord<M>): Promise<BaseSelectorData> => {
			const entry = await modelToSelectorData(record);
			recordsById.current.set(entry.value, record);
			return entry;
		},
		[modelToSelectorData],
	);

	const handleLoad = useCallback(
		async (
			search: string,
			switchValue: boolean,
		): Promise<BaseSelectorLoadResult<BaseSelectorData>> => {
			const [records, meta] = await model.index({
				page: 1,
				rows: searchResultLimit ?? 25,
				sort: sort,
				quickFilter: search,
				additionalFilters: switchFilterName
					? { [switchFilterName]: switchValue }
					: undefined,
			});
			return {
				options: await Promise.all(records.map(convert)),
				total: meta.filteredRows ?? meta.totalRows,
			};
		},
		[model, searchResultLimit, sort, switchFilterName, convert],
	);

	const handleLoadLruRecord = useCallback(
		async (id: string): Promise<BaseSelectorData> => {
			const [data] = await modelFetch.getCached(id, {
				batch: !disableRequestBatching,
				dontReportNotFoundInBatch: true,
			});
			return convert(data);
		},
		[modelFetch, convert, disableRequestBatching],
	);

	const lruConfig: SelectorLruOptions<BaseSelectorData> | undefined = useMemo(
		() =>
			lru
				? {
						...lru,
						loadData: handleLoadLruRecord,
					}
				: undefined,
		[lru, handleLoadLruRecord],
	);

	const handleSelect = useCallback(
		(selected: BaseSelectorData | null) => {
			if (selected && selected.freeSolo) {
				// free solo
				if (onSelectFreeSolo) onSelectFreeSolo(selected.value);
				return;
			}
			// the free text is shown instead of selected: a pick or a clear replaces it, so
			// the parent is told to clear it before it gets the pick
			if (selectedFreeSolo && onSelectFreeSolo) onSelectFreeSolo("");
			setPicked(selected);
			if (onSelect) {
				onSelect(selected ? selected.value : null);
			}
		},
		[onSelect, onSelectFreeSolo, selectedFreeSolo],
	);

	// the entry of selected: taken or loaded once per id, converted again by a new
	// modelToSelectorData and loaded again for a new load key
	useEffect(() => {
		if (selected == null) return;
		// an id onLoadError dropped that has an entry again (picked, or loaded under another
		// load key) is no longer dropped: selected coming back to it looks it up again
		const undrop = () =>
			setDroppedIds((oldDropped) => {
				if (!oldDropped.has(selected)) return oldDropped;
				const newDropped = new Map(oldDropped);
				newDropped.delete(selected);
				return newDropped;
			});
		const cached =
			selectedCache?.entry.value === selected ? selectedCache : null;
		// a modelFetch with other keys or a new refreshToken loads the shown entry again,
		// unless it is an additionalOptions entry
		const reload =
			cached !== null && cached.loadKey !== null && cached.loadKey !== loadKey;
		if (cached) {
			// a new modelToSelectorData converts it again, if it was converted from a record
			const reconvert =
				cached.convertedBy !== null &&
				cached.convertedBy !== modelToSelectorData;
			if (!reload && !reconvert) return;
		} else {
			// no need to fetch additional options
			const additionalOption = additionalOptions?.find(
				(opt) => opt.value === selected,
			);
			if (additionalOption) {
				setSelectedCache({
					entry: additionalOption,
					convertedBy: null,
					loadKey: null,
				});
				return;
			}

			// a pick from the list (or the entry onAddNew created) is shown as picked, without
			// looking it up again; one from the list was converted from a record listed here
			if (picked && picked.value === selected) {
				setSelectedCache({
					entry: picked,
					convertedBy: recordsById.current.has(selected)
						? modelToSelectorData
						: null,
					loadKey,
				});
				setPicked(null);
				undrop();
				return;
			}

			if (droppedIds.get(selected) === loadKey) return;
		}

		// set when selected, modelToSelectorData or the load key change again, or the field
		// unmounts: what is loaded for this id then is discarded, so it can neither replace
		// the entry of the new id or a newer one of this id, nor drop it
		let discarded = false;
		void (async () => {
			let record: ModelRecord<M> | undefined;
			let newEntry: BaseSelectorData;
			try {
				if (cached) {
					// converted again from its record, unless it is loaded again
					if (!reload) record = recordsById.current.get(selected);
				} else {
					// an id with an initialData record is converted from it, not loaded; a
					// conversion that fails is a failed load either way
					record = initialData?.find(
						(record) => record["id" as keyof typeof record] === selected,
					);
				}
				record ??= (
					await modelFetch.getCached(selected, {
						batch: !disableRequestBatching,
						// a record the backend did not return is labelled or dropped here
						dontReportNotFoundInBatch: true,
					})
				)[0];
				newEntry = await modelToSelectorData(record);
			} catch (e) {
				if (discarded) return;
				const label = getSelectedLoadErrorLabel(
					selected,
					e as Error,
					onLoadError,
					t,
				);
				// if we should drop the record...
				if (label === null) {
					// unselect it, and stop showing the entry it had
					setDroppedIds((oldDropped) =>
						new Map(oldDropped).set(selected, loadKey),
					);
					if (cached) setSelectedCache(null);
					if (onSelect) onSelect(null);
					return;
				}
				setSelectedCache({
					entry: makeSelectedLoadErrorEntry(selected, label),
					convertedBy: null,
					loadKey,
				});
				return;
			}
			if (discarded) return;
			recordsById.current.set(selected, record);
			// the entry of the new id replaces the previous one: a field the new entry
			// leaves out (titleTooltip, icon, …) must not keep the previous record's value
			setSelectedCache({
				entry: newEntry,
				convertedBy: modelToSelectorData,
				loadKey,
			});
			undrop();
		})();
		return () => {
			discarded = true;
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [selected, modelToSelectorData, loadKey]);

	// the entry of selected: the cached one only while it is this id's, else one that
	// is known without loading it (just picked, or an additionalOptions entry; the
	// effect above caches it), else null while it loads (shown as "Loading…") or after
	// onLoadError dropped it (shown as an empty field)
	const selectedEntry =
		selected == null
			? null
			: selectedCache?.entry.value === selected
				? selectedCache.entry
				: picked?.value === selected
					? picked
					: (additionalOptions?.find((opt) => opt.value === selected) ?? null);

	// the entry of a record that failed to load names no record: the field is in error
	// while it is shown
	const loadError =
		!selectedFreeSolo &&
		selectedEntry != null &&
		isSelectedLoadErrorEntry(selectedEntry);

	// "Loading…" while the record of selected loads (not for an id onLoadError dropped):
	// the field is busy meanwhile
	const loadingEntry: BaseSelectorData | null =
		!selectedFreeSolo &&
		selected != null &&
		!droppedIds.has(selected) &&
		selectedEntry == null
			? { value: selected, label: t("backend-components.selector.loading") }
			: null;

	const debouncedLoad = useDebouncedLoad(handleLoad, searchDebounceTime ?? 500);

	return (
		<SingleSelect
			{...otherProps}
			error={error || loadError}
			busy={busy || loadingEntry !== null}
			freeSolo={freeSolo}
			onLoad={debouncedLoad}
			{...(switchFilterName
				? { displaySwitch: true as const, switchLabel: props.switchLabel }
				: { displaySwitch: false as const })}
			additionalOptions={additionalOptions}
			refreshToken={refreshToken}
			onSelect={handleSelect}
			selected={
				selectedFreeSolo
					? { value: selectedFreeSolo, label: selectedFreeSolo, freeSolo: true }
					: (loadingEntry ?? selectedEntry)
			}
			lru={lruConfig}
		/>
	);
};

export default React.memo(BackendSingleSelect) as typeof BackendSingleSelect;
