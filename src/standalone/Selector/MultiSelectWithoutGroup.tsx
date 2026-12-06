import React, { useCallback, useId, useMemo, useRef } from "react";
import {
	Cancel as RemoveIcon,
	RestoreFromTrash as RestoreIcon,
	Search as SearchIcon,
} from "@mui/icons-material";
import {
	BaseSelectorProps,
	MultiSelectorData,
} from "../../standalone/Selector";
import BaseSelector, { BaseSelectorLoadHandler } from "./BaseSelector";
import { SmallIconButton, SmallListItemIcon } from "../Small";
import InlineSwitch from "../InlineSwitch";
import { Chip, styled, Typography } from "@mui/material";
import useCCThemeProps from "../../utils/internal/useCCThemeProps";
import useCCTranslations from "../../utils/useCCTranslations";
import { DistributiveOmit } from "../../utils/distributiveOmit";
import combineClassNames from "../../utils/combineClassNames";
import { MultiSelectChangeState } from "./MultiSelectEntry";
import useMultiSelectFocus from "../../utils/internal/useMultiSelectFocus";

export type MultiSelectWithoutGroupProps<DataT extends MultiSelectorData> =
	DistributiveOmit<
		BaseSelectorProps<DataT, false>,
		"onSelect" | "selected" | "classes" | "onLoad"
	> & {
		// UI Props
		/**
		 * Extended selection change handler. A pick reports `selected` with the picked
		 * entry appended: an option of the list, or with `freeSolo` the typed text as
		 * `{ value, label, freeSolo: true }`. An entry whose id (`getIdOfData`) is already
		 * selected is not added again and reports nothing, e.g. one picked again from a list
		 * that has not reloaded since its first pick. Free text that is the `value` of a
		 * selected entry is not added again either.
		 * @param data The selected data entry/entries
		 */
		onSelect?: (value: DataT[]) => void;
		/**
		 * Custom styles
		 */
		classes?: Partial<Record<MultiSelectWithoutGroupClassKey, string>>;
		// Data management props
		/**
		 * The currently selected values
		 */
		selected: DataT[];
		/**
		 * The values of the entries in `selected` that were added but are not saved yet: each
		 * of their chips is marked "Added"
		 * @default none
		 */
		added?: string[];
		/**
		 * Entries that were removed from the selection but are not saved yet. Their chips
		 * follow the selected ones (sorted together with them by `sortCompareFn`), the label
		 * struck through and marked "Removed", with a restore button where a chip's remove
		 * button is: restoring one calls `onSelect` with the selection and the entry
		 * appended. Not part of the selection otherwise: `onSelect` does not report them, and
		 * they are not offered as options.
		 * @remarks No restore button while disabled, as no remove button
		 * @default none
		 */
		removed?: DataT[];
		/**
		 * State of the switch control (`displaySwitch`). The switch has a row of its own
		 * between the search field and the chips, at the right end, with its label
		 * (`switchLabel`) before it.
		 */
		switchValue?: boolean;
		/**
		 * Set value for switch position
		 * @param checked The value of switch input
		 */
		setSwitchValue?: (checked: boolean) => void;
		/**
		 * Search callback which is called to load available data entries
		 */
		loadDataOptions: BaseSelectorLoadHandler<DataT>;
		/**
		 * Optional callback for customizing the unique identifier of data. The search field
		 * uses it as well: it leaves the selected and removed entries and `filterIds` out of
		 * its options by it, and stores it in the LRU (`lru`).
		 * @param data The data struct
		 * @returns A unique ID extracted from data
		 * @default returns data.value
		 */
		getIdOfData?: (data: DataT) => string;
		/**
		 * Comparison function (as for Array.sort) for the order of the chips. It
		 * sorts a copy for display only: `selected` is not changed (it may be
		 * frozen), and `onSelect` reports the entries in `selected`'s order.
		 * Without it the chips are shown in `selected`'s order.
		 */
		sortCompareFn?: (value1: DataT, value2: DataT) => number;
	};

