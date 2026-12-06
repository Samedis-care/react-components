import React, {
	ForwardedRef,
	PropsWithChildren,
	ReactElement,
	ReactNode,
	useCallback,
	useEffect,
	useId,
	useMemo,
	useRef,
	useState,
} from "react";
import {
	Autocomplete,
	autocompleteClasses,
	AutocompleteChangeReason,
	AutocompleteInputChangeReason,
	Divider,
	Grid,
	IconButton,
	InputAdornment,
	InputLabel,
	InputProps,
	ListItemText,
	ListSubheader,
	Paper,
	Popper,
	styled,
	TextFieldProps,
	Typography,
} from "@mui/material";
import useCCThemeProps from "../../utils/internal/useCCThemeProps";
import {
	Add as AddIcon,
	ExpandMore,
	Info as InfoIcon,
} from "@mui/icons-material";
import TextFieldWithHelp, {
	TextFieldWithHelpProps,
} from "../UIKit/TextFieldWithHelp";
import {
	SelectorSmallListItemButton,
	SmallListItemIcon,
} from "../../standalone/Small";
import combineClassNames from "../../utils/combineClassNames";
import {
	setLocalStorageState,
	useLocalStorageState,
} from "../../utils/useStorageState";
import {
	AutocompleteRenderGroupParams,
	AutocompleteRenderInputParams,
	AutocompleteRenderOptionState,
} from "@mui/material/Autocomplete";
import InlineSwitch from "../InlineSwitch";
import useCCTranslations from "../../utils/useCCTranslations";
import { PopperProps } from "@mui/material/Popper";
import uniqueArray from "../../utils/uniqueArray";
import { OutlinedInputProps } from "@mui/material/OutlinedInput";
import { InputProps as StandardInputProps } from "@mui/material/Input";
import Checkbox from "../UIKit/Checkbox";
import { withMuiFieldState } from "../UIKit/MuiFieldState";
import { DistributiveOmit } from "../../utils/distributiveOmit";
import { useReportButtonError } from "../../non-standalone/Dialog/useReportButtonError";

export interface BaseSelectorData {
	/**
	 * A unique value
	 */
	value: string;
	/**
	 * The label to show the user
	 * If [string, React.ReactNode] => string is used for search and won't be shown to use. ReactNode will be shown to user
	 */
	label: string | [string, React.ReactNode];
	/**
	 * HTML title attribute override
	 */
	titleTooltip?: string;
	/**
	 * The group of this item
	 */
	group?: string;
	/**
	 * An optional icon or img src
	 */
	icon?: React.ReactNode | string;
	/**
	 * The entry is inactive, e.g. a record that is no longer in use. A selected entry of
	 * MultiSelect is struck through, and screen readers read ", inactive" after its label
	 * (visually hidden text, `standalone.selector.ignored`). The options and the other
	 * selectors show it like any other entry.
	 * @default false
	 */
	ignore?: boolean;
	/**
	 * Should this entry be hidden from selection?
	 */
	hidden?: boolean;
	/**
	 * Should the entry be disabled?
	 */
	isDisabled?: boolean;
	/**
	 * Should the entry be marked selected
	 */
	selected?: boolean;
	/**
	 * Is this an add new button? (used for special handling in the renderer)
	 */
	isAddNewButton?: boolean;
	/**
	 * Is this entry a divider?
	 * Label and value won't be used. isDisabled will be forced to true
	 */
	isDivider?: boolean;
	/**
	 * Is this entry a small label?
	 * Label will be displayed, value won't be used. isDisabled will be forced to true
	 */
	isSmallLabel?: boolean;
	/**
	 * CSS styles for options
	 */
	className?: string;
	/**
	 * Free solo flag (user entered data)
	 */
	freeSolo?: boolean;
}

export const getStringLabel = (data: BaseSelectorData | string) =>
	typeof data === "string"
		? data
		: Array.isArray(data.label)
			? data.label[0]
			: data.label;
export const getReactLabel = (data: BaseSelectorData) =>
	Array.isArray(data.label) ? data.label[1] : data.label;

export const modifyReactLabel = <DataT extends BaseSelectorData>(
	data: DataT,
	cb: (prev: React.ReactNode) => React.ReactNode,
): DataT => ({
	...data,
	label: [getStringLabel(data), cb(getReactLabel(data))],
});

/**
 * Result of a selector data load
 */
export interface BaseSelectorLoadResult<DataT extends BaseSelectorData> {
	/**
	 * The loaded options
	 */
	options: DataT[];
	/**
	 * The total amount of records matching the search query.
	 * Set this if the data source applied a result limit: a notice informing the user
	 * about the truncated result set is shown while total exceeds options.length.
	 * @remarks Must count the same population as options - if you filter options, adjust this too
	 */
	total?: number;
}

/**
 * Data load handler
 * @param search The user search input
 * @param switchValue The value of the selector's switch (`displaySwitch`). BaseSelector
 * passes `false` while its switch is hidden.
 * @remarks If the latest call rejects or throws, loading ends and the list says that the
 * options could not be loaded: above the entries it still lists (the selection, "Add new",
 * the LRU entries, `additionalOptions`), or in place of `noOptionsText` if there are none
 * (with `freeSolo`, which shows no `noOptionsText`, as its only entry). The error is logged
 * to the console. The next call that succeeds lists its options again.
 */
export type BaseSelectorLoadHandler<DataT extends BaseSelectorData> = (
	search: string,
	switchValue: boolean,
) => BaseSelectorLoadResult<DataT> | Promise<BaseSelectorLoadResult<DataT>>;

/**
 * On load handler for selectors using a local dataset
 * Performs a case-insensitive label search
 * @param data The data set
 */
export const selectorLocalLoadHandler =
	<DataT extends BaseSelectorData>(data: DataT[]) =>
	(query: string): BaseSelectorLoadResult<DataT> => {
		query = query.toLowerCase();
		return {
			options: uniqueArray([
				...data.filter((entry) =>
					getStringLabel(entry).toLowerCase().startsWith(query),
				),
				...data.filter((entry) =>
					getStringLabel(entry).toLowerCase().includes(query),
				),
			]),
		};
	};

