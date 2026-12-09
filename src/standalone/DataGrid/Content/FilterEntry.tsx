import React, { useCallback, useId, useState } from "react";
import {
	FormControl,
	FormControlLabel,
	FormLabel,
	Grid,
	List,
	MenuItem,
	RadioGroup,
	TextField,
	Tooltip,
} from "@mui/material";
import { Delete as ClearIcon } from "@mui/icons-material";
import FilterCombinator from "./FilterCombinator";
import { ModelFilterType } from "../../../backend-integration/Model";
import {
	DataGridCustomFilterData,
	DataGridFilterClearButton,
	DataGridIdFilterContainer,
	DataGridIdFilterData,
	DataGridSetFilterContainer,
	DataGridSetFilterData,
	DataGridSetFilterListDivider,
	DataGridSetFilterListItem,
	DataGridSetFilterListItemDivider,
	IDataGridColumnDef,
	useDataGridProps,
} from "../DataGrid";
import {
	LocalizedDateTimePicker,
	LocalizedKeyboardDatePicker,
} from "../../LocalizedDateTimePickers";
import useCCTranslations from "../../../utils/useCCTranslations";
import FocusRingCheckbox from "../../../utils/internal/FocusRingCheckbox";
import FocusRingRadio from "../../../utils/internal/FocusRingRadio";
import {
	denormalizeDate,
	normalizeDate,
	parseDateOnly,
} from "../../../utils/dateOnlyUtils";
import moment, { Moment } from "moment";
// From the defining file, not the backend-components index: that index loads the Form, CRUD
// and the backend DataGrid, which import this DataGrid, an import cycle
import BackendMultiSelect from "../../../backend-components/Selector/BackendMultiSelect";

/**
 * A custom filter's value1 is what its setFilter stored, as JSON. A value1 that
 * is not JSON (from a URL, a defaultFilter, or stored while the column had
 * another filter type) opens as no filter instead of throwing during render.
 * @param value The stored filter value
 * @returns The parsed filter, or undefined if there is none or it is not JSON
 */
const customFilterValue = (value: string | undefined): unknown => {
	if (!value) return undefined;
	try {
		return JSON.parse(value) as unknown;
	} catch {
		return undefined;
	}
};

/**
 * Date filter values are stored as date-only values (12:00 UTC) — show them by
 * their UTC day, so the day doesn't shift in timezones at or beyond UTC+12.
 * @param value The stored filter value
 * @returns The value for the date picker
 */
const dateFilterValue = (value: string): Moment | null =>
	value === "" ? null : moment(denormalizeDate(parseDateOnly(value)));

export type FilterType =
	| "contains"
	| "notContains"
	| "equals"
	| "notEqual"
	| "matches" // case insensitive
	| "notMatches" // case insensitive
	| "empty"
	| "notEmpty"
	| "startsWith"
	| "endsWith"
	| "lessThan"
	| "lessThanOrEqual"
	| "greaterThan"
	| "greaterThanOrEqual"
	| "inRange"
	| "inSet"
	| "notInSet";
export type FilterComboType = "or" | "and";

export interface IFilterDef {
	/**
	 * Type of comparison
	 */
	type: FilterType;
	/**
	 * Value for comparison, always present
	 */
	value1: string;
	/**
	 * Second value for comparison, only present in select cases:
	 * - type == "inRange"
	 */
	value2: string;
	/**
	 * How to threat next filter entry (and or or)
	 */
	nextFilterType?: FilterComboType;
	/**
	 * The next filter to apply to the column
	 */
	nextFilter?: IFilterDef;
}

export interface DataGridContentFilterEntryProps {
	/**
	 * The column field name
	 */
	field: string;
	/**
	 * The type of the column value (string, number, etc). See ValueType
	 */
	valueType: ModelFilterType;
	/**
	 * Metadata for the filter
	 */
	valueData: IDataGridColumnDef["filterData"];
	/**
	 * The currently active filter
	 */
	value?: IFilterDef;
	/**
	 * Update filter
	 * @param def The new filter
	 */
	onChange: (def: IFilterDef) => void;
	/**
	 * Callback to close filter
	 */
	close: () => void;
	/**
	 * The depth of the filter in the given filter chain
	 */
	depth: number;
}

