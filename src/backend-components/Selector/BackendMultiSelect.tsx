import React, {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import useCCThemeProps from "../../utils/internal/useCCThemeProps";
// From the defining files, not the standalone index: that index loads the DataGrid, whose
// backend filter styles BackendMultipleSelect (built on this module), so importing either
// module first would hand the filter an undefined component.
import {
	BaseSelectorLoadResult,
	SelectorLruOptions,
} from "../../standalone/Selector/BaseSelector";
import MultiSelect, {
	MultiSelectProps,
	MultiSelectorData,
} from "../../standalone/Selector/MultiSelect";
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
 * The `lru` option of the backend multi selects: SelectorLruOptions without `loadData`,
 * as the selector loads a remembered id's record itself (through `modelFetch`, else
 * `model`)
 */
export type BackendMultiSelectLruOptions<DataT extends MultiSelectorData> =
	Omit<SelectorLruOptions<DataT>, "loadData">;

/**
 * Marks the "Loading…" entry listed for a selected id whose record is still loading. The
 * selector hands it back with the next change like any entry, but it is none: it is not
 * reported in `onSelect`'s `raw` and never replaces a loaded entry.
 */
const LOADING_PLACEHOLDER = Symbol("BackendMultiSelect loading placeholder");

const makeLoadingPlaceholder = (
	value: string,
	label: string,
): MultiSelectorData => {
	const placeholder = { value, label, [LOADING_PLACEHOLDER]: true };
	return placeholder;
};

const isLoadingPlaceholder = (entry: MultiSelectorData): boolean =>
	LOADING_PLACEHOLDER in entry;

/**
 * The switch of a backend multi select. `switchLabel` is required while a
 * `switchFilterName` shows the switch: the visible label is its accessible name.
 */