export interface SelectorLruOptions<DataT extends BaseSelectorData> {
	/**
	 * The max amount of LRU cache entries
	 */
	count: number;
	/**
	 * The function to load the data associated with a LRU cache entry
	 * @param id The ID of the data (value in DataT)
	 * @returns The data, or undefined to skip the entry, e.g. because it belongs to a
	 * data set not loaded right now. A skipped entry stays in the LRU cache and keeps
	 * its slot (count).
	 * @remarks The return value is not cached
	 */
	loadData: (id: string) => Promise<DataT | undefined> | DataT | undefined;
	/**
	 * The LRU storage key
	 * @remarks Selectors with the same key share the LRU cache, also across
	 *          browser tabs. updateSelectorLru changes it from outside.
	 */
	storageKey: string;
	/**
	 * Do not load selector items if no search query is present
	 */
	forceQuery: boolean;
	/**
	 * How LRU entries are shown
	 * - "exclusive": while the search query is empty only the LRU entries are shown,
	 *   the data source (onLoad) is queried once the user types, or if none of the LRU
	 *   entries resolve
	 * - "prepend": the LRU entries are shown on top of the data source's options,
	 *   followed by a divider and the remaining options (LRU entries are not repeated).
	 *   A search query filters the LRU entries by label, like selectorLocalLoadHandler
	 * @default "exclusive"
	 */
	mode?: SelectorLruMode;
}

/**
 * @see SelectorLruOptions.mode
 */
export type SelectorLruMode = "exclusive" | "prepend";

const EMPTY_LRU: string[] = [];
const isLruIds = (data: unknown): data is string[] =>
	Array.isArray(data) && data.every((entry) => typeof entry === "string");

/**
 * Update the IDs in an LRU cache, e.g. to replace an ID that changed
 * @param storageKey The LRU storage key (SelectorLruOptions.storageKey)
 * @param update Returns the new IDs (most recent first) from the current ones
 * @remarks The mounted selectors using the key show the change at once
 */
export const updateSelectorLru = (
	storageKey: string,
	update: (ids: string[]) => string[],
): void => setLocalStorageState(storageKey, EMPTY_LRU, isLruIds, update);

export interface BaseSelectorSingle<DataT extends BaseSelectorData> {
	multiple?: false;
	/**
	 * Callback for autocomplete change
	 */
	onSelect: (selected: DataT | null) => void;
	/**
	 * The currently selected values
	 */
	selected: DataT | null;
}

export interface BaseSelectorMulti<DataT extends BaseSelectorData> {
	multiple: true;
	/**
	 * Callback for autocomplete change
	 */
	onSelect: (selected: DataT[]) => void;
	/**
	 * The currently selected values
	 */
	selected: DataT[];
}

export type BaseSelectorVariants<
	DataT extends BaseSelectorData,
	Multi extends boolean,
> = Multi extends true
	? BaseSelectorMulti<DataT>
	: Multi extends false
		? BaseSelectorSingle<DataT>
		: never;

/**
 * The switch above a selector's field. `switchLabel` is required while `displaySwitch`
 * shows the switch: the visible label is the switch's only accessible name, and a switch
 * without one is unnamed for everyone.
 *
 * The selector's `label` is the switch's accessible description (`aria-describedby`), so
 * it says which field it filters: two selectors with a "Show inactive" switch are
 * announced as "Show inactive, switch, off, Device type" and "…, Responsible person".
 * Without a `label` the switch has no description.
 *
 * The switch sits at the right end of the row of the selector's `label`. When the label
 * does not fit beside it (a long label, a narrow field, a phone), the switch keeps that
 * row to itself and the label starts on the next one, so the label is never cut shorter
 * than it is without a switch.
 *
 * MultiSelectWithoutGroup, and MultiSelectWithTags through it, show the switch on a row
 * of its own between the search field and the chips instead: at the right end, with its
 * label before it.
 *
 * BaseSelector's switch (and so that of SingleSelect, MultiSelect and the backend
 * selectors built on them) is uncontrolled. Hiding it (`displaySwitch` turned off) turns
 * it off, so `onLoad` gets `switchValue` `false` and the options are loaded again
 * without its filter; showing it again starts it at `defaultSwitchValue`.
 * MultiSelectWithTags does the same, while MultiSelectWithoutGroup's switch is set by
 * its parent (`switchValue`).
 */
export type BaseSelectorSwitchProps = {
	/**
	 * Whether the switch is on when it appears: at mount with `displaySwitch`, and each
	 * time `displaySwitch` is turned on after that. Changes while the switch is shown are
	 * ignored; from then on the user sets it.
	 * @default false
	 */
	defaultSwitchValue?: boolean;
} & (
	| {
			/**
			 * Display switch control? Hiding the switch turns it off (see
			 * BaseSelectorSwitchProps).
			 * @default false
			 */
			displaySwitch?: false;
			/**
			 * Label for switch control (only used if displaySwitch is truthy). It is the
			 * switch's visible text and its accessible name; required with `displaySwitch`.
			 */
			switchLabel?: React.ReactNode;
	  }
	| {
			/**
			 * Display switch control? Its label (`switchLabel`) is required. The switch
			 * shares the row of the selector's `label` while both fit there; otherwise it
			 * takes that row alone and the label moves below it.
			 */
			displaySwitch: true;
			/**
			 * Label for switch control: the switch's visible text and its accessible name.
			 * The selector's `label` describes the switch (see BaseSelectorSwitchProps).
			 */
			switchLabel: React.ReactNode;
	  }
);

export type BaseSelectorProps<
	DataT extends BaseSelectorData,
	Multi extends boolean,