const ENUM_FILTER_MAGIC_EMPTY = "__MAGIC_EMPTY__";
const LIST_ITEM_LABEL_SLOT_PROPS = { typography: { noWrap: true } };
/** Room above the pickers for their labels, as `margin="dense"` gives the text fields */
const DATE_PICKER_SLOT_PROPS = { textField: { margin: "dense" } } as const;

/**
 * The values "Select all" ticks: every entry of an enum filter except the
 * dividers, with the empty value as ENUM_FILTER_MAGIC_EMPTY
 * @param data The enum column's filter data
 * @returns The values, in the order of the list
 */
const enumFilterValues = (data: DataGridSetFilterData): string[] =>
	data
		.filter((entry) => !entry.isDivider)
		.map((entry) => entry.value || ENUM_FILTER_MAGIC_EMPTY);

const FilterEntry = (props: DataGridContentFilterEntryProps) => {
	const { onChange, depth, close } = props;
	const isFirstFilter = depth === 1;
	const { t } = useCCTranslations();
	const { filterLimit, isFilterSupported, classes } = useDataGridProps();
	const boolLabelId = useId();
	// "Condition" while it is the only one, "Condition 2" and on for the chained ones
	const conditionLabel = isFirstFilter
		? t("standalone.data-grid.content.filter-condition.label")
		: t("standalone.data-grid.content.filter-condition.numbered", {
				NUMBER: depth,
			});

	const checkSupport = (
		dataType: ModelFilterType,
		filterType: FilterType,
	): boolean => {
		if (!isFilterSupported) return true;
		return isFilterSupported(dataType, filterType, props.field);
	};

	const [enumFilterSearch, setEnumFilterSearch] = useState("");
	const maxDepth = filterLimit;
	// ID columns without filter data can't render the ID selector, fall back to manual ID entry
	const manualIdEntry = props.valueType === "id" && !props.valueData;
	const defaultFilterType = ((): FilterType => {
		const defaults: FilterType[] = [
			"string",
			"localized-string",
			"combined-string",
		].includes(props.valueType ?? "")
			? ["startsWith", "contains", "equals", "matches"]
			: ["enum", "id"].includes(props.valueType ?? "") && !manualIdEntry
				? ["inSet"]
				: ["equals", "matches"];
		return (
			// fallback to broken UI, user can still select filter type manually
			defaults.find((filterType) =>
				checkSupport(props.valueType, filterType),
			) || defaults[0]
		);
	})();
	let filterType: FilterType = props.value?.type || defaultFilterType;
	let filterValue = props.value?.value1 || "";
	let filterValue2 = props.value?.value2 || "";
	let subFilterComboType: FilterComboType =
		props.value?.nextFilterType || "and";
	let subFilter = props.value?.nextFilter || undefined;

	const resetFilter = useCallback(() => {
		onChange({ type: defaultFilterType, value1: "", value2: "" });
		close();
	}, [close, onChange, defaultFilterType]);

	const updateParent = () =>
		onChange({
			type: filterType,
			value1: filterValue,
			value2: filterValue2,
			nextFilterType: subFilterComboType,
			nextFilter: subFilter,
		});

	const onFilterTypeChange = (event: React.ChangeEvent<HTMLInputElement>) => {
		// clear magic value
		if (filterType === "empty" || filterType === "notEmpty") {
			filterValue = "";
		}
		filterType = event.target.value as FilterType;
		// set magic value to mark filter as active
		if (filterType === "empty" || filterType === "notEmpty") {
			filterValue = filterType;
		}
		filterValue2 = "";
		updateParent();
	};

	const enumFilterInverted = ["notEmpty", "notInSet"].includes(filterType);
	const onFilterTypeChangeEnum = (
		_: React.ChangeEvent<HTMLInputElement>,
		checked: boolean,
	) => {
		filterType = checked ? "notInSet" : "inSet";
		// the empty entry inverts too: empty <-> notEmpty, OR empty <-> AND notEmpty
		// (the id filter has no empty entry)
		if (props.valueType === "enum") handleNullEnum();
		updateParent();
	};
	const onFilterValueChange = (event: React.ChangeEvent<HTMLInputElement>) => {
		filterValue = event.target.value;
		if (!filterValue) {
			subFilterComboType = "and";
			subFilter = undefined;
		}
		updateParent();
	};
	const onFilterValueChangeDate = (date: Moment | null) => {
		filterValue = "";
		if (!date) {
			subFilterComboType = "and";
			subFilter = undefined;
		} else if (date.isValid()) {
			filterValue = normalizeDate(date.toDate()).toISOString();
		}
		updateParent();
	};
	const onFilterValueChangeDateTime = (date: Moment | null) => {
		filterValue = "";
		if (!date) {
			subFilterComboType = "and";
			subFilter = undefined;
		} else if (date.isValid()) {
			filterValue = date.toDate().toISOString();
		}
		updateParent();
	};
	const onFilterValueChangeBool = (
		evt: React.ChangeEvent<HTMLInputElement>,
	) => {
		filterType = "equals";
		filterValue = evt.currentTarget.value;
		updateParent();
	};

	const handleNullEnum = () => {
		// deal with empty/null enum values by using empty/notEmpty filter (possibly chained via OR or AND if inverted)
		const split = filterValue.split(",");
		const hasEmpty = split.includes(ENUM_FILTER_MAGIC_EMPTY);
		const isInverted = ["notEmpty", "notInSet"].includes(filterType);
		// a single entry, or no empty entry: one condition, so an empty/notEmpty
		// condition chained while the empty entry was ticked goes with it
		if (split.length === 1 || !hasEmpty) {
			filterType = isInverted
				? hasEmpty
					? "notEmpty"
					: "notInSet"
				: hasEmpty
					? "empty"
					: "inSet";
			subFilter = undefined;
		} else {
			filterType = isInverted ? "notInSet" : "inSet";
			subFilterComboType = isInverted ? "and" : "or";
			subFilter = {
				type: isInverted ? "notEmpty" : "empty",
				value1: isInverted ? "notEmpty" : "empty",
				value2: "",
				nextFilter: undefined,
				nextFilterType: undefined,
			};
		}
	};

	const onFilterValueChangeEnumAll = (
		_: React.ChangeEvent<HTMLInputElement>,
		checked: boolean,
	) => {
		if (checked) {
			filterValue = enumFilterValues(
				props.valueData as DataGridSetFilterData,
			).join(",");
		} else {
			filterValue = "";
		}
		handleNullEnum();
		updateParent();
	};
	const onFilterValueChangeEnum = (
		evt: React.ChangeEvent<HTMLInputElement>,
		checked: boolean,
	) => {
		let currentlyChecked =
			filterValue.length === 0 ? [] : filterValue.split(",");
		if (!checked) {
			currentlyChecked = currentlyChecked.filter(
				(val) => val !== evt.target.value,
			);
		} else {
			currentlyChecked.push(evt.target.value);
		}
		filterValue = currentlyChecked.join(",");
		handleNullEnum();
		updateParent();
	};
	const onFilterValue2Change = (event: React.ChangeEvent<HTMLInputElement>) => {
		filterValue2 = event.target.value;
		updateParent();
	};
	const onFilterValue2ChangeDate = (date: Moment | null) => {
		filterValue2 = date ? normalizeDate(date.toDate()).toISOString() : "";
		updateParent();
	};
	const onFilterValue2ChangeDateTime = (date: Moment | null) => {
		filterValue2 = date?.isValid() ? date.toDate().toISOString() : "";
		updateParent();
	};
	const onSubFilterTypeChange = (value: FilterComboType) => {
		subFilterComboType = value;
		updateParent();
	};
	const onSubFilterChange = (value: IFilterDef) => {
		subFilter = value;
		updateParent();
	};

	const handleIdFilterSelect = (selected: string[]) => {
		filterValue = selected.join(",");
		updateParent();
	};

	let filterTypeMenuItems = [
		checkSupport(props.valueType, "equals") && (
			<MenuItem key={"equals"} value={"equals"}>
				{t("standalone.data-grid.content.filter-type.eq")}
			</MenuItem>
		),
		checkSupport(props.valueType, "notEqual") && (
			<MenuItem key={"notEqual"} value={"notEqual"}>
				{t("standalone.data-grid.content.filter-type.not-eq")}
			</MenuItem>
		),
		checkSupport(props.valueType, "empty") && (
			<MenuItem key={"empty"} value={"empty"}>
				{t("standalone.data-grid.content.filter-type.empty")}
			</MenuItem>
		),
		checkSupport(props.valueType, "notEmpty") && (
			<MenuItem key={"notEmpty"} value={"notEmpty"}>
				{t("standalone.data-grid.content.filter-type.not-empty")}
			</MenuItem>
		),
	];
	if (
		["string", "localized-string", "combined-string"].includes(
			props.valueType ?? "",
		)
	) {
		filterTypeMenuItems.push(
			checkSupport(props.valueType, "matches") && (
				<MenuItem key={"matches"} value={"matches"}>
					{t("standalone.data-grid.content.filter-type.matches")}
				</MenuItem>
			),
			checkSupport(props.valueType, "notMatches") && (
				<MenuItem key={"notMatches"} value={"notMatches"}>
					{t("standalone.data-grid.content.filter-type.not-matches")}
				</MenuItem>
			),
			checkSupport(props.valueType, "contains") && (
				<MenuItem key={"contains"} value={"contains"}>
					{t("standalone.data-grid.content.filter-type.contains")}
				</MenuItem>
			),
			checkSupport(props.valueType, "notContains") && (
				<MenuItem key={"notContains"} value={"notContains"}>
					{t("standalone.data-grid.content.filter-type.not-contains")}
				</MenuItem>
			),
			checkSupport(props.valueType, "startsWith") && (
				<MenuItem key={"startsWith"} value={"startsWith"}>
					{t("standalone.data-grid.content.filter-type.starts-with")}
				</MenuItem>
			),
			checkSupport(props.valueType, "endsWith") && (
				<MenuItem key={"endsWith"} value={"endsWith"}>
					{t("standalone.data-grid.content.filter-type.ends-with")}
				</MenuItem>
			),
		);
	} else if (props.valueType === "number") {
		filterTypeMenuItems.push(
			checkSupport(props.valueType, "lessThan") && (
				<MenuItem key={"lessThan"} value={"lessThan"}>
					{t("standalone.data-grid.content.filter-type.lt")}
				</MenuItem>
			),
			checkSupport(props.valueType, "lessThanOrEqual") && (
				<MenuItem key={"lessThanOrEqual"} value={"lessThanOrEqual"}>
					{t("standalone.data-grid.content.filter-type.lte")}
				</MenuItem>
			),
			checkSupport(props.valueType, "greaterThan") && (
				<MenuItem key={"greaterThan"} value={"greaterThan"}>
					{t("standalone.data-grid.content.filter-type.gt")}
				</MenuItem>
			),
			checkSupport(props.valueType, "greaterThanOrEqual") && (
				<MenuItem key={"greaterThanOrEqual"} value={"greaterThanOrEqual"}>
					{t("standalone.data-grid.content.filter-type.gte")}
				</MenuItem>
			),
			checkSupport(props.valueType, "inRange") && (
				<MenuItem key={"inRange"} value={"inRange"}>
					{t("standalone.data-grid.content.filter-type.in-range")}
				</MenuItem>
			),
		);
	} else if (props.valueType === "date" || props.valueType === "datetime") {
		filterTypeMenuItems.push(
			checkSupport(props.valueType, "lessThan") && (
				<MenuItem key={"lessThan"} value={"lessThan"}>
					{t("standalone.data-grid.content.filter-type.lt-date")}
				</MenuItem>
			),
			checkSupport(props.valueType, "lessThanOrEqual") && (
				<MenuItem key={"lessThanOrEqual"} value={"lessThanOrEqual"}>
					{t("standalone.data-grid.content.filter-type.lte-date")}
				</MenuItem>
			),
			checkSupport(props.valueType, "greaterThan") && (
				<MenuItem key={"greaterThan"} value={"greaterThan"}>
					{t("standalone.data-grid.content.filter-type.gt-date")}
				</MenuItem>
			),
			checkSupport(props.valueType, "greaterThanOrEqual") && (
				<MenuItem key={"greaterThanOrEqual"} value={"greaterThanOrEqual"}>
					{t("standalone.data-grid.content.filter-type.gte-date")}
				</MenuItem>
			),
			checkSupport(props.valueType, "inRange") && (
				<MenuItem key={"inRange"} value={"inRange"}>
					{t("standalone.data-grid.content.filter-type.in-range-date")}
				</MenuItem>
			),
		);
	}

	filterTypeMenuItems = filterTypeMenuItems.filter((e) => e);

	// "Select all": checked when every value is ticked, mixed when some are
	const enumValues =
		props.valueType === "enum"
			? enumFilterValues(props.valueData as DataGridSetFilterData)
			: [];
	const enumTicked = filterValue ? filterValue.split(",") : [];
	const enumAllTicked =
		filterValue.split(",").sort().join(",") ===
		[...enumValues].sort().join(",");
	const enumSomeTicked =
		!enumAllTicked && enumValues.some((value) => enumTicked.includes(value));

	// filter type custom
	const setCustomFilter = useCallback(
		(customFilter: unknown) => {
			onChange({
				type: "equals",
				value1: JSON.stringify(customFilter),
				value2: "",
			});
		},
		[onChange],
	);

	if (isFirstFilter && props.valueType === "custom") {
		const customFilterData = props.valueData as DataGridCustomFilterData;
		return React.createElement(customFilterData.filterComponent, {
			filter: customFilterValue(props.value?.value1),
			setFilter: setCustomFilter,
			close,
		});
	}
	// END filter type custom

	return (
		<>
			{isFirstFilter && props.value?.value1 && (
				<Grid size={12}>
					<Grid
						container
						sx={{ justifyContent: "flex-end", alignItems: "center" }}
					>
						<Grid>
							<Tooltip
								title={
									t("standalone.data-grid.content.reset-column-filter") ?? ""
								}
							>
								<DataGridFilterClearButton
									className={classes?.filterClearBtn}
									onClick={resetFilter}
									size="large"
									aria-label={t(
										"standalone.data-grid.content.reset-column-filter",
									)}
								>
									<ClearIcon />
								</DataGridFilterClearButton>
							</Tooltip>
						</Grid>
					</Grid>
				</Grid>
			)}
			{(props.valueType === "string" ||
				props.valueType === "localized-string" ||
				props.valueType === "combined-string" ||
				props.valueType === "number" ||
				props.valueType === "date" ||
				props.valueType === "datetime" ||
				manualIdEntry) && (
				<>
					<Grid size={12}>
						<TextField
							select
							label={conditionLabel}
							value={filterType}
							onChange={onFilterTypeChange}
							fullWidth
							margin="dense"
						>
							{filterTypeMenuItems}
						</TextField>
					</Grid>
					{filterType !== "empty" && filterType !== "notEmpty" && (
						<Grid size={12}>
							{props.valueType === "date" ? (
								<LocalizedKeyboardDatePicker
									label={
										filterType === "inRange"
											? t("standalone.data-grid.content.filter-value.from")
											: t("standalone.data-grid.content.filter-value.date")
									}
									value={dateFilterValue(filterValue)}
									onChange={onFilterValueChangeDate}
									fullWidth
									autoFocus={depth === 1}
									slotProps={DATE_PICKER_SLOT_PROPS}
								/>
							) : props.valueType === "datetime" ? (
								<LocalizedDateTimePicker
									label={
										filterType === "inRange"
											? t("standalone.data-grid.content.filter-value.from")
											: t("standalone.data-grid.content.filter-value.date-time")
									}
									value={filterValue === "" ? null : moment(filterValue)}
									onChange={onFilterValueChangeDateTime}
									fullWidth
									autoFocus={depth === 1}
									slotProps={DATE_PICKER_SLOT_PROPS}
								/>
							) : (
								<TextField
									label={
										filterType === "inRange"
											? t("standalone.data-grid.content.filter-value.from")
											: t("standalone.data-grid.content.filter-value.value")
									}
									value={filterValue}
									onChange={onFilterValueChange}
									fullWidth
									margin="dense"
									autoFocus={depth === 1}
								/>
							)}
						</Grid>
					)}
					{filterType === "inRange" && (
						<Grid size={12}>
							{props.valueType === "date" ? (
								<LocalizedKeyboardDatePicker
									label={t("standalone.data-grid.content.filter-value.to")}
									value={dateFilterValue(filterValue2)}
									onChange={onFilterValue2ChangeDate}
									fullWidth
									slotProps={DATE_PICKER_SLOT_PROPS}
								/>
							) : props.valueType === "datetime" ? (
								<LocalizedDateTimePicker
									label={t("standalone.data-grid.content.filter-value.to")}
									value={filterValue2 === "" ? null : moment(filterValue2)}
									onChange={onFilterValue2ChangeDateTime}
									fullWidth
									slotProps={DATE_PICKER_SLOT_PROPS}
								/>
							) : (
								<TextField
									label={t("standalone.data-grid.content.filter-value.to")}
									value={filterValue2}
									onChange={onFilterValue2Change}
									fullWidth
									margin="dense"
								/>
							)}
						</Grid>
					)}
				</>
			)}
			{props.valueType === "boolean" && (
				<Grid size={12}>
					<FormControl>
						<FormLabel id={boolLabelId}>
							{t("standalone.data-grid.content.filter-value.value")}
						</FormLabel>
						<RadioGroup
							aria-labelledby={boolLabelId}
							value={filterValue}
							onChange={onFilterValueChangeBool}
						>
							<FormControlLabel
								value={""}
								control={<FocusRingRadio />}
								label={t("standalone.data-grid.content.bool-filter.any")}
							/>
							<FormControlLabel
								value={"true"}
								control={<FocusRingRadio />}
								label={t("standalone.data-grid.content.bool-filter.true")}
							/>
							<FormControlLabel
								value={"false"}
								control={<FocusRingRadio />}
								label={t("standalone.data-grid.content.bool-filter.false")}
							/>
						</RadioGroup>
					</FormControl>
				</Grid>
			)}
			{props.valueType === "enum" && (
				<>
					{(props.valueData as DataGridSetFilterData).length > 10 && (
						<Grid size={12}>
							<TextField
								label={t(
									"standalone.data-grid.content.set-filter.search-label",
								)}
								value={enumFilterSearch}
								onChange={(evt: React.ChangeEvent<HTMLInputElement>) =>
									setEnumFilterSearch(evt.target.value)
								}
								placeholder={t(
									"standalone.data-grid.content.set-filter.search",
								)}
								fullWidth
								margin="dense"
								autoFocus={depth === 1}
							/>
						</Grid>
					)}
					<DataGridSetFilterContainer
						size={12}
						className={classes?.setFilterContainer}
						role="group"
						aria-label={t("standalone.data-grid.content.set-filter.label")}
					>
						<List>
							{(props.valueData as DataGridSetFilterData).length > 5 && (
								<DataGridSetFilterListItem
									className={classes?.setFilterListItem}
								>
									<FormControlLabel
										control={
											<FocusRingCheckbox
												checked={enumAllTicked}
												indeterminate={enumSomeTicked}
												onChange={onFilterValueChangeEnumAll}
											/>
										}
										label={t(
											"standalone.data-grid.content.set-filter.select-all",
										)}
										slotProps={LIST_ITEM_LABEL_SLOT_PROPS}
									/>
								</DataGridSetFilterListItem>
							)}
							{checkSupport(props.valueType, "notInSet") && (
								<>
									<DataGridSetFilterListItem
										className={classes?.setFilterListItem}
									>
										<FormControlLabel
											control={
												<FocusRingCheckbox
													checked={enumFilterInverted}
													onChange={onFilterTypeChangeEnum}
												/>
											}
											label={t(
												"standalone.data-grid.content.set-filter.invert",
											)}
											slotProps={LIST_ITEM_LABEL_SLOT_PROPS}
										/>
									</DataGridSetFilterListItem>
									<DataGridSetFilterListItemDivider
										className={classes?.setFilterListItemDivider}
									>
										<DataGridSetFilterListDivider
											className={classes?.setFilterListDivider}
										/>
									</DataGridSetFilterListItemDivider>
								</>
							)}
							{(props.valueData as DataGridSetFilterData)
								.filter((entry) =>
									entry
										.getLabelText()
										.toLowerCase()
										.includes(enumFilterSearch.toLocaleLowerCase()),
								)
								.map((entry) => {
									const ListItemComp = entry.isDivider
										? DataGridSetFilterListItemDivider
										: DataGridSetFilterListItem;
									return (
										<ListItemComp
											key={entry.value}
											className={
												entry.isDivider
													? classes?.setFilterListItemDivider
													: classes?.setFilterListItem
											}
										>
											{entry.isDivider ? (
												<DataGridSetFilterListDivider
													className={classes?.setFilterListDivider}
												/>
											) : (
												<FormControlLabel
													control={
														<FocusRingCheckbox
															value={entry.value || ENUM_FILTER_MAGIC_EMPTY}
															checked={enumTicked.includes(
																entry.value || ENUM_FILTER_MAGIC_EMPTY,
															)}
															onChange={onFilterValueChangeEnum}
															disabled={entry.disabled}
														/>
													}
													label={(entry.getLabel || entry.getLabelText)()}
													slotProps={LIST_ITEM_LABEL_SLOT_PROPS}
												/>
											)}
										</ListItemComp>
									);
								})}
						</List>
					</DataGridSetFilterContainer>
				</>
			)}
			{props.valueType === "id" && !manualIdEntry && (
				<>
					<DataGridIdFilterContainer
						size={12}
						className={classes?.idFilterContainer}
					>
						{checkSupport(props.valueType, "notInSet") && (
							<FormControlLabel
								control={
									<FocusRingCheckbox
										checked={enumFilterInverted}
										onChange={onFilterTypeChangeEnum}
									/>
								}
								label={t("standalone.data-grid.content.set-filter.invert")}
							/>
						)}
						<BackendMultiSelect
							{...(props.valueData as DataGridIdFilterData)}
							selected={filterValue ? filterValue.split(",") : []}
							onSelect={handleIdFilterSelect}
							confirmDelete={false}
						/>
					</DataGridIdFilterContainer>
				</>
			)}
			{filterValue &&
				props.valueType !== "enum" &&
				(props.valueType !== "id" || manualIdEntry) &&
				props.valueType !== "boolean" &&
				(!maxDepth || depth <= maxDepth) && (
					<>
						<FilterCombinator
							value={subFilterComboType}
							onChange={onSubFilterTypeChange}
						/>
						<FilterEntry
							field={props.field}
							onChange={onSubFilterChange}
							valueType={props.valueType}
							valueData={props.valueData}
							value={subFilter}
							close={close}
							depth={depth + 1}
						/>
					</>
				)}
		</>
	);
};

export default React.memo(FilterEntry);
