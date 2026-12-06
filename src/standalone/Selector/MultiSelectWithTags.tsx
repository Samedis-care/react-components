import React, {
	useCallback,
	useEffect,
	useId,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { Box, styled, Typography } from "@mui/material";
import useCCThemeProps from "../../utils/internal/useCCThemeProps";
import SingleSelect from "../../standalone/Selector/SingleSelect";
import MultiSelectWithoutGroup, {
	MultiSelectWithoutGroupProps,
} from "./MultiSelectWithoutGroup";
import {
	BaseSelectorData,
	BaseSelectorLoadHandler,
	SelectorLruOptions,
} from "./BaseSelector";
import uniqueArray from "../../utils/uniqueArray";
import Loader from "../Loader";
import { MultiSelectorData } from "./MultiSelect";
import combineClassNames from "../../utils/combineClassNames";
import { labelWithDirtyMarker } from "../UIKit/MuiFieldState";
import useCCTranslations from "../../utils/useCCTranslations";
import { DistributiveOmit } from "../../utils/distributiveOmit";
import visuallyHidden from "../../utils/internal/visuallyHidden";

export type MultiSelectWithTagsProps<
	DataT extends MultiSelectorData,
	GroupT extends BaseSelectorData,
> = DistributiveOmit<
	MultiSelectWithoutGroupProps<DataT>,
	// additionalOptions is not offered: this renders two selectors, so which one the
	// entries belong to is ambiguous - better absent than silently ignored
	| "additionalOptions"
	| "classes"
	| "filterIds"
	| "onChange"
	| "dataOptions"
	| "setDataOptions"
	| "label"
> & {
	// UI Props
	/**
	 * Title of the control, shown above both fields; names the group they form
	 * for assistive technology
	 */
	title: string;
	/**
	 * Does the selection differ from the server-side value?
	 * @remarks Presentational only; set by the form engine from `RenderParams.dirty`.
	 */
	dirty?: boolean;
	/**
	 * Focus the group selector, the first input, when the control mounts
	 */
	autoFocus?: boolean;
	/**
	 * Label above search bar
	 */
	searchInputLabel?: string;
	/**
	 * Ids of data entries (compared by `getIdOfData`) to keep out of the selection: the
	 * data field doesn't offer them, and a group pick doesn't add them, so the group counts
	 * as fully selected without them. An entry that is selected already stays selected.
	 * The group field's options are not filtered by it.
	 */
	filterIds?: string[] | undefined;
	/**
	 * Accessible name of the group field, the field whose pick adds all
	 * entries of a group. Read by screen readers, not shown. An empty string
	 * uses the default as well.
	 * @default "Add all entries of a group", translated
	 */
	groupInputLabel?: string;
	/**
	 * Custom styles for multi select without groups
	 */
	subClasses?: {
		dataSelector: MultiSelectWithoutGroupProps<DataT>["classes"];
	};
	/**
	 * Change event callback: called after a pick or removal in the data field, and after a
	 * group pick once `loadGroupEntries` has returned. A group's entries are appended to
	 * the selection as it is then (the latest `selected`, so a removal or pick made while
	 * they load is kept), without the entries listed in `filterIds` (as it is then); an
	 * entry that is selected already (by `getIdOfData`) stays as it is.
	 * @param data The currently selected entries. This should be feed back to selected prop
	 */
	onChange?: (data: DataT[]) => void;
	// Required callbacks
	/**
	 * Callback which loads the data entries for the given group
	 * @remarks While they load, the control is busy (`aria-busy`) and the group
	 * field is read-only: it keeps focus, but nothing can be typed or picked.
	 * An entry of `removed` among them (the same id, see `getIdOfData`; `removed` as it is
	 * when they arrive) is selected again as the entry of `removed`, so that `onChange`
	 * restores it rather than adding it anew.
	 * The group field leaves a picked group out of its options and its last used groups
	 * while all of the entries this returned for the group, without those in `filterIds`,
	 * are in `selected` (by `getIdOfData`), whether by this pick or otherwise. A group it
	 * returned no such entries for stays offered.
	 * @param group The group which was selected
	 * @returns The data entries to add for this group
	 */
	loadGroupEntries: (group: GroupT) => DataT[] | Promise<DataT[]>;
	/**
	 * Search callback which is called to load available data entries
	 */
	loadDataOptions: BaseSelectorLoadHandler<DataT>;
	/**
	 * Search callback which is called to load available group entries
	 * @remarks Called with the search text and the switch state (`displaySwitch`), like
	 * `loadDataOptions`: toggling the switch loads the options of both fields again.
	 */
	loadGroupOptions: BaseSelectorLoadHandler<GroupT>;
	/**
	 * LRU options for group
	 * @remarks A group the group field leaves out of its options (see
	 * `loadGroupEntries`) is left out of the last used groups too.
	 */
	lruGroup?: SelectorLruOptions<GroupT>;
	/**
	 * LRU options for data
	 */
	lruData?: SelectorLruOptions<DataT>;
	/**
	 * custom CSS class to apply to root
	 */
	className?: string;
	/**
	 * Custom CSS classes
	 */
	classes?: Partial<Record<MultiSelectWithTagsClassKey, string>>;
};

interface PickedGroup {
	/**
	 * ID of the Group
	 */
	group: string;
	/**
	 * IDs of the entries loadGroupEntries returned for it, those in filterIds included
	 */
	items: string[];
}

const Root = styled("div", { name: "CcMultiSelectWithTags", slot: "root" })({
	position: "relative",
});

const GroupInputLabel = styled("label", {
	name: "CcMultiSelectWithTags",
	slot: "groupInputLabel",
})(visuallyHidden);

const LoadOverlay = styled("div", {
	name: "CcMultiSelectWithTags",
	slot: "loadOverlay",
})({
	position: "absolute",
	top: 0,
	left: 0,
	right: 0,
	bottom: 0,
	zIndex: 9999,
	backgroundColor: "rgba(255,255,255,.3)",
	transition: "opacity 500ms cubic-bezier(0.4, 0, 0.2, 1) 500ms",
});

/**
 * Slots of MultiSelectWithTags (theme `CcMultiSelectWithTags`, `classes`):
 * - `root`: the outer element, a group named by the title
 * - `loadOverlay`: the overlay shown while a group's entries load
 * - `groupInputLabel`: the visually hidden label of the group field
 */
export type MultiSelectWithTagsClassKey =
	"root" | "loadOverlay" | "groupInputLabel";

const MultiSelectWithTags = <
	DataT extends MultiSelectorData,
	GroupT extends BaseSelectorData,
>(
	inProps: MultiSelectWithTagsProps<DataT, GroupT>,
) => {
	const props = useCCThemeProps({
		props: inProps,
		name: "CcMultiSelectWithTags",
	});
	const {
		title,
		dirty,
		autoFocus,
		searchInputLabel,
		groupInputLabel,
		selected,
		added,
		removed,
		disabled,
		busy,
		autocompleteId,
		enableIcons,
		noOptionsText,
		loadingText,
		openText,
		closeText,
		forceQuery,
		startTypingToSearchText,
		loadGroupEntries,
		loadGroupOptions,
		loadDataOptions,
		onChange,
		openInfo,
		getIdOfData,
		lruGroup,
		lruData,
		sortCompareFn,
		className,
		classes,
		filterIds,
	} = props;

	const { t } = useCCTranslations();
	const id = useId();
	const titleId = `${id}-title`;
	const groupFieldId = `${autocompleteId || id}-group-select`;

	const switchShown = !!props.displaySwitch;
	const defaultSwitchValue = !!(switchShown && props.defaultSwitchValue);
	const [pickedGroups, setPickedGroups] = useState<PickedGroup[]>([]);
	const [switchValue, setSwitchValue] = useState<boolean>(defaultSwitchValue);
	// hiding the switch turns its filter off, and showing it starts it at
	// defaultSwitchValue again. Reset while rendering, not in an effect, so the loads this
	// render starts (e.g. for a new selection) already get the new value.
	const [switchWasShown, setSwitchWasShown] = useState(switchShown);
	if (switchWasShown !== switchShown) {
		setSwitchWasShown(switchShown);
		setSwitchValue(defaultSwitchValue);
	}
	const [loadingGroupRecords, setLoadingGroupRecords] = useState(false);
	const getIdDefault = useCallback((data: DataT) => data.value, []);
	const getId = getIdOfData ?? getIdDefault;
	const rootRef = useRef<HTMLDivElement>(null);
	/** pointerType of the last press in the control, null after a key press */
	const lastPointerTypeRef = useRef<string | null>(null);
	/** the group field gets focus back after a group pick, see handleGroupSelect */
	const keepGroupFocusRef = useRef(false);
	const getGroupInput = useCallback(
		() => rootRef.current?.ownerDocument.getElementById(groupFieldId) ?? null,
		[groupFieldId],
	);
	// autoFocus applies when the control mounts: the group field remounts later (its
	// refreshToken, after a group pick or a switch toggle) and must not take focus then
	const [groupAutoFocus, setGroupAutoFocus] = useState(!!autoFocus);
	useEffect(() => setGroupAutoFocus(false), []);

	// The picked groups the group field hides: those whose entries, without the ones in
	// filterIds, are all selected. A group without such entries stays offered. Follows the
	// props of this render, so a pick the parent didn't apply, a removal or a filterIds
	// change shows at once. As JSON, so that the group field's props stay the same while
	// the hidden groups do.
	const selectedIds = new Set(selected.map(getId));
	const hiddenGroupsJson = JSON.stringify(
		pickedGroups
			.filter(({ items }) => {
				const entries = items.filter((item) => !filterIds?.includes(item));
				return (
					entries.length > 0 && entries.every((item) => selectedIds.has(item))
				);
			})
			.map(({ group }) => group),
	);
	const hiddenGroupIds = useMemo(
		() => JSON.parse(hiddenGroupsJson) as string[],
		[hiddenGroupsJson],
	);

	// The selection, removed entries, filterIds and handlers of the latest render. A group's
	// entries are merged into the selection as it is when they arrive and reported to the
	// onChange passed last, so a removal or a pick made while they load is kept, and an
	// entry the caller replaced meanwhile (a loading placeholder by its record) is reported
	// as the replacement.
	const latest = useRef({ selected, removed, filterIds, onChange, getId });
	latest.current = { selected, removed, filterIds, onChange, getId };

	const handleGroupSelect = useCallback(
		async (selectedGroup: GroupT | null) => {
			if (!selectedGroup || !latest.current.onChange) return;
			// the pick blurs the group field, and the reload after the load replaces it, so
			// it gets focus back; not after a touch, whose blur closes the on-screen keyboard
			const groupInput = getGroupInput();
			keepGroupFocusRef.current =
				lastPointerTypeRef.current !== "touch" &&
				!!groupInput &&
				groupInput === groupInput.ownerDocument.activeElement;
			try {
				setLoadingGroupRecords(true);
				const loadedEntries = await loadGroupEntries(selectedGroup);
				const { selected, removed, filterIds, onChange, getId } =
					latest.current;
				if (!onChange) return;
				// the entries the caller keeps out of the selection (filterIds) are not added,
				// and the group counts as fully selected without them; a removed entry comes
				// back as itself: a caller with pending changes restores it
				const groupEntries = loadedEntries
					.filter((entry) => !filterIds?.includes(getId(entry)))
					.map(
						(entry) =>
							removed?.find((other) => getId(other) === getId(entry)) ?? entry,
					);
				const combinedArray = [...selected, ...groupEntries];
				// with all of its entries, so that a later filterIds change decides anew whether
				// the group is hidden; a group picked again replaces its earlier entries
				setPickedGroups((prev) => [
					...prev.filter(({ group }) => group !== selectedGroup.value),
					{ group: selectedGroup.value, items: loadedEntries.map(getId) },
				]);
				onChange(
					uniqueArray(
						combinedArray
							.map(getId)
							.map(
								(value) =>
									combinedArray.find(
										(entry) => getId(entry) === value,
									) as DataT,
							),
					),
				);
			} finally {
				setLoadingGroupRecords(false);
			}
		},
		[loadGroupEntries, getGroupInput],
	);

	// gives focus back to the group field after a group pick, but only from the page:
	// focus the user moved elsewhere during the load stays there
	useLayoutEffect(() => {
		if (!keepGroupFocusRef.current) return;
		const groupInput = getGroupInput();
		const active = groupInput?.ownerDocument.activeElement;
		if (groupInput && (!active || active === groupInput.ownerDocument.body))
			groupInput.focus();
		if (!loadingGroupRecords) keepGroupFocusRef.current = false;
	});

	const handleKeyDownCapture = useCallback(
		(evt: React.KeyboardEvent) => {
			lastPointerTypeRef.current = null;
			// the group field is read-only while a group loads: no key opens its list or picks
			if (loadingGroupRecords && evt.target === getGroupInput())
				evt.stopPropagation();
		},
		[loadingGroupRecords, getGroupInput],
	);

	const handlePointerDownCapture = useCallback((evt: React.PointerEvent) => {
		lastPointerTypeRef.current = evt.pointerType;
	}, []);

	const loadGroupOptionsAndProcess = useCallback(
		async (query: string) => {
			const result = await loadGroupOptions(query, switchValue);
			const options = result.options.filter(
				(group) => !hiddenGroupIds.includes(group.value),
			);
			return {
				options,
				// total has to count the same population as options, otherwise dropping the
				// already selected groups would report a truncation which isn't there
				total:
					result.total != null
						? result.total - (result.options.length - options.length)
						: undefined,
			};
		},
		[loadGroupOptions, hiddenGroupIds, switchValue],
	);

	return (
		<Root
			ref={rootRef}
			className={combineClassNames([className, classes?.root])}
			role={"group"}
			aria-labelledby={titleId}
			aria-busy={loadingGroupRecords || !!busy}
			onKeyDownCapture={handleKeyDownCapture}
			onPointerDownCapture={handlePointerDownCapture}
		>
			<LoadOverlay
				className={classes?.loadOverlay}
				style={
					loadingGroupRecords
						? { visibility: "visible", opacity: 1 }
						: { visibility: "hidden", opacity: 0 }
				}
			>
				<Loader />
			</LoadOverlay>
			<Typography id={titleId} variant={"caption"} color={"textSecondary"}>
				{labelWithDirtyMarker(title, dirty)}
			</Typography>
			<GroupInputLabel
				id={`${groupFieldId}-label`}
				htmlFor={groupFieldId}
				className={classes?.groupInputLabel}
			>
				{groupInputLabel ||
					t("standalone.selector.multi-select-with-tags.group-input-label")}
			</GroupInputLabel>
			<SingleSelect
				autocompleteId={groupFieldId}
				selected={null}
				onSelect={handleGroupSelect}
				// the options load again when the hidden groups change, and when the switch is
				// toggled: it filters the group options too, as it filters the data field's
				refreshToken={`${hiddenGroupsJson} ${switchValue}`}
				onLoad={loadGroupOptionsAndProcess}
				// leaves the hidden groups out of the last used groups; the options are
				// filtered by loadGroupOptionsAndProcess already, which corrects the total
				filterIds={hiddenGroupIds}
				disabled={disabled}
				disableSearch={loadingGroupRecords}
				enableIcons={enableIcons}
				noOptionsText={noOptionsText}
				loadingText={loadingText}
				openText={openText}
				closeText={closeText}
				forceQuery={forceQuery}
				startTypingToSearchText={startTypingToSearchText}
				lru={lruGroup}
				autoFocus={groupAutoFocus}
			/>
			<Box sx={{ pt: 3 }}>
				<MultiSelectWithoutGroup<DataT>
					autocompleteId={autocompleteId}
					selected={selected}
					added={added}
					removed={removed}
					disabled={disabled}
					label={searchInputLabel}
					enableIcons={enableIcons}
					switchValue={switchValue}
					setSwitchValue={setSwitchValue}
					{...(props.displaySwitch
						? { displaySwitch: true as const, switchLabel: props.switchLabel }
						: { displaySwitch: false as const })}
					loadDataOptions={loadDataOptions}
					openInfo={openInfo}
					onSelect={onChange}
					getIdOfData={getId}
					noOptionsText={noOptionsText}
					loadingText={loadingText}
					forceQuery={forceQuery}
					startTypingToSearchText={startTypingToSearchText}
					lru={lruData}
					sortCompareFn={sortCompareFn}
					filterIds={filterIds}
				/>
			</Box>
		</Root>
	);
};

export default React.memo(MultiSelectWithTags) as typeof MultiSelectWithTags;