> = TextFieldWithHelpProps &
	BaseSelectorVariants<DataT, Multi> &
	BaseSelectorSwitchProps & {
		/**
		 * Refresh token used to force refreshing data.
		 */
		refreshToken?: string;
		/**
		 * Data load function
		 * @remarks When using this with an already loaded dataset consider using selectorLocalLoadHandler
		 */
		onLoad: BaseSelectorLoadHandler<DataT>;
		/**
		 * The textfield type of input
		 */
		variant?: "outlined" | "standard";
		/**
		 * The label of the selector, shown above the field. It names the combobox and
		 * its list, and a click on it focuses the input.
		 */
		label?: string;
		/**
		 * Disable autocomplete control. With `displaySwitch` the switch is disabled
		 * too, so the switch filter cannot change.
		 * @default false
		 */
		disabled?: boolean;
		/**
		 * Required of input
		 */
		required?: boolean;
		/**
		 * Error state of input
		 */
		error?: boolean;
		/**
		 * Warning state of input
		 */
		warning?: boolean;
		/**
		 * Does the selection differ from the server-side value?
		 * @remarks Presentational only; set by the form engine from `RenderParams.dirty`.
		 */
		dirty?: boolean;
		/**
		 * Is the field busy, e.g. loading the entries of its selection? Marks the field
		 * `aria-busy`, which tells assistive technology that what it shows is about to
		 * change. Nothing changes visually.
		 * @remarks BaseSelector, SingleSelect and MultiSelectWithoutGroup mark the combobox,
		 *          MultiSelect the combobox and the list of its entries, MultiSelectWithTags
		 *          the group of its fields. The backend selectors are busy on their own
		 *          while an entry of their selection loads (shown as "Loading…").
		 * @default false
		 */
		busy?: boolean;
		/**
		 * Focus the search input when the selector mounts
		 */
		autoFocus?: boolean;
		/**
		 * The id of the input. The label gets `<id>-label` and the list `<id>-listbox`.
		 * Generated when omitted or empty.
		 */
		autocompleteId?: string;
		/**
		 * String used to set placeholder of the Autocomplete component
		 */
		placeholder?: string;
		/**
		 * Handler for the "Add new" button
		 * Add new button only shows if this is set.
		 * @returns The newly created data entry which will be selected or null if user cancelled
		 * @remarks A rejection (or a throw) keeps the selection, as `null` does. The error is
		 * reported (captureError, source "BaseSelector.onAddNew") and shown in an error
		 * dialog; outside a DialogContext it is logged to the console instead.
		 */
		onAddNew?: () => DataT | null | Promise<DataT | null>;
		/**
		 * Additional options to choose from, not provided by the data source.
		 * Shown at the top of the list, matched against the search query by label.
		 * @remarks These are independent of onLoad, so they are also shown while lru or
		 * forceQuery suppress the data source on an empty query
		 */
		additionalOptions?: DataT[];
		/**
		 * Label for the "Add new" button
		 */
		addNewLabel?: string;
		/**
		 * Enables icons in the list renderers
		 */
		enableIcons?: boolean;
		/**
		 * Size of the icons (if enableIcons) in px
		 */
		iconSize?: number;
		/**
		 * Label which is shown if there is no data
		 * @remarks After a failed load (see `onLoad`) the list says that the options could
		 * not be loaded instead
		 */
		noOptionsText?: string;
		/**
		 * Label which is shown while loading data
		 */
		loadingText?: string;
		/**
		 * Label which is shown if forceQuery == true and nothing has been typed
		 */
		startTypingToSearchText?: string;
		/**
		 * Do not show the entry which informs the user about a truncated result set
		 * @remarks The entry is only shown if the data source reports a total
		 */
		disableTruncationNotice?: boolean;
		/**
		 * Label for the entry which informs the user about a truncated result set
		 * @param loaded The amount of records which have been loaded
		 * @param total The total amount of records matching the search query
		 */
		truncatedLabel?: (
			loaded: number,
			total: number,
		) => string | [string, React.ReactNode];
		/**
		 * Label which is shown for close icon button while popup is opened
		 */
		closeText?: string;
		/**
		 * Label which is shown for open icon button while popup is closed
		 */
		openText?: string;
		/**
		 * Label which is shown for the clear selected icon
		 */
		clearText?: string;
		/**
		 * Is the selector clearable?
		 */
		disableClearable?: boolean;
		/**
		 * Disable search?
		 */
		disableSearch?: boolean;
		/**
		 * Enable grouping: the list shows a header per BaseSelectorData.group, and
		 * assistive technology gets each group as a group of options named by its
		 * header
		 * @default false
		 */
		grouped?: boolean;
		/**
		 * Label used if no group is set
		 */
		noGroupLabel?: string;
		/**
		 * Disable group sorting
		 */
		disableGroupSorting?: boolean;
		/**
		 * Group sorting algorithm
		 * @see Array.sort
		 */
		groupSorter?: (a: DataT, b: DataT) => number;
		/**
		 * CSS class name to apply
		 */
		className?: string;
		/**
		 * Custom styles to be used for selector
		 */
		classes?: Partial<Record<BaseSelectorClassKey, string>>;
		/**
		 * Custom styles used for selector input (text field)
		 */
		textFieldClasses?: TextFieldProps["classes"];
		/**
		 * Custom styles used for selector input (text field input)
		 */
		textFieldInputClasses?:
			OutlinedInputProps["classes"] | StandardInputProps["classes"];
		/**
		 * Last recently used (LRU) cache options
		 * LRU shows the user the previous items he selected when no search term is entered
		 */
		lru?: SelectorLruOptions<DataT>;
		/**
		 * Do not show results unless search string is entered
		 * @remarks Independent of lru. Use this to force a search without enabling the LRU cache.
		 * Shows startTypingToSearchText while no search string is entered.
		 */
		forceQuery?: boolean;
		/**
		 * Search text the selector opens with while nothing is selected and nothing
		 * has been typed, e.g. a name from imported data the user still has to find
		 * the matching record for. It only searches, it never selects anything.
		 * @remarks Ignored with disableSearch. The user edits or clears it like typed
		 * text, and it comes back whenever the selector opens empty again.
		 */
		defaultQuery?: string;
		/**
		 * Enable freeSolo. Allows user to enter any content. Selected option will be { value: USER_INPUT, label: USER_INPUT }
		 * @remarks Leaving the field commits what it holds: the option highlighted in the
		 * open list (the selection, until the arrow keys move on; a mouse hover does not
		 * count), else the typed text. Typed text equal to the label of a listed, enabled
		 * option commits that option. A single select left with the selection's own text,
		 * with the selection highlighted, or with "Create" highlighted keeps the selection
		 * and calls no onSelect. A pick calls onSelect once, like without freeSolo.
		 */
		freeSolo?: boolean;
		/**
		 * Icon when no item is selected
		 */
		startAdornment?: InputProps["startAdornment"];
		/**
		 * Icon to show on the right of the selector
		 * @remarks Must be IconButton with padding: 2px; margin-right: -2px applied to it
		 */
		endAdornment?: InputProps["endAdornment"];
		/**
		 * Like endAdornment, but on the left side of the drop-down arrow
		 * @see endAdornment
		 */
		endAdornmentLeft?: InputProps["endAdornment"];
		/**
		 * Optional callback for customizing the unique identifier of data
		 * @param data The data struct
		 * @returns A unique ID extracted from data
		 * @default returns data.value
		 */
		getIdOfData?: (data: DataT) => string;
		/**
		 * Ids (`getIdOfData`) to leave out of the options. When the ids change, the options
		 * are loaded again for the search the field shows, and the field keeps its focus
		 * and text.
		 */
		filterIds?: string[] | undefined;
	};

/**
 * Themable subset of BaseSelectorProps (used for theme defaultProps)
 * @remarks Excludes the variant specific props (multiple/selected/onSelect), which depend on
 * whether the selector is a single or multi select and can't be set as a theme default.
 */
export type BaseSelectorThemeProps = DistributiveOmit<
	BaseSelectorProps<BaseSelectorData, false>,
	keyof BaseSelectorVariants<BaseSelectorData, false>
>;