export type BackendMultiSelectSwitchProps = {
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

/** Props of BackendMultiSelect */
export type BackendMultiSelectProps<
	M extends ModelUnknown,
	DataT extends MultiSelectorData,
> = DistributiveOmit<
	MultiSelectProps<DataT>,
	| "onLoad"
	| "selected"
	| "onSelect"
	| "lru"
	| "displaySwitch"
	| "switchLabel"
	| "defaultSwitchValue"
> &
	BackendMultiSelectSwitchProps & {
		/**
		 * The model the search lists its options from (`model.index`)
		 */
		model: M;
		/**
		 * The model the selected records and the LRU entries are loaded through (see
		 * `disableRequestBatching`); `model` only serves the search. A `modelFetch` without
		 * the filter of a `model` that leaves records out (e.g. inactive ones) still loads
		 * selected records the search does not list; the LRU entries, loaded through it too,
		 * can then offer such a record while the search is empty.
		 * @default model
		 * @remarks One with other react-query keys than the previous one (another model id
		 *          or cache keys) loads the listed records again through it. A new instance
		 *          of the same model (same keys) does not: it loads the same records.
		 */
		modelFetch?: M;
		/**
		 * Loads the records through the connector's `read` instead of batched lookups. By
		 * default the selected records and the LRU entries are loaded batched, whatever the
		 * model's `enableRequestBatching` says: the lookups that start together (also those
		 * of other fields over the same model) go into one `modelFetch.index` request
		 * filtered by `id inSet <ids>`, and the records arrive as overview records, the kind
		 * the search lists. Set it for a model whose index does not support that filter;
		 * `modelToSelectorData` then gets the records `read` returns.
		 * @default false
		 */
		disableRequestBatching?: boolean;
		/**
		 * The debounce time for search in ms
		 * @default 500
		 */
		searchDebounceTime?: number;
		/**
		 * Callback that converts the model data to the actual data displayed in the selector
		 * @param modelData The model data
		 * @remarks One that throws or rejects for a selected record, loaded or from
		 *          `initialData`, lists it like a record that failed to load (see `onLoadError`).
		 *          A new function converts the listed entries again from their records,
		 *          without a request (labels built with `t` follow a language switch). Pass a
		 *          stable one (module level, or useCallback/useMemo on what it reads): a new
		 *          one on every render converts the listed entries on every render.
		 */
		modelToSelectorData: (modelData: ModelRecord<M>) => Promise<DataT> | DataT;
		/**
		 * The amount of search results to load (`rows` of `model.index`)
		 * @default 25
		 */
		searchResultLimit?: number;
		/**
		 * Selection change handler: called when the user changes the selection in the field,
		 * and without user action when `onLoadError` drops selected ids (see there)
		 * @param value The ids of the new selection, in order
		 * @param raw The entries of these ids, in the same order. An id whose record is still
		 *        loading (listed as "Loading…") has no entry yet and is left out, so match the
		 *        entries to the ids by `value`, not by position.
		 */
		onSelect?: (value: string[], raw: DataT[]) => void;
		/**
		 * The ids of the selected records, listed in this order. An id is shown from its
		 * entry in `selectedEntries`, a matching `additionalOptions` entry (never looked up,
		 * never dropped by `onLoadError`), an `initialData` record or an entry picked in this
		 * field without a request, otherwise loaded through `modelFetch`; until then it is
		 * listed as a translated "Loading…" entry, and the field is busy (`aria-busy`, see
		 * `busy`). Each entry is listed as soon as its own record has loaded. An id
		 * `onLoadError` dropped is not listed, also while `selected` keeps it.
		 *
		 * The listed entries follow the props: a new `modelToSelectorData` converts them
		 * again from the records this field listed or loaded for their ids, without a
		 * request (`additionalOptions` entries, and entries of ids whose record it has not
		 * listed, such as a group pick may add, are listed as they are); a `modelFetch`
		 * with other react-query keys or a new `refreshToken` loads them again through
		 * `modelFetch.getCached` (not `additionalOptions` entries), so an app that changed a
		 * record invalidates the model's queries before it changes `refreshToken`. They
		 * stay listed meanwhile.
		 */
		selected: string[];
		/**
		 * The entries of selected ids, for a parent that holds them itself (the CRUD selects
		 * hold the entries of their rows): an id of `selected` with an entry here, by `value`,
		 * is listed with that entry, as it is and as long as it is here, and a change in the
		 * field hands it back to `onSelect` as it is. Nothing is looked up or converted for
		 * such an id, so `initialData`, `onLoadError`, `modelFetch`, `refreshToken` and a new
		 * `modelToSelectorData` don't concern it. An entry whose `value` is not in `selected`
		 * is not listed.
		 * @default undefined (every selected id is resolved as `selected` says)
		 */
		selectedEntries?: DataT[];
		/**
		 * Records (model format) of selected ids, which are then shown without a request: a
		 * selected id with a record here is converted from it by `modelToSelectorData` once it
		 * is selected, not loaded through `modelFetch`. A conversion that fails lists the id
		 * like a record that failed to load (see `onLoadError`), without a lookup.
		 */
		initialData?: ModelRecord<M>[];
		/**
		 * Sort settings
		 */
		sort?: DataGridSortSetting[];
		/**
		 * LRU config: the recently picked records, loaded through `modelFetch` as the
		 * selected records are (see `disableRequestBatching`)
		 */
		lru?: BackendMultiSelectLruOptions<DataT>;
		/**
		 * Load error event: what the field lists for a selected id whose record fails to load
		 * @param error The error that has been raised while loading, or by `modelToSelectorData`
		 *        while converting the loaded or `initialData` record.
		 *        `isRecordNotFoundError(error)` tells whether the backend has no such record,
		 *        with and without request batching.
		 * @param id The selected id whose record failed to load
		 * @return string Label for entry which failed loading
		 * @return undefined or "" The default label (see remarks)
		 * @return null To remove the entry, for a reference to a record that no longer
		 *         exists (e.g. when `isRecordNotFoundError(error)`): `onSelect` reports the
		 *         current selection without its id, so a pick or removal made while it loaded
		 *         is kept (an id picked again meanwhile stays). Not reported once the field
		 *         has unmounted. This changes the value without user action, while the field
		 *         mounts: a form (the model renderers) takes it as a change of the field and
		 *         is dirty, so its next save unlinks the reference. The id is no longer
		 *         listed as soon as its lookup has failed, also while `selected` keeps it
		 *         (without `onSelect`, or a parent that does not apply the report), so the
		 *         next change the user makes reports the selection without it. `onSelect`
		 *         reports it once the lookups that started with it have finished, together
		 *         with the other ids dropped among them, and with the entries they loaded in
		 *         `raw`. While the field is mounted the id is not looked up or reported
		 *         again, also when `selected` keeps it or comes back to it (a parent that
		 *         brings it back, such as a form reset to the stored value, keeps it in its
		 *         value while the field does not list it), until a new load key (`modelFetch`
		 *         with other react-query keys, a new `refreshToken`) loads it again.
		 * @remarks Without it, the entry is labelled "Unknown entry" if the backend did not
		 *          return its record, else "Error while fetching data". While an entry
		 *          that failed to load is listed, with either label, the field is marked as
		 *          erroneous (`error`, so `aria-invalid="true"`). A record the backend did
		 *          not return is not reported to error tracking.
		 */
		onLoadError?: (error: Error, id: string) => string | null | undefined;
	};

/**
 * What an entry listed for a selected id was made with
 */
interface EntryOrigin<M extends ModelUnknown> {
	/**
	 * The modelToSelectorData that converted it from the id's record. Null for an entry not
	 * converted from a record (an additionalOptions entry, one that failed to load, one
	 * picked for an id whose record the field has not listed, such as a group pick may add):
	 * a new modelToSelectorData leaves it as it is.
	 */
	convertedBy: ((modelData: ModelRecord<M>) => unknown) | null;
	/**
	 * The load key (getSelectedLoadKey) when it was made: another one loads the entry again.
	 * Null for an additionalOptions entry, which is never loaded.
	 */
	loadKey: string | null;
}

/** What useSelectedCache returns */
export interface UseSelectedCacheResult<
	M extends ModelUnknown,
	DataT extends MultiSelectorData,
> {
	/**
	 * The entries listed for the selected ids: a "Loading…" one for an id still loading,
	 * none for an id `onLoadError` dropped
	 */
	selected: DataT[];
	/**
	 * Event handler for the selection event: caches the entries and calls `onSelect` with
	 * their ids and the entries, without the "Loading…" ones
	 */
	handleSelect: (selected: DataT[]) => void;
	/**
	 * Whether a selected entry is listed for a record that failed to load (labelled
	 * "Unknown entry", "Error while fetching data" or by `onLoadError`): the field is then
	 * to be marked as erroneous
	 */
	loadError: boolean;
	/**
	 * Whether a selected id is listed as "Loading…" while its record loads: the field is
	 * then to be marked as busy
	 */
	loading: boolean;
	/**
	 * Converts a record for the list (an option, an LRU entry) with modelToSelectorData and
	 * keeps the record, so a pick of its entry is converted again by a new
	 * modelToSelectorData
	 */
	convert: (record: ModelRecord<M>) => Promise<DataT>;
}

/**
 * The display cache of the backend multi selects (BackendMultiSelect,
 * BackendMultipleSelect, BackendMultiSelectWithTags): turns the selected ids into the
 * entries listed for them. An entry comes from `selectedEntries` (as it is, while it is
 * there), `initialData`, `additionalOptions` or a pick (handleSelect), or is loaded
 * through `modelFetch` (default `model`); a record that fails to load is labelled or
 * dropped as `onLoadError` says.
 * @param props The selector's props; only the ones listed in its type are read
 * @returns The listed entries, the selection handler, the load state and the converter
 */
export const useSelectedCache = <
	M extends ModelUnknown,
	DataT extends MultiSelectorData,
>(
	props: Pick<
		BackendMultiSelectProps<M, DataT>,
		| "model"
		| "modelFetch"
		| "disableRequestBatching"
		| "modelToSelectorData"
		| "onSelect"
		| "selected"
		| "selectedEntries"
		| "initialData"
		| "onLoadError"
		| "additionalOptions"
		| "refreshToken"
	>,
): UseSelectedCacheResult<M, DataT> => {
	const {
		model,
		disableRequestBatching,
		modelToSelectorData,
		onSelect,
		selected,
		selectedEntries,
		initialData,
		onLoadError,
		additionalOptions,
		refreshToken,
	} = props;
	const modelFetch = props.modelFetch ?? model;
	const loadKey = getSelectedLoadKey(
		modelFetch,
		!disableRequestBatching,
		refreshToken,
	);

	// the entries the parent holds, by value: listed as they are, never looked up
	const givenEntries = useMemo(
		() => new Map(selectedEntries?.map((entry) => [entry.value, entry])),
		[selectedEntries],
	);
	const [selectedCache, setSelectedCache] = useState<Record<string, DataT>>({});
	// the ids onLoadError dropped, with the load key of the lookup that dropped each: not
	// listed while they are selected without an entry, also when the selection is not
	// updated (no onSelect, or a parent that keeps them), and looked up again only under
	// another load key
	const [droppedIds, setDroppedIds] = useState<ReadonlyMap<string, string>>(
		() => new Map(),
	);
	// the record of each id this field listed, loaded or converted, by id: a new
	// modelToSelectorData converts the listed entries again from them, without a request
	const recordsById = useRef(new Map<string, ModelRecord<M>>());
	// what each entry in the cache was made with; "Loading…" placeholders have no origin
	const origins = useRef(new WeakMap<MultiSelectorData, EntryOrigin<M>>());
	// counts the lookups that listed an entry made with props that changed while it
	// loaded: the effect below then makes it again
	const [revision, setRevision] = useState(0);
	// the selection, load key and parent's entries the effect below last ran for: ids
	// without an entry are looked up for a new selection, load key or set of the parent's
	// entries (those onLoadError dropped only under another load key); when only
	// modelToSelectorData (or the revision) changed, they are loading already or
	// onLoadError dropped them
	const lastRun = useRef<{
		selected: string[];
		loadKey: string;
		givenEntries: ReadonlyMap<string, DataT>;
	} | null>(null);

	// the selection, entries, handler and props of the latest render: a drop by
	// onLoadError removes its ids from this selection, not from the one its lookup
	// started with
	const latest = useRef({
		selected,
		selectedCache,
		onSelect,
		additionalOptions,
		modelToSelectorData,
		loadKey,
	});
	latest.current = {
		selected,
		selectedCache,
		onSelect,
		additionalOptions,
		modelToSelectorData,
		loadKey,
	};
	// whether an entry was made with the current modelToSelectorData and load key, as far
	// as they concern it (an entry without origin is a placeholder: it is being loaded)
	const isCurrent = useCallback((entry: MultiSelectorData): boolean => {
		const origin = origins.current.get(entry);
		return (
			!origin ||
			((origin.convertedBy === null ||
				origin.convertedBy === latest.current.modelToSelectorData) &&
				(origin.loadKey === null || origin.loadKey === latest.current.loadKey))
		);
	}, []);
	// lookups that end after unmount neither report a drop nor fill the cache
	const mounted = useRef(false);
	useEffect(() => {
		mounted.current = true;
		return () => {
			mounted.current = false;
		};
	}, []);

	const { t } = useCCTranslations();

	const convert = useCallback(
		async (record: ModelRecord<M>): Promise<DataT> => {
			const entry = await modelToSelectorData(record);
			recordsById.current.set(entry.value, record);
			return entry;
		},
		[modelToSelectorData],
	);

	const handleSelect = useCallback(
		(selected: DataT[]) => {
			// a picked entry is made with the current props: one from the list was converted
			// from a record listed here, an additionalOptions entry is never loaded
			selected.forEach((entry) => {
				if (isLoadingPlaceholder(entry) || origins.current.has(entry)) return;
				const { additionalOptions, modelToSelectorData, loadKey } =
					latest.current;
				const isOption = !!additionalOptions?.some(
					(option) => option.value === entry.value,
				);
				origins.current.set(entry, {
					convertedBy:
						!isOption && recordsById.current.has(entry.value)
							? modelToSelectorData
							: null,
					loadKey: isOption ? null : loadKey,
				});
			});
			setSelectedCache((cache) => {
				const newCache = { ...cache };
				selected.forEach((entry) => {
					// a placeholder handed back keeps its id from being looked up twice, but
					// never replaces the entry that loaded meanwhile (a group pick reports late)
					if (isLoadingPlaceholder(entry) && entry.value in newCache) return;
					newCache[entry.value] = entry;
				});
				return newCache;
			});
			if (onSelect) {
				onSelect(
					selected.map((entry) => entry.value),
					selected.filter((entry) => !isLoadingPlaceholder(entry)),
				);
			}
		},
		[onSelect],
	);

	// fetch missing data entries, convert the entries made with another
	// modelToSelectorData again and load those made with another load key again. Each
	// entry is listed, and each id onLoadError drops leaves the list, as soon as its own
	// lookup has finished, not when the slowest one has.
	useEffect(() => {
		const loadMissing =
			lastRun.current?.selected !== selected ||
			lastRun.current.loadKey !== loadKey ||
			lastRun.current.givenEntries !== givenEntries;
		lastRun.current = { selected, loadKey, givenEntries };
		void (async () => {
			// the entries this run made, by id: onSelect's raw holds them before they render
			const newCache: Record<string, DataT | MultiSelectorData> = {};
			// the ids onLoadError dropped in this run
			const dropped: string[] = [];
			// lists the entry made for an id: one made with props that changed while it
			// loaded does not replace one made with the current props (it does replace
			// "Loading…"), and is made again. Lookups that end after unmount do not fill the
			// cache.
			const show = (value: string, entry: DataT | MultiSelectorData) => {
				newCache[value] = entry;
				if (!mounted.current) return;
				setSelectedCache((oldCache) => {
					const old = oldCache[value] as DataT | undefined;
					if (
						old &&
						!isLoadingPlaceholder(old) &&
						isCurrent(old) &&
						!isCurrent(entry)
					)
						return oldCache;
					return { ...oldCache, [value]: entry as DataT };
				});
				if (!isCurrent(entry)) setRevision((oldRevision) => oldRevision + 1);
			};
			// an id onLoadError dropped is no longer listed: neither as "Loading…" nor with
			// the entry it had when its lookup started (one loaded again), unless it was
			// picked again meanwhile. It is reported once every lookup of this run finished.
			const hide = (value: string) => {
				dropped.push(value);
				if (!mounted.current) return;
				const entry = selectedCache[value] as DataT | undefined;
				if (entry)
					setSelectedCache((oldCache) => {
						if (oldCache[value] !== entry) return oldCache;
						const nextCache = { ...oldCache };
						delete nextCache[value];
						return nextCache;
					});
				setDroppedIds((oldDropped) => new Map(oldDropped).set(value, loadKey));
			};
			// an additionalOptions entry is not a record: listed as it is, never looked up
			additionalOptions?.forEach((option) => {
				if (
					selected.includes(option.value) &&
					!(option.value in selectedCache)
				) {
					origins.current.set(option, { convertedBy: null, loadKey: null });
					show(option.value, option);
				}
			});
			// an id with an entry of the parent is listed with it: neither looked up nor
			// converted again
			const isIdNotInCache = (value: string): boolean =>
				!givenEntries.has(value) &&
				!(value in selectedCache) &&
				!(value in newCache);
			// an id onLoadError dropped is looked up again only under another load key, not
			// while selected keeps it or comes back to it
			const missing = loadMissing
				? selected.filter(
						(value) =>
							isIdNotInCache(value) && droppedIds.get(value) !== loadKey,
					)
				: [];
			// listed entries made with props that changed since
			const outdated = selected.filter(
				(value) =>
					!givenEntries.has(value) &&
					value in selectedCache &&
					!isCurrent(selectedCache[value]),
			);
			const lookUp = async (value: string) =>
				(
					await modelFetch.getCached(value, {
						batch: !disableRequestBatching,
						// a record the backend did not return is labelled or dropped here
						dontReportNotFoundInBatch: true,
					})
				)[0];
			const convertSelected = async (
				value: string,
				record: ModelRecord<M>,
			): Promise<DataT> => {
				const entry = await modelToSelectorData(record);
				recordsById.current.set(value, record);
				origins.current.set(entry, {
					convertedBy: modelToSelectorData,
					loadKey,
				});
				return entry;
			};
			// the entry of an id whose record failed to load, or null to drop the id
			const failedEntry = (value: string, e: unknown) => {
				const label = getSelectedLoadErrorLabel(
					value,
					e as Error,
					onLoadError,
					t,
				);
				if (label === null) return null;
				const entry = makeSelectedLoadErrorEntry(value, label);
				origins.current.set(entry, { convertedBy: null, loadKey });
				return entry;
			};
			await Promise.all([
				...missing.map(async (value) => {
					try {
						// an id with an initialData record is converted from it, any other loaded;
						// a conversion that fails is a failed load either way
						const record =
							initialData?.find(
								(record) => (record as Record<"id", string>).id === value,
							) ?? (await lookUp(value));
						show(value, await convertSelected(value, record));
					} catch (e) {
						const entry = failedEntry(value, e);
						if (entry) show(value, entry);
						else hide(value);
					}
				}),
				...outdated.map(async (value) => {
					const origin = origins.current.get(selectedCache[value]);
					const reload = origin?.loadKey != null && origin.loadKey !== loadKey;
					try {
						// converted again from its record, unless it is loaded again
						const record =
							(!reload && recordsById.current.get(value)) ||
							(await lookUp(value));
						show(value, await convertSelected(value, record));
					} catch (e) {
						const entry = failedEntry(value, e);
						if (entry) show(value, entry);
						else hide(value);
					}
				}),
			]);

			if (!mounted.current || dropped.length === 0) return;

			// the ids onLoadError dropped leave the current selection, so a pick or removal
			// made while they loaded is kept; an id picked again meanwhile has a new entry and
			// stays. Reported together, once every lookup has finished, so that raw holds the
			// entries this run made.
			const current = latest.current;
			const newSelection = current.selected.filter((id) => {
				if (!dropped.includes(id)) return true;
				const entry = current.selectedCache[id] as DataT | undefined;
				return (
					entry !== undefined &&
					!isLoadingPlaceholder(entry) &&
					entry !== selectedCache[id]
				);
			});
			if (current.onSelect && newSelection.length < current.selected.length) {
				// a second drop before the parent has rendered this one starts from it
				latest.current = { ...current, selected: newSelection };
				current.onSelect(
					newSelection,
					newSelection
						.map((id) => newCache[id] ?? current.selectedCache[id])
						.filter(
							(entry): entry is DataT =>
								entry !== undefined && !isLoadingPlaceholder(entry),
						),
				);
			}
		})();
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [selected, givenEntries, modelToSelectorData, loadKey, revision]);

	// stable identity: a new array on every render makes the selector reset its search
	const selectedData = useMemo(
		(): DataT[] =>
			selected
				// an id onLoadError dropped is left out until it has an entry: one of the
				// parent, a pick from the list, or a lookup under another load key that loads
				// or labels it
				.filter((value) => {
					if (!droppedIds.has(value)) return true;
					const entry = givenEntries.get(value) ?? selectedCache[value];
					return entry !== undefined && !isLoadingPlaceholder(entry);
				})
				// the parent's entry wins over the one cached for its id
				.map(
					(value) =>
						givenEntries.get(value) ??
						selectedCache[value] ??
						(makeLoadingPlaceholder(
							value,
							t("backend-components.selector.loading"),
						) as DataT),
				),
		[selected, givenEntries, selectedCache, droppedIds, t],
	);

	return {
		selected: selectedData,
		handleSelect,
		loadError: selectedData.some(isSelectedLoadErrorEntry),
		loading: selectedData.some(isLoadingPlaceholder),
		convert,
	};
};

/**
 * Themable subset of BackendMultiSelectProps (used for theme defaultProps)
 * @remarks Excludes the props which are specific to a single instance (model, selection, callbacks)
 */
export type BackendMultiSelectThemeProps = DistributiveOmit<
	BackendMultiSelectProps<ModelUnknown, MultiSelectorData>,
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
 * Backend connected MultiSelect
 * @remarks Doesn't support custom data
 * @constructor
 */
const BackendMultiSelect = <
	M extends ModelUnknown,
	DataT extends MultiSelectorData,
>(
	inProps: BackendMultiSelectProps<M, DataT>,
) => {
	const props = useCCThemeProps({
		props: inProps,
		name: "CcBackendMultiSelect",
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
		<MultiSelect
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

export default React.memo(BackendMultiSelect) as typeof BackendMultiSelect;