// the list of the chips: they keep their look, without markers or indentation. role="list"
// keeps the list role, which WebKit drops from a list styled list-style: none
const ChipList = styled("ul", {
	name: "CcMultiSelectWithoutGroup",
	slot: "list",
})({
	margin: 0,
	padding: 0,
	listStyle: "none",
});

// a chip, an item of the list
const Outlined = styled("li", {
	name: "CcMultiSelectWithoutGroup",
	slot: "outlined",
})({
	float: "left",
	backgroundColor: "#cce1f6",
	padding: "0px 20px",
	borderRadius: 20,
	borderColor: "#cce1f6",
	margin: "5px",
	lineHeight: "30px",
	// the label of a removed entry
	"&.CcMultiSelectWithoutGroup-removed > span": {
		textDecoration: "line-through",
	},
});

// the text of a change that is not saved yet, after the label
const ChangeState = styled(Chip, {
	name: "CcMultiSelectWithoutGroup",
	slot: "changeState",
})(({ theme }) => ({
	marginInlineStart: 8,
	// on the paper rather than the chip's tint, where the text has its contrast
	backgroundColor: theme.palette.background.paper,
}));

// typed as InlineSwitch: with options, MUI's typing of styled() merges the members of
// a union of props, and InlineSwitch's "onChange unless disabled" would go unchecked
const StyledInlineSwitch = styled(InlineSwitch, {
	name: "CcMultiSelectWithoutGroup",
	slot: "switch",
})({
	// the switch gets a row of its own above the chips, at the right end, with its label
	// before it
	"& .CcInlineSwitch-switchWrapper": {
		width: "100%",
		direction: "rtl",
		// the label's text keeps the direction of its own words, so punctuation at its
		// end stays there ("Show inactive?", not "?Show inactive")
		"& > label > :last-child": {
			unicodeBidi: "plaintext",
		},
	},
}) as typeof InlineSwitch;

/**
 * Slots of MultiSelectWithoutGroup (theme `CcMultiSelectWithoutGroup`, `classes`):
 * - `list`: the list (`<ul>`) of the chips, named by the search field's `label`; only
 *   rendered while there are chips
 * - `outlined`: a chip (`<li>`) of a selected or removed entry; a removed entry's chip also
 *   has the class `CcMultiSelectWithoutGroup-removed`, an added entry's
 *   `CcMultiSelectWithoutGroup-added`
 * - `changeState`: the text of a change that is not saved yet ("Added", "Removed") in a chip
 * - `switch`: the InlineSwitch around the chips; its switch (`displaySwitch`) has a row of
 *   its own above them, at the right end, with its label before it
 */
export type MultiSelectWithoutGroupClassKey =
	"list" | "outlined" | "changeState" | "switch";

const NO_ENTRIES: never[] = [];

// the switch's handler without setSwitchValue: its state (switchValue) is its parent's,
// so without a setter a toggle changes nothing
const ignoreSwitchToggle = () => {};

/**
 * An entry as MultiSelectWithoutGroup lists it: a selected or a removed one
 */
interface ListedEntry<DataT extends MultiSelectorData> {
	data: DataT;
	changeState: MultiSelectChangeState | undefined;
}