const StyledAutocomplete = styled(Autocomplete, {
	name: "CcBaseSelector",
	slot: "autocomplete",
})({
	"& .MuiAutocomplete-option": {
		padding: 0,
		'&[aria-disabled="true"]': {
			opacity: 1,
		},
	},
}) as typeof Autocomplete;

// typed as InlineSwitch: with options, MUI's typing of styled() merges the members of
// a union of props, and InlineSwitch's "onChange unless disabled" would go unchecked
const StyledInlineSwitch = styled(InlineSwitch, {
	name: "CcBaseSelector",
	slot: "inlineSwitch",
})({}) as typeof InlineSwitch;

// the selector renders its label as a sibling of the Autocomplete rather than inside
// the text field, so the dirty marker has to be attached here: withMuiFieldState matches
// the label itself ("&.MuiFormLabel-root::after"), adds the text that says the field is
// modified to the label's children and swallows the flag on the way
const StyledLabel = withMuiFieldState(
	styled(InputLabel, {
		name: "CcBaseSelector",
		slot: "label",
	})({
		position: "relative",
		transform: "translate(0,0) scale(0.75)",
		zIndex: "unset",
		// the switch (displaySwitch) floats on this row. MUI's label clips its overflow,
		// so as wide as the row it would shrink beside the switch and cut its text with
		// an ellipsis; as wide as its text it shares the row only if it fits there and
		// otherwise starts below the switch, with the whole row as it has without one
		width: "max-content",
		maxWidth: "100%",
	}),
	"children",
);

export interface BaseSelectorIconOwnerState {
	iconSize?: number;
}
const StyledIcon = styled("img", {
	name: "CcBaseSelector",
	slot: "icon",
})<{ ownerState: BaseSelectorIconOwnerState }>(
	({ ownerState: { iconSize } }) => ({
		width: iconSize ?? 32,
		height: iconSize ?? 32,
		objectFit: "contain",
	}),
);

const StyledDivider = styled(Divider, {
	name: "CcBaseSelector",
	slot: "divider",
})({
	width: "100%",
}) as typeof Divider;

const SmallLabelOption = styled(Typography, {
	name: "CcBaseSelector",
	slot: "smallLabel",
})(({ theme }) => ({
	paddingLeft: 16,
	paddingTop: 4,
	color: theme.palette.text.disabled,
})) as typeof Typography;

const StyledCheckbox = styled(Checkbox, {
	name: "CcBaseSelector",
	slot: "checkbox",
})({
	borderRadius: 4,
	width: 16,
	height: 16,
	marginRight: 10,
});

const SelectedMarker = styled(Grid, {
	name: "CcBaseSelector",
	slot: "selected",
})(({ theme }) => ({
	borderRadius: theme.shape.borderRadius,
	backgroundColor: theme.palette.secondary.main,
	padding: `calc(${theme.spacing(1)} / 2) ${theme.spacing(1)}`,
}));

export const BaseSelectorLruOptionCssClassName =
	"components-care-base-selector-lru-option";
const OptionListItem = styled(SelectorSmallListItemButton, {
	name: "CcBaseSelector",
	slot: "listItem",
})(({ theme }) => ({
	paddingLeft: "16px !important",
	paddingRight: "16px !important",
	paddingTop: 6,
	paddingBottom: 6,
	[`&.${BaseSelectorLruOptionCssClassName}`]: {
		backgroundColor: theme.palette.background.default,

		"&:hover": {
			backgroundColor: theme.palette.background.paper,
		},
	},
})) as typeof SelectorSmallListItemButton;

// MUI's own group slots, with the name, slot and styles they have in its Autocomplete,
// so the groups look the same and a theme's MuiAutocomplete styleOverrides for
// groupLabel and groupUl still apply to them; renderGroup adds the roles
const GroupLabel = styled(ListSubheader, {
	name: "MuiAutocomplete",
	slot: "GroupLabel",
})(({ theme }) => ({
	backgroundColor: (theme.vars || theme).palette.background.paper,
	top: -8,
})) as typeof ListSubheader;

const GroupUl = styled("ul", {
	name: "MuiAutocomplete",
	slot: "GroupUl",
})({
	padding: 0,
	[`& .${autocompleteClasses.option}`]: {
		paddingLeft: 24,
	},
});

const Wrapper = styled(Paper, { name: "CcBaseSelector", slot: "wrapper" })({});

const InfoButton = styled(IconButton, {
	name: "CcBaseSelector",
	slot: "infoBtn",
})({
	padding: 2,
	marginRight: -2,
});

export type BaseSelectorClassKey =
	| "autocomplete"
	| "inlineSwitch"
	| "label"
	| "icon"
	| "divider"
	| "smallLabel"
	| "checkbox"
	| "selected"
	| "listItem"
	| "wrapper"
	| "infoBtn";
const getOptionDisabled = (option: BaseSelectorData) =>
	!!(!option || option.isDisabled || option.isDivider || option.isSmallLabel);
const getOptionSelected = (
	option: BaseSelectorData,
	value: BaseSelectorData | string,
) => option.value === (typeof value === "string" ? value : value.value);

const GrowPopper = React.forwardRef(function GrowPopperImpl(
	props: PopperProps,
	ref: ForwardedRef<HTMLDivElement>,
) {
	return (
		<Popper
			{...props}
			ref={ref}
			style={{ ...props.style, width: "unset", minWidth: props.style?.width }}
		/>
	);
});

const autocompleteSlots = { popper: GrowPopper };

export interface BaseSelectorContextType {
	addToLru: (...ids: string[]) => void;
}
export const BaseSelectorContext =
	React.createContext<BaseSelectorContextType | null>(null);

const BaseSelector = <
	DataT extends BaseSelectorData,
	// without `multiple` the selector is a single select. Were Multi `boolean` there, the
	// props would be checked against both variants, and a `displaySwitch` that is a
	// boolean (not the literal true) would fail on the multi select's `multiple: true`.
	Multi extends boolean = false,
>(
	// TypeScript cannot infer Multi from BaseSelectorVariants (a conditional type);
	// `multiple?: Multi` lets it infer Multi from the `multiple` prop
	inProps: BaseSelectorProps<DataT, Multi> & { multiple?: Multi },
) => {
	// typed without the `multiple?: Multi` above, so that `multiple` still narrows
	// `selected` and `onSelect` to the single or the multi select's types below
	const props: BaseSelectorProps<DataT, Multi> = useCCThemeProps({
		props: inProps,
		name: "CcBaseSelector",
	});
	const {
		variant,
		refreshToken,
		onSelect,
		multiple,
		selected,
		label,
		disabled,
		required,
		error,
		warning,
		dirty,
		busy,
		autoFocus,
		disableSearch,
		placeholder,
		autocompleteId,
		addNewLabel,
		onLoad,
		onAddNew,
		additionalOptions,
		enableIcons,
		noOptionsText,
		loadingText,
		startTypingToSearchText,
		disableTruncationNotice,
		truncatedLabel,
		openText,
		closeText,
		clearText,
		disableClearable,
		openInfo,
		grouped,
		noGroupLabel,
		disableGroupSorting,
		groupSorter,
		switchLabel,
		lru,
		startAdornment,
		endAdornment,
		endAdornmentLeft,
		forceQuery,
		defaultQuery,
		freeSolo,
		getIdOfData,
		filterIds,
		textFieldClasses,
		textFieldInputClasses,
		iconSize,
		classes,
		className,
	} = props;

	const getIdDefault = useCallback((data: DataT) => data.value, []);
	const getId = getIdOfData ?? getIdDefault;
	// the label sits outside the text field, so it is tied to the input by id, the way
	// MUI's Autocomplete names its list (aria-labelledby `<id>-label`)
	const generatedId = useId();
	const inputId = autocompleteId || generatedId;

	const switchShown = !!props.displaySwitch;
	const defaultSwitchValue = !!(switchShown && props.defaultSwitchValue);
	const [switchValue, setSwitchValue] = useState<boolean>(defaultSwitchValue);
	// hiding the switch turns its filter off, and showing it starts it at
	// defaultSwitchValue again. Reset while rendering, not in an effect, so the loads this
	// render starts (e.g. for a new selection) already get the new value.
	const [switchWasShown, setSwitchWasShown] = useState(switchShown);
	if (switchWasShown !== switchShown) {
		setSwitchWasShown(switchShown);
		setSwitchValue(defaultSwitchValue);
	}
	const { t } = useCCTranslations();
	const [open, setOpen] = useState(false);
	const actualAddNewLabel = addNewLabel || t("standalone.selector.add-new");
	const [selectorOptions, setSelectorOptions] = useState<DataT[]>([]);
	const [loading, setLoading] = useState(false);
	// whether the latest load failed: its options are missing, which the list says
	const [loadFailed, setLoadFailed] = useState(false);
	// the ticket of the latest load: only its outcome is listed, an older one's is dropped
	const latestLoad = useRef<string | null>(null);
	const [query, setQuery] = useState("");

	const [lruIds, setLruIds] = useLocalStorageState(
		lru?.storageKey,
		EMPTY_LRU,
		isLruIds,
	);

	const renderIcon = useCallback(
		(icon: string | React.ReactNode) =>
			typeof icon === "string" ? (
				<StyledIcon
					src={icon}
					alt={""}
					ownerState={{ iconSize }}
					className={classes?.icon}
				/>
			) : (
				icon
			),
		[iconSize, classes?.icon],
	);

	const defaultRenderer = useCallback(
		(
			props: React.HTMLAttributes<HTMLLIElement>,
			data: BaseSelectorData,
			state: AutocompleteRenderOptionState,
		) => {
			const { selected } = state;
			if (data.isDivider)
				return (
					<StyledDivider
						component={"li"}
						{...props}
						onClick={undefined}
						onMouseMove={undefined}
						onTouchStart={undefined}
						key={data.value}
						className={classes?.divider}
					/>
				);
			if (data.isSmallLabel)
				return (
					<SmallLabelOption
						component={"li"}
						{...props}
						key={data.value}
						onClick={undefined}
						onMouseMove={undefined}
						onTouchStart={undefined}
						variant={"caption"}
						className={classes?.smallLabel}
					>
						{getReactLabel(data)}
					</SmallLabelOption>
				);

			return (
				<OptionListItem
					component={"li"}
					{...props}
					key={data.value}
					className={combineClassNames([
						classes?.listItem,
						data.className,
						props.className,
					])}
					disabled={data.isDisabled}
				>
					{multiple && (
						<SmallListItemIcon>
							<StyledCheckbox
								checked={selected}
								className={classes?.checkbox}
							/>
						</SmallListItemIcon>
					)}
					{enableIcons && (
						<SmallListItemIcon>{renderIcon(data.icon)}</SmallListItemIcon>
					)}
					<ListItemText>
						<Grid container>
							<Grid size="grow">{getReactLabel(data)}</Grid>
							{data.selected && (
								<SelectedMarker className={classes?.selected}>
									{t("standalone.selector.base-selector.selected")}
								</SelectedMarker>
							)}
						</Grid>
					</ListItemText>
				</OptionListItem>
			);
		},
		[
			multiple,
			classes?.divider,
			classes?.smallLabel,
			classes?.listItem,
			classes?.selected,
			classes?.checkbox,
			enableIcons,
			renderIcon,
			t,
		],
	);

	// MUI's default group is a plain <li> holding the header and a plain <ul>, which
	// hides the options from assistive technology: a listbox holds options and groups
	// only. This is the grouped listbox of the WAI-ARIA Authoring Practices: a group
	// per header, named by it, holding the group's options.
	const renderGroup = useCallback(
		(params: AutocompleteRenderGroupParams) => {
			const headerId = `${inputId}-group-${params.key}`;
			return (
				<li key={params.key} role="presentation">
					<GroupLabel
						component="div"
						id={headerId}
						className={autocompleteClasses.groupLabel}
					>
						{params.group}
					</GroupLabel>
					<GroupUl
						role="group"
						aria-labelledby={headerId}
						className={autocompleteClasses.groupUl}
					>
						{params.children}
					</GroupUl>
				</li>
			);
		},
		[inputId],
	);

	const addToLru = useCallback(
		(...addIds: string[]) => {
			if (!lru) return;
			setLruIds((prev) =>
				[...addIds, ...prev.filter((id) => !addIds.includes(id))].slice(
					0,
					lru.count,
				),
			);
		},
		[lru, setLruIds],
	);

	// MUI blurs the input as part of a pick (blurOnSelect), before React re-renders, and
	// with freeSolo its blur handler (autoSelect) commits again from the state before the
	// pick: the picked option a second time, or the typed text as free text, also while
	// onAddNew runs for "Create". That blur runs inside the pick's dispatch, so a blur
	// commit is dropped until the dispatch has ended (a microtask); a later blur, the user
	// leaving the field, commits as before.
	const pickInDispatch = useRef(false);

	const reportAddNewError = useReportButtonError("BaseSelector.onAddNew");

	const onChangeHandler = useCallback(
		async (
			data: Multi extends true ? (string | DataT)[] : (string | DataT) | null,
			reason: AutocompleteChangeReason,
		) => {
			if (reason === "blur") {
				if (pickInDispatch.current) return;
			} else {
				pickInDispatch.current = true;
				queueMicrotask(() => {
					pickInDispatch.current = false;
				});
			}
			if (
				multiple
					? !Array.isArray(data)
					: !data ||
						!["string", "object"].includes(typeof data) ||
						(typeof data === "object" && !("value" in data))
			) {
				if (data) {
					// eslint-disable-next-line no-console
					console.warn(
						"[Components-Care] [BaseSelector] Unexpected value passed to handleOptionSelect:",
						data,
					);
					return;
				}
			}
			const dataNormalized: DataT[] = multiple
				? // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion
					((data as (DataT | string)[]).map((entry) =>
						typeof entry === "string"
							? ({
									value: entry,
									label: entry,
									freeSolo: true,
								} as unknown as DataT)
							: entry,
					) as DataT[])
				: data
					? [
							typeof data === "string"
								? ({
										value: data,
										label: data,
										freeSolo: true,
									} as unknown as DataT)
								: (data as DataT),
						]
					: [];
			const selectedNormalized: DataT[] = multiple
				? selected
				: selected
					? [selected]
					: [];
			// a blur that changes nothing: MUI has put the committed entry's text into the
			// input, so put the selection's text back
			const keepSelection = () =>
				setQuery(
					!multiple && selectedNormalized.length > 0
						? getStringLabel(selectedNormalized[0])
						: "",
				);
			// freeSolo turns on MUI's autoSelect, which commits on blur what the field holds:
			// the highlighted option (on opening, the selection), else the input text.
			// Leaving the field with the selection's own text or record keeps the selection.
			if (!multiple && reason === "blur" && dataNormalized.length > 0) {
				const current = selectedNormalized[0] as DataT | undefined;
				if (dataNormalized[0].freeSolo) {
					const text = getStringLabel(dataNormalized[0]);
					if (current && text === getStringLabel(current)) {
						keepSelection();
						return;
					}
					// the list offers no free text entry for an option's exact label
					const option = selectorOptions.find(
						(entry) =>
							!getOptionDisabled(entry) &&
							!entry.isAddNewButton &&
							getStringLabel(entry) === text,
					);
					if (option) dataNormalized[0] = option;
				}
				const committed = dataNormalized[0];
				if (
					current &&
					!committed.freeSolo &&
					!committed.isAddNewButton &&
					!current.freeSolo &&
					getId(committed) === getId(current)
				) {
					keepSelection();
					return;
				}
			}
			if (
				dataNormalized.length > 0 &&
				dataNormalized[dataNormalized.length - 1].isAddNewButton
			) {
				// "Create" highlighted when the field is left (autoSelect) creates nothing
				if (reason === "blur") {
					keepSelection();
					return;
				}
				if (!onAddNew) return;
				let created: DataT | null;
				try {
					created = await onAddNew();
				} catch (e) {
					// keeps the selection, as a cancel does
					reportAddNewError(e);
					return;
				}
				if (!created) return;
				setSelectorOptions((old) => [created, ...old]);
				dataNormalized[dataNormalized.length - 1] = created;
			}
			// single select shows the selected record in the input, so the query has to go.
			// multi select keeps it, so multiple records can be picked from one search.
			if (!multiple) setQuery("");
			if (onSelect) {
				if (multiple) {
					onSelect(dataNormalized);
				} else {
					onSelect(dataNormalized[0] ?? null);
				}
				if (
					multiple
						? dataNormalized.length > selectedNormalized.length
						: dataNormalized.length > 0
				) {
					const lastRecord = dataNormalized[dataNormalized.length - 1];
					if (!lastRecord.freeSolo) addToLru(getId(lastRecord));
				}
			}
		},
		[
			onSelect,
			onAddNew,
			multiple,
			selected,
			selectorOptions,
			addToLru,
			getId,
			reportAddNewError,
		],
	);

	const context = useMemo<BaseSelectorContextType>(
		() => ({
			addToLru,
		}),
		[addToLru],
	);

	const onSearchHandler = useCallback(
		async (query: string) => {
			const addNewEntry = {
				value: "add-new-button",
				label: actualAddNewLabel,
				icon: <AddIcon />,
				isAddNewButton: true,
			} as DataT;

			const loadTicket = Math.random().toString();
			latestLoad.current = loadTicket;
			setLoading(true);
			// what a failed onLoad rejected with (or threw)
			let loadError: { error: unknown } | null = null;
			let results: DataT[];
			// trailing entries (truncation notice, add new), appended after sorting so they
			// always stay at the bottom of the list
			const trailingEntries: DataT[] = [];
			const lowerQuery = query.toLowerCase();
			const matchesQuery = (entry: DataT) =>
				getStringLabel(entry).toLowerCase().includes(lowerQuery);
			// additional options don't come from the data source, so they must not depend on
			// onLoad running - lru and forceQuery both skip it on an empty query
			const leadingEntries: DataT[] = (additionalOptions ?? []).filter(
				(entry) =>
					!entry.hidden &&
					!filterIds?.includes(getId(entry)) &&
					matchesQuery(entry),
			);
			const lruPrepend = lru?.mode === "prepend";
			// resolves the LRU ids to their data, tagged with the LRU css class.
			// entries loadData skips stay in the LRU, but are not shown
			const loadLruEntries = async (): Promise<DataT[]> => {
				if (!lru) return [];
				const filteredLruIds = filterIds
					? lruIds.filter((id) => !filterIds.includes(id))
					: lruIds;
				const entries = await Promise.all(
					filteredLruIds.map((id) =>
						(async (id: string) => lru.loadData(id))(id).catch((e) => {
							// remove IDs from LRU on backend error
							if (
								e instanceof Error &&
								(e.name === "BackendError" || e.name === "RequestBatchingError")
							) {
								setLruIds((ids) => ids.filter((oId) => oId !== id));
							}
							return undefined;
						}),
					),
				);
				return (
					entries.filter((entry) => entry && !entry.hidden) as DataT[]
				).map((entry) => ({
					...entry,
					className: combineClassNames([
						BaseSelectorLruOptionCssClassName,
						entry.className,
					]),
				}));
			};
			// exclusive mode: resolved before deciding, so an LRU where nothing resolves
			// falls back to the data source instead of showing a bare label
			const exclusiveLruEntries =
				lru && !lruPrepend && query === "" ? await loadLruEntries() : [];
			// prepend mode: LRU block (label, entries, divider) placed in front of the
			// data source's options once those are sorted
			let lruEntries: DataT[] = [];
			if (
				lru &&
				!lruPrepend &&
				query === "" &&
				(exclusiveLruEntries.length > 0 || lru.forceQuery)
			) {
				results = [
					onAddNew ? addNewEntry : undefined,
					exclusiveLruEntries.length > 0 && onAddNew
						? ({
								label: "",
								value: "lru-divider",
								isDivider: true,
							} as DataT)
						: undefined,
					exclusiveLruEntries.length > 0
						? ({
								label: t("standalone.selector.base-selector.lru-label"),
								value: "lru-label",
								isSmallLabel: true,
							} as DataT)
						: undefined,
					...exclusiveLruEntries,
				].filter((entry) => entry) as DataT[];
			} else {
				const skipLoad =
					query === "" && (forceQuery || (lruPrepend && lru?.forceQuery));
				// independent of each other, so they load side by side. onLoad is called in
				// an async function, so a throw fails the load as a rejection does
				const [loaded, prependLruEntries] = await Promise.all([
					skipLoad
						? { result: null }
						: (async () => ({
								result: await onLoad(query, switchValue),
							}))().catch((error: unknown) => ({ result: null, error })),
					lruPrepend ? loadLruEntries() : [],
				]);
				const loadResult = loaded.result;
				if ("error" in loaded) loadError = { error: loaded.error };
				if (!loadResult) {
					results = [];
				} else {
					results = [...loadResult.options];
					// count what the source returned, before hidden/filterIds are applied below
					const loaded = loadResult.options.length;
					if (
						!disableTruncationNotice &&
						loadResult.total != null &&
						loadResult.total > loaded
					) {
						const total = loadResult.total;
						trailingEntries.push({
							value: "truncation-label",
							label: truncatedLabel
								? truncatedLabel(loaded, total)
								: t("standalone.selector.base-selector.truncated", {
										LOADED: loaded,
										TOTAL: total,
									}),
							isSmallLabel: true,
						} as DataT);
					}
				}
				// LRU entries matching the query go on top and are not repeated below
				lruEntries = prependLruEntries.filter(matchesQuery);
				if (lruEntries.length > 0) {
					const lruEntryIds = lruEntries.map(getId);
					results = results.filter(
						(entry) => !lruEntryIds.includes(getId(entry)),
					);
				}
				if (onAddNew) {
					if (results.length + leadingEntries.length + lruEntries.length > 0) {
						trailingEntries.push({
							label: "",
							value: "lru-divider",
							isDivider: true,
						} as DataT);
					}
					trailingEntries.push(addNewEntry);
				}
			}
			// remove hidden
			results = results.filter((result) => !result.hidden);

			if (filterIds) {
				results = results.filter((entry) => !filterIds.includes(getId(entry)));
			}
			if (grouped && !disableGroupSorting) {
				results.sort(
					groupSorter ??
						((a, b) =>
							-(b.group ?? noGroupLabel ?? "").localeCompare(
								a.group ?? noGroupLabel ?? "",
							)),
				);
			}
			if (lruEntries.length > 0) {
				lruEntries = [
					{
						label: t("standalone.selector.base-selector.lru-label"),
						value: "lru-label",
						isSmallLabel: true,
					} as DataT,
					...lruEntries,
				];
				if (results.length > 0) {
					lruEntries.push({
						label: "",
						value: "lru-divider-prepend",
						isDivider: true,
					} as DataT);
				}
			}
			results = leadingEntries.concat(lruEntries, results, trailingEntries);
			// a load started meanwhile lists its own outcome
			if (latestLoad.current !== loadTicket) return;
			if (loadError) {
				// eslint-disable-next-line no-console
				console.error(
					"[Components-Care] [BaseSelector] onLoad failed:",
					loadError.error,
				);
			}
			setSelectorOptions(results);
			setLoadFailed(!!loadError);
			setLoading(false);
		},
		[
			actualAddNewLabel,
			filterIds,
			lruIds,
			lru,
			grouped,
			disableGroupSorting,
			onAddNew,
			additionalOptions,
			t,
			setLruIds,
			forceQuery,
			disableTruncationNotice,
			truncatedLabel,
			onLoad,
			switchValue,
			getId,
			groupSorter,
			noGroupLabel,
		],
	);

	const updateQuery = useCallback(
		(
			_evt: React.SyntheticEvent,
			newQuery: string,
			reason: AutocompleteInputChangeReason,
		) => {
			// MUI resets the input whenever the value changes, which in multi select always
			// means clearing it. Ignore that, so the search survives (de)selecting a record.
			if (
				multiple &&
				(reason === "reset" ||
					reason === "selectOption" ||
					reason === "removeOption")
			) {
				return;
			}
			if (multiple && newQuery.length > 1) {
				newQuery = newQuery
					.substring(selected.map(getStringLabel).join(", ").length)
					.trimStart();
			}
			setQuery(newQuery);
		},
		[multiple, selected],
	);

	const handleOpen = useCallback(
		(evt: React.SyntheticEvent) => {
			setOpen(true);
			const nothingSelected = Array.isArray(selected)
				? selected.length === 0
				: !selected;
			if (!defaultQuery || disableSearch || !nothingSelected) return;
			// MUI resets the text of an input without focus, and a click on the input
			// opens the popup on mousedown, before the input receives focus
			if (evt.target instanceof HTMLInputElement) evt.target.focus();
			// typing opens the popup after updating the query, so what was typed wins
			setQuery((prev) => prev || defaultQuery);
		},
		[defaultQuery, disableSearch, selected],
	);

	// search handler
	useEffect(() => {
		if (!open) return;
		void onSearchHandler(query);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [query, switchValue]);

	// new filterIds: load the options again for the search shown, without remounting the
	// field. A single select shows its selection when nothing is typed, which is no search.
	// Declared before the selection's reload, which wins when both run (it loads "" in a
	// single select, whose query may still be the previous selection's text then).
	const filterIdsKey = JSON.stringify(filterIds ?? []);
	const prevFilterIdsKey = useRef(filterIdsKey);
	useEffect(() => {
		if (prevFilterIdsKey.current === filterIdsKey) return;
		prevFilterIdsKey.current = filterIdsKey;
		const shownSelection =
			!multiple && selected ? getStringLabel(selected) : "";
		void onSearchHandler(query === shownSelection ? "" : query);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [filterIdsKey]);

	// initial option load and reset options upon selection
	useEffect(() => {
		// multi select keeps the query while selecting, so keep the results matching it
		void onSearchHandler(multiple ? query : "");
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [selected, switchValue, refreshToken]);

	// lru change
	useEffect(() => {
		if (query) return;
		void onSearchHandler("");
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [lruIds.join(",")]);

	const filterOptions = useCallback((options: DataT[]) => options, []);

	return (
		<StyledInlineSwitch
			visible={!!props.displaySwitch}
			value={switchValue}
			onChange={setSwitchValue}
			label={switchLabel}
			// the switch filters this field's options, so the field's label describes it
			aria-describedby={label ? `${inputId}-label` : undefined}
			disabled={disabled}
			className={combineClassNames([className, classes?.inlineSwitch])}
		>
			<BaseSelectorContext.Provider value={context}>
				{label && (
					<StyledLabel
						id={`${inputId}-label`}
						htmlFor={inputId}
						shrink
						disableAnimation
						disabled={disabled}
						className={classes?.label}
						required={!!required}
						error={!!error}
						dirty={dirty}
					>
						{label}
					</StyledLabel>
				)}
				<Wrapper elevation={0} className={classes?.wrapper}>
					<StyledAutocomplete
						id={inputId}
						className={classes?.autocomplete}
						multiple={multiple}
						disableCloseOnSelect={multiple}
						open={open}
						onOpen={handleOpen}
						onClose={() => {
							setOpen(false);
						}}
						disableClearable={disableClearable}
						loading={loading}
						loadingText={
							loadingText ?? t("standalone.selector.base-selector.loading-text")
						}
						autoComplete
						disabled={disabled}
						selectOnFocus={!disableSearch}
						options={(() => {
							let options = [];
							// add selected to selectorOptions if not present to suppress warnings
							const selectedArr = multiple
								? selected
								: selected
									? [selected]
									: [];
							// free solo option
							if (
								freeSolo &&
								query &&
								!(
									selectorOptions.find(
										(entry) => getStringLabel(entry) === query,
									) ||
									selectedArr.find((entry) => getStringLabel(entry) === query)
								)
							)
								options.push(
									// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion
									{
										label: query,
										value: query,
										freeSolo: true,
									} as unknown as DataT,
								);

							if (multiple) options = options.concat(selectedArr); // multiple select: show selected on top
							options = options.concat(selectorOptions);
							if (!multiple) options = options.concat(selectedArr); // single/multi select: add selected to avoid warning
							// unique array
							options = options.filter(
								(value, idx, arr) =>
									arr.findIndex((v2) => v2.value === value.value) === idx,
							);
							// a failed load is said above the entries the list still has. Without
							// any, noOptionsText says it, except with freeSolo, which shows no
							// noOptionsText
							if (loadFailed && (options.length > 0 || freeSolo))
								options.unshift({
									value: "load-error-label",
									label: t("standalone.selector.base-selector.load-error-text"),
									isSmallLabel: true,
								} as DataT);
							return options;
						})()}
						groupBy={
							grouped
								? (option: DataT) => option.group ?? noGroupLabel ?? ""
								: undefined
						}
						renderGroup={renderGroup}
						slots={autocompleteSlots}
						filterOptions={filterOptions}
						value={selected}
						inputValue={query}
						blurOnSelect={!multiple}
						onInputChange={updateQuery}
						popupIcon={<ExpandMore />}
						autoSelect={freeSolo}
						freeSolo={freeSolo}
						noOptionsText={
							loadFailed
								? t("standalone.selector.base-selector.load-error-text")
								: query === "" && (forceQuery || lru?.forceQuery)
									? (startTypingToSearchText ??
										t(
											"standalone.selector.base-selector.start-typing-to-search-text",
										))
									: (noOptionsText ??
										t("standalone.selector.base-selector.no-options-text"))
						}
						openText={
							openText ?? t("standalone.selector.base-selector.open-icon-text")
						}
						closeText={
							closeText ??
							t("standalone.selector.base-selector.close-icon-text")
						}
						clearText={
							clearText ??
							t("standalone.selector.base-selector.clear-icon-text")
						}
						getOptionLabel={getStringLabel}
						renderOption={defaultRenderer}
						getOptionDisabled={getOptionDisabled}
						isOptionEqualToValue={getOptionSelected}
						onChange={(_event, selectedValue, reason) =>
							onChangeHandler(
								selectedValue as Multi extends true ? DataT[] : DataT | null,
								reason,
							)
						}
						renderInput={(params: AutocompleteRenderInputParams) => {
							const { slotProps: paramSlotProps, ...otherParams } = params;
							return (
								<TextFieldWithHelp
									variant={variant ?? "outlined"}
									{...otherParams}
									classes={textFieldClasses}
									slotProps={{
										htmlInput: {
											...paramSlotProps.htmlInput,
											"aria-busy": busy || undefined,
											readOnly: disableSearch,
											title:
												selected && !multiple
													? (selected.titleTooltip ?? getStringLabel(selected))
													: undefined,
											value: multiple
												? [
														selected.map(getStringLabel).join(", "),
														paramSlotProps.htmlInput.value,
													].join(" ")
												: paramSlotProps.htmlInput.value,
										},
										input: {
											...paramSlotProps.input,
											classes: textFieldInputClasses,
											readOnly: disableSearch,
											startAdornment:
												(enableIcons && !multiple
													? renderIcon(selected?.icon)
													: undefined) ?? startAdornment,
											endAdornment: (() => {
												const hasAdditionalElements =
													openInfo || endAdornment || endAdornmentLeft;
												const infoBtn = openInfo && (
													<InfoButton
														onClick={openInfo}
														className={classes?.infoBtn}
														aria-label={t("standalone.uikit.info")}
													>
														<InfoIcon color={"disabled"} />
													</InfoButton>
												);
												return hasAdditionalElements ? (
													paramSlotProps.input?.endAdornment ? (
														React.cloneElement(
															paramSlotProps.input
																?.endAdornment as ReactElement,
															{},
															endAdornmentLeft,
															...((
																paramSlotProps.input
																	?.endAdornment as ReactElement<
																	PropsWithChildren<unknown>
																>
															).props.children as ReactNode[]),
															infoBtn,
															endAdornment,
														)
													) : (
														<InputAdornment position={"end"}>
															{endAdornmentLeft}
															{infoBtn}
															{endAdornment}
														</InputAdornment>
													)
												) : (
													paramSlotProps.input?.endAdornment
												);
											})(),
										},
									}}
									placeholder={placeholder}
									required={required}
									error={error}
									warning={warning}
									dirty={dirty}
									autoFocus={autoFocus}
									// the Autocomplete has a Clear button of its own
									disableClearable
								/>
							);
						}}
						key={`${refreshToken || "no-refresh-token"} ${
							onAddNew
								? `add-new${actualAddNewLabel || "no-add-new-label"}`
								: "no-add-new"
						}`}
					/>
				</Wrapper>
			</BaseSelectorContext.Provider>
		</StyledInlineSwitch>
	);
};

export default React.memo(BaseSelector) as typeof BaseSelector;