const MultiSelectWithoutGroup = <DataT extends MultiSelectorData>(
	inProps: MultiSelectWithoutGroupProps<DataT>,
) => {
	const props = useCCThemeProps({
		props: inProps,
		name: "CcMultiSelectWithoutGroup",
	});
	const {
		onSelect,
		selected,
		added,
		removed: removedProp,
		disabled,
		enableIcons,
		loadDataOptions,
		getIdOfData,
		refreshToken,
		switchValue,
		sortCompareFn,
		classes,
		className,
		filterIds,
		autocompleteId,
		...otherProps
	} = props;
	const { t } = useCCTranslations();
	// the search field's id, so that its label (`<id>-label`) can describe the switch
	const generatedId = useId();
	const fieldId = autocompleteId || generatedId;

	const getIdDefault = useCallback((data: DataT) => data.value, []);
	const getId = getIdOfData ?? getIdDefault;

	const removed = removedProp ?? NO_ENTRIES;

	const selectedIds = useMemo(() => selected.map(getId), [selected, getId]);
	const removedIds = useMemo(() => removed.map(getId), [removed, getId]);

	// the selected entries are filtered out of the options on top of whatever the caller
	// wants filtered, and so are the removed ones: they come back through their restore button
	const combinedFilterIds = useMemo(
		() => [...(filterIds ?? []), ...selectedIds, ...removedIds],
		[filterIds, selectedIds, removedIds],
	);

	const listed = useMemo((): ListedEntry<DataT>[] => {
		const entries: ListedEntry<DataT>[] = [
			...selected.map((data) => ({
				data,
				changeState: added?.includes(data.value)
					? ("added" as const)
					: undefined,
			})),
			...removed.map((data) => ({ data, changeState: "removed" as const })),
		];
		return sortCompareFn
			? entries.sort((a, b) => sortCompareFn(a.data, b.data))
			: entries;
	}, [added, removed, selected, sortCompareFn]);
	const listedIds = useMemo(
		() => listed.map(({ data }) => getId(data)),
		[getId, listed],
	);

	// a chip's control is its remove or restore button, named after its entry's value
	const getEntryControl = useCallback(
		(root: HTMLElement, index: number) => {
			const value = listed[index]?.data.value;
			if (value === undefined) return null;
			const buttons = root.querySelectorAll<HTMLButtonElement>("button[name]");
			return (
				Array.from(buttons).find((button) => button.name === value) ?? null
			);
		},
		[listed],
	);
	const {
		rootRef,
		onPointerDownCapture,
		onKeyDownCapture,
		notePick,
		noteEntryAction,
		dropEntryAction,
	} = useMultiSelectFocus({
		inputId: fieldId,
		selectedIds,
		listedIds,
		getEntryControl,
	});

	// The selection and handler of the latest render. A removal that waits for canUnselect
	// is applied to the selection as it is once that answers and reported to the handler
	// passed last, so removals that overlap keep each other.
	const latest = useRef({ selected, onSelect });
	latest.current = { selected, onSelect };

	const handleDelete = useCallback(
		async (evt: React.MouseEvent<HTMLButtonElement>) => {
			evt.stopPropagation();
			if (!onSelect) return;

			// find the item
			const entryToDelete = selected.find(
				(s) => s.value === evt.currentTarget.name,
			);
			if (!entryToDelete) {
				throw new Error(
					"[Components-Care] [MultiSelectWithoutGroups] Entry couldn't be found. entry.value is not set",
				);
			}

			const id = getId(entryToDelete);
			noteEntryAction(id);
			// check that we can delete the item
			if (
				entryToDelete.canUnselect &&
				!(await entryToDelete.canUnselect(entryToDelete, evt))
			) {
				dropEntryAction(id);
				return;
			}

			const current = latest.current;
			// by value, as the click found it: the entries may be new objects by now
			const value = entryToDelete.value;
			if (
				!current.onSelect ||
				// e.g. a second click on its remove button already removed it
				!current.selected.some((entry) => entry.value === value)
			) {
				dropEntryAction(id);
				return;
			}
			current.onSelect(
				current.selected.filter((entry) => entry.value !== value),
			);
		},
		[dropEntryAction, getId, noteEntryAction, onSelect, selected],
	);

	const handleRestore = useCallback(
		(evt: React.MouseEvent<HTMLButtonElement>) => {
			evt.stopPropagation();
			const entry = removed.find((s) => s.value === evt.currentTarget.name);
			if (!entry || !onSelect) return;
			noteEntryAction(getId(entry));
			onSelect([...selected, entry]);
		},
		[getId, noteEntryAction, onSelect, removed, selected],
	);

	const multiSelectHandler = useCallback(
		(data: DataT | null) => {
			if (!data) return;
			// an entry is selected once: the options drop a picked one only once they reload,
			// and free text can be typed again. Free text has no id of getIdOfData's kind,
			// so it is compared by its value.
			if (
				data.freeSolo
					? selected.some((entry) => entry.value === data.value)
					: selectedIds.includes(getId(data))
			)
				return;
			const selectedOptions = [...selected, data];
			if (!onSelect) return;
			notePick();
			onSelect(selectedOptions);
		},
		[getId, notePick, onSelect, selected, selectedIds],
	);

	const onLoad = useCallback(
		async (query: string) => {
			const result = await loadDataOptions(query, !!switchValue);
			return {
				...result,
				options: result.options.map((entry) =>
					selectedIds.includes(getId(entry))
						? { ...entry, isDisabled: true, selected: true }
						: entry,
				),
			};
		},
		[getId, loadDataOptions, selectedIds, switchValue],
	);

	return (
		<Typography
			ref={rootRef}
			component="div"
			className={className}
			// after a touch, the search field does not get the focus back
			onPointerDownCapture={onPointerDownCapture}
			onKeyDownCapture={onKeyDownCapture}
		>
			<BaseSelector
				{...otherProps}
				autocompleteId={fieldId}
				onLoad={onLoad}
				disabled={disabled}
				enableIcons={enableIcons}
				// the ids of combinedFilterIds, and the ones the LRU stores
				getIdOfData={getId}
				selected={null}
				onSelect={multiSelectHandler}
				refreshToken={
					(refreshToken ?? "") +
					selectedIds.join(",") +
					(switchValue ?? false).toString()
				}
				variant={"standard"}
				startAdornment={
					<SearchIcon color={disabled ? "disabled" : "primary"} />
				}
				displaySwitch={false}
				filterIds={combinedFilterIds}
			/>
			<StyledInlineSwitch
				visible={!!props.displaySwitch}
				value={!!switchValue}
				onChange={props.setSwitchValue ?? ignoreSwitchToggle}
				label={props.switchLabel}
				// the switch filters the search field's options, so the field's label describes it
				aria-describedby={otherProps.label ? `${fieldId}-label` : undefined}
				disabled={disabled}
				className={classes?.switch}
			>
				{listed.length > 0 && (
					<ChipList
						role={"list"}
						aria-labelledby={otherProps.label ? `${fieldId}-label` : undefined}
						className={classes?.list}
					>
						{listed.map(({ data, changeState }, index: number) => {
							// a removed entry is restored where it would be removed
							const restorable = changeState === "removed";
							return (
								<Outlined
									// by entry: a removal unmounts the removed chip's button, and the focus
									// moves on to another chip's (useMultiSelectFocus)
									key={getId(data) || index.toString(16)}
									className={combineClassNames([
										classes?.outlined,
										changeState && `CcMultiSelectWithoutGroup-${changeState}`,
									])}
								>
									{enableIcons && (
										<SmallListItemIcon>{data.icon}</SmallListItemIcon>
									)}
									<span>{data.label}</span>
									{changeState && (
										<ChangeState
											size={"small"}
											variant={"outlined"}
											color={changeState === "added" ? "success" : "default"}
											label={t(
												`standalone.selector.multi-select.change.${changeState}`,
											)}
											className={classes?.changeState}
										/>
									)}
									{!disabled && (
										<SmallIconButton
											edge={"end"}
											name={data.value}
											disabled={disabled}
											onClick={restorable ? handleRestore : handleDelete}
											aria-label={t(
												restorable
													? "standalone.selector.multi-select.restore-item"
													: "standalone.selector.multi-select.remove-item",
												{ ITEM: data.label },
											)}
										>
											{restorable ? <RestoreIcon /> : <RemoveIcon />}
										</SmallIconButton>
									)}
								</Outlined>
							);
						})}
					</ChipList>
				)}
			</StyledInlineSwitch>
		</Typography>
	);
};

export default React.memo(
	MultiSelectWithoutGroup,
) as typeof MultiSelectWithoutGroup;
